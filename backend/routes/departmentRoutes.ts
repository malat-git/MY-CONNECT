import { Router } from 'express';
import { store } from '../config/store';
import { requireAuth, requireRoles } from '../middleware/auth';
import type { DepartmentRecord } from '../types';
import { asTrimmedString, generateObjectId } from '../utils/security';

const router = Router();
router.use(requireAuth);

router.get('/', (_req, res) => {
  const departments = store.db.departments.map((dept) => ({
    ...dept,
    employeeCount: store.db.users.filter((u) => u.departmentId === dept._id).length,
  }));
  res.json({ departments });
});

router.post('/', requireRoles('SUPER_ADMIN'), async (req, res) => {
  const name = asTrimmedString(req.body?.name, 100);
  const description = asTrimmedString(req.body?.description, 260);
  const status = req.body?.status === 'Inactive' ? 'Inactive' : 'Active';

  if (!name) {
    res.status(400).json({ error: 'Department name is required.' });
    return;
  }

  const duplicate = store.db.departments.some((d) => d.name.toLowerCase() === name.toLowerCase());
  if (duplicate) {
    res.status(409).json({ error: 'A department with this name already exists.' });
    return;
  }

  const rawCode = asTrimmedString(req.body?.code, 20).toUpperCase();
  const code = rawCode || `DEPT-${name.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'GEN'}${store.db.departments.length + 1}`;
  const now = new Date().toISOString();

  const department: DepartmentRecord = {
    _id: generateObjectId(),
    name,
    code,
    description,
    status,
    createdAt: now,
    updatedAt: now,
  };

  store.db.departments.push(department);
  await store.syncDocument('department', 'upsert', department as unknown as { _id: string } & Record<string, unknown>);
  await store.logActivity({
    actorId: req.user!._id,
    actorName: req.user!.name,
    actorRole: req.user!.role,
    branchId: null,
    action: 'DEPARTMENT_CREATED',
    entityType: 'DEPARTMENT',
    entityId: department._id,
    summary: `Created department ${department.name} (${department.code})`,
  });

  res.status(201).json({ department: { ...department, employeeCount: 0 } });
});

router.put('/:id', requireRoles('SUPER_ADMIN'), async (req, res) => {
  const dept = store.db.departments.find((d) => d._id === req.params.id);
  if (!dept) {
    res.status(404).json({ error: 'Department not found.' });
    return;
  }

  const name = asTrimmedString(req.body?.name, 100);
  if (!name) {
    res.status(400).json({ error: 'Department name is required.' });
    return;
  }

  dept.name = name;
  dept.description = asTrimmedString(req.body?.description, 260);
  if (req.body?.status === 'Active' || req.body?.status === 'Inactive') {
    dept.status = req.body.status;
  }
  dept.updatedAt = new Date().toISOString();

  await store.syncDocument('department', 'upsert', dept as unknown as { _id: string } & Record<string, unknown>);
  res.json({
    department: {
      ...dept,
      employeeCount: store.db.users.filter((u) => u.departmentId === dept._id).length,
    },
  });
});

router.delete('/:id', requireRoles('SUPER_ADMIN'), async (req, res) => {
  const idx = store.db.departments.findIndex((d) => d._id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Department not found.' });
    return;
  }
  const dept = store.db.departments[idx];
  const assignedCount = store.db.users.filter((u) => u.departmentId === dept._id).length;
  if (assignedCount > 0) {
    res.status(409).json({ error: 'Cannot delete a department that has employees assigned.' });
    return;
  }
  store.db.departments.splice(idx, 1);
  await store.syncDocument('department', 'delete', dept as unknown as { _id: string } & Record<string, unknown>);
  res.json({ message: 'Department deleted successfully.' });
});

export default router;
