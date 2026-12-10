import assert from 'node:assert/strict';
import test from 'node:test';
import type { CallRecord, FollowUpRecord, LeadRecord, UserRecord } from '../types';
import {
  canAccessCallRecording,
  computeLiveMetrics,
  filterCallsByScope,
  filterLeadsByScope,
  generateBranchCode,
  generateEmployeeId,
  generateUniqueExtension,
  mapDispositionToLeadStatus,
  normalizeImportedLeadRow,
  validateCentralVirtualNumbers,
} from './businessRules';
import { escapeCsvCell, sanitizeNoSqlPayload } from './security';

test('generateBranchCode creates unique formatted codes', () => {
  const first = generateBranchCode('Hyderabad', []);
  assert.equal(first, 'MC-HYD-001');
  const second = generateBranchCode('Hyderabad', ['MC-HYD-001']);
  assert.equal(second, 'MC-HYD-002');
});

test('generateUniqueExtension assigns lowest unused 4-digit extension', () => {
  assert.equal(generateUniqueExtension(['1001', '1002', '1004']), '1003');
  assert.equal(generateEmployeeId(['EMP-1001', 'EMP-1002']), 'EMP-1003');
});

test('validateCentralVirtualNumbers strictly enforces exactly 2 distinct numbers', () => {
  assert.equal(
    validateCentralVirtualNumbers([
      { label: 'Line 1', number: '+91 8000 110 200', purpose: 'Primary Inbound & IVR', status: 'Active' },
    ]).valid,
    false,
  );
  assert.equal(
    validateCentralVirtualNumbers([
      { label: 'Line 1', number: '+91 8000 110 200', purpose: 'Primary Inbound & IVR', status: 'Active' },
      { label: 'Line 2', number: '+91 8000 110 200', purpose: 'Primary Outbound & Failover', status: 'Active' },
    ]).valid,
    false,
  );
  assert.equal(
    validateCentralVirtualNumbers([
      { label: 'Line 1', number: '+91 8000 110 200', purpose: 'Primary Inbound & IVR', status: 'Active' },
      { label: 'Line 2', number: '+91 8000 110 201', purpose: 'Primary Outbound & Failover', status: 'Active' },
      { label: 'Line 3', number: '+91 8000 110 202', purpose: 'Primary Outbound & Failover', status: 'Standby' },
    ]).valid,
    false,
  );
  assert.equal(
    validateCentralVirtualNumbers([
      { label: 'Line 1', number: '+91 8000 110 200', purpose: 'Primary Inbound & IVR', status: 'Active' },
      { label: 'Line 2', number: '+91 8000 110 201', purpose: 'Primary Outbound & Failover', status: 'Active' },
    ]).valid,
    true,
  );
});

test('canAccessCallRecording restricts employees and team leaders', () => {
  assert.equal(canAccessCallRecording('SUPER_ADMIN'), true);
  assert.equal(canAccessCallRecording('BRANCH_ADMIN'), true);
  assert.equal(canAccessCallRecording('TEAM_LEADER'), false);
  assert.equal(canAccessCallRecording('EMPLOYEE'), false);
});

test('mapDispositionToLeadStatus maps all dispositions deterministically', () => {
  assert.equal(mapDispositionToLeadStatus('Converted', false), 'Converted');
  assert.equal(mapDispositionToLeadStatus('Interested', false), 'Interested');
  assert.equal(mapDispositionToLeadStatus('Interested', true), 'Follow-up Required');
  assert.equal(mapDispositionToLeadStatus('Call Back Later', false), 'Follow-up Required');
  assert.equal(mapDispositionToLeadStatus('Not Interested', false), 'Not Interested');
  assert.equal(mapDispositionToLeadStatus('No Answer', false), 'Contacted');
});

