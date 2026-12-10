import React, { useCallback, useEffect, useState } from 'react';
import { Eye, History, Lock, Radio, Search } from 'lucide-react';
import { api, extractErrorMessage } from '../../api/client';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { StatusLabel } from '../../components/common/StatusLabel';
import { TableSkeleton } from '../../components/common/TableSkeleton';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { formatDuration, type AuthUser, type Branch, type CallItem } from '../../types';

export function CallHistoryPage() {
  const { user } = useAuth();
  const { refreshTrigger } = useSocket();
  const { showToast } = useToast();

  const [calls, setCalls] = useState<CallItem[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [employees, setEmployees] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [selectedCall, setSelectedCall] = useState<CallItem | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [callsRes, brRes, empRes] = await Promise.all([
        api.get<{ calls: CallItem[] }>('/calls', {
          params: {
            search: search || undefined,
            status: statusFilter || undefined,
            branchId: branchFilter || undefined,
            employeeId: employeeFilter || undefined,
            dateFrom: dateFrom || undefined,
            dateTo: dateTo || undefined,
          },
        }),
        api.get<{ branches: Branch[] }>('/branches'),
        api.get<{ employees: AuthUser[] }>('/employees'),
      ]);
      setCalls(callsRes.data.calls);
      setBranches(brRes.data.branches);
      setEmployees(empRes.data.employees);
    } catch (err) {
      showToast('error', 'Failed to load call history', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, branchFilter, employeeFilter, dateFrom, dateTo, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshTrigger]);

  const canViewRecordingColumn = user?.role === 'SUPER_ADMIN' || user?.role === 'BRANCH_ADMIN';

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          {user?.role === 'EMPLOYEE' ? 'My Call History' : 'Call History & Monitoring'}
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Complete audit trail of incoming and outgoing calls routed through central virtual lines.
        </p>
      </div>

      {/* Filters */}
      <div className="rounded-md border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, phone, employee, or disposition..."
            aria-label="Search call history"
            className="w-full rounded border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by call status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="Completed">Completed</option>
          <option value="Answered">Answered</option>
          <option value="Missed">Missed</option>
          <option value="Failed">Failed</option>
          <option value="Calling">Calling</option>
        </select>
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
        {user?.role !== 'EMPLOYEE' && (
          <select
            aria-label="Filter by employee"
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="">All Employees</option>
            {employees.map((e) => (
              <option key={e._id} value={e._id}>
                {e.name}
              </option>
            ))}
          </select>
        )}
        <div className="flex items-center gap-2">
          <input
            type="date"
            aria-label="From date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full rounded border border-slate-200 px-2.5 py-2 text-xs font-mono focus:border-blue-600 focus:outline-none"
          />
          <input
            type="date"
            aria-label="To date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full rounded border border-slate-200 px-2.5 py-2 text-xs font-mono focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={6} columns={8} />
      ) : calls.length === 0 ? (
        <EmptyState
          icon={History}
          title="No call records found"
          description="Try widening your date range or clearing filters to view call logs."
        />
      ) : (
        <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-5">Customer</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4">Type &amp; Status</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-4">Disposition</th>
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {calls.map((call) => (
                  <tr key={call._id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-slate-900">{call.customerName}</p>
                      <p className="text-xs font-mono text-slate-500">{call.customerPhone}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-xs font-medium text-slate-900">{call.employeeName}</p>
                      <p className="text-[11px] font-mono text-slate-500">Ext. {call.employeeExtension}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700">{call.branchName}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium text-slate-700">{call.callType}</span>
                        <StatusLabel value={call.callStatus} />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-800">
                      {formatDuration(call.durationSeconds)}
                    </td>
                    <td className="py-3.5 px-4">
                      {call.disposition ? <StatusLabel value={call.disposition} /> : <span className="text-xs text-slate-400">Pending</span>}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-600 whitespace-nowrap">
                      {new Date(call.startedAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedCall(call)}
                        aria-label={`Inspect call with ${call.customerName}`}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Call Details Modal */}
      <Modal
        open={Boolean(selectedCall)}
        onClose={() => setSelectedCall(null)}
        title="Call Record Details"
        subtitle={selectedCall ? `${selectedCall.customerName} · ${selectedCall.customerPhone}` : undefined}
      >
        {selectedCall && (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-500">Employee</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">
                  {selectedCall.employeeName} (Ext. {selectedCall.employeeExtension})
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Branch</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{selectedCall.branchName}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Central Virtual Line</dt>
                <dd className="font-mono font-semibold text-slate-900 mt-0.5">{selectedCall.virtualNumberUsed}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Duration</dt>
                <dd className="font-mono font-semibold text-slate-900 mt-0.5">
                  {formatDuration(selectedCall.durationSeconds)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Direction &amp; Status</dt>
                <dd className="mt-1 flex items-center gap-1.5">
                  <span className="font-medium">{selectedCall.callType}</span>
                  <StatusLabel value={selectedCall.callStatus} />
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Disposition</dt>
                <dd className="mt-1">
                  {selectedCall.disposition ? <StatusLabel value={selectedCall.disposition} /> : '—'}
                </dd>
              </div>
            </dl>

            <div className="border-t border-slate-100 pt-3">
              <p className="text-xs font-semibold text-slate-700">Call Notes</p>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {selectedCall.notes || 'No notes recorded for this call.'}
              </p>
            </div>

            {/* Strictly Enforced Recording Policy Panel */}
            <div className="rounded border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start gap-3">
                {canViewRecordingColumn && selectedCall.canViewRecording ? (
                  <>
                    <Radio className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <p className="font-semibold text-slate-900">Call Recording (Administrator Access)</p>
                      <p className="mt-1 text-slate-600 leading-relaxed">
                        {selectedCall.recordingEligible
                          ? 'Eligible for automatic cloud recording. Audio playback will activate automatically once Exotel or Plivo telephony credentials are connected.'
                          : 'Recording not applicable for unanswered or failed call attempts.'}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <p className="font-semibold text-slate-900">Recording Access Restricted</p>
                      <p className="mt-1 text-slate-600">
                        Per MY CONNECT compliance policy, call recordings are strictly restricted to authorized
                        Super Admins and Branch Admins.
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
