import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  CalendarClock,
  Clock,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  Radio,
  Search,
  UserCheck,
} from 'lucide-react';
import { api, extractErrorMessage } from '../../api/client';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { StatusLabel } from '../../components/common/StatusLabel';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  formatDuration,
  type CallDisposition,
  type CallItem,
  type Lead,
} from '../../types';

const DISPOSITIONS: CallDisposition[] = [
  'Interested',
  'Not Interested',
  'No Answer',
  'Busy',
  'Call Back Later',
  'Converted',
];

export function CallingPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [leads, setLeads] = useState<Lead[]>([]);
  const [loadingLeads, setLoadingLeads] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [leadHistory, setLeadHistory] = useState<{ calls: CallItem[]; notes: Lead['notes'] }>({
    calls: [],
    notes: [],
  });

  // Active simulated call state
  const [activeCall, setActiveCall] = useState<CallItem | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [startingCall, setStartingCall] = useState(false);
  const [endingCall, setEndingCall] = useState(false);
  const timerRef = useRef<number | null>(null);

  // Automatic Call Disposition Modal state (opens automatically when call ends)
  const [dispositionCall, setDispositionCall] = useState<CallItem | null>(null);
  const [disposition, setDisposition] = useState<CallDisposition>('Interested');
  const [callNotes, setCallNotes] = useState('');
  const [scheduleFollowUp, setScheduleFollowUp] = useState(false);
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpNotes, setFollowUpNotes] = useState('');
  const [submittingDisposition, setSubmittingDisposition] = useState(false);

  const loadLeads = useCallback(async () => {
    setLoadingLeads(true);
    try {
      const { data } = await api.get<{ leads: Lead[] }>('/leads', {
        params: { limit: 100, search: search || undefined },
      });
      setLeads(data.leads);
      const paramLeadId = searchParams.get('leadId');
      if (paramLeadId) {
        const match = data.leads.find((l) => l._id === paramLeadId);
        if (match) {
          setSelectedLead(match);
          return;
        }
      }
      setSelectedLead((prev) => {
        if (prev) {
          return data.leads.find((l) => l._id === prev._id) || data.leads[0] || null;
        }
        return data.leads[0] || null;
      });
    } catch (err) {
      showToast('error', 'Failed to load leads', extractErrorMessage(err));
    } finally {
      setLoadingLeads(false);
    }
  }, [search, searchParams, showToast]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const loadSelectedLeadHistory = useCallback(async (leadId: string) => {
    try {
      const { data } = await api.get<{ lead: Lead; calls: CallItem[] }>(`/leads/${leadId}`);
      setLeadHistory({ calls: data.calls, notes: data.lead.notes });
    } catch {
      setLeadHistory({ calls: [], notes: [] });
    }
  }, []);

  useEffect(() => {
    if (selectedLead) {
      void loadSelectedLeadHistory(selectedLead._id);
    }
  }, [selectedLead, loadSelectedLeadHistory]);

  // Live ticking duration timer during active simulated call
  useEffect(() => {
    if (activeCall) {
      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((s) => s + 1);
      }, 1000);
    } else if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
      }
    };
  }, [activeCall]);

  const handleStartCall = async (callType: 'Outgoing' | 'Incoming' = 'Outgoing') => {
    if (!selectedLead || activeCall) return;
    setStartingCall(true);
    try {
      const { data } = await api.post<{ call: CallItem }>('/calls/start', {
        leadId: selectedLead._id,
        callType,
      });
      setElapsedSeconds(0);
      setActiveCall(data.call);
      showToast(
        'info',
        'Simulated Call Initiated',
        `Calling ${selectedLead.customerName} via central line ${data.call.virtualNumberUsed}`,
      );
    } catch (err) {
      showToast('error', 'Unable to initiate call', extractErrorMessage(err));
    } finally {
      setStartingCall(false);
    }
  };

  const handleEndCall = async () => {
    if (!activeCall) return;
    setEndingCall(true);
    try {
      const { data } = await api.post<{ call: CallItem }>(`/calls/${activeCall._id}/end`, {
        durationSeconds: Math.max(1, elapsedSeconds),
      });
      setActiveCall(null);
      // Business rule #8: Automatically open Call Disposition form after disconnection
      setDispositionCall(data.call);
      setDisposition('Interested');
      setCallNotes('');
      setScheduleFollowUp(false);
      const defaultNext = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16);
      setFollowUpDate(defaultNext);
      setFollowUpNotes('');
    } catch (err) {
      showToast('error', 'Failed to end call', extractErrorMessage(err));
    } finally {
      setEndingCall(false);
    }
  };

  const handleSubmitDisposition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispositionCall) return;
    if (scheduleFollowUp && !followUpDate) {
      showToast('error', 'Follow-up date required', 'Please select a date and time for the scheduled follow-up.');
      return;
    }

    setSubmittingDisposition(true);
    try {
      await api.post(`/calls/${dispositionCall._id}/disposition`, {
        disposition,
        notes: callNotes.trim(),
        followUpDate: scheduleFollowUp ? followUpDate : undefined,
        followUpNotes: scheduleFollowUp ? followUpNotes.trim() : undefined,
      });
      showToast(
        'success',
        'Call Disposition Saved',
        `Lead status updated and call logged (${disposition}).`,
      );
      const leadIdToRefresh = dispositionCall.leadId;
      setDispositionCall(null);
      await loadLeads();
      await loadSelectedLeadHistory(leadIdToRefresh);
    } catch (err) {
      showToast('error', 'Failed to submit disposition', extractErrorMessage(err));
    } finally {
      setSubmittingDisposition(false);
    }
  };

  const handleSimulateIncoming = async () => {
    try {
      await api.post('/calls/simulate-incoming', {
        leadId: selectedLead?._id,
      });
      showToast('info', 'Simulated Incoming Event Sent', 'Incoming call alert triggered over Socket.IO.');
    } catch (err) {
      showToast('error', 'Simulation failed', extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Telecalling Workspace</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Simulated MVP calling console (Exotel / Plivo architecture ready) · Ext.{' '}
            <span className="font-mono font-semibold text-slate-700">{user?.extensionNumber}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSimulateIncoming()}
          className="inline-flex items-center gap-2 rounded border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <PhoneIncoming className="h-3.5 w-3.5 text-blue-600" />
          Simulate Incoming Call
        </button>
      </div>

      {/* Explicit Simulated Workflow Notice */}
      <div className="rounded-md border border-blue-200/80 bg-blue-50/50 px-4 py-3 flex items-center gap-3 text-xs text-blue-900">
        <Radio className="h-4 w-4 text-blue-600 shrink-0" />
        <p>
          <strong>Simulated Telephony Mode:</strong> Calls placed here execute the complete enterprise call lifecycle,
          timer, automatic post-call disposition, CRM synchronization, and notification workflow without requiring live
          PSTN credentials.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Queue: Accessible Leads */}
        <div className="lg:col-span-4 rounded-md border border-slate-200 bg-white overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">Calling Queue ({leads.length})</h3>
            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search queue..."
                aria-label="Search calling queue"
                className="w-full rounded border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {loadingLeads ? (
              <div className="p-4 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-14 rounded bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : leads.length === 0 ? (
              <p className="p-5 text-xs text-slate-500">No leads available in your calling queue.</p>
            ) : (
              leads.map((lead) => {
                const isSelected = selectedLead?._id === lead._id;
                return (
                  <button
                    key={lead._id}
                    type="button"
                    disabled={Boolean(activeCall)}
                    onClick={() => setSelectedLead(lead)}
                    className={`w-full text-left px-4 py-3 transition-colors disabled:opacity-60 ${
                      isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-sm font-semibold truncate ${isSelected ? 'text-blue-900' : 'text-slate-900'}`}>
                        {lead.customerName}
                      </p>
                      <StatusLabel value={lead.status} />
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{lead.companyName}</p>
                    <p className="text-xs font-mono text-slate-600 mt-1">{lead.phoneNumber}</p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Main Calling Console + Customer Interaction History */}
        <div className="lg:col-span-8 space-y-5">
          {!selectedLead ? (
            <EmptyState
              icon={PhoneCall}
              title="Select a customer lead to call"
              description="Choose any lead from your queue on the left to view customer context and start a simulated call."
            />
          ) : (
            <>
              {/* Active / Ready Dialer Panel */}
              <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-xl font-bold text-slate-900">{selectedLead.customerName}</h3>
                      <StatusLabel value={selectedLead.status} />
                      <StatusLabel value={selectedLead.priority} />
                    </div>
                    <p className="mt-1 text-sm text-slate-600 flex items-center gap-2 flex-wrap">
                      <Building2 className="h-4 w-4 text-slate-400 shrink-0" />
                      <span>{selectedLead.companyName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedLead.location}</span>
                      <span aria-hidden="true">·</span>
                      <span>Source: {selectedLead.leadSource}</span>
                    </p>
                    <div className="mt-3 flex items-center gap-4 flex-wrap text-xs text-slate-600">
                      <span className="font-mono text-sm font-semibold text-slate-900">{selectedLead.phoneNumber}</span>
                      <span className="truncate">{selectedLead.email || 'No email on file'}</span>
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        Assigned: <strong className="text-slate-800">{selectedLead.assignedEmployeeName}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Call Action / Live Timer Box */}
                  <div className="flex flex-col items-start xl:items-end gap-2 shrink-0">
                    {activeCall ? (
                      <div className="rounded-md bg-[#1B2A4A] text-white px-4 py-3.5 w-full sm:w-[240px] border border-slate-700">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs font-medium text-blue-200">
                            {activeCall.callStatus} ({activeCall.callType})
                          </span>
                          <span className="text-[11px] font-mono text-slate-300">Simulated</span>
                        </div>
                        <p
                          data-testid="active-call-timer"
                          className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-white"
                        >
                          {formatDuration(elapsedSeconds)}
                        </p>
                        <p className="mt-1 text-[11px] font-mono text-slate-300">
                          Line: {activeCall.virtualNumberUsed}
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleEndCall()}
                          disabled={endingCall}
                          className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
                        >
                          <PhoneOff className="h-3.5 w-3.5" />
                          {endingCall ? 'Disconnecting...' : 'End Call'}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleStartCall('Outgoing')}
                          disabled={startingCall}
                          className="inline-flex items-center gap-2 rounded bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
                        >
                          <PhoneCall className="h-4 w-4" />
                          {startingCall ? 'Connecting...' : 'Start Call'}
                        </button>
                        {searchParams.get('type') === 'Incoming' && (
                          <button
                            type="button"
                            onClick={() => void handleStartCall('Incoming')}
                            disabled={startingCall}
                            className="inline-flex items-center gap-2 rounded bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap"
                          >
                            <PhoneIncoming className="h-4 w-4" />
                            Answer Incoming
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Quick Context Bar */}
                <div className="bg-slate-50/70 px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    Previous Calls: <strong className="font-mono text-slate-900">{leadHistory.calls.length}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarClock className="h-3.5 w-3.5 text-slate-400" />
                    Next Follow-up:{' '}
                    <strong className="font-mono text-slate-900">
                      {selectedLead.nextFollowUpDate
                        ? new Date(selectedLead.nextFollowUpDate).toLocaleString()
                        : 'Not scheduled'}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Customer Interaction History */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="rounded-md border border-slate-200 bg-white p-5">
                  <h4 className="text-sm font-semibold text-slate-900 mb-3">
                    Customer Notes ({leadHistory.notes.length})
                  </h4>
                  {leadHistory.notes.length === 0 ? (
                    <p className="text-xs text-slate-500">No interaction notes yet. Submit a call disposition to log notes.</p>
                  ) : (
                    <div className="space-y-3 max-h-72 overflow-y-auto">
                      {leadHistory.notes.map((n) => (
                        <div key={n._id} className="rounded border border-slate-100 bg-slate-50/80 p-3 text-xs">
                          <p className="text-slate-800 leading-relaxed">{n.content}</p>
                          <p className="mt-1.5 text-[11px] text-slate-500">
                            {n.authorName} · {new Date(n.createdAt).toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-md border border-slate-200 bg-white p-5">
                  <h4 className="text-sm font-semibold text-slate-900 mb-3">
                    Recent Calls ({leadHistory.calls.length})
                  </h4>
                  {leadHistory.calls.length === 0 ? (
                    <p className="text-xs text-slate-500">No previous calls recorded for this customer.</p>
                  ) : (
                    <div className="space-y-3 max-h-72 overflow-y-auto">
                      {leadHistory.calls.map((c) => (
                        <div key={c._id} className="rounded border border-slate-100 p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              {c.callType} · <span className="font-mono">{formatDuration(c.durationSeconds)}</span>
                            </span>
                            <StatusLabel value={c.disposition || c.callStatus} />
                          </div>
                          {c.notes && <p className="mt-1 text-slate-600">{c.notes}</p>}
                          <p className="mt-1 text-[11px] text-slate-500">
                            {c.employeeName} · {new Date(c.startedAt).toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Mandatory Auto-Opened Call Disposition Modal */}
      <Modal
        open={Boolean(dispositionCall)}
        onClose={() => {}}
        closeDisabled
        title="Call Disposition Required"
        subtitle={
          dispositionCall
            ? `${dispositionCall.customerName} (${dispositionCall.customerPhone}) · Duration ${formatDuration(dispositionCall.durationSeconds)}`
            : undefined
        }
      >
        <form onSubmit={handleSubmitDisposition} className="space-y-4">
          <div>
            <label htmlFor="call-disposition" className="block text-xs font-semibold text-slate-700">
              Call Outcome / Disposition *
            </label>
            <select
              id="call-disposition"
              required
              value={disposition}
              onChange={(e) => {
                const next = e.target.value as CallDisposition;
                setDisposition(next);
                if (next === 'Call Back Later') {
                  setScheduleFollowUp(true);
                }
              }}
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {DISPOSITIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="call-notes" className="block text-xs font-semibold text-slate-700">
              Call Notes &amp; Customer Summary
            </label>
            <textarea
              id="call-notes"
              rows={3}
              value={callNotes}
              onChange={(e) => setCallNotes(e.target.value)}
              placeholder="Summarize key discussion points, pricing feedback, or next steps..."
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="rounded border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={scheduleFollowUp}
                onChange={(e) => setScheduleFollowUp(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              Schedule a Follow-up Reminder
            </label>

            {scheduleFollowUp && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label htmlFor="disp-followup-date" className="block text-xs font-medium text-slate-700">
                    Follow-up Date &amp; Time *
                  </label>
                  <input
                    id="disp-followup-date"
                    type="datetime-local"
                    required={scheduleFollowUp}
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-200 bg-white px-3 py-2 text-xs font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="disp-followup-notes" className="block text-xs font-medium text-slate-700">
                    Follow-up Agenda
                  </label>
                  <input
                    id="disp-followup-notes"
                    value={followUpNotes}
                    onChange={(e) => setFollowUpNotes(e.target.value)}
                    placeholder="e.g., Send quote & confirm demo"
                    className="mt-1 w-full rounded border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              disabled={submittingDisposition}
              className="rounded bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {submittingDisposition ? 'Saving to CRM...' : 'Save Call Disposition'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
