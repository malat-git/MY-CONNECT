import { Router } from 'express';
import { store } from '../config/store';
import { requireAuth } from '../middleware/auth';
import {
  broadcastAvailability,
  emitDashboardRefresh,
  emitIncomingCallSimulation,
  emitNotificationToUser,
} from '../socket';
import type { CallDisposition, CallRecord, CallStatus, CallType, FollowUpRecord } from '../types';
import {
  canAccessCallRecording,
  filterCallsByScope,
  filterLeadsByScope,
  mapDispositionToLeadStatus,
} from '../utils/businessRules';
import { asTrimmedString, generateObjectId } from '../utils/security';

const router = Router();
router.use(requireAuth);

const VALID_DISPOSITIONS: CallDisposition[] = [
  'Interested',
  'Not Interested',
  'No Answer',
  'Busy',
  'Call Back Later',
  'Converted',
];

function enrichCall(call: CallRecord, viewerRole: Parameters<typeof canAccessCallRecording>[0]) {
  const employee = store.db.users.find((u) => u._id === call.employeeId);
  const branch = store.db.branches.find((b) => b._id === call.branchId);
  const lead = store.db.leads.find((l) => l._id === call.leadId);
  const recordingAllowed = canAccessCallRecording(viewerRole);

  return {
    ...call,
    employeeName: employee?.name || 'Unknown Employee',
    employeeExtension: employee?.extensionNumber || '—',
    branchName: branch?.name || 'Unknown Branch',
    companyName: lead?.companyName || '',
    leadStatus: lead?.status || null,
    canViewRecording: recordingAllowed,
    // Strictly hide recording metadata from unauthorized roles (Rule #7)
    recordingEligible: recordingAllowed ? call.recordingEligible : false,
    recordingProviderStatus: recordingAllowed ? call.recordingProviderStatus : 'RESTRICTED',
  };
}

router.get('/', (req, res) => {
  const actor = req.user!;
  const search = asTrimmedString(req.query.search, 120).toLowerCase();
  const status = asTrimmedString(req.query.status, 30);
  const callType = asTrimmedString(req.query.callType, 20);
  const employeeId = asTrimmedString(req.query.employeeId, 40);
  const branchId = asTrimmedString(req.query.branchId, 40);
  const dateFrom = asTrimmedString(req.query.dateFrom, 20);
  const dateTo = asTrimmedString(req.query.dateTo, 20);

  let calls = filterCallsByScope(actor, store.db.calls, store.db.users);

  if (search) {
    calls = calls.filter((c) => {
      const emp = store.db.users.find((u) => u._id === c.employeeId);
      return (
        c.customerName.toLowerCase().includes(search) ||
        c.customerPhone.toLowerCase().includes(search) ||
        (emp?.name.toLowerCase().includes(search) ?? false) ||
        (c.disposition?.toLowerCase().includes(search) ?? false)
      );
    });
  }
  if (status) {
    calls = calls.filter((c) => c.callStatus === status);
  }
  if (callType === 'Incoming' || callType === 'Outgoing') {
    calls = calls.filter((c) => c.callType === callType);
  }
  if (employeeId) {
    calls = calls.filter((c) => c.employeeId === employeeId);
  }
  if (branchId && actor.role === 'SUPER_ADMIN') {
    calls = calls.filter((c) => c.branchId === branchId);
  }
  if (dateFrom) {
    calls = calls.filter((c) => c.startedAt.slice(0, 10) >= dateFrom);
  }
  if (dateTo) {
    calls = calls.filter((c) => c.startedAt.slice(0, 10) <= dateTo);
  }

  calls.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  res.json({ calls: calls.map((c) => enrichCall(c, actor.role)) });
});

router.get('/:id', (req, res) => {
  const actor = req.user!;
  const visible = filterCallsByScope(actor, store.db.calls, store.db.users);
  const call = visible.find((c) => c._id === req.params.id);
  if (!call) {
    res.status(404).json({ error: 'Call record not found or access denied.' });
    return;
  }
  res.json({ call: enrichCall(call, actor.role) });
});

