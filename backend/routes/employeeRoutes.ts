import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { store } from '../config/store';
import { requireAuth, requireRoles, sanitizeUserForClient } from '../middleware/auth';
import { emitDashboardRefresh } from '../socket';
import type { UserRecord, UserRole } from '../types';
import { generateEmployeeId, generateUniqueExtension, getVisibleEmployeeIds } from '../utils/businessRules';
import { asTrimmedString, generateObjectId } from '../utils/security';

const router = Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const actor = req.user!;
  const search = asTrimmedString(req.query.search, 100).toLowerCase();
  const branchId = asTrimmedString(req.query.branchId, 40);
  const role = asTrimmedString(req.query.role, 30);
  const departmentId = asTrimmedString(req.query.departmentId, 40);
  const status = asTrimmedString(req.query.status, 20);

  const visibleIds = getVisibleEmployeeIds(actor, store.db.users);
  let users = store.db.users.filter((u) => (visibleIds === null ? true : visibleIds.has(u._id)));

  if (search) {
    users = users.filter(
      (u) =>
        u.name.toLowerCase().includes(search) ||
        u.email.toLowerCase().includes(search) ||
        u.employeeId.toLowerCase().includes(search) ||
        u.extensionNumber.includes(search),
    );
  }
  if (branchId && actor.role === 'SUPER_ADMIN') {
    users = users.filter((u) => u.branchId === branchId);
  }
  if (role) {
    users = users.filter((u) => u.role === role);
  }
  if (departmentId) {
    users = users.filter((u) => u.departmentId === departmentId);
  }
  if (status === 'Active' || status === 'Inactive') {
    users = users.filter((u) => u.status === status);
  }

  const enriched = users.map((u) => {
    const base = sanitizeUserForClient(u);
    const assignedLeads = store.db.leads.filter((l) => l.assignedEmployeeId === u._id);
    const empCalls = store.db.calls.filter((c) => c.employeeId === u._id);
    const conversions = assignedLeads.filter((l) => l.status === 'Converted').length;
    return {
      ...base,
      stats: {
        assignedLeads: assignedLeads.length,
        totalCalls: empCalls.length,
        conversions,
      },
    };
  });

  res.json({ employees: enriched });
});

router.get('/:id', (req, res) => {
  const actor = req.user!;
  const visibleIds = getVisibleEmployeeIds(actor, store.db.users);
  if (visibleIds !== null && !visibleIds.has(req.params.id)) {
    res.status(403).json({ error: 'Access denied to this employee profile.' });
    return;
  }

  const target = store.db.users.find((u) => u._id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }

  const assignedLeads = store.db.leads.filter((l) => l.assignedEmployeeId === target._id);
  const empCalls = store.db.calls.filter((c) => c.employeeId === target._id);
  const empFollowUps = store.db.followUps.filter((f) => f.employeeId === target._id);

  res.json({
    employee: {
      ...sanitizeUserForClient(target),
      stats: {
        assignedLeads: assignedLeads.length,
        totalCalls: empCalls.length,
        answeredCalls: empCalls.filter((c) => c.callStatus === 'Completed' || c.callStatus === 'Answered').length,
        conversions: assignedLeads.filter((l) => l.status === 'Converted').length,
        pendingFollowUps: empFollowUps.filter((f) => f.status === 'Pending' || f.status === 'Rescheduled').length,
      },
    },
  });
});

