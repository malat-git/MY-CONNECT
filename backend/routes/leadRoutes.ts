import { Router } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { store } from '../config/store';
import { requireAuth, requireRoles } from '../middleware/auth';
import { emitDashboardRefresh, emitNotificationToUser } from '../socket';
import type { LeadPriority, LeadRecord, LeadStatus } from '../types';
import { filterLeadsByScope, getVisibleEmployeeIds, normalizeImportedLeadRow } from '../utils/businessRules';
import { asTrimmedString, escapeCsvCell, generateObjectId } from '../utils/security';

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (_req, file, cb) => {
    const allowedExt = /\.(csv|xlsx|xls)$/i;
    if (allowedExt.test(file.originalname)) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV or Excel (.xlsx, .xls) files are accepted.'));
    }
  },
});

const VALID_STATUSES: LeadStatus[] = [
  'New',
  'Assigned',
  'Contacted',
  'Interested',
  'Not Interested',
  'Follow-up Required',
  'Converted',
  'Lost',
];

const VALID_PRIORITIES: LeadPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

function enrichLead(lead: LeadRecord) {
  const branch = store.db.branches.find((b) => b._id === lead.branchId);
  const assignee = lead.assignedEmployeeId
    ? store.db.users.find((u) => u._id === lead.assignedEmployeeId)
    : null;
  const callCount = store.db.calls.filter((c) => c.leadId === lead._id).length;

  return {
    ...lead,
    branchName: branch?.name || 'Unknown Branch',
    branchCode: branch?.code || '',
    assignedEmployeeName: assignee?.name || 'Unassigned',
    assignedEmployeeExtension: assignee?.extensionNumber || null,
    callCount,
  };
}

router.get('/', (req, res) => {
  const actor = req.user!;
  const search = asTrimmedString(req.query.search, 120).toLowerCase();
  const status = asTrimmedString(req.query.status, 40);
  const priority = asTrimmedString(req.query.priority, 20);
  const branchId = asTrimmedString(req.query.branchId, 40);
  const assignedEmployeeId = asTrimmedString(req.query.assignedEmployeeId, 40);
  const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || '20'), 10) || 20));

  let leads = filterLeadsByScope(actor, store.db.leads, store.db.users);

  if (search) {
    leads = leads.filter(
      (l) =>
        l.customerName.toLowerCase().includes(search) ||
        l.phoneNumber.toLowerCase().includes(search) ||
        l.companyName.toLowerCase().includes(search) ||
        l.email.toLowerCase().includes(search) ||
        l.location.toLowerCase().includes(search),
    );
  }
  if (status) {
    leads = leads.filter((l) => l.status === status);
  }
  if (priority) {
    leads = leads.filter((l) => l.priority === priority);
  }
  if (branchId && actor.role === 'SUPER_ADMIN') {
    leads = leads.filter((l) => l.branchId === branchId);
  }
  if (assignedEmployeeId) {
    if (assignedEmployeeId === 'UNASSIGNED') {
      leads = leads.filter((l) => !l.assignedEmployeeId);
    } else {
      leads = leads.filter((l) => l.assignedEmployeeId === assignedEmployeeId);
    }
  }

  leads.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  const total = leads.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const paginated = leads.slice((page - 1) * limit, page * limit).map(enrichLead);

  res.json({
    leads: paginated,
    pagination: { page, limit, total, totalPages },
  });
});

