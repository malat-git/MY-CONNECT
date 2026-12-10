import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { DEMO_ACCOUNTS } from '../config/seedData';
import { store } from '../config/store';
import { requireAuth, sanitizeUserForClient } from '../middleware/auth';
import { broadcastAvailability } from '../socket';
import type { AvailabilityStatus } from '../types';
import { asTrimmedString, signAuthToken } from '../utils/security';

const router = Router();

// Development-only demo login helper (never exposes credentials in production mode)
router.get('/demo-accounts', (_req, res) => {
  if (process.env.NODE_ENV === 'production' && process.env.ENABLE_DEMO_LOGIN !== 'true') {
    res.json({ enabled: false, accounts: [] });
    return;
  }
  res.json({
    enabled: true,
    accounts: DEMO_ACCOUNTS.map((acc) => ({
      role: acc.role,
      label: acc.label,
      name: acc.name,
      email: acc.email,
      password: acc.password,
      branchName: acc.branchName,
      extension: acc.extension,
    })),
  });
});

router.post('/login', async (req, res) => {
  const email = asTrimmedString(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const user = store.db.users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (user.status !== 'Active') {
    res.status(403).json({ error: 'This account is inactive. Please contact your administrator.' });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  user.availability = 'ONLINE';
  user.updatedAt = new Date().toISOString();
  await store.syncDocument('user', 'upsert', user as unknown as { _id: string } & Record<string, unknown>);
  broadcastAvailability(user._id, 'ONLINE', user.branchId);

  const token = signAuthToken({
    userId: user._id,
    role: user.role,
    branchId: user.branchId,
    email: user.email,
    name: user.name,
  });

  res.json({
    token,
    user: sanitizeUserForClient(user),
  });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: sanitizeUserForClient(req.user!) });
});

router.post('/logout', requireAuth, async (req, res) => {
  const user = req.user!;
  user.availability = 'OFFLINE';
  user.updatedAt = new Date().toISOString();
  await store.syncDocument('user', 'upsert', user as unknown as { _id: string } & Record<string, unknown>);
  broadcastAvailability(user._id, 'OFFLINE', user.branchId);
  res.json({ message: 'Signed out successfully.' });
});

router.patch('/availability', requireAuth, async (req, res) => {
  const status = asTrimmedString(req.body?.availability, 20) as AvailabilityStatus;
  if (!['ONLINE', 'ON_CALL', 'AWAY', 'OFFLINE'].includes(status)) {
    res.status(400).json({ error: 'Invalid availability status.' });
    return;
  }
  const user = req.user!;
  user.availability = status;
  user.updatedAt = new Date().toISOString();
  await store.syncDocument('user', 'upsert', user as unknown as { _id: string } & Record<string, unknown>);
  broadcastAvailability(user._id, status, user.branchId);
  res.json({ user: sanitizeUserForClient(user) });
});

export default router;
