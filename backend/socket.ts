import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { store } from './config/store';
import type { AvailabilityStatus, NotificationRecord } from './types';
import { verifyAuthToken } from './utils/security';

let ioInstance: SocketIOServer | null = null;
const onlineSocketsByUser = new Map<string, Set<string>>();

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const allowedOrigin = process.env.CLIENT_URL || "http://localhost:5173";

  ioInstance = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigin,
      methods: ['GET', 'POST'],
      credentials: false,
    },
  });

  ioInstance.use((socket, next) => {
    const token = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : '';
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

    // Room-based isolation matching RBAC boundaries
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

    const dbUser = store.db.users.find((u) => u._id === userId);
    if (dbUser && dbUser.availability === 'OFFLINE') {
      dbUser.availability = 'ONLINE';
      broadcastAvailability(userId, 'ONLINE', dbUser.branchId);
    }

    socket.on('presence:set', (status: AvailabilityStatus) => {
      if (!['ONLINE', 'ON_CALL', 'AWAY', 'OFFLINE'].includes(status)) return;
      const u = store.db.users.find((usr) => usr._id === userId);
      if (!u) return;
      u.availability = status;
      void store.syncDocument('user', 'upsert', u as unknown as { _id: string } & Record<string, unknown>);
      broadcastAvailability(userId, status, u.branchId);
    });

    socket.on('disconnect', () => {
      const sockets = onlineSocketsByUser.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineSocketsByUser.delete(userId);
          const u = store.db.users.find((usr) => usr._id === userId);
          if (u) {
            u.availability = 'OFFLINE';
            broadcastAvailability(userId, 'OFFLINE', u.branchId);
          }
        }
      }
    });
  });

  return ioInstance;
}

export function broadcastAvailability(userId: string, availability: AvailabilityStatus, branchId: string | null): void {
  if (!ioInstance) return;
  const payload = { userId, availability, branchId };
  ioInstance.to('org:super_admin').emit('presence:updated', payload);
  if (branchId) {
    ioInstance.to(`branch:${branchId}`).emit('presence:updated', payload);
  }
  ioInstance.to(`user:${userId}`).emit('presence:updated', payload);
}

export function emitNotificationToUser(notification: NotificationRecord): void {
  if (!ioInstance) return;
  ioInstance.to(`user:${notification.recipientId}`).emit('notification:new', notification);
}

export function emitDashboardRefresh(branchId: string | null, reason: string): void {
  if (!ioInstance) return;
  const payload = { branchId, reason, timestamp: new Date().toISOString() };
  ioInstance.to('org:super_admin').emit('dashboard:refresh', payload);
  if (branchId) {
    ioInstance.to(`branch:${branchId}`).emit('dashboard:refresh', payload);
  }
}

export function emitIncomingCallSimulation(targetUserId: string, payload: {
  leadId: string;
  customerName: string;
  customerPhone: string;
  companyName: string;
  virtualNumberUsed: string;
  branchId: string;
}): void {
  if (!ioInstance) return;
  ioInstance.to(`user:${targetUserId}`).emit('call:incoming', payload);
}
