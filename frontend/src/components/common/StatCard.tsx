import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  accent?: 'navy' | 'blue' | 'indigo' | 'emerald' | 'amber';
}

const ACCENT_STYLES = {
  navy: 'bg-[#EEF2F7] text-[#1B2A4A]',
  blue: 'bg-blue-50 text-blue-700',
  indigo: 'bg-sky-50 text-sky-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
};

export function StatCard({ label, value, subtext, icon: Icon, accent = 'blue' }: StatCardProps) {
  return (
    <div className="rounded-md border border-slate-200 bg-white p-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-600">{label}</p>
        <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">{value}</p>
        {subtext && <p className="mt-1 text-xs text-slate-500 truncate">{subtext}</p>}
      </div>
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded ${ACCENT_STYLES[accent]}`}>
        <Icon className="h-4 w-4" />
      </div>
    </div>
  );
}
