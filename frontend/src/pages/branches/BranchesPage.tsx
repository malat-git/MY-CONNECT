import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Eye, MapPin, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, extractErrorMessage } from '../../api/client';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { StatusLabel } from '../../components/common/StatusLabel';
import { TableSkeleton } from '../../components/common/TableSkeleton';
import { useToast } from '../../context/ToastContext';
import type { AuthUser, Branch } from '../../types';

interface BranchDetail extends Branch {
  employees: {
    _id: string;
    name: string;
    employeeId: string;
    role: string;
    designation: string;
    extensionNumber: string;
    status: string;
    availability: string;
  }[];
}

export function BranchesPage() {
  const { showToast } = useToast();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [branchAdmins, setBranchAdmins] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState('');

  // Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [branchAdminId, setBranchAdminId] = useState('');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [saving, setSaving] = useState(false);

  // Detail & Delete
  const [detailBranch, setDetailBranch] = useState<BranchDetail | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Branch | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchBranches = useCallback(async () => {
    setLoading(true);
    try {
      const [branchRes, empRes] = await Promise.all([
        api.get<{ branches: Branch[]; locations: string[] }>('/branches', {
          params: { search: search || undefined, location: locationFilter || undefined },
        }),
        api.get<{ employees: AuthUser[] }>('/employees', { params: { role: 'BRANCH_ADMIN' } }),
      ]);
      setBranches(branchRes.data.branches);
      setLocations(branchRes.data.locations);
      setBranchAdmins(empRes.data.employees);
    } catch (err) {
      showToast('error', 'Failed to load branches', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, locationFilter, showToast]);

  useEffect(() => {
    void fetchBranches();
  }, [fetchBranches]);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setLocation('');
    setAddress('');
    setContactNumber('');
    setBranchAdminId('');
    setStatus('Active');
    setFormOpen(true);
  };

  const openEditModal = (branch: Branch) => {
    setEditing(branch);
    setName(branch.name);
    setLocation(branch.location);
    setAddress(branch.address);
    setContactNumber(branch.contactNumber);
    setBranchAdminId(branch.branchAdminId || '');
    setStatus(branch.status);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !location.trim() || !address.trim() || !contactNumber.trim()) {
      showToast('error', 'Missing required fields', 'Please fill in all required branch details.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        location: location.trim(),
        address: address.trim(),
        contactNumber: contactNumber.trim(),
        branchAdminId: branchAdminId || null,
        status,
      };
      if (editing) {
        await api.put(`/branches/${editing._id}`, payload);
        showToast('success', 'Branch Updated', `${payload.name} has been updated.`);
      } else {
        const res = await api.post<{ branch: Branch }>('/branches', payload);
        showToast('success', 'Branch Created', `Auto-generated code: ${res.data.branch.code}`);
      }
      setFormOpen(false);
      await fetchBranches();
    } catch (err) {
      showToast('error', 'Unable to save branch', extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleViewDetails = async (branchId: string) => {
    try {
      const { data } = await api.get<{ branch: BranchDetail }>(`/branches/${branchId}`);
      setDetailBranch(data.branch);
    } catch (err) {
      showToast('error', 'Unable to load branch details', extractErrorMessage(err));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/branches/${deleteTarget._id}`);
      showToast('success', 'Branch Deleted', `${deleteTarget.name} was removed.`);
      setDeleteTarget(null);
      await fetchBranches();
    } catch (err) {
      showToast('error', 'Cannot delete branch', extractErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Branch Management</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Centralized directory of all enterprise branches with automatic unique branch codes.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Branch
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-md border border-slate-200 bg-white p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search branch name, code, or city..."
            aria-label="Search branches"
            className="w-full rounded border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by location"
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value)}
          className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Locations</option>
          {locations.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={4} columns={7} />
      ) : branches.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No branches found"
          description="Try clearing your search filters or create a new enterprise branch."
          actionLabel="Add Branch"
          onAction={openCreateModal}
        />
      ) : (
        <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-5">Branch</th>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Branch Admin</th>
                  <th className="py-3 px-4 text-right">Employees</th>
                  <th className="py-3 px-4 text-right">Leads / Conv.</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {branches.map((branch) => (
                  <tr key={branch._id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-slate-900">{branch.name}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                        {branch.location} · <span className="font-mono">{branch.contactNumber}</span>
                      </p>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-700">{branch.code}</td>
                    <td className="py-3.5 px-4 text-slate-700">{branch.branchAdminName}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800">{branch.employeeCount}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800">
                      {branch.totalLeads} / <span className="text-blue-700 font-semibold">{branch.conversions}</span>
                      <span className="text-xs text-slate-400 ml-1">({branch.conversionRate}%)</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusLabel value={branch.status} />
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => void handleViewDetails(branch._id)}
                          aria-label={`View details for ${branch.name}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(branch)}
                          aria-label={`Edit ${branch.name}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(branch)}
                          aria-label={`Delete ${branch.name}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Branch · ${editing.code}` : 'Add New Branch'}
        subtitle="Unique branch codes are generated automatically upon creation."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="branch-name" className="block text-xs font-semibold text-slate-700">
                Branch Name *
              </label>
              <input
                id="branch-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Hyderabad South Hub"
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-location" className="block text-xs font-semibold text-slate-700">
                City / Location *
              </label>
              <input
                id="branch-location"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Hyderabad"
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="branch-address" className="block text-xs font-semibold text-slate-700">
              Full Address *
            </label>
            <input
              id="branch-address"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, building, floor, postal code"
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="branch-contact" className="block text-xs font-semibold text-slate-700">
                Contact Number *
              </label>
              <input
                id="branch-contact"
                required
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                placeholder="+91 40 4123 9000"
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-status" className="block text-xs font-semibold text-slate-700">
                Status
              </label>
              <select
                id="branch-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="branch-admin" className="block text-xs font-semibold text-slate-700">
              Assigned Branch Admin
            </label>
            <select
              id="branch-admin"
              value={branchAdminId}
              onChange={(e) => setBranchAdminId(e.target.value)}
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            >
              <option value="">Unassigned</option>
              {branchAdmins.map((admin) => (
                <option key={admin._id} value={admin._id}>
                  {admin.name} ({admin.email})
                </option>
              ))}
            </select>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100">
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Branch'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Branch Details Modal */}
      <Modal
        open={Boolean(detailBranch)}
        onClose={() => setDetailBranch(null)}
        title={detailBranch?.name || 'Branch Details'}
        subtitle={detailBranch ? `${detailBranch.code} · ${detailBranch.location}` : undefined}
        size="lg"
      >
        {detailBranch && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Employees</p>
                <p className="mt-1 text-lg font-bold font-mono text-slate-900">{detailBranch.employeeCount}</p>
              </div>
              <div className="rounded border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Total Leads</p>
                <p className="mt-1 text-lg font-bold font-mono text-slate-900">{detailBranch.totalLeads}</p>
              </div>
              <div className="rounded border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Total Calls</p>
                <p className="mt-1 text-lg font-bold font-mono text-slate-900">{detailBranch.totalCalls}</p>
              </div>
              <div className="rounded border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Conversion Rate</p>
                <p className="mt-1 text-lg font-bold font-mono text-blue-700">{detailBranch.conversionRate}%</p>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-1">
              <p>
                <span className="font-semibold text-slate-900">Address:</span> {detailBranch.address}
              </p>
              <p>
                <span className="font-semibold text-slate-900">Contact:</span>{' '}
                <span className="font-mono">{detailBranch.contactNumber}</span> ·{' '}
                <span className="font-semibold text-slate-900">Admin:</span> {detailBranch.branchAdminName}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-900 mb-2">Branch Roster ({detailBranch.employees.length})</h3>
              {detailBranch.employees.length === 0 ? (
                <p className="text-xs text-slate-500">No employees assigned to this branch yet.</p>
              ) : (
                <div className="rounded border border-slate-200 divide-y divide-slate-100">
                  {detailBranch.employees.map((e) => (
                    <div key={e._id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{e.name}</p>
                        <p className="text-slate-500">
                          {e.designation} · Ext. <span className="font-mono">{e.extensionNumber}</span>
                        </p>
                      </div>
                      <StatusLabel value={e.availability} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete Branch"
        message={`Are you sure you want to delete "${deleteTarget?.name}" (${deleteTarget?.code})? Branches with assigned employees cannot be deleted until reassigned.`}
        confirmLabel="Delete Branch"
        loading={deleting}
      />
    </div>
  );
}