test('branch and role isolation strictly scopes leads and calls', () => {
  const users: Pick<UserRecord, '_id' | 'role' | 'branchId' | 'teamLeaderId'>[] = [
    { _id: 'sa', role: 'SUPER_ADMIN', branchId: null, teamLeaderId: null },
    { _id: 'ba1', role: 'BRANCH_ADMIN', branchId: 'b1', teamLeaderId: null },
    { _id: 'tl1', role: 'TEAM_LEADER', branchId: 'b1', teamLeaderId: null },
    { _id: 'emp1', role: 'EMPLOYEE', branchId: 'b1', teamLeaderId: 'tl1' },
    { _id: 'emp2', role: 'EMPLOYEE', branchId: 'b1', teamLeaderId: null },
    { _id: 'emp3', role: 'EMPLOYEE', branchId: 'b2', teamLeaderId: null },
  ];

  const baseLead = {
    customerName: 'Test',
    phoneNumber: '+91 99999 00000',
    email: '',
    companyName: 'Acme',
    location: 'Mumbai',
    leadSource: 'Direct',
    status: 'Assigned' as const,
    priority: 'Medium' as const,
    nextFollowUpDate: null,
    notes: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const leads: LeadRecord[] = [
    { ...baseLead, _id: 'l1', branchId: 'b1', assignedEmployeeId: 'emp1' },
    { ...baseLead, _id: 'l2', branchId: 'b1', assignedEmployeeId: 'emp2' },
    { ...baseLead, _id: 'l3', branchId: 'b2', assignedEmployeeId: 'emp3' },
  ];

  assert.equal(filterLeadsByScope(users[0], leads, users).length, 3);
  assert.deepEqual(
    filterLeadsByScope(users[1], leads, users).map((l) => l._id),
    ['l1', 'l2'],
  );
  assert.deepEqual(
    filterLeadsByScope(users[2], leads, users).map((l) => l._id),
    ['l1'],
  );
  assert.deepEqual(
    filterLeadsByScope(users[3], leads, users).map((l) => l._id),
    ['l1'],
  );

  const calls: CallRecord[] = [
    {
      _id: 'c1',
      leadId: 'l1',
      customerName: 'A',
      customerPhone: '1',
      employeeId: 'emp1',
      branchId: 'b1',
      virtualNumberUsed: '+91 8000 110 201',
      callType: 'Outgoing',
      callStatus: 'Completed',
      durationSeconds: 120,
      disposition: 'Interested',
      notes: '',
      recordingEligible: true,
      recordingProviderStatus: 'PENDING_TELEPHONY_INTEGRATION',
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      _id: 'c2',
      leadId: 'l3',
      customerName: 'B',
      customerPhone: '2',
      employeeId: 'emp3',
      branchId: 'b2',
      virtualNumberUsed: '+91 8000 110 201',
      callType: 'Outgoing',
      callStatus: 'Completed',
      durationSeconds: 60,
      disposition: 'Converted',
      notes: '',
      recordingEligible: true,
      recordingProviderStatus: 'PENDING_TELEPHONY_INTEGRATION',
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];

  assert.equal(filterCallsByScope(users[1], calls, users).length, 1);
  assert.equal(filterCallsByScope(users[3], calls, users).length, 1);
});

test('computeLiveMetrics accurately computes conversion rate and call averages', () => {
  const now = new Date('2026-12-10T10:00:00.000Z');
  const leads: LeadRecord[] = [
    {
      _id: 'l1',
      customerName: 'A',
      phoneNumber: '111',
      email: '',
      companyName: 'X',
      location: 'M',
      leadSource: 'Web',
      assignedEmployeeId: 'e1',
      branchId: 'b1',
      status: 'Converted',
      priority: 'High',
      nextFollowUpDate: null,
      notes: [],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
    {
      _id: 'l2',
      customerName: 'B',
      phoneNumber: '222',
      email: '',
      companyName: 'Y',
      location: 'M',
      leadSource: 'Web',
      assignedEmployeeId: 'e1',
      branchId: 'b1',
      status: 'Interested',
      priority: 'Medium',
      nextFollowUpDate: null,
      notes: [],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
  ];

  const calls: CallRecord[] = [
    {
      _id: 'c1',
      leadId: 'l1',
      customerName: 'A',
      customerPhone: '111',
      employeeId: 'e1',
      branchId: 'b1',
      virtualNumberUsed: '+91 8000 110 201',
      callType: 'Outgoing',
      callStatus: 'Completed',
      durationSeconds: 180,
      disposition: 'Converted',
      notes: '',
      recordingEligible: true,
      recordingProviderStatus: 'PENDING_TELEPHONY_INTEGRATION',
      startedAt: now.toISOString(),
      endedAt: now.toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
    {
      _id: 'c2',
      leadId: 'l2',
      customerName: 'B',
      customerPhone: '222',
      employeeId: 'e1',
      branchId: 'b1',
      virtualNumberUsed: '+91 8000 110 201',
      callType: 'Outgoing',
      callStatus: 'Missed',
      durationSeconds: 0,
      disposition: 'No Answer',
      notes: '',
      recordingEligible: false,
      recordingProviderStatus: 'NOT_APPLICABLE',
      startedAt: now.toISOString(),
      endedAt: now.toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
  ];

  const followUps: FollowUpRecord[] = [
    {
      _id: 'f1',
      leadId: 'l2',
      customerName: 'B',
      employeeId: 'e1',
      branchId: 'b1',
      scheduledAt: '2026-12-09T10:00:00.000Z',
      notes: 'Overdue check',
      status: 'Pending',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
  ];

  const metrics = computeLiveMetrics(leads, calls, followUps, now);
  assert.equal(metrics.totalLeads, 2);
  assert.equal(metrics.convertedLeads, 1);
  assert.equal(metrics.conversionRate, 50);
  assert.equal(metrics.totalCalls, 2);
  assert.equal(metrics.answeredCalls, 1);
  assert.equal(metrics.missedCalls, 1);
  assert.equal(metrics.averageCallDurationSeconds, 180);
  assert.equal(metrics.overdueFollowUps, 1);
});

test('normalizeImportedLeadRow and security sanitizers guard untrusted input', () => {
  const valid = normalizeImportedLeadRow({
    'Customer Name': 'Aarav Mehta',
    'Phone Number': '+91 98200 12345',
    Company: 'Mehta Tech',
    Priority: 'Urgent',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.data?.priority, 'Urgent');

  const invalid = normalizeImportedLeadRow({ Email: 'only@email.com' });
  assert.equal(invalid.valid, false);

  const sanitized = sanitizeNoSqlPayload({ email: 'a@b.com', $gt: '', nested: { 'a.b': 1, ok: true } });
  assert.deepEqual(sanitized, { email: 'a@b.com', nested: { ok: true } });

  assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
});
