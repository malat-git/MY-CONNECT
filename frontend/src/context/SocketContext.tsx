import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { api } from '../api/client';
import type { AvailabilityStatus, IncomingCallEvent, NotificationItem } from '../types';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

interface SocketContextValue {
  connected: boolean;
  unreadCount: number;
  refreshTrigger: number;
  incomingCall: IncomingCallEvent | null;
  dismissIncomingCall: () => void;
  presenceMap: Record<string, AvailabilityStatus>;
  refreshNotificationsCount: () => Promise<void>;
}

const SocketContext = createContext<SocketContextValue | null>(null);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { token, user } = useAuth();
  const { showToast } = useToast();
  const [connected, setConnected] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [incomingCall, setIncomingCall] = useState<IncomingCallEvent | null>(null);
  const [presenceMap, setPresenceMap] = useState<Record<string, AvailabilityStatus>>({});

  const refreshNotificationsCount = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await api.get<{ unreadCount: number }>('/notifications');
      setUnreadCount(data.unreadCount);
    } catch {
      // ignore transient error
    }
  }, [token]);

  useEffect(() => {
    if (!token || !user) {
      setConnected(false);
      setUnreadCount(0);
      setIncomingCall(null);
      return;
    }

    void refreshNotificationsCount();

    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const socket: Socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    socket.on('connect', () => {
      setConnected(true);
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('notification:new', (notif: NotificationItem) => {
      setUnreadCount((c) => c + 1);
      showToast('info', notif.title, notif.message);
      setRefreshTrigger((n) => n + 1);
    });

    socket.on('call:incoming', (payload: IncomingCallEvent) => {
      setIncomingCall(payload);
    });

    socket.on('presence:updated', (payload: { userId: string; availability: AvailabilityStatus }) => {
      setPresenceMap((prev) => ({ ...prev, [payload.userId]: payload.availability }));
    });

    socket.on('dashboard:refresh', () => {
      setRefreshTrigger((n) => n + 1);
    });

    return () => {
      socket.disconnect();
    };
  }, [token, user, refreshNotificationsCount, showToast]);

  const dismissIncomingCall = useCallback(() => {
    setIncomingCall(null);
  }, []);

  return (
    <SocketContext.Provider
      value={{
        connected,
        unreadCount,
        refreshTrigger,
        incomingCall,
        dismissIncomingCall,
        presenceMap,
        refreshNotificationsCount,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within SocketProvider');
  return ctx;
}
