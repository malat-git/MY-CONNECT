import { Router } from 'express';
import { store } from '../config/store';
import { requireAuth, requireRoles } from '../middleware/auth';
import { validateCentralVirtualNumbers } from '../utils/businessRules';
import { asTrimmedString } from '../utils/security';

const router = Router();
router.use(requireAuth);

// Strictly Super Admin ONLY for central telephony configuration (Business Rule #1)
router.get('/telephony', requireRoles('SUPER_ADMIN'), (_req, res) => {
  res.json({
    telephonyConfig: store.db.telephonyConfig,
    databaseMode: store.isMongoConnected() ? 'MongoDB (Mongoose)' : 'Embedded Persistent Store (MongoDB-Compatible)',
  });
});

router.put('/telephony', requireRoles('SUPER_ADMIN'), async (req, res) => {
  const actor = req.user!;
  const config = store.db.telephonyConfig;

  // Business Rule #2: Strictly enforce exactly TWO central virtual numbers
  if (req.body?.virtualNumbers !== undefined) {
    const validation = validateCentralVirtualNumbers(req.body.virtualNumbers);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }
    config.virtualNumbers = [
      {
        label: asTrimmedString(req.body.virtualNumbers[0].label, 80) || 'Central Line 1 (Inbound & IVR)',
        number: asTrimmedString(req.body.virtualNumbers[0].number, 30),
        purpose: 'Primary Inbound & IVR',
        status: req.body.virtualNumbers[0].status === 'Standby' ? 'Standby' : 'Active',
      },
      {
        label: asTrimmedString(req.body.virtualNumbers[1].label, 80) || 'Central Line 2 (Outbound & Failover)',
        number: asTrimmedString(req.body.virtualNumbers[1].number, 30),
        purpose: 'Primary Outbound & Failover',
        status: req.body.virtualNumbers[1].status === 'Standby' ? 'Standby' : 'Active',
      },
    ];
  }

  if (['SIMULATED_MVP', 'EXOTEL_READY', 'PLIVO_READY'].includes(req.body?.provider)) {
    config.provider = req.body.provider;
  }
  if (typeof req.body?.autoRecordEligibleCalls === 'boolean') {
    config.autoRecordEligibleCalls = req.body.autoRecordEligibleCalls;
  }
  if (req.body?.recordingRetentionDays !== undefined) {
    const days = Number(req.body.recordingRetentionDays);
    if (Number.isFinite(days) && days >= 7 && days <= 365) {
      config.recordingRetentionDays = Math.round(days);
    }
  }
  // Rule #3: Branches must NEVER have separate telephony accounts
  config.branchTelephonyRestricted = true;
  config.updatedBy = actor._id;
  config.updatedAt = new Date().toISOString();

  await store.syncDocument(
    'telephonyConfig',
    'upsert',
    config as unknown as { _id: string } & Record<string, unknown>,
  );

  await store.logActivity({
    actorId: actor._id,
    actorName: actor.name,
    actorRole: actor.role,
    branchId: null,
    action: 'TELEPHONY_CONFIG_UPDATED',
    entityType: 'TELEPHONY',
    entityId: config._id,
    summary: `Updated central telephony configuration (Provider: ${config.provider})`,
  });

  res.json({ telephonyConfig: config });
});

router.get('/organization', requireRoles('SUPER_ADMIN'), (_req, res) => {
  const c = store.db.telephonyConfig;
  res.json({
    organization: {
      organizationName: c.organizationName,
      organizationTagline: c.organizationTagline,
      organizationEmail: c.organizationEmail,
      organizationTimezone: c.organizationTimezone,
      updatedAt: c.updatedAt,
    },
    activityLogs: store.db.activityLogs.slice(0, 40),
  });
});

router.put('/organization', requireRoles('SUPER_ADMIN'), async (req, res) => {
  const actor = req.user!;
  const config = store.db.telephonyConfig;

  const organizationName = asTrimmedString(req.body?.organizationName, 120);
  const organizationTagline = asTrimmedString(req.body?.organizationTagline, 200);
  const organizationEmail = asTrimmedString(req.body?.organizationEmail, 160);
  const organizationTimezone = asTrimmedString(req.body?.organizationTimezone, 60);

  if (!organizationName) {
    res.status(400).json({ error: 'Organization Name is required.' });
    return;
  }

  config.organizationName = organizationName;
  if (organizationTagline) config.organizationTagline = organizationTagline;
  if (organizationEmail) config.organizationEmail = organizationEmail;
  if (organizationTimezone) config.organizationTimezone = organizationTimezone;
  config.updatedBy = actor._id;
  config.updatedAt = new Date().toISOString();

  await store.syncDocument(
    'telephonyConfig',
    'upsert',
    config as unknown as { _id: string } & Record<string, unknown>,
  );

  await store.logActivity({
    actorId: actor._id,
    actorName: actor.name,
    actorRole: actor.role,
    branchId: null,
    action: 'ORGANIZATION_SETTINGS_UPDATED',
    entityType: 'ORG',
    entityId: config._id,
    summary: `Updated organization settings for ${config.organizationName}`,
  });

  res.json({
    organization: {
      organizationName: config.organizationName,
      organizationTagline: config.organizationTagline,
      organizationEmail: config.organizationEmail,
      organizationTimezone: config.organizationTimezone,
      updatedAt: config.updatedAt,
    },
  });
});

export default router;
