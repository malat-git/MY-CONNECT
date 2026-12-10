import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Circle } from 'lucide-react';
import { api, extractErrorMessage } from '../../api/client';
import { EmptyState } from '../../components/common/EmptyState';
import { TableSkeleton } from '../../components/common/TableSkeleton';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import type { NotificationItem } from '../../types';

export function NotificationsPage() {
  const { refreshTrigger, refreshNotificationsCount } = useSocket();
  const { showToast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get<{ notifications: NotificationItem[] }>('/notifications');
      setItems(data.notifications);
      await refreshNotificationsCount();
    } catch (err) {
      showToast('error', 'Failed to load notifications', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [refreshNotificationsCount, showToast]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications, refreshTrigger]);

  const handleMarkRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
      await refreshNotificationsCount();
    } catch (err) {
      showToast('error', 'Unable to update notification', extractErrorMessage(err));
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      await refreshNotificationsCount();
      showToast('success', 'All caught up', 'All notifications marked as read.');
    } catch (err) {
      showToast('error', 'Operation failed', extractErrorMessage(err));
    }
  };

  const visible = filter === 'UNREAD' ? items.filter((i) => !i.isRead) : items;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Notifications</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time alerts for lead assignments, call dispositions, incoming calls, and scheduled follow-ups.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded">
            <button
              type="button"
              onClick={() => setFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                filter === 'ALL' ? 'bg-white text-slate-900 ' : 'text-slate-600'
              }`}
            >
              All ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('UNREAD')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                filter === 'UNREAD' ? 'bg-white text-slate-900 ' : 'text-slate-600'
              }`}
            >
              Unread ({items.filter((i) => !i.isRead).length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark All Read
          </button>
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={5} columns={3} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filter === 'UNREAD' ? 'No unread notifications' : 'No notifications yet'}
          description="Real-time alerts will appear here when leads are assigned, calls are logged, or follow-ups are scheduled."
        />
      ) : (
        <div className="rounded-md border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
          {visible.map((notif) => (
            <div
              key={notif._id}
              className={`px-5 py-4 flex items-start justify-between gap-4 ${
                notif.isRead ? 'bg-white' : 'bg-blue-50/35'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {!notif.isRead && <Circle className="h-2.5 w-2.5 fill-blue-600 text-blue-600 shrink-0" />}
                  <p className="text-sm font-semibold text-slate-900">{notif.title}</p>
                </div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{notif.message}</p>
                <p className="mt-1.5 text-[11px] font-mono text-slate-400">
                  {new Date(notif.createdAt).toLocaleString()} · {notif.type.replace(/_/g, ' ')}
                </p>
              </div>
              {!notif.isRead && (
                <button
                  type="button"
                  onClick={() => void handleMarkRead(notif._id)}
                  className="rounded border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
