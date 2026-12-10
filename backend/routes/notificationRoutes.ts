import { Router } from 'express';
import { store } from '../config/store';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const actor = req.user!;
  const items = store.db.notifications
    .filter((n) => n.recipientId === actor._id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const unreadCount = items.filter((n) => !n.isRead).length;
  res.json({ notifications: items, unreadCount });
});

router.patch('/:id/read', async (req, res) => {
  const actor = req.user!;
  const item = store.db.notifications.find((n) => n._id === req.params.id && n.recipientId === actor._id);
  if (!item) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  item.isRead = true;
  await store.syncDocument('notification', 'upsert', item as unknown as { _id: string } & Record<string, unknown>);
  res.json({ notification: item });
});

router.patch('/read-all', async (req, res) => {
  const actor = req.user!;
  for (const item of store.db.notifications) {
    if (item.recipientId === actor._id && !item.isRead) {
      item.isRead = true;
      await store.syncDocument('notification', 'upsert', item as unknown as { _id: string } & Record<string, unknown>);
    }
  }
  res.json({ message: 'All notifications marked as read.' });
});

export default router;