router.post('/', requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN'), async (req, res) => {
  const actor = req.user!;
  const name = asTrimmedString(req.body?.name, 120);
  const email = asTrimmedString(req.body?.email, 160).toLowerCase();
  const phone = asTrimmedString(req.body?.phone, 40);
  const designation = asTrimmedString(req.body?.designation, 100) || 'Telecalling Executive';
  const requestedRole = (asTrimmedString(req.body?.role, 30) || 'EMPLOYEE') as UserRole;
  const password = typeof req.body?.password === 'string' && req.body.password.length >= 6
    ? req.body.password
    : 'Connect@2026';

  if (!name || !email || !phone) {
    res.status(400).json({ error: 'Name, Email, and Phone Number are required.' });
    return;
  }

  // Enforce role creation permissions strictly
  const allowedCreationRoles: UserRole[] =
    actor.role === 'SUPER_ADMIN'
      ? ['SUPER_ADMIN', 'BRANCH_ADMIN', 'TEAM_LEADER', 'EMPLOYEE']
      : ['TEAM_LEADER', 'EMPLOYEE'];

  if (!allowedCreationRoles.includes(requestedRole)) {
    res.status(403).json({ error: `Your role (${actor.role}) cannot create users with role ${requestedRole}.` });
    return;
  }

  if (store.db.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'An employee with this email already exists.' });
    return;
  }

  // Branch isolation: Branch Admin can ONLY create employees in their own branch
  const branchId =
    actor.role === 'BRANCH_ADMIN'
      ? actor.branchId
      : requestedRole === 'SUPER_ADMIN'
        ? null
        : asTrimmedString(req.body?.branchId, 40) || null;

  if (requestedRole !== 'SUPER_ADMIN' && !branchId) {
    res.status(400).json({ error: 'Branch assignment is required for this role.' });
    return;
  }

  if (branchId && !store.db.branches.some((b) => b._id === branchId)) {
    res.status(400).json({ error: 'Selected branch does not exist.' });
    return;
  }

  const departmentId = asTrimmedString(req.body?.departmentId, 40) || null;
  let teamLeaderId = asTrimmedString(req.body?.teamLeaderId, 40) || null;
  if (teamLeaderId) {
    const tl = store.db.users.find((u) => u._id === teamLeaderId && u.role === 'TEAM_LEADER');
    if (!tl || (branchId && tl.branchId !== branchId)) {
      res.status(400).json({ error: 'Selected Team Leader must belong to the same branch.' });
      return;
    }
  } else {
    teamLeaderId = null;
  }

  const extensionNumber = generateUniqueExtension(store.db.users.map((u) => u.extensionNumber));
  const employeeId = generateEmployeeId(store.db.users.map((u) => u.employeeId));
  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date().toISOString();

  const newUser: UserRecord = {
    _id: generateObjectId(),
    name,
    employeeId,
    email,
    passwordHash,
    phone,
    role: requestedRole,
    branchId,
    departmentId,
    teamLeaderId,
    designation,
    extensionNumber,
    joiningDate: asTrimmedString(req.body?.joiningDate, 20) || now.slice(0, 10),
    status: 'Active',
    availability: 'OFFLINE',
    createdAt: now,
    updatedAt: now,
  };

  store.db.users.push(newUser);
  await store.syncDocument('user', 'upsert', newUser as unknown as { _id: string } & Record<string, unknown>);

  // If creating a Branch Admin for a branch without an assigned admin, link it
  if (requestedRole === 'BRANCH_ADMIN' && branchId) {
    const branch = store.db.branches.find((b) => b._id === branchId);
    if (branch && !branch.branchAdminId) {
      branch.branchAdminId = newUser._id;
      await store.syncDocument('branch', 'upsert', branch as unknown as { _id: string } & Record<string, unknown>);
    }
  }

  await store.logActivity({
    actorId: actor._id,
    actorName: actor.name,
    actorRole: actor.role,
    branchId: newUser.branchId,
    action: 'EMPLOYEE_CREATED',
    entityType: 'USER',
    entityId: newUser._id,
    summary: `Added ${newUser.name} (${newUser.role}, Ext. ${newUser.extensionNumber})`,
  });

  emitDashboardRefresh(newUser.branchId, 'employee:created');
  res.status(201).json({ employee: sanitizeUserForClient(newUser) });
});

router.put('/:id', requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN'), async (req, res) => {
  const actor = req.user!;
  const target = store.db.users.find((u) => u._id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }

  if (actor.role === 'BRANCH_ADMIN') {
    if (target.branchId !== actor.branchId || target.role === 'SUPER_ADMIN' || target.role === 'BRANCH_ADMIN') {
      res.status(403).json({ error: 'Branch Admins can only edit Team Leaders and Employees in their own branch.' });
      return;
    }
  }

  const name = asTrimmedString(req.body?.name, 120);
  const phone = asTrimmedString(req.body?.phone, 40);
  const designation = asTrimmedString(req.body?.designation, 100);
  if (name) target.name = name;
  if (phone) target.phone = phone;
  if (designation) target.designation = designation;

  if (req.body?.departmentId !== undefined) {
    target.departmentId = asTrimmedString(req.body.departmentId, 40) || null;
  }
  if (req.body?.teamLeaderId !== undefined) {
    target.teamLeaderId = asTrimmedString(req.body.teamLeaderId, 40) || null;
  }
  if (actor.role === 'SUPER_ADMIN' && req.body?.branchId !== undefined) {
    target.branchId = asTrimmedString(req.body.branchId, 40) || null;
  }
  if (req.body?.status === 'Active' || req.body?.status === 'Inactive') {
    target.status = req.body.status;
  }
  if (req.body?.joiningDate) {
    target.joiningDate = asTrimmedString(req.body.joiningDate, 20);
  }
  target.updatedAt = new Date().toISOString();

  await store.syncDocument('user', 'upsert', target as unknown as { _id: string } & Record<string, unknown>);
  await store.logActivity({
    actorId: actor._id,
    actorName: actor.name,
    actorRole: actor.role,
    branchId: target.branchId,
    action: 'EMPLOYEE_UPDATED',
    entityType: 'USER',
    entityId: target._id,
    summary: `Updated employee ${target.name} (${target.employeeId})`,
  });

  emitDashboardRefresh(target.branchId, 'employee:updated');
  res.json({ employee: sanitizeUserForClient(target) });
});

router.patch('/:id/status', requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN'), async (req, res) => {
  const actor = req.user!;
  const target = store.db.users.find((u) => u._id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  if (target._id === actor._id) {
    res.status(400).json({ error: 'You cannot deactivate your own account.' });
    return;
  }
  if (actor.role === 'BRANCH_ADMIN' && (target.branchId !== actor.branchId || target.role === 'SUPER_ADMIN')) {
    res.status(403).json({ error: 'Branch Admins can only manage employees within their own branch.' });
    return;
  }

  target.status = target.status === 'Active' ? 'Inactive' : 'Active';
  target.updatedAt = new Date().toISOString();
  await store.syncDocument('user', 'upsert', target as unknown as { _id: string } & Record<string, unknown>);
  res.json({ employee: sanitizeUserForClient(target) });
});

router.delete('/:id', requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN'), async (req, res) => {
  const actor = req.user!;
  const idx = store.db.users.findIndex((u) => u._id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  const target = store.db.users[idx];
  if (target._id === actor._id) {
    res.status(400).json({ error: 'Cannot delete currently signed-in account.' });
    return;
  }
  if (actor.role === 'BRANCH_ADMIN' && (target.branchId !== actor.branchId || target.role !== 'EMPLOYEE' && target.role !== 'TEAM_LEADER')) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  store.db.users.splice(idx, 1);
  // Unassign leads belonging to deleted employee so leads are never orphaned
  for (const lead of store.db.leads) {
    if (lead.assignedEmployeeId === target._id) {
      lead.assignedEmployeeId = null;
      lead.status = lead.status === 'Assigned' ? 'New' : lead.status;
    }
  }
  await store.syncDocument('user', 'delete', target as unknown as { _id: string } & Record<string, unknown>);
  await store.logActivity({
    actorId: actor._id,
    actorName: actor.name,
    actorRole: actor.role,
    branchId: target.branchId,
    action: 'EMPLOYEE_DELETED',
    entityType: 'USER',
    entityId: target._id,
    summary: `Removed employee ${target.name} (${target.employeeId})`,
  });

  emitDashboardRefresh(target.branchId, 'employee:deleted');
  res.json({ message: 'Employee removed successfully.' });
});

export default router;
