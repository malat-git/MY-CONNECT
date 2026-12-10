import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Clock, Plus, Search, Trash2 } from 'lucide-react';
import { api, extractErrorMessage } from '../../api/client';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { StatusLabel } from '../../components/common/StatusLabel';
import { TableSkeleton } from '../../components/common/TableSkeleton';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import type { AuthUser, FollowUpItem, FollowUpStatus, Lead } from '../../types';

export function FollowUpsPage() {
  const { user } = useAuth();
  const { refreshTrigger } = useSocket();
  const { showToast } = useToast();

  const [followUps, setFollowUps] = useState<FollowUpItem[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [employees, setEmployees] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [leadId, setLeadId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] = useState<FollowUpItem | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleNotes, setRescheduleNotes] = useState('');

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<FollowUpItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [fuRes, leadsRes, empRes] = await Promise.all([
        api.get<{ followUps: FollowUpItem[] }>('/followups', {
          params: { status: statusFilter || undefined, search: search || undefined },
        }),
        api.get<{ leads: Lead[] }>('/leads', { params: { limit: 100 } }),
        api.get<{ employees: AuthUser[] }>('/employees'),
      ]);
      setFollowUps(fuRes.data.followUps);
      setLeads(leadsRes.data.leads);
      setEmployees(empRes.data.employees);
    } catch (err) {
      showToast('error', 'Failed to load follow-ups', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshTrigger]);

  const openCreateModal = () => {
    setLeadId(leads[0]?._id || '');
    setEmployeeId(user?._id || '');
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16);
    setScheduledAt(tomorrow);
    setNotes('');
    setCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadId || !scheduledAt) return;
    setSaving(true);
    try {
      await api.post('/followups', {
        leadId,
        employeeId: user?.role !== 'EMPLOYEE' ? employeeId : undefined,
        scheduledAt,
        notes: notes.trim(),
      });
      showToast('success', 'Follow-up Scheduled', 'Reminder notification sent to assignee.');
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      showToast('error', 'Unable to schedule follow-up', extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusUpdate = async (item: FollowUpItem, status: FollowUpStatus) => {
    try {
      await api.patch(`/followups/${item._id}`, { status });
      showToast('success', 'Follow-up Updated', `Marked as ${status}.`);
      await loadData();
    } catch (err) {
      showToast('error', 'Failed to update status', extractErrorMessage(err));
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleDate) return;
    setSaving(true);
    try {
      await api.patch(`/followups/${rescheduleTarget._id}`, {
        scheduledAt: rescheduleDate,
        notes: rescheduleNotes.trim(),
        status: 'Rescheduled',
      });
      showToast('success', 'Follow-up Rescheduled', rescheduleTarget.customerName);
      setRescheduleTarget(null);
      await loadData();
    } catch (err) {
      showToast('error', 'Reschedule failed', extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/followups/${deleteTarget._id}`);
      showToast('success', 'Follow-up Removed', deleteTarget.customerName);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast('error', 'Delete failed', extractErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            {user?.role === 'EMPLOYEE' ? 'My Follow-ups' : 'Follow-up Management'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Schedule customer callbacks, track overdue reminders, and close follow-up loops.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Schedule Follow-up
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
            placeholder="Search customer, employee, or notes..."
            aria-label="Search follow-ups"
            className="w-full rounded border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded">
          {['', 'Pending', 'Overdue', 'Rescheduled', 'Completed'].map((st) => (
            <button
              key={st || 'ALL'}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                statusFilter === st ? 'bg-white text-slate-900 ' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st || 'All'}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={5} columns={6} />
      ) : followUps.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No follow-ups scheduled"
          description="Create a customer follow-up reminder so no opportunity slips through the cracks."
          actionLabel="Schedule Follow-up"
          onAction={openCreateModal}
        />
      ) : (
        <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-5">Customer</th>
                  <th className="py-3 px-4">Assigned Employee</th>
                  <th className="py-3 px-4">Scheduled Time</th>
                  <th className="py-3 px-4">Agenda / Notes</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {followUps.map((item) => (
                  <tr key={item._id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-slate-900">{item.customerName}</p>
                      <p className="text-xs text-slate-500">
                        {item.companyName} · <span className="font-mono">{item.customerPhone}</span>
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-xs font-medium text-slate-900">{item.employeeName}</p>
                      <p className="text-[11px] text-slate-500">{item.branchName}</p>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {new Date(item.scheduledAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs truncate">{item.notes || '—'}</td>
                    <td className="py-3.5 px-4">
                      <StatusLabel value={item.effectiveStatus} />
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center justify-end gap-1.5">
                        {item.status !== 'Completed' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleStatusUpdate(item, 'Completed')}
                              aria-label={`Mark follow-up with ${item.customerName} completed`}
                              className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 whitespace-nowrap"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRescheduleTarget(item);
                                setRescheduleDate(item.scheduledAt.slice(0, 16));
                                setRescheduleNotes(item.notes);
                              }}
                              aria-label={`Reschedule follow-up with ${item.customerName}`}
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                            >
                              <Clock className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Delete follow-up with ${item.customerName}`}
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

      {/* Create Follow-up Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Schedule Follow-up">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="fu-lead" className="block text-xs font-semibold text-slate-700">
              Customer / Lead *
            </label>
            <select
              id="fu-lead"
              required
              value={leadId}
              onChange={(e) => setLeadId(e.target.value)}
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            >
              {leads.map((l) => (
                <option key={l._id} value={l._id}>
                  {l.customerName} — {l.companyName} ({l.phoneNumber})
                </option>
              ))}
            </select>
          </div>

          {user?.role !== 'EMPLOYEE' && (
            <div>
              <label htmlFor="fu-emp" className="block text-xs font-semibold text-slate-700">
                Assign Employee
              </label>
              <select
                id="fu-emp"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>
                    {e.name} (Ext. {e.extensionNumber})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="fu-datetime" className="block text-xs font-semibold text-slate-700">
              Date &amp; Time *
            </label>
            <input
              id="fu-datetime"
              type="datetime-local"
              required
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="fu-notes" className="block text-xs font-semibold text-slate-700">
              Notes / Call Objective
            </label>
            <textarea
              id="fu-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Confirm proposal terms and onboarding date"
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? 'Scheduling...' : 'Save Follow-up'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Reschedule Follow-up"
        subtitle={rescheduleTarget?.customerName}
        size="sm"
      >
        <form onSubmit={handleRescheduleSubmit} className="space-y-4">
          <div>
            <label htmlFor="resch-date" className="block text-xs font-semibold text-slate-700">
              New Date &amp; Time *
            </label>
            <input
              id="resch-date"
              type="datetime-local"
              required
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="resch-notes" className="block text-xs font-semibold text-slate-700">
              Updated Notes
            </label>
            <textarea
              id="resch-notes"
              rows={2}
              value={rescheduleNotes}
              onChange={(e) => setRescheduleNotes(e.target.value)}
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRescheduleTarget(null)}
              className="rounded border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              Reschedule
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Delete Follow-up"
        message={`Delete scheduled follow-up for ${deleteTarget?.customerName}?`}
        confirmLabel="Delete"
        loading={deleting}
      />
    </div>
  );
}
