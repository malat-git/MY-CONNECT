import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  PhoneCall,
  PhoneMissed,
  PhoneOff,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, downloadAuthenticatedCsv, extractErrorMessage } from '../../api/client';
import { StatCard } from '../../components/common/StatCard';
import { TableSkeleton } from '../../components/common/TableSkeleton';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { formatDuration } from '../../types';

interface ReportsResponse {
  metrics: {
    totalCalls: number;
    callsToday: number;
    answeredCalls: number;
    missedCalls: number;
    failedCalls: number;
    averageCallDurationSeconds: number;
    totalLeads: number;
    convertedLeads: number;
    conversionRate: number;
    pendingFollowUps: number;
  };
  dailyStats: { day: string; total: number; answered: number; missed: number; failed: number }[];
  weeklyStats: { week: string; calls: number; conversions: number }[];
  branchPerformance: {
    branchId: string;
    branchName: string;
    branchCode: string;
    location: string;
    employeeCount: number;
    totalLeads: number;
    totalCalls: number;
    answeredCalls: number;
    conversions: number;
    conversionRate: number;
  }[];
  employeePerformance: {
    employeeId: string;
    name: string;
    extension: string;
    branchName: string;
    totalCalls: number;
    answeredCalls: number;
    avgDurationSeconds: number;
    assignedLeads: number;
    conversions: number;
    conversionRate: number;
    pendingFollowUps: number;
  }[];
  leadFunnel: { status: string; count: number }[];
}

export function AnalyticsPage() {
  const { user } = useAuth();
  const { refreshTrigger } = useSocket();
  const { showToast } = useToast();
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReports = useCallback(async () => {
    try {
      const res = await api.get<ReportsResponse>('/analytics/reports');
      setData(res.data);
    } catch (err) {
      showToast('error', 'Failed to load analytics', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadReports();
  }, [loadReports, refreshTrigger]);

  const handleExportCsv = async () => {
    try {
      await downloadAuthenticatedCsv('/analytics/export/csv', 'my-connect-analytics-report.csv');
      showToast('success', 'Report Exported', 'Analytics CSV downloaded.');
    } catch (err) {
      showToast('error', 'Export failed', extractErrorMessage(err));
    }
  };

  if (loading || !data) {
    return <TableSkeleton rows={6} columns={6} />;
  }

  const { metrics, dailyStats, weeklyStats, branchPerformance, employeePerformance, leadFunnel } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Analytics &amp; Performance Reports</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time operational intelligence derived strictly from live database records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleExportCsv()}
          className="inline-flex items-center gap-2 rounded bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          Export Report CSV
        </button>
      </div>

      {/* 9 Required Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard label="Total Calls" value={metrics.totalCalls} icon={PhoneCall} accent="navy" />
        <StatCard label="Answered Calls" value={metrics.answeredCalls} icon={CheckCircle2} accent="emerald" />
        <StatCard label="Missed Calls" value={metrics.missedCalls} icon={PhoneMissed} accent="amber" />
        <StatCard label="Failed Calls" value={metrics.failedCalls} icon={PhoneOff} accent="amber" />
        <StatCard
          label="Avg Call Duration"
          value={formatDuration(metrics.averageCallDurationSeconds)}
          icon={Clock}
          accent="indigo"
        />
        <StatCard label="Total Leads" value={metrics.totalLeads} icon={Users} accent="blue" />
        <StatCard label="Converted Leads" value={metrics.convertedLeads} icon={TrendingUp} accent="emerald" />
        <StatCard label="Conversion Rate" value={`${metrics.conversionRate}%`} icon={TrendingUp} accent="blue" />
        <StatCard label="Pending Follow-ups" value={metrics.pendingFollowUps} icon={CalendarClock} accent="indigo" />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-md border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">Daily Call Statistics (Last 7 Days)</h3>
          <p className="text-xs text-slate-500 mb-4">Answered, missed, and failed breakdown</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyStats} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="answered" name="Answered" stackId="a" fill="#2563EB" />
                <Bar dataKey="missed" name="Missed" stackId="a" fill="#F59E0B" />
                <Bar dataKey="failed" name="Failed" stackId="a" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">Weekly Call &amp; Conversion Trend</h3>
          <p className="text-xs text-slate-500 mb-4">4-week operational velocity</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weeklyStats} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="calls" name="Total Calls" stroke="#2563EB" strokeWidth={2.5} />
                <Line type="monotone" dataKey="conversions" name="Conversions" stroke="#10B981" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">Lead Conversion Funnel Analysis</h3>
          <p className="text-xs text-slate-500 mb-4">Distribution across CRM pipeline stages</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={leadFunnel} layout="vertical" margin={{ top: 4, right: 16, left: 32, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis dataKey="status" type="category" width={110} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip />
                <Bar dataKey="count" name="Leads" fill="#1B2A4A" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            {user?.role === 'SUPER_ADMIN' ? 'Branch-Wise Conversion Comparison' : 'Branch Performance Summary'}
          </h3>
          <p className="text-xs text-slate-500 mb-4">Leads vs Conversions per branch</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchPerformance} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="location" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="totalLeads" name="Total Leads" fill="#0F172A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="conversions" name="Converted" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Employee Performance Table */}
      <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Employee-Wise Performance Breakdown</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold text-slate-500">
                <th className="py-3 px-5">Employee</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4 text-right">Calls</th>
                <th className="py-3 px-4 text-right">Answered</th>
                <th className="py-3 px-4 text-right">Avg Duration</th>
                <th className="py-3 px-4 text-right">Leads</th>
                <th className="py-3 px-4 text-right">Conversions</th>
                <th className="py-3 px-5 text-right">Conv. Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {employeePerformance.map((emp) => (
                <tr key={emp.employeeId} className="hover:bg-slate-50/70">
                  <td className="py-3 px-5">
                    <p className="font-semibold text-slate-900">{emp.name}</p>
                    <p className="text-xs font-mono text-slate-500">Ext. {emp.extension}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{emp.branchName}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{emp.totalCalls}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{emp.answeredCalls}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatDuration(emp.avgDurationSeconds)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{emp.assignedLeads}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                    {emp.conversions}
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-blue-700">
                    {emp.conversionRate}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