router.get('/export/csv', (req, res) => {
  const actor = req.user!;
  const leads = filterLeadsByScope(actor, store.db.leads, store.db.users).map(enrichLead);

  const headers = [
    'Customer Name',
    'Phone Number',
    'Email',
    'Company Name',
    'Location',
    'Lead Source',
    'Branch',
    'Assigned Employee',
    'Status',
    'Priority',
    'Next Follow-up',
    'Created Date',
  ];

  const rows = leads.map((l) =>
    [
      l.customerName,
      l.phoneNumber,
      l.email,
      l.companyName,
      l.location,
      l.leadSource,
      l.branchName,
      l.assignedEmployeeName,
      l.status,
      l.priority,
      l.nextFollowUpDate ? l.nextFollowUpDate.slice(0, 10) : '',
      l.createdAt.slice(0, 10),
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  const csv = [headers.join(','), ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="my-connect-leads.csv"');
  res.send(csv);
});

router.get('/:id', (req, res) => {
  const actor = req.user!;
  const visibleLeads = filterLeadsByScope(actor, store.db.leads, store.db.users);
  const lead = visibleLeads.find((l) => l._id === req.params.id);
  if (!lead) {
    res.status(404).json({ error: 'Lead not found or access denied.' });
    return;
  }

  const calls = store.db.calls
    .filter((c) => c.leadId === lead._id)
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
    .map((c) => {
      const emp = store.db.users.find((u) => u._id === c.employeeId);
      return {
        ...c,
        employeeName: emp?.name || 'Unknown',
        // Recording access strictly restricted for Employees
        recordingEligible: actor.role === 'EMPLOYEE' ? false : c.recordingEligible,
        recordingProviderStatus: actor.role === 'EMPLOYEE' ? 'NOT_APPLICABLE' : c.recordingProviderStatus,
      };
    });

  const followUps = store.db.followUps
    .filter((f) => f.leadId === lead._id)
    .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());

  res.json({
    lead: enrichLead(lead),
    calls,
    followUps,
  });
});

router.post('/', requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'TEAM_LEADER'), async (req, res) => {
  const actor = req.user!;
  const customerName = asTrimmedString(req.body?.customerName, 120);
  const phoneNumber = asTrimmedString(req.body?.phoneNumber, 40);
  const email = asTrimmedString(req.body?.email, 160).toLowerCase();
  const companyName = asTrimmedString(req.body?.companyName, 140) || 'Independent';
  const location = asTrimmedString(req.body?.location, 100) || 'Unspecified';
  const leadSource = asTrimmedString(req.body?.leadSource, 80) || 'Direct';
  const priority = VALID_PRIORITIES.includes(req.body?.priority) ? (req.body.priority as LeadPriority) : 'Medium';

  if (!customerName || !phoneNumber) {
    res.status(400).json({ error: 'Customer Name and Phone Number are required.' });
    return;
  }

  const branchId = actor.role === 'SUPER_ADMIN' ? asTrimmedString(req.body?.branchId, 40) : actor.branchId;
  if (!branchId || !store.db.branches.some((b) => b._id === branchId)) {
    res.status(400).json({ error: 'A valid Branch is required for every lead.' });
    return;
  }

  let assignedEmployeeId = asTrimmedString(req.body?.assignedEmployeeId, 40) || null;
  if (assignedEmployeeId) {
    const emp = store.db.users.find((u) => u._id === assignedEmployeeId && u.branchId === branchId);
    if (!emp) {
      res.status(400).json({ error: 'Assigned employee must belong to the same branch.' });
      return;
    }
  } else {
    assignedEmployeeId = null;
  }

  const status: LeadStatus = assignedEmployeeId ? 'Assigned' : 'New';
  const now = new Date().toISOString();

  const newLead: LeadRecord = {
    _id: generateObjectId(),
    customerName,
    phoneNumber,
    email,
    companyName,
    location,
    leadSource,
    assignedEmployeeId,
    branchId,
    status,
    priority,
    nextFollowUpDate: req.body?.nextFollowUpDate ? String(req.body.nextFollowUpDate) : null,
    notes: [],
    createdAt: now,
    updatedAt: now,
  };

  store.db.leads.unshift(newLead);
  await store.syncDocument('lead', 'upsert', newLead as unknown as { _id: string } & Record<string, unknown>);

  if (assignedEmployeeId) {
    const notification = await store.createNotification({
      recipientId: assignedEmployeeId,
      branchId,
      type: 'LEAD_ASSIGNED',
      title: 'New Lead Assigned',
      message: `${customerName} (${companyName}) was assigned to you by ${actor.name}.`,
      relatedId: newLead._id,
    });
    emitNotificationToUser(notification);
  }

  await store.logActivity({
    actorId: actor._id,
    actorName: actor.name,
    actorRole: actor.role,
    branchId,
    action: 'LEAD_CREATED',
    entityType: 'LEAD',
    entityId: newLead._id,
    summary: `Created lead ${customerName} (${companyName})`,
  });

  emitDashboardRefresh(branchId, 'lead:created');
  res.status(201).json({ lead: enrichLead(newLead) });
});

router.put('/:id', async (req, res) => {
  const actor = req.user!;
  const visibleLeads = filterLeadsByScope(actor, store.db.leads, store.db.users);
  const lead = visibleLeads.find((l) => l._id === req.params.id);
  if (!lead) {
    res.status(404).json({ error: 'Lead not found or access denied.' });
    return;
  }

  // Employees can update lead status & nextFollowUpDate; Admins/TLs can edit full lead info
  if (req.body?.status && VALID_STATUSES.includes(req.body.status)) {
    lead.status = req.body.status;
  }
  if (req.body?.nextFollowUpDate !== undefined) {
    lead.nextFollowUpDate = req.body.nextFollowUpDate ? String(req.body.nextFollowUpDate) : null;
  }

  if (actor.role !== 'EMPLOYEE') {
    const customerName = asTrimmedString(req.body?.customerName, 120);
    const phoneNumber = asTrimmedString(req.body?.phoneNumber, 40);
    if (customerName) lead.customerName = customerName;
    if (phoneNumber) lead.phoneNumber = phoneNumber;
    if (req.body?.email !== undefined) lead.email = asTrimmedString(req.body.email, 160).toLowerCase();
    if (req.body?.companyName !== undefined) lead.companyName = asTrimmedString(req.body.companyName, 140);
    if (req.body?.location !== undefined) lead.location = asTrimmedString(req.body.location, 100);
    if (req.body?.leadSource !== undefined) lead.leadSource = asTrimmedString(req.body.leadSource, 80);
    if (req.body?.priority && VALID_PRIORITIES.includes(req.body.priority)) {
      lead.priority = req.body.priority;
    }
  }

  lead.updatedAt = new Date().toISOString();
  await store.syncDocument('lead', 'upsert', lead as unknown as { _id: string } & Record<string, unknown>);
  emitDashboardRefresh(lead.branchId, 'lead:updated');
  res.json({ lead: enrichLead(lead) });
});

router.patch('/:id/assign', requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'TEAM_LEADER'), async (req, res) => {
  const actor = req.user!;
  const visibleLeads = filterLeadsByScope(actor, store.db.leads, store.db.users);
  const lead = visibleLeads.find((l) => l._id === req.params.id);
  if (!lead) {
    res.status(404).json({ error: 'Lead not found or access denied.' });
    return;
  }

  const assignedEmployeeId = asTrimmedString(req.body?.assignedEmployeeId, 40);
  if (!assignedEmployeeId) {
    res.status(400).json({ error: 'Target employee ID is required.' });
    return;
  }

  const targetEmp = store.db.users.find((u) => u._id === assignedEmployeeId && u.branchId === lead.branchId);
  if (!targetEmp) {
    res.status(400).json({ error: 'Target employee must belong to the same branch as the lead.' });
    return;
  }

  if (actor.role === 'TEAM_LEADER') {
    const teamIds = getVisibleEmployeeIds(actor, store.db.users);
    if (!teamIds?.has(targetEmp._id)) {
      res.status(403).json({ error: 'Team Leaders can only distribute leads among their own team members.' });
      return;
    }
  }

  lead.assignedEmployeeId = targetEmp._id;
  if (lead.status === 'New') {
    lead.status = 'Assigned';
  }
  lead.updatedAt = new Date().toISOString();
  await store.syncDocument('lead', 'upsert', lead as unknown as { _id: string } & Record<string, unknown>);

  const notification = await store.createNotification({
    recipientId: targetEmp._id,
    branchId: lead.branchId,
    type: 'LEAD_ASSIGNED',
    title: 'Lead Assigned to You',
    message: `${lead.customerName} (${lead.companyName}) has been assigned to you by ${actor.name}.`,
    relatedId: lead._id,
  });
  emitNotificationToUser(notification);

  await store.logActivity({
    actorId: actor._id,
    actorName: actor.name,
    actorRole: actor.role,
    branchId: lead.branchId,
    action: 'LEAD_ASSIGNED',
    entityType: 'LEAD',
    entityId: lead._id,
    summary: `Assigned lead ${lead.customerName} to ${targetEmp.name} (Ext. ${targetEmp.extensionNumber})`,
  });

  emitDashboardRefresh(lead.branchId, 'lead:assigned');
  res.json({ lead: enrichLead(lead) });
});

