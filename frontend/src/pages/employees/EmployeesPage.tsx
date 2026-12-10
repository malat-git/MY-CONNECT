import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Pencil, Plus, Power, Search, Trash2, Users } from 'lucide-react';
import { api, extractErrorMessage } from '../../api/client';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { StatusLabel } from '../../components/common/StatusLabel';
import { TableSkeleton } from '../../components/common/TableSkeleton';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { formatRoleLabel, type AuthUser, type Branch, type Department, type UserRole } from '../../types';

interface EmployeesPageProps {
  mode?: 'ALL' | 'TEAM';
}

export function EmployeesPage({ mode = 'ALL' }: EmployeesPageProps) {
  const { user } = useAuth();
  const { presenceMap, refreshTrigger } = useSocket();
  const { showToast } = useToast();

  const [employees, setEmployees] = useState<AuthUser[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  // Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AuthUser | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('EMPLOYEE');
  const [branchId, setBranchId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [teamLeaderId, setTeamLeaderId] = useState('');
  const [designation, setDesignation] = useState('Telecalling Executive');
  const [joiningDate, setJoiningDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  const [profileTarget, setProfileTarget] = useState<AuthUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AuthUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManage = user?.role === 'SUPER_ADMIN' || user?.role === 'BRANCH_ADMIN';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [empRes, brRes, deptRes] = await Promise.all([
        api.get<{ employees: AuthUser[] }>('/employees', {
          params: {
            search: search || undefined,
            branchId: branchFilter || undefined,
            role: roleFilter || undefined,
          },
        }),
        api.get<{ branches: Branch[] }>('/branches'),
        api.get<{ departments: Department[] }>('/departments'),
      ]);
      setEmployees(empRes.data.employees);
      setBranches(brRes.data.branches);
      setDepartments(deptRes.data.departments);
    } catch (err) {
      showToast('error', 'Failed to load employees', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, branchFilter, roleFilter, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshTrigger]);

  const teamLeaders = useMemo(
    () =>
      employees.filter(
        (e) => e.role === 'TEAM_LEADER' && (!branchId || e.branchId === branchId),
      ),
    [employees, branchId],
  );

  const openCreate = () => {
    setEditing(null);
    setName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setRole('EMPLOYEE');
    setBranchId(user?.branchId || branches[0]?._id || '');
    setDepartmentId(departments[0]?._id || '');
    setTeamLeaderId('');
    setDesignation('Telecalling Executive');
    setJoiningDate(new Date().toISOString().slice(0, 10));
    setFormOpen(true);
  };

  const openEdit = (emp: AuthUser) => {
    setEditing(emp);
    setName(emp.name);
    setEmail(emp.email);
    setPhone(emp.phone);
    setPassword('');
    setRole(emp.role);
    setBranchId(emp.branchId || '');
    setDepartmentId(emp.departmentId || '');
    setTeamLeaderId(emp.teamLeaderId || '');
    setDesignation(emp.designation);
    setJoiningDate(emp.joiningDate);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || (!editing && !email.trim())) {
      showToast('error', 'Missing fields', 'Please fill in all required employee fields.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await api.put(`/employees/${editing._id}`, {
          name: name.trim(),
          phone: phone.trim(),
          designation: designation.trim(),
          branchId: branchId || null,
          departmentId: departmentId || null,
          teamLeaderId: teamLeaderId || null,
          joiningDate,
        });
        showToast('success', 'Employee Updated', name.trim());
      } else {
        const res = await api.post<{ employee: AuthUser }>('/employees', {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password: password || undefined,
          role,
          branchId: role === 'SUPER_ADMIN' ? null : branchId,
          departmentId: departmentId || null,
          teamLeaderId: role === 'EMPLOYEE' ? teamLeaderId || null : null,
          designation: designation.trim(),
          joiningDate,
        });
        showToast(
          'success',
          'Employee Created',
          `Assigned unique Extension ${res.data.employee.extensionNumber} (${res.data.employee.employeeId})`,
        );
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      showToast('error', 'Failed to save employee', extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (emp: AuthUser) => {
    try {
      const res = await api.patch<{ employee: AuthUser }>(`/employees/${emp._id}/status`);
      showToast('info', 'Status Updated', `${emp.name} is now ${res.data.employee.status}.`);
      await loadData();
    } catch (err) {
      showToast('error', 'Failed to toggle status', extractErrorMessage(err));
    }
  };

  const handleViewProfile = async (id: string) => {
    try {
      const { data } = await api.get<{ employee: AuthUser }>(`/employees/${id}`);
      setProfileTarget(data.employee);
    } catch (err) {
      showToast('error', 'Unable to load profile', extractErrorMessage(err));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/employees/${deleteTarget._id}`);
      showToast('success', 'Employee Removed', deleteTarget.name);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast('error', 'Unable to delete employee', extractErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const title =
    mode === 'TEAM'
      ? user?.role === 'TEAM_LEADER'
        ? 'My Team Members'
        : 'Branch Team Management'
      : 'Employee Management';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Every employee receives an individual corporate login and an auto-generated unique extension number.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Employee
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="rounded-md border border-slate-200 bg-white p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, employee ID, or extension..."
            aria-label="Search employees"
            className="w-full rounded border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>
        {user?.role === 'SUPER_ADMIN' && (
          <select
            aria-label="Filter by branch"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="">All Branches</option>
            {branches.map((b) => (
              <option key={b._id} value={b._id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Roles</option>
          {user?.role === 'SUPER_ADMIN' && <option value="SUPER_ADMIN">Super Admin</option>}
          {user?.role === 'SUPER_ADMIN' && <option value="BRANCH_ADMIN">Branch Admin</option>}
          <option value="TEAM_LEADER">Team Leader</option>
          <option value="EMPLOYEE">Employee</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={5} columns={7} />
      ) : employees.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No employees found"
          description="No team members match the current search and filter criteria."
          actionLabel={canManage ? 'Add Employee' : undefined}
          onAction={canManage ? openCreate : undefined}
        />
      ) : (
        <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-5">Employee</th>
                  <th className="py-3 px-4">Ext. / ID</th>
                  <th className="py-3 px-4">Role &amp; Dept</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4 text-right">Leads / Calls</th>
                  <th className="py-3 px-4">Presence &amp; Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {employees.map((emp) => {
                  const livePresence = presenceMap[emp._id] || emp.availability;
                  const canEditRow =
                    canManage &&
                    (user?.role === 'SUPER_ADMIN' ||
                      (emp.role !== 'SUPER_ADMIN' && emp.role !== 'BRANCH_ADMIN'));

                  return (
                    <tr key={emp._id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-slate-900">{emp.name}</p>
                        <p className="text-xs text-slate-500">{emp.email}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-mono text-xs font-semibold text-blue-700">Ext. {emp.extensionNumber}</p>
                        <p className="font-mono text-[11px] text-slate-500">{emp.employeeId}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-xs font-medium text-slate-900">{formatRoleLabel(emp.role)}</p>
                        <p className="text-xs text-slate-500">{emp.departmentName}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-xs font-medium text-slate-800">{emp.branchName}</p>
                        {emp.teamLeaderName && (
                          <p className="text-[11px] text-slate-500">TL: {emp.teamLeaderName}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                        {emp.stats?.assignedLeads ?? 0} / {emp.stats?.totalCalls ?? 0}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <StatusLabel value={livePresence} />
                          {emp.status === 'Inactive' && <StatusLabel value="Inactive" />}
                        </div>
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => void handleViewProfile(emp._id)}
                            aria-label={`View profile of ${emp.name}`}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canEditRow && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(emp)}
                                aria-label={`Edit ${emp.name}`}
                                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleStatus(emp)}
                                aria-label={`Toggle active status for ${emp.name}`}
                                className="rounded p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                              >
                                <Power className="h-4 w-4" />
                              </button>
                              {emp._id !== user?._id && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(emp)}
                                  aria-label={`Delete ${emp.name}`}
                                  className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Employee Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Employee · ${editing.employeeId}` : 'Add Employee'}
        subtitle={
          editing
            ? `Extension ${editing.extensionNumber}`
            : 'A unique 4-digit extension number and Employee ID will be assigned automatically.'
        }
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="emp-name" className="block text-xs font-semibold text-slate-700">
                Full Name *
              </label>
              <input
                id="emp-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Kabir Malhotra"
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="emp-email" className="block text-xs font-semibold text-slate-700">
                Corporate Email *
              </label>
              <input
                id="emp-email"
                type="email"
                required={!editing}
                disabled={Boolean(editing)}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="kabir.m@myconnect.io"
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="emp-phone" className="block text-xs font-semibold text-slate-700">
                Phone Number *
              </label>
              <input
                id="emp-phone"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98201 55443"
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="emp-designation" className="block text-xs font-semibold text-slate-700">
                Designation
              </label>
              <input
                id="emp-designation"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="emp-role" className="block text-xs font-semibold text-slate-700">
                Role
              </label>
              <select
                id="emp-role"
                disabled={Boolean(editing)}
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              >
                <option value="EMPLOYEE">Employee</option>
                <option value="TEAM_LEADER">Team Leader</option>
                {user?.role === 'SUPER_ADMIN' && <option value="BRANCH_ADMIN">Branch Admin</option>}
                {user?.role === 'SUPER_ADMIN' && <option value="SUPER_ADMIN">Super Admin</option>}
              </select>
            </div>
            <div>
              <label htmlFor="emp-branch" className="block text-xs font-semibold text-slate-700">
                Branch
              </label>
              <select
                id="emp-branch"
                disabled={user?.role === 'BRANCH_ADMIN' || role === 'SUPER_ADMIN'}
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              >
                {role === 'SUPER_ADMIN' ? (
                  <option value="">Organization-Wide</option>
                ) : (
                  branches.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name} ({b.code})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="emp-dept" className="block text-xs font-semibold text-slate-700">
                Department
              </label>
              <select
                id="emp-dept"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="">Unassigned</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="emp-tl" className="block text-xs font-semibold text-slate-700">
                Team Leader
              </label>
              <select
                id="emp-tl"
                disabled={role !== 'EMPLOYEE'}
                value={teamLeaderId}
                onChange={(e) => setTeamLeaderId(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              >
                <option value="">None</option>
                {teamLeaders.map((tl) => (
                  <option key={tl._id} value={tl._id}>
                    {tl.name} (Ext. {tl.extensionNumber})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="emp-joining" className="block text-xs font-semibold text-slate-700">
                Joining Date
              </label>
              <input
                id="emp-joining"
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {!editing && (
            <div>
              <label htmlFor="emp-password" className="block text-xs font-semibold text-slate-700">
                Initial Password (optional — defaults to corporate onboarding password if left blank)
              </label>
              <input
                id="emp-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Employee'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Profile Modal */}
      <Modal
        open={Boolean(profileTarget)}
        onClose={() => setProfileTarget(null)}
        title={profileTarget?.name || 'Employee Profile'}
        subtitle={
          profileTarget
            ? `${profileTarget.employeeId} · Ext. ${profileTarget.extensionNumber} · ${formatRoleLabel(profileTarget.role)}`
            : undefined
        }
      >
        {profileTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Leads</p>
                <p className="mt-1 text-lg font-bold font-mono">{profileTarget.stats?.assignedLeads ?? 0}</p>
              </div>
              <div className="rounded border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Calls</p>
                <p className="mt-1 text-lg font-bold font-mono">{profileTarget.stats?.totalCalls ?? 0}</p>
              </div>
              <div className="rounded border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Conversions</p>
                <p className="mt-1 text-lg font-bold font-mono text-emerald-700">
                  {profileTarget.stats?.conversions ?? 0}
                </p>
              </div>
              <div className="rounded border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Follow-ups</p>
                <p className="mt-1 text-lg font-bold font-mono">{profileTarget.stats?.pendingFollowUps ?? 0}</p>
              </div>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border-t border-slate-100 pt-4">
              <div>
                <dt className="text-slate-500">Email</dt>
                <dd className="font-medium text-slate-900 mt-0.5">{profileTarget.email}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Phone</dt>
                <dd className="font-mono font-medium text-slate-900 mt-0.5">{profileTarget.phone}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Branch</dt>
                <dd className="font-medium text-slate-900 mt-0.5">{profileTarget.branchName}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Department</dt>
                <dd className="font-medium text-slate-900 mt-0.5">{profileTarget.departmentName}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Designation</dt>
                <dd className="font-medium text-slate-900 mt-0.5">{profileTarget.designation}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Joining Date</dt>
                <dd className="font-mono font-medium text-slate-900 mt-0.5">{profileTarget.joiningDate}</dd>
              </div>
            </dl>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete Employee"
        message={`Remove ${deleteTarget?.name} (${deleteTarget?.employeeId})? Any leads currently assigned to them will return to unassigned status.`}
        confirmLabel="Remove Employee"
        loading={deleting}
      />
    </div>
  );
}