// Start a realistic simulated call (does NOT claim to be a live PSTN call)
router.post('/start', async (req, res) => {
  const actor = req.user!;
  const leadId = asTrimmedString(req.body?.leadId, 40);
  const callType: CallType = req.body?.callType === 'Incoming' ? 'Incoming' : 'Outgoing';

  if (!leadId) {
    res.status(400).json({ error: 'A valid Lead ID is required to start a call.' });
    return;
  }

  const visibleLeads = filterLeadsByScope(actor, store.db.leads, store.db.users);
  const lead = visibleLeads.find((l) => l._id === leadId);
  if (!lead) {
    res.status(404).json({ error: 'Lead not found or not accessible in your scope.' });
    return;
  }

  const virtualNumbers = store.db.telephonyConfig.virtualNumbers;
  const virtualNumberUsed = callType === 'Incoming' ? virtualNumbers[0].number : virtualNumbers[1].number;
  const now = new Date().toISOString();

  const call: CallRecord = {
    _id: generateObjectId(),
    leadId: lead._id,
    customerName: lead.customerName,
    customerPhone: lead.phoneNumber,
    employeeId: actor._id,
    branchId: lead.branchId,
    virtualNumberUsed,
    callType,
    callStatus: 'Calling',
    durationSeconds: 0,
    disposition: null,
    notes: '',
    recordingEligible: store.db.telephonyConfig.autoRecordEligibleCalls,
    recordingProviderStatus: store.db.telephonyConfig.autoRecordEligibleCalls
      ? 'PENDING_TELEPHONY_INTEGRATION'
      : 'NOT_APPLICABLE',
    startedAt: now,
    endedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  store.db.calls.unshift(call);
  actor.availability = 'ON_CALL';
  actor.updatedAt = now;

  await store.syncDocument('call', 'upsert', call as unknown as { _id: string } & Record<string, unknown>);
  await store.syncDocument('user', 'upsert', actor as unknown as { _id: string } & Record<string, unknown>);
  broadcastAvailability(actor._id, 'ON_CALL', actor.branchId);
  emitDashboardRefresh(lead.branchId, 'call:started');

  res.status(201).json({ call: enrichCall(call, actor.role) });
});

// End active simulated call (triggers auto-disposition form on frontend)
router.post('/:id/end', async (req, res) => {
  const actor = req.user!;
  const call = store.db.calls.find((c) => c._id === req.params.id);
  if (!call) {
    res.status(404).json({ error: 'Active call not found.' });
    return;
  }
  if (call.employeeId !== actor._id && actor.role !== 'SUPER_ADMIN') {
    res.status(403).json({ error: 'Only the call owner can end this call.' });
    return;
  }

  const now = new Date();
  const elapsedFromStart = Math.max(
    1,
    Math.round((now.getTime() - new Date(call.startedAt).getTime()) / 1000),
  );
  const clientDuration = Number(req.body?.durationSeconds);
  call.durationSeconds = Number.isFinite(clientDuration) && clientDuration >= 0 ? Math.round(clientDuration) : elapsedFromStart;
  call.endedAt = now.toISOString();
  call.callStatus = 'Completed';
  call.updatedAt = now.toISOString();

  actor.availability = 'ONLINE';
  actor.updatedAt = now.toISOString();

  await store.syncDocument('call', 'upsert', call as unknown as { _id: string } & Record<string, unknown>);
  await store.syncDocument('user', 'upsert', actor as unknown as { _id: string } & Record<string, unknown>);
  broadcastAvailability(actor._id, 'ONLINE', actor.branchId);

  res.json({ call: enrichCall(call, actor.role) });
});

// Submit Call Disposition: saves call info, updates lead status, appends interaction note, optional follow-up, notifies supervisors
router.post('/:id/disposition', async (req, res) => {
  const actor = req.user!;
  const call = store.db.calls.find((c) => c._id === req.params.id);
  if (!call) {
    res.status(404).json({ error: 'Call record not found.' });
    return;
  }
  if (call.employeeId !== actor._id && actor.role === 'EMPLOYEE') {
    res.status(403).json({ error: 'You can only submit disposition for your own calls.' });
    return;
  }

  const disposition = asTrimmedString(req.body?.disposition, 40) as CallDisposition;
  if (!VALID_DISPOSITIONS.includes(disposition)) {
    res.status(400).json({ error: 'Please select a valid call disposition.' });
    return;
  }

  const notes = asTrimmedString(req.body?.notes, 1000);
  const followUpDate = asTrimmedString(req.body?.followUpDate, 60);
  const followUpNotes = asTrimmedString(req.body?.followUpNotes, 500);
  const nowIso = new Date().toISOString();

  let callStatus: CallStatus = 'Completed';
  if (disposition === 'No Answer') callStatus = 'Missed';
  if (disposition === 'Busy') callStatus = 'Failed';

  call.disposition = disposition;
  call.callStatus = callStatus;
  call.notes = notes;
  call.recordingEligible =
    store.db.telephonyConfig.autoRecordEligibleCalls && callStatus === 'Completed';
  call.recordingProviderStatus = call.recordingEligible ? 'PENDING_TELEPHONY_INTEGRATION' : 'NOT_APPLICABLE';
  if (!call.endedAt) call.endedAt = nowIso;
  call.updatedAt = nowIso;

  await store.syncDocument('call', 'upsert', call as unknown as { _id: string } & Record<string, unknown>);

  // Update Lead status & append CRM customer interaction note
  const lead = store.db.leads.find((l) => l._id === call.leadId);
  let createdFollowUp: FollowUpRecord | null = null;

  if (lead) {
    const newLeadStatus = mapDispositionToLeadStatus(disposition, Boolean(followUpDate));
    lead.status = newLeadStatus;
    if (followUpDate) {
      lead.nextFollowUpDate = new Date(followUpDate).toISOString();
    }
    const noteSummary = notes
      ? `[${call.callType} Call · ${disposition} · ${call.durationSeconds}s] ${notes}`
      : `[${call.callType} Call · ${disposition} · ${call.durationSeconds}s] Call disposition recorded.`;

    lead.notes.unshift({
      _id: generateObjectId(),
      authorId: actor._id,
      authorName: actor.name,
      content: noteSummary,
      createdAt: nowIso,
    });
    lead.updatedAt = nowIso;
    await store.syncDocument('lead', 'upsert', lead as unknown as { _id: string } & Record<string, unknown>);

    if (followUpDate) {
      createdFollowUp = {
        _id: generateObjectId(),
        leadId: lead._id,
        customerName: lead.customerName,
        employeeId: actor._id,
        branchId: lead.branchId,
        scheduledAt: new Date(followUpDate).toISOString(),
        notes: followUpNotes || notes || `Follow-up scheduled after ${disposition} call.`,
        status: 'Pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.db.followUps.unshift(createdFollowUp);
      await store.syncDocument(
        'followUp',
        'upsert',
        createdFollowUp as unknown as { _id: string } & Record<string, unknown>,
      );
    }
  }

  // Generate notifications for Team Leader / Branch Admin (and self confirmation)
  const recipients = new Set<string>([actor._id]);
  if (actor.teamLeaderId) recipients.add(actor.teamLeaderId);
  const branchAdmin = store.db.users.find((u) => u.role === 'BRANCH_ADMIN' && u.branchId === call.branchId);
  if (branchAdmin) recipients.add(branchAdmin._id);

  for (const recipientId of recipients) {
    const notif = await store.createNotification({
      recipientId,
      branchId: call.branchId,
      type: 'CALL_LOGGED',
      title: `Call Disposition: ${disposition}`,
      message: `${actor.name} logged a ${call.callType.toLowerCase()} call with ${call.customerName} (${call.durationSeconds}s).`,
      relatedId: call._id,
    });
    emitNotificationToUser(notif);
  }

  await store.logActivity({
    actorId: actor._id,
    actorName: actor.name,
    actorRole: actor.role,
    branchId: call.branchId,
    action: 'CALL_DISPOSITION_SUBMITTED',
    entityType: 'CALL',
    entityId: call._id,
    summary: `Completed ${call.callType.toLowerCase()} call with ${call.customerName} — Disposition: ${disposition}`,
  });

  emitDashboardRefresh(call.branchId, 'call:disposition');
  res.json({
    call: enrichCall(call, actor.role),
    leadStatus: lead?.status || null,
    followUp: createdFollowUp,
  });
});

// Trigger a simulated real-time incoming call event via Socket.IO
router.post('/simulate-incoming', async (req, res) => {
  const actor = req.user!;
  const visibleLeads = filterLeadsByScope(actor, store.db.leads, store.db.users);
  const targetLead =
    visibleLeads.find((l) => l._id === req.body?.leadId) ||
    visibleLeads.find((l) => l.status !== 'Converted' && l.status !== 'Lost') ||
    visibleLeads[0];

  if (!targetLead) {
    res.status(400).json({ error: 'No accessible leads available for simulated incoming call.' });
    return;
  }

  const requestedTargetId = asTrimmedString(req.body?.targetUserId, 40);
  let targetUserId = actor._id;
  if (requestedTargetId && requestedTargetId !== actor._id) {
    const candidate = store.db.users.find((u) => u._id === requestedTargetId);
    const allowed =
      candidate &&
      (actor.role === 'SUPER_ADMIN' ||
        (actor.role === 'BRANCH_ADMIN' && candidate.branchId === actor.branchId) ||
        (actor.role === 'TEAM_LEADER' && candidate.teamLeaderId === actor._id));
    if (allowed) {
      targetUserId = candidate._id;
    }
  }
  const virtualNumberUsed = store.db.telephonyConfig.virtualNumbers[0].number;

  const payload = {
    leadId: targetLead._id,
    customerName: targetLead.customerName,
    customerPhone: targetLead.phoneNumber,
    companyName: targetLead.companyName,
    virtualNumberUsed,
    branchId: targetLead.branchId,
  };

  emitIncomingCallSimulation(targetUserId, payload);

  const notif = await store.createNotification({
    recipientId: targetUserId,
    branchId: targetLead.branchId,
    type: 'INCOMING_CALL',
    title: `Simulated Incoming Call: ${targetLead.customerName}`,
    message: `Routed via Central Line 1 (${virtualNumberUsed}) from ${targetLead.phoneNumber}.`,
    relatedId: targetLead._id,
  });
  emitNotificationToUser(notif);

  res.json({ simulated: true, incomingCall: payload });
});

export default router;
