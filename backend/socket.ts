import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { store } from './config/store';
import type { AvailabilityStatus, NotificationRecord } from './types';
import { verifyAuthToken } from './utils/security';

let ioInstance: SocketIOServer | null = null;

const onlineSocketsByUser = new Map<string, Set<string>>();

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

function getAllowedOrigins(): string[] {
  const configuredOrigins = [
    process.env.CLIENT_URL || '',
    process.env.ALLOWED_ORIGINS || '',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ];

  return configuredOrigins
    .flatMap((value) => value.split(','))
    .map(normalizeOrigin)
    .filter(Boolean);
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const allowedOrigins = getAllowedOrigins();

  ioInstance = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(normalizeOrigin(origin))) {
          callback(null, true);
        } else {
          console.warn('[Socket.IO CORS] Blocked origin:', origin);
          callback(new Error('Origin not allowed by CORS policy.'));
        }
      },
      methods: ['GET', 'POST'],
      credentials: false,
    },
  });

  ioInstance.use((socket, next) => {
    const token =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : '';

    if (!token) {
      next(new Error('Unauthorized socket connection'));
      return;
    }

    try {
      const payload = verifyAuthToken(token);
      socket.data.user = payload;
      next();
    } catch {
      next(new Error('Invalid socket token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const { userId, role, branchId } = socket.data.user as {
      userId: string;
      role: string;
      branchId: string | null;
    };

    socket.join(`user:${userId}`);

    if (role === 'SUPER_ADMIN') {
      socket.join('org:super_admin');
    } else if (branchId) {
      socket.join(`branch:${branchId}`);
    }

    if (!onlineSocketsByUser.has(userId)) {
      onlineSocketsByUser.set(userId, new Set());
    }

    onlineSocketsByUser.get(userId)!.add(socket.id);

    const dbUser = store.db.users.find((user) => user._id === userId);

    if (dbUser && dbUser.availability === 'OFFLINE') {
      dbUser.availability = 'ONLINE';
      broadcastAvailability(userId, 'ONLINE', dbUser.branchId);
    }

    socket.on('presence:set', (status: AvailabilityStatus) => {
      if (!['ONLINE', 'ON_CALL', 'AWAY', 'OFFLINE'].includes(status)) {
        return;
      }

      const user = store.db.users.find((item) => item._id === userId);

      if (!user) return;

      user.availability = status;

      void store.syncDocument(
        'user',
        'upsert',
        user as unknown as { _id: string } & Record<string, unknown>
      );

      broadcastAvailability(userId, status, user.branchId);
    });

    socket.on('disconnect', () => {
      const sockets = onlineSocketsByUser.get(userId);

      if (!sockets) return;

      sockets.delete(socket.id);

      if (sockets.size === 0) {
        onlineSocketsByUser.delete(userId);

        const user = store.db.users.find((item) => item._id === userId);

        if (user) {
          user.availability = 'OFFLINE';
          broadcastAvailability(userId, 'OFFLINE', user.branchId);
        }
      }
    });
  });

  console.log('[MY CONNECT] Socket.IO initialized.');

  return ioInstance;
}

export function broadcastAvailability(
  userId: string,
  availability: AvailabilityStatus,
  branchId: string | null
): void {
  if (!ioInstance) return;

  const payload = { userId, availability, branchId };

  ioInstance.to('org:super_admin').emit('presence:updated', payload);

  if (branchId) {
    ioInstance.to(`branch:${branchId}`).emit('presence:updated', payload);
  }

  ioInstance.to(`user:${userId}`).emit('presence:updated', payload);
}

export function emitNotificationToUser(
  notification: NotificationRecord
): void {
  if (!ioInstance) return;

  ioInstance
    .to(`user:${notification.recipientId}`)
    .emit('notification:new', notification);
}

export function emitDashboardRefresh(
  branchId: string | null,
  reason: string
): void {
  if (!ioInstance) return;

  const payload = {
    branchId,
    reason,
    timestamp: new Date().toISOString(),
  };

  ioInstance.to('org:super_admin').emit('dashboard:refresh', payload);

  if (branchId) {
    ioInstance.to(`branch:${branchId}`).emit('dashboard:refresh', payload);
  }
}

export function emitIncomingCallSimulation(
  targetUserId: string,
  payload: {
    leadId: string;
    customerName: string;
    customerPhone: string;
    companyName: string;
    virtualNumberUsed: string;
    branchId: string;
  }
): void {
  if (!ioInstance) return;

  ioInstance.to(`user:${targetUserId}`).emit('call:incoming', payload);
}