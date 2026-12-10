import { Router } from 'express';
import { store } from '../config/store';
import { requireAuth, requireRoles } from '../middleware/auth';
import { emitDashboardRefresh } from '../socket';
import type { BranchRecord } from '../types';
import { computeBranchPerformance, generateBranchCode } from '../utils/businessRules';
import { asTrimmedString, generateObjectId } from '../utils/security';

const router = Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const user = req.user!;
  const search = asTrimmedString(req.query.search, 100).toLowerCase();
  const location = asTrimmedString(req.query.location, 100).toLowerCase();
  const status = asTrimmedString(req.query.status, 30);

  let branches = store.db.branches;
  if (user.role !== 'SUPER_ADMIN') {
    branches = branches.filter((b) => b._id === user.branchId);
  }

  if (search) {
    branches = branches.filter(
      (b) =>
        b.name.toLowerCase().includes(search) ||
        b.code.toLowerCase().includes(search) ||
        b.location.toLowerCase().includes(search),
    );
  }
  if (location) {
    branches = branches.filter((b) => b.location.toLowerCase() === location);
  }
  if (status && (status === 'Active' || status === 'Inactive')) {
    branches = branches.filter((b) => b.status === status);
  }

  const perfList = computeBranchPerformance(branches, store.db.users, store.db.leads, store.db.calls);
  const perfMap = new Map(perfList.map((p) => [p.branchId, p]));

  const enriched = branches.map((b) => {
    const admin = b.branchAdminId ? store.db.users.find((u) => u._id === b.branchAdminId) : null;
    const perf = perfMap.get(b._id);
    return {
      ...b,
      branchAdminName: admin?.name || 'Unassigned',
      branchAdminEmail: admin?.email || null,
      employeeCount: perf?.employeeCount ?? 0,
      totalLeads: perf?.totalLeads ?? 0,
      totalCalls: perf?.totalCalls ?? 0,
      conversions: perf?.conversions ?? 0,
      conversionRate: perf?.conversionRate ?? 0,
    };
  });

  const locations = Array.from(new Set(store.db.branches.map((b) => b.location))).sort();
  res.json({ branches: enriched, locations });
});

router.get('/:id', (req, res) => {
  const user = req.user!;
  const branch = store.db.branches.find((b) => b._id === req.params.id);
  if (!branch) {
    res.status(404).json({ error: 'Branch not found.' });
    return;
  }
  if (user.role !== 'SUPER_ADMIN' && user.branchId !== branch._id) {
    res.status(403).json({ error: 'Access denied to another branch.' });
    return;
  }

  const [perf] = computeBranchPerformance([branch], store.db.users, store.db.leads, store.db.calls);
  const employees = store.db.users
    .filter((u) => u.branchId === branch._id)
    .map((u) => ({
      _id: u._id,
      name: u.name,
      employeeId: u.employeeId,
      role: u.role,
      designation: u.designation,
      extensionNumber: u.extensionNumber,
      status: u.status,
      availability: u.availability,
    }));

  const admin = branch.branchAdminId ? store.db.users.find((u) => u._id === branch.branchAdminId) : null;

  res.json({
    branch: {
      ...branch,
      branchAdminName: admin?.name || 'Unassigned',
      ...perf,
      employees,
    },
  });
});

router.post('/', requireRoles('SUPER_ADMIN'), async (req, res) => {
  const name = asTrimmedString(req.body?.name, 120);
  const location = asTrimmedString(req.body?.location, 100);
  const address = asTrimmedString(req.body?.address, 260);
  const contactNumber = asTrimmedString(req.body?.contactNumber, 40);
  const branchAdminId = asTrimmedString(req.body?.branchAdminId, 40) || null;
  const status = req.body?.status === 'Inactive' ? 'Inactive' : 'Active';

  if (!name || !location || !address || !contactNumber) {
    res.status(400).json({ error: 'Branch Name, Location, Address, and Contact Number are required.' });
    return;
  }

  const code = generateBranchCode(
    location,
    store.db.branches.map((b) => b.code),
  );
  const now = new Date().toISOString();

  const newBranch: BranchRecord = {
    _id: generateObjectId(),
    name,
    code,
    location,
    address,
    contactNumber,
    branchAdminId,
    status,
    createdAt: now,
    updatedAt: now,
  };

  store.db.branches.push(newBranch);
  await store.syncDocument('branch', 'upsert', newBranch as unknown as { _id: string } & Record<string, unknown>);

  await store.logActivity({
    actorId: req.user!._id,
    actorName: req.user!.name,
    actorRole: req.user!.role,
    branchId: newBranch._id,
    action: 'BRANCH_CREATED',
    entityType: 'BRANCH',
    entityId: newBranch._id,
    summary: `Created branch ${newBranch.name} (${newBranch.code}) in ${newBranch.location}`,
  });

  emitDashboardRefresh(null, 'branch:created');
  res.status(201).json({ branch: newBranch });
});

router.put('/:id', requireRoles('SUPER_ADMIN'), async (req, res) => {
  const branch = store.db.branches.find((b) => b._id === req.params.id);
  if (!branch) {
    res.status(404).json({ error: 'Branch not found.' });
    return;
  }

  const name = asTrimmedString(req.body?.name, 120);
  const location = asTrimmedString(req.body?.location, 100);
  const address = asTrimmedString(req.body?.address, 260);
  const contactNumber = asTrimmedString(req.body?.contactNumber, 40);

  if (!name || !location || !address || !contactNumber) {
    res.status(400).json({ error: 'Branch Name, Location, Address, and Contact Number are required.' });
    return;
  }

  branch.name = name;
  branch.location = location;
  branch.address = address;
  branch.contactNumber = contactNumber;
  if (req.body?.branchAdminId !== undefined) {
    branch.branchAdminId = asTrimmedString(req.body.branchAdminId, 40) || null;
  }
  if (req.body?.status === 'Active' || req.body?.status === 'Inactive') {
    branch.status = req.body.status;
  }
  branch.updatedAt = new Date().toISOString();

  await store.syncDocument('branch', 'upsert', branch as unknown as { _id: string } & Record<string, unknown>);
  await store.logActivity({
    actorId: req.user!._id,
    actorName: req.user!.name,
    actorRole: req.user!.role,
    branchId: branch._id,
    action: 'BRANCH_UPDATED',
    entityType: 'BRANCH',
    entityId: branch._id,
    summary: `Updated branch ${branch.name} (${branch.code})`,
  });

  emitDashboardRefresh(branch._id, 'branch:updated');
  res.json({ branch });
});

router.delete('/:id', requireRoles('SUPER_ADMIN'), async (req, res) => {
  const idx = store.db.branches.findIndex((b) => b._id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Branch not found.' });
    return;
  }

  const branch = store.db.branches[idx];
  const hasEmployees = store.db.users.some((u) => u.branchId === branch._id);
  if (hasEmployees) {
    res.status(409).json({
      error: 'Cannot delete branch while active employees are assigned to it. Reassign employees first.',
    });
    return;
  }

  store.db.branches.splice(idx, 1);
  await store.syncDocument('branch', 'delete', branch as unknown as { _id: string } & Record<string, unknown>);
  await store.logActivity({
    actorId: req.user!._id,
    actorName: req.user!.name,
    actorRole: req.user!.role,
    branchId: null,
    action: 'BRANCH_DELETED',
    entityType: 'BRANCH',
    entityId: branch._id,
    summary: `Deleted branch ${branch.name} (${branch.code})`,
  });

  emitDashboardRefresh(null, 'branch:deleted');
  res.json({ message: 'Branch deleted successfully.' });
});

export default router;