router.post('/:id/notes', async (req, res) => {
  const actor = req.user!;
  const visibleLeads = filterLeadsByScope(actor, store.db.leads, store.db.users);
  const lead = visibleLeads.find((l) => l._id === req.params.id);
  if (!lead) {
    res.status(404).json({ error: 'Lead not found or access denied.' });
    return;
  }

  const content = asTrimmedString(req.body?.content, 1000);
  if (!content) {
    res.status(400).json({ error: 'Note content cannot be empty.' });
    return;
  }

  const note = {
    _id: generateObjectId(),
    authorId: actor._id,
    authorName: actor.name,
    content,
    createdAt: new Date().toISOString(),
  };

  lead.notes.unshift(note);
  lead.updatedAt = new Date().toISOString();
  await store.syncDocument('lead', 'upsert', lead as unknown as { _id: string } & Record<string, unknown>);
  res.status(201).json({ note, lead: enrichLead(lead) });
});

router.post(
  '/import',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN'),
  upload.single('file'),
  async (req, res) => {
    const actor = req.user!;
    if (!req.file) {
      res.status(400).json({ error: 'Please upload a CSV or Excel file.' });
      return;
    }

    const branchId = actor.role === 'SUPER_ADMIN' ? asTrimmedString(req.body?.branchId, 40) : actor.branchId;
    if (!branchId || !store.db.branches.some((b) => b._id === branchId)) {
      res.status(400).json({ error: 'Please select a valid target branch for imported leads.' });
      return;
    }

    try {
      const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) {
        res.status(400).json({ error: 'Uploaded file contains no sheets.' });
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheet]);
      if (rawRows.length === 0) {
        res.status(400).json({ error: 'No rows found in uploaded file.' });
        return;
      }

      const imported: LeadRecord[] = [];
      let skipped = 0;
      const now = new Date().toISOString();

      for (const row of rawRows.slice(0, 500)) {
        const result = normalizeImportedLeadRow(row);
        if (!result.valid || !result.data) {
          skipped += 1;
          continue;
        }
        const lead: LeadRecord = {
          _id: generateObjectId(),
          ...result.data,
          assignedEmployeeId: null,
          branchId,
          status: 'New',
          nextFollowUpDate: null,
          notes: [],
          createdAt: now,
          updatedAt: now,
        };
        store.db.leads.unshift(lead);
        await store.syncDocument('lead', 'upsert', lead as unknown as { _id: string } & Record<string, unknown>);
        imported.push(lead);
      }

      await store.logActivity({
        actorId: actor._id,
        actorName: actor.name,
        actorRole: actor.role,
        branchId,
        action: 'LEADS_BULK_IMPORTED',
        entityType: 'LEAD',
        entityId: null,
        summary: `Imported ${imported.length} leads via ${req.file.originalname} (${skipped} skipped)`,
      });

      emitDashboardRefresh(branchId, 'leads:imported');
      res.status(201).json({
        importedCount: imported.length,
        skippedCount: skipped,
        leads: imported.map(enrichLead),
      });
    } catch {
      res.status(400).json({ error: 'Unable to parse uploaded file. Ensure valid CSV or Excel formatting.' });
    }
  },
);

router.delete('/:id', requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN'), async (req, res) => {
  const actor = req.user!;
  const idx = store.db.leads.findIndex((l) => l._id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Lead not found.' });
    return;
  }
  const lead = store.db.leads[idx];
  if (actor.role === 'BRANCH_ADMIN' && lead.branchId !== actor.branchId) {
    res.status(403).json({ error: 'Branch Admins can only delete leads within their own branch.' });
    return;
  }

  store.db.leads.splice(idx, 1);
  await store.syncDocument('lead', 'delete', lead as unknown as { _id: string } & Record<string, unknown>);
  emitDashboardRefresh(lead.branchId, 'lead:deleted');
  res.json({ message: 'Lead deleted successfully.' });
});

export default router;
