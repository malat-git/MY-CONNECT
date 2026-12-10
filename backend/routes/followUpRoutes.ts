import { Router } from 'express';
import { store } from '../config/store';
import { requireAuth } from '../middleware/auth';
import { emitDashboardRefresh, emitNotificationToUser } from '../socket';
import type { FollowUpRecord, FollowUpStatus } from '../types';
import { filterFollowUpsByScope, filterLeadsByScope } from '../utils/businessRules';
import { asTrimmedString, generateObjectId } from '../utils/security';

const router = Router();
router.use(requireAuth);

const VALID_STATUSES: FollowUpStatus[] = ['Pending', 'Completed', 'Overdue', 'Rescheduled'];

function enrichFollowUp(f: FollowUpRecord) {
  const emp = store.db.users.find((u) => u._id === f.employeeId);
  const branch = store.db.branches.find((b) => b._id === f.branchId);
  const lead = store.db.leads.find((l) => l._id === f.leadId);
  const isOverdue = f.status === 'Pending' && new Date(f.scheduledAt).getTime() < Date.now();

  return {
    ...f,
    effectiveStatus: isOverdue ? ('Overdue' as FollowUpStatus) : f.status,
    employeeName: emp?.name || 'Unknown',
    employeeExtension: emp?.extensionNumber || '—',
    branchName: branch?.name || 'Unknown',
    customerPhone: lead?.phoneNumber || '',
    companyName: lead?.companyName || '',
  };
}

router.get('/', (req, res) => {
  const actor = req.user!;
  const status = asTrimmedString(req.query.status, 30);
  const search = asTrimmedString(req.query.search, 120).toLowerCase();

  let list = filterFollowUpsByScope(actor, store.db.followUps, store.db.users).map(enrichFollowUp);

  if (status) {
    list = list.filter((f) => f.effectiveStatus === status || f.status === status);
  }
  if (search) {
    list = list.filter(
      (f) =>
        f.customerName.toLowerCase().includes(search) ||
        f.employeeName.toLowerCase().includes(search) ||
        f.notes.toLowerCase().includes(search),
    );
  }

  list.sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
  res.json({ followUps: list });
});

router.post('/', async (req, res) => {
  const actor = req.user!;
  const leadId = asTrimmedString(req.body?.leadId, 40);
  const scheduledAtRaw = asTrimmedString(req.body?.scheduledAt, 60);
  const notes = asTrimmedString(req.body?.notes, 600);

  if (!leadId || !scheduledAtRaw) {
    res.status(400).json({ error: 'Customer/Lead and follow-up Date & Time are required.' });
    return;
  }

  const parsedDate = new Date(scheduledAtRaw);
  if (Number.isNaN(parsedDate.getTime())) {
    res.status(400).json({ error: 'Invalid scheduled date and time.' });
    return;
  }

  const visibleLeads = filterLeadsByScope(actor, store.db.leads, store.db.users);
  const lead = visibleLeads.find((l) => l._id === leadId);
  if (!lead) {
    res.status(404).json({ error: 'Lead not found or not accessible.' });
    return;
  }

  let employeeId = actor._id;
  if (actor.role !== 'EMPLOYEE' && req.body?.employeeId) {
    const requestedEmpId = asTrimmedString(req.body.employeeId, 40);
    const targetEmp = store.db.users.find((u) => u._id === requestedEmpId && u.branchId === lead.branchId);
    if (targetEmp) {
      employeeId = targetEmp._id;
    }
  } else if (lead.assignedEmployeeId && actor.role !== 'EMPLOYEE') {
    employeeId = lead.assignedEmployeeId;
  }

  const now = new Date().toISOString();
  const followUp: FollowUpRecord = {
    _id: generateObjectId(),
    leadId: lead._id,
    customerName: lead.customerName,
    employeeId,
    branchId: lead.branchId,
    scheduledAt: parsedDate.toISOString(),
    notes,
    status: 'Pending',
    createdAt: now,
    updatedAt: now,
  };

  store.db.followUps.unshift(followUp);
  lead.nextFollowUpDate = followUp.scheduledAt;
  lead.updatedAt = now;

  await store.syncDocument('followUp', 'upsert', followUp as unknown as { _id: string } & Record<string, unknown>);
  await store.syncDocument('lead', 'upsert', lead as unknown as { _id: string } & Record<string, unknown>);

  const notif = await store.createNotification({
    recipientId: employeeId,
    branchId: lead.branchId,
    type: 'FOLLOW_UP_DUE',
    title: `Follow-up Scheduled: ${lead.customerName}`,
    message: `Scheduled for ${parsedDate.toLocaleString()} — ${notes || 'Customer callback'}`,
    relatedId: followUp._id,
  });
  emitNotificationToUser(notif);

  await store.logActivity({
    actorId: actor._id,
    actorName: actor.name,
    actorRole: actor.role,
    branchId: lead.branchId,
    action: 'FOLLOW_UP_CREATED',
    entityType: 'FOLLOW_UP',
    entityId: followUp._id,
    summary: `Scheduled follow-up with ${lead.customerName}`,
  });

  emitDashboardRefresh(lead.branchId, 'followup:created');
  res.status(201).json({ followUp: enrichFollowUp(followUp) });
});

router.patch('/:id', async (req, res) => {
  const actor = req.user!;
  const visible = filterFollowUpsByScope(actor, store.db.followUps, store.db.users);
  const item = visible.find((f) => f._id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Follow-up not found or access denied.' });
    return;
  }

  if (req.body?.status && VALID_STATUSES.includes(req.body.status)) {
    item.status = req.body.status;
  }
  if (req.body?.scheduledAt) {
    const d = new Date(String(req.body.scheduledAt));
    if (!Number.isNaN(d.getTime())) {
      item.scheduledAt = d.toISOString();
      if (!req.body?.status) {
        item.status = 'Rescheduled';
      }
    }
  }
  if (req.body?.notes !== undefined) {
    item.notes = asTrimmedString(req.body.notes, 600);
  }
  item.updatedAt = new Date().toISOString();

  await store.syncDocument('followUp', 'upsert', item as unknown as { _id: string } & Record<string, unknown>);
  emitDashboardRefresh(item.branchId, 'followup:updated');
  res.json({ followUp: enrichFollowUp(item) });
});

router.delete('/:id', async (req, res) => {
  const actor = req.user!;
  const visible = filterFollowUpsByScope(actor, store.db.followUps, store.db.users);
  const target = visible.find((f) => f._id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Follow-up not found or access denied.' });
    return;
  }

  const idx = store.db.followUps.findIndex((f) => f._id === target._id);
  if (idx !== -1) {
    store.db.followUps.splice(idx, 1);
  }
  await store.syncDocument('followUp', 'delete', target as unknown as { _id: string } & Record<string, unknown>);
  emitDashboardRefresh(target.branchId, 'followup:deleted');
  res.json({ message: 'Follow-up deleted successfully.' });
});

export default router;
