import React, { useCallback, useEffect, useState } from 'react';
import { Briefcase, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, extractErrorMessage } from '../../api/client';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { StatusLabel } from '../../components/common/StatusLabel';
import { TableSkeleton } from '../../components/common/TableSkeleton';
import { useToast } from '../../context/ToastContext';
import type { Department } from '../../types';

export function DepartmentsPage() {
  const { showToast } = useToast();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get<{ departments: Department[] }>('/departments');
      setDepartments(data.departments);
    } catch (err) {
      showToast('error', 'Failed to load departments', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCode('');
    setDescription('');
    setStatus('Active');
    setFormOpen(true);
  };

  const openEdit = (dept: Department) => {
    setEditing(dept);
    setName(dept.name);
    setCode(dept.code);
    setDescription(dept.description);
    setStatus(dept.status);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/departments/${editing._id}`, { name: name.trim(), description: description.trim(), status });
        showToast('success', 'Department Updated', name.trim());
      } else {
        await api.post('/departments', {
          name: name.trim(),
          code: code.trim() || undefined,
          description: description.trim(),
          status,
        });
        showToast('success', 'Department Created', name.trim());
      }
      setFormOpen(false);
      await loadDepartments();
    } catch (err) {
      showToast('error', 'Failed to save department', extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/departments/${deleteTarget._id}`);
      showToast('success', 'Department Removed', deleteTarget.name);
      setDeleteTarget(null);
      await loadDepartments();
    } catch (err) {
      showToast('error', 'Cannot delete department', extractErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Department Management</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Organize telecalling teams into functional departments across all branches.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Add Department
        </button>
      </div>

      {loading ? (
        <TableSkeleton rows={4} columns={5} />
      ) : departments.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No departments configured"
          description="Create your first telecalling department to group employees."
          actionLabel="Add Department"
          onAction={openCreate}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {departments.map((dept) => (
            <div key={dept._id} className="rounded-md border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{dept.name}</h3>
                    <p className="text-xs font-mono text-slate-500 mt-0.5">{dept.code}</p>
                  </div>
                  <StatusLabel value={dept.status} />
                </div>
                <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                  {dept.description || 'No description provided.'}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  <strong className="font-mono text-slate-900">{dept.employeeCount}</strong> assigned employees
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(dept)}
                    aria-label={`Edit ${dept.name}`}
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(dept)}
                    aria-label={`Delete ${dept.name}`}
                    className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Department' : 'Create Department'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="dept-name" className="block text-xs font-semibold text-slate-700">
                Department Name *
              </label>
              <input
                id="dept-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Outbound Collections"
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="dept-code" className="block text-xs font-semibold text-slate-700">
                Department Code
              </label>
              <input
                id="dept-code"
                disabled={Boolean(editing)}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Auto-generated if empty"
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm font-mono disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="dept-desc" className="block text-xs font-semibold text-slate-700">
              Description
            </label>
            <textarea
              id="dept-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="dept-status" className="block text-xs font-semibold text-slate-700">
              Status
            </label>
            <select
              id="dept-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>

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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Department'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Delete Department"
        message={`Delete "${deleteTarget?.name}"? Departments with active employees cannot be deleted.`}
        confirmLabel="Delete"
        loading={deleting}
      />
    </div>
  );
}
