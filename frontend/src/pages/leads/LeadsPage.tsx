import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  History,
  Pencil,
  PhoneCall,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { api, downloadAuthenticatedCsv, extractErrorMessage } from '../../api/client';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { StatusLabel } from '../../components/common/StatusLabel';
import { TableSkeleton } from '../../components/common/TableSkeleton';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import {
  formatDuration,
  type AuthUser,
  type Branch,
  type CallItem,
  type FollowUpItem,
  type Lead,
  type LeadPriority,
  type LeadStatus,
} from '../../types';

const LEAD_STATUSES: LeadStatus[] = [
  'New',
  'Assigned',
  'Contacted',
  'Interested',
  'Not Interested',
  'Follow-up Required',
  'Converted',
  'Lost',
];

const LEAD_PRIORITIES: LeadPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

interface LeadsPageProps {
  assignmentMode?: boolean;
}

export function LeadsPage({ assignmentMode = false }: LeadsPageProps) {
  const { user } = useAuth();
  const { refreshTrigger } = useSocket();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [leads, setLeads] = useState<Lead[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [employees, setEmployees] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalLeads, setTotalLeads] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState(assignmentMode ? 'UNASSIGNED' : '');

  // Create / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Lead | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [location, setLocation] = useState('');
  const [leadSource, setLeadSource] = useState('Website Inquiry');
  const [branchId, setBranchId] = useState('');
  const [assignedEmployeeId, setAssignedEmployeeId] = useState('');
  const [priority, setPriority] = useState<LeadPriority>('Medium');
  const [status, setStatus] = useState<LeadStatus>('New');
  const [saving, setSaving] = useState(false);

  // Assign modal
  const [assignTarget, setAssignTarget] = useState<Lead | null>(null);
  const [assignEmployeeId, setAssignEmployeeId] = useState('');
  const [assigning, setAssigning] = useState(false);

  // Import CSV/Excel modal
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importBranchId, setImportBranchId] = useState('');
  const [importing, setImporting] = useState(false);

  // Interaction History Modal
  const [historyData, setHistoryData] = useState<{ lead: Lead; calls: CallItem[]; followUps: FollowUpItem[] } | null>(
    null,
  );
  const [newNote, setNewNote] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = user?.role !== 'EMPLOYEE';
  const canAssign = user?.role === 'SUPER_ADMIN' || user?.role === 'BRANCH_ADMIN' || user?.role === 'TEAM_LEADER';
  const canImport = user?.role === 'SUPER_ADMIN' || user?.role === 'BRANCH_ADMIN';
  const canDelete = user?.role === 'SUPER_ADMIN' || user?.role === 'BRANCH_ADMIN';
  const canCall = user?.role === 'EMPLOYEE' || user?.role === 'SUPER_ADMIN';

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const [leadsRes, brRes, empRes] = await Promise.all([
        api.get<{ leads: Lead[]; pagination: { page: number; total: number; totalPages: number } }>('/leads', {
          params: {
            page,
            limit: 12,
            search: search || undefined,
            status: statusFilter || undefined,
            priority: priorityFilter || undefined,
            branchId: branchFilter || undefined,
            assignedEmployeeId: assigneeFilter || undefined,
          },
        }),
        api.get<{ branches: Branch[] }>('/branches'),
        api.get<{ employees: AuthUser[] }>('/employees'),
      ]);
      setLeads(leadsRes.data.leads);
      setTotalLeads(leadsRes.data.pagination.total);
      setTotalPages(leadsRes.data.pagination.totalPages);
      setBranches(brRes.data.branches);
      setEmployees(empRes.data.employees);
    } catch (err) {
      showToast('error', 'Failed to load leads', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, priorityFilter, branchFilter, assigneeFilter, showToast]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads, refreshTrigger]);

  const openCreateModal = () => {
    setEditing(null);
    setCustomerName('');
    setPhoneNumber('');
    setEmail('');
    setCompanyName('');
    setLocation('');
    setLeadSource('Website Inquiry');
    setBranchId(user?.branchId || branches[0]?._id || '');
    setAssignedEmployeeId('');
    setPriority('Medium');
    setStatus('New');
    setFormOpen(true);
  };

  const openEditModal = (lead: Lead) => {
    setEditing(lead);
    setCustomerName(lead.customerName);
    setPhoneNumber(lead.phoneNumber);
    setEmail(lead.email);
    setCompanyName(lead.companyName);
    setLocation(lead.location);
    setLeadSource(lead.leadSource);
    setBranchId(lead.branchId);
    setAssignedEmployeeId(lead.assignedEmployeeId || '');
    setPriority(lead.priority);
    setStatus(lead.status);
    setFormOpen(true);
  };

  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !phoneNumber.trim()) {
      showToast('error', 'Validation error', 'Customer Name and Phone Number are required.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await api.put(`/leads/${editing._id}`, {
          customerName: customerName.trim(),
          phoneNumber: phoneNumber.trim(),
          email: email.trim(),
          companyName: companyName.trim(),
          location: location.trim(),
          leadSource: leadSource.trim(),
          priority,
          status,
        });
        showToast('success', 'Lead Updated', customerName.trim());
      } else {
        await api.post('/leads', {
          customerName: customerName.trim(),
          phoneNumber: phoneNumber.trim(),
          email: email.trim(),
          companyName: companyName.trim(),
          location: location.trim(),
          leadSource: leadSource.trim(),
          branchId: branchId || user?.branchId,
          assignedEmployeeId: assignedEmployeeId || null,
          priority,
        });
        showToast('success', 'Lead Created', `${customerName.trim()} added to CRM.`);
      }
      setFormOpen(false);
      await loadLeads();
    } catch (err) {
      showToast('error', 'Failed to save lead', extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget || !assignEmployeeId) return;
    setAssigning(true);
    try {
      await api.patch(`/leads/${assignTarget._id}/assign`, { assignedEmployeeId: assignEmployeeId });
      showToast('success', 'Lead Assigned', `${assignTarget.customerName} assigned successfully.`);
      setAssignTarget(null);
      await loadLeads();
    } catch (err) {
      showToast('error', 'Assignment failed', extractErrorMessage(err));
    } finally {
      setAssigning(false);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) {
      showToast('error', 'No file selected', 'Choose a .csv or .xlsx file first.');
      return;
    }
    const targetBranch = user?.role === 'SUPER_ADMIN' ? importBranchId || branches[0]?._id : user?.branchId;
    if (!targetBranch) {
      showToast('error', 'Select Branch', 'Please choose a destination branch.');
      return;
    }

    setImporting(true);
    try {
      const formData = new FormData();
      formData.append('file', importFile);
      formData.append('branchId', targetBranch);
      const { data } = await api.post<{ importedCount: number; skippedCount: number }>('/leads/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      showToast(
        'success',
        'Bulk Lead Import Complete',
        `Imported ${data.importedCount} leads (${data.skippedCount} skipped).`,
      );
      setImportOpen(false);
      setImportFile(null);
      await loadLeads();
    } catch (err) {
      showToast('error', 'Import failed', extractErrorMessage(err));
    } finally {
      setImporting(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      await downloadAuthenticatedCsv('/leads/export/csv', 'my-connect-leads.csv');
      showToast('success', 'Export Ready', 'Downloaded leads CSV.');
    } catch (err) {
      showToast('error', 'Export failed', extractErrorMessage(err));
    }
  };

  const openHistory = async (leadId: string) => {
    try {
      const { data } = await api.get<{ lead: Lead; calls: CallItem[]; followUps: FollowUpItem[] }>(
        `/leads/${leadId}`,
      );
      setHistoryData(data);
      setNewNote('');
    } catch (err) {
      showToast('error', 'Failed to load interaction history', extractErrorMessage(err));
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!historyData || !newNote.trim()) return;
    setAddingNote(true);
    try {
      await api.post(`/leads/${historyData.lead._id}/notes`, { content: newNote.trim() });
      showToast('success', 'Note Added', 'Saved to customer interaction timeline.');
      await openHistory(historyData.lead._id);
    } catch (err) {
      showToast('error', 'Failed to add note', extractErrorMessage(err));
    } finally {
      setAddingNote(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/leads/${deleteTarget._id}`);
      showToast('success', 'Lead Deleted', deleteTarget.customerName);
      setDeleteTarget(null);
      await loadLeads();
    } catch (err) {
      showToast('error', 'Failed to delete lead', extractErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleLaunchCall = (lead: Lead) => {
    const base = user?.role === 'SUPER_ADMIN' ? '/super-admin/calling' : '/employee/calling';
    navigate(`${base}?leadId=${lead._id}`);
  };

  const eligibleEmployeesForBranch = (targetBranchId: string) =>
    employees.filter(
      (e) => e.branchId === targetBranchId && (e.role === 'EMPLOYEE' || e.role === 'TEAM_LEADER') && e.status === 'Active',
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            {assignmentMode ? 'Lead Assignment Queue' : user?.role === 'EMPLOYEE' ? 'My Assigned Leads' : 'CRM & Lead Management'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {totalLeads} leads in your authorized scope · Branch-isolated customer pipeline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          {canImport && (
            <button
              type="button"
              onClick={() => {
                setImportBranchId(user?.branchId || branches[0]?._id || '');
                setImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Import CSV / Excel
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add Lead
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-md border border-slate-200 bg-white p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search customer, company, phone, or city..."
            aria-label="Search leads"
            className="w-full rounded border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by lead status"
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Statuses</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => {
            setPage(1);
            setPriorityFilter(e.target.value);
          }}
          className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Priorities</option>
          {LEAD_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        {user?.role === 'SUPER_ADMIN' && (
          <select
            aria-label="Filter by branch"
            value={branchFilter}
            onChange={(e) => {
              setPage(1);
              setBranchFilter(e.target.value);
            }}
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
        {canAssign && (
          <select
            aria-label="Filter by assigned employee"
            value={assigneeFilter}
            onChange={(e) => {
              setPage(1);
              setAssigneeFilter(e.target.value);
            }}
            className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="">All Assignees</option>
            <option value="UNASSIGNED">Unassigned Only</option>
            {employees
              .filter((e) => e.role === 'EMPLOYEE' || e.role === 'TEAM_LEADER')
              .map((e) => (
                <option key={e._id} value={e._id}>
                  {e.name} (Ext. {e.extensionNumber})
                </option>
              ))}
          </select>
        )}
      </div>

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={6} columns={7} />
      ) : leads.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No leads match your filters"
          description="Adjust your filters or add a new lead to begin telecalling outreach."
          actionLabel={canCreate ? 'Add Lead' : undefined}
          onAction={canCreate ? openCreateModal : undefined}
        />
      ) : (
        <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-5">Customer &amp; Company</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Branch &amp; Source</th>
                  <th className="py-3 px-4">Assigned To</th>
                  <th className="py-3 px-4">Status &amp; Priority</th>
                  <th className="py-3 px-4">Next Follow-up</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {leads.map((lead) => (
                  <tr key={lead._id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-slate-900">{lead.customerName}</p>
                      <p className="text-xs text-slate-500">
                        {lead.companyName} · {lead.location}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-mono text-xs font-medium text-slate-800">{lead.phoneNumber}</p>
                      <p className="text-xs text-slate-500 truncate max-w-[180px]">{lead.email || '—'}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-xs font-medium text-slate-800">{lead.branchName}</p>
                      <p className="text-xs text-slate-500">{lead.leadSource}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-xs font-medium text-slate-900">{lead.assignedEmployeeName}</p>
                      {lead.assignedEmployeeExtension && (
                        <p className="text-[11px] font-mono text-slate-500">Ext. {lead.assignedEmployeeExtension}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <StatusLabel value={lead.status} />
                        <StatusLabel value={lead.priority} />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 font-mono">
                      {lead.nextFollowUpDate
                        ? new Date(lead.nextFollowUpDate).toLocaleDateString([], { month: 'short', day: 'numeric' })
                        : '—'}
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center justify-end gap-1">
                        {canCall && (
                          <button
                            type="button"
                            onClick={() => handleLaunchCall(lead)}
                            aria-label={`Call ${lead.customerName}`}
                            className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                          >
                            <PhoneCall className="h-3 w-3" />
                            Call
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void openHistory(lead._id)}
                          aria-label={`View history for ${lead.customerName}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <History className="h-4 w-4" />
                        </button>
                        {canAssign && (
                          <button
                            type="button"
                            onClick={() => {
                              setAssignTarget(lead);
                              setAssignEmployeeId(lead.assignedEmployeeId || '');
                            }}
                            aria-label={`Assign ${lead.customerName}`}
                            className="rounded p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"
                          >
                            <UserPlus className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(lead)}
                          aria-label={`Edit ${lead.customerName}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(lead)}
                            aria-label={`Delete ${lead.customerName}`}
                            className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="border-t border-slate-100 px-5 py-3 flex items-center justify-between text-xs text-slate-600">
            <span>
              Page <strong className="font-mono">{page}</strong> of <strong className="font-mono">{totalPages}</strong> ·{' '}
              <strong className="font-mono">{totalLeads}</strong> total records
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Lead Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Lead · ${editing.customerName}` : 'Add New Lead'}
        size="lg"
      >
        <form onSubmit={handleSaveLead} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="lead-name" className="block text-xs font-semibold text-slate-700">
                Customer Name *
              </label>
              <input
                id="lead-name"
                required
                disabled={user?.role === 'EMPLOYEE'}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="lead-phone" className="block text-xs font-semibold text-slate-700">
                Phone Number *
              </label>
              <input
                id="lead-phone"
                required
                disabled={user?.role === 'EMPLOYEE'}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm font-mono disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="lead-email" className="block text-xs font-semibold text-slate-700">
                Email
              </label>
              <input
                id="lead-email"
                type="email"
                disabled={user?.role === 'EMPLOYEE'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="lead-company" className="block text-xs font-semibold text-slate-700">
                Company Name
              </label>
              <input
                id="lead-company"
                disabled={user?.role === 'EMPLOYEE'}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="lead-location" className="block text-xs font-semibold text-slate-700">
                Location
              </label>
              <input
                id="lead-location"
                disabled={user?.role === 'EMPLOYEE'}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="lead-source" className="block text-xs font-semibold text-slate-700">
                Lead Source
              </label>
              <input
                id="lead-source"
                disabled={user?.role === 'EMPLOYEE'}
                value={leadSource}
                onChange={(e) => setLeadSource(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="lead-priority" className="block text-xs font-semibold text-slate-700">
                Priority
              </label>
              <select
                id="lead-priority"
                disabled={user?.role === 'EMPLOYEE'}
                value={priority}
                onChange={(e) => setPriority(e.target.value as LeadPriority)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              >
                {LEAD_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {editing ? (
            <div>
              <label htmlFor="lead-status" className="block text-xs font-semibold text-slate-700">
                Lead Status
              </label>
              <select
                id="lead-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as LeadStatus)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="lead-branch" className="block text-xs font-semibold text-slate-700">
                  Branch *
                </label>
                <select
                  id="lead-branch"
                  disabled={user?.role !== 'SUPER_ADMIN'}
                  value={branchId}
                  onChange={(e) => {
                    setBranchId(e.target.value);
                    setAssignedEmployeeId('');
                  }}
                  className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
                >
                  {branches.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="lead-assign" className="block text-xs font-semibold text-slate-700">
                  Assign Employee (optional)
                </label>
                <select
                  id="lead-assign"
                  value={assignedEmployeeId}
                  onChange={(e) => setAssignedEmployeeId(e.target.value)}
                  className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Leave Unassigned</option>
                  {eligibleEmployeesForBranch(branchId).map((e) => (
                    <option key={e._id} value={e._id}>
                      {e.name} (Ext. {e.extensionNumber})
                    </option>
                  ))}
                </select>
              </div>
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
              {saving ? 'Saving...' : editing ? 'Update Lead' : 'Create Lead'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign / Reassign Modal */}
      <Modal
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title="Assign / Reassign Lead"
        subtitle={assignTarget ? `${assignTarget.customerName} · ${assignTarget.branchName}` : undefined}
        size="sm"
      >
        {assignTarget && (
          <form onSubmit={handleAssignSubmit} className="space-y-4">
            <div>
              <label htmlFor="assign-emp" className="block text-xs font-semibold text-slate-700">
                Select Branch Employee *
              </label>
              <select
                id="assign-emp"
                required
                value={assignEmployeeId}
                onChange={(e) => setAssignEmployeeId(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="">Choose employee...</option>
                {eligibleEmployeesForBranch(assignTarget.branchId).map((e) => (
                  <option key={e._id} value={e._id}>
                    {e.name} (Ext. {e.extensionNumber})
                  </option>
                ))}
              </select>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="rounded border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={assigning}
                className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {assigning ? 'Assigning...' : 'Confirm Assignment'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Bulk CSV / Excel Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Bulk Import Leads (CSV / Excel)"
        subtitle="Supported columns: Customer Name, Phone Number, Email, Company Name, Location, Lead Source, Priority"
      >
        <form onSubmit={handleImportSubmit} className="space-y-4">
          {user?.role === 'SUPER_ADMIN' && (
            <div>
              <label htmlFor="import-branch" className="block text-xs font-semibold text-slate-700">
                Destination Branch *
              </label>
              <select
                id="import-branch"
                required
                value={importBranchId}
                onChange={(e) => setImportBranchId(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="import-file" className="block text-xs font-semibold text-slate-700">
              Select CSV or Excel File (.csv, .xlsx, .xls) *
            </label>
            <input
              id="import-file"
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              className="mt-1.5 block w-full text-sm text-slate-600 file:mr-3 file:rounded file:border-0 file:bg-blue-50 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
            />
          </div>
          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="rounded border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={importing}
              className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {importing ? 'Importing...' : 'Upload & Import'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer Interaction History Modal */}
      <Modal
        open={Boolean(historyData)}
        onClose={() => setHistoryData(null)}
        title={historyData ? `${historyData.lead.customerName} · Interaction History` : 'History'}
        subtitle={
          historyData
            ? `${historyData.lead.companyName} · ${historyData.lead.phoneNumber} · ${historyData.lead.branchName}`
            : undefined
        }
        size="lg"
      >
        {historyData && (
          <div className="space-y-5">
            <form onSubmit={handleAddNote} className="flex gap-2">
              <input
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="Add a customer interaction note..."
                aria-label="Add customer note"
                className="flex-1 rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={addingNote || !newNote.trim()}
                className="rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              >
                Add Note
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <h3 className="text-xs font-semibold text-slate-900 mb-2">
                  CRM Notes ({historyData.lead.notes.length})
                </h3>
                {historyData.lead.notes.length === 0 ? (
                  <p className="text-xs text-slate-500">No notes logged yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {historyData.lead.notes.map((n) => (
                      <div key={n._id} className="rounded border border-slate-200 bg-slate-50/70 p-3 text-xs">
                        <p className="text-slate-800 leading-relaxed">{n.content}</p>
                        <p className="mt-1.5 text-[11px] text-slate-500">
                          {n.authorName} · {new Date(n.createdAt).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-900 mb-2">
                  Call Timeline ({historyData.calls.length})
                </h3>
                {historyData.calls.length === 0 ? (
                  <p className="text-xs text-slate-500">No calls recorded for this lead.</p>
                ) : (
                  <div className="space-y-2.5">
                    {historyData.calls.map((c) => (
                      <div key={c._id} className="rounded border border-slate-200 p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {c.callType} · <span className="font-mono">{formatDuration(c.durationSeconds)}</span>
                          </span>
                          <StatusLabel value={c.disposition || c.callStatus} />
                        </div>
                        {c.notes && <p className="mt-1.5 text-slate-600">{c.notes}</p>}
                        <p className="mt-1 text-[11px] text-slate-500">
                          {c.employeeName} · {new Date(c.startedAt).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete Lead"
        message={`Permanently delete lead "${deleteTarget?.customerName}" (${deleteTarget?.companyName})?`}
        confirmLabel="Delete Lead"
        loading={deleting}
      />
    </div>
  );
}
