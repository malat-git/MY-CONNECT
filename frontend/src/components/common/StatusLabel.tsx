import React from 'react';

const TONE_MAP: Record<string, string> = {
  // Lead & Follow-up & Call statuses
  Active: 'text-emerald-700 bg-emerald-50/80 border-emerald-200/70',
  Completed: 'text-emerald-700 bg-emerald-50/80 border-emerald-200/70',
  Answered: 'text-emerald-700 bg-emerald-50/80 border-emerald-200/70',
  Converted: 'text-emerald-700 bg-emerald-50/80 border-emerald-200/70',
  ONLINE: 'text-emerald-700 bg-emerald-50/80 border-emerald-200/70',

  Interested: 'text-blue-700 bg-blue-50/80 border-blue-200/70',
  Assigned: 'text-blue-700 bg-blue-50/80 border-blue-200/70',
  Calling: 'text-blue-700 bg-blue-50/80 border-blue-200/70',
  ON_CALL: 'text-indigo-700 bg-indigo-50/80 border-indigo-200/70',
  New: 'text-indigo-700 bg-indigo-50/80 border-indigo-200/70',

  'Follow-up Required': 'text-amber-700 bg-amber-50/80 border-amber-200/70',
  'Call Back Later': 'text-amber-700 bg-amber-50/80 border-amber-200/70',
  Pending: 'text-amber-700 bg-amber-50/80 border-amber-200/70',
  Rescheduled: 'text-amber-700 bg-amber-50/80 border-amber-200/70',
  AWAY: 'text-amber-700 bg-amber-50/80 border-amber-200/70',
  High: 'text-amber-700 bg-amber-50/80 border-amber-200/70',
  Contacted: 'text-slate-700 bg-slate-100 border-slate-200',

  Overdue: 'text-red-700 bg-red-50/80 border-red-200/70',
  Failed: 'text-red-700 bg-red-50/80 border-red-200/70',
  Missed: 'text-red-700 bg-red-50/80 border-red-200/70',
  Lost: 'text-red-700 bg-red-50/80 border-red-200/70',
  'Not Interested': 'text-red-700 bg-red-50/80 border-red-200/70',
  Urgent: 'text-red-700 bg-red-50/80 border-red-200/70',
  Busy: 'text-red-700 bg-red-50/80 border-red-200/70',
  'No Answer': 'text-slate-600 bg-slate-100 border-slate-200',

  Inactive: 'text-slate-600 bg-slate-100 border-slate-200',
  OFFLINE: 'text-slate-500 bg-slate-100 border-slate-200',
  Low: 'text-slate-600 bg-slate-100 border-slate-200',
  Medium: 'text-slate-700 bg-slate-100 border-slate-200',
};

export function StatusLabel({ value }: { value: string }) {
  const cls = TONE_MAP[value] || 'text-slate-700 bg-slate-100 border-slate-200';
  const display = value.replace(/_/g, ' ');
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${cls}`}>
      {display}
    </span>
  );
}
