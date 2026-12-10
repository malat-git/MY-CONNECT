import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  PhoneCall,
  PhoneIncoming,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, extractErrorMessage } from '../../api/client';
import { StatCard } from '../../components/common/StatCard';
import { StatusLabel } from '../../components/common/StatusLabel';
import { TableSkeleton } from '../../components/common/TableSkeleton';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { formatDuration, type ActivityLogItem } from '../../types';

interface DashboardResponse {
  summary: {
    totalBranches: number;
    totalEmployees: number;
    totalCustomers: number;
    totalLeads: number;
    callsToday: number;
    totalCalls: number;
    answeredCalls: number;
    missedCalls: number;
    failedCalls: number;
    averageCallDurationSeconds: number;
    convertedLeads: number;
    conversionRate: number;
    pendingFollowUps: number;
    overdueFollowUps: number;
  };
  charts: {
    monthlyActivity: {
      month: string;
      calls: number;
      incoming: number;
      outgoing: number;
      leads: number;
      conversions: number;
    }[];
    branchPerformance: {
      branchId: string;
      branchName: string;
      branchCode: string;
      location: string;
      status: string;
      employeeCount: number;
      totalLeads: number;
      totalCalls: number;
      answeredCalls: number;
      conversions: number;
      conversionRate: number;
    }[];
    callDirectionSplit: { name: string; value: number }[];
    employeeProductivity: {
      employeeId: string;
      name: string;
      extension: string;
      availability: string;
      calls: number;
      answeredCalls: number;
      leads: number;
      conversions: number;
      conversionRate: number;
    }[];
  };
  recentCalls: {
    _id: string;
    customerName: string;
    customerPhone: string;
    employeeName: string;
    branchName: string;
    callType: 'Outgoing' | 'Incoming';
    callStatus: string;
    durationSeconds: number;
    disposition: string | null;
    startedAt: string;
  }[];
  upcomingFollowUps: {
    _id: string;
    leadId: string;
    customerName: string;
    employeeName: string;
    scheduledAt: string;
    notes: string;
    effectiveStatus: string;
  }[];
  recentActivities: ActivityLogItem[];
}

const PIE_COLORS = ['#2563EB', '#1B2A4A'];

export function DashboardPage() {
  const { user } = useAuth();
  const { refreshTrigger } = useSocket();
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [simulatingIncoming, setSimulatingIncoming] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await api.get<DashboardResponse>('/analytics/dashboard');
      setData(res.data);
    } catch (err) {
      showToast('error', 'Failed to load dashboard', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard, refreshTrigger]);

  const handleSimulateIncomingCall = async () => {
    setSimulatingIncoming(true);
    try {
      await api.post('/calls/simulate-incoming', {});
      showToast('info', 'Simulated Incoming Call Triggered', 'Delivered via Socket.IO real-time channel.');
    } catch (err) {
      showToast('error', 'Simulation failed', extractErrorMessage(err));
    } finally {
      setSimulatingIncoming(false);
    }
  };

  if (!user) return null;

  if (loading || !data) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 rounded-md border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
        <TableSkeleton rows={5} columns={5} />
      </div>
    );
  }

  const { summary, charts, recentCalls, upcomingFollowUps, recentActivities } = data;

  const isSuper = user.role === 'SUPER_ADMIN';
  const isBranch = user.role === 'BRANCH_ADMIN';
  const isTL = user.role === 'TEAM_LEADER';
  const isEmp = user.role === 'EMPLOYEE';

  const leadsPath = isSuper
    ? '/super-admin/leads'
    : isBranch
      ? '/branch-admin/leads'
      : isTL
        ? '/team-leader/leads'
        : '/employee/leads';

  const callsPath = isSuper
    ? '/super-admin/calls'
    : isBranch
      ? '/branch-admin/calls'
      : isTL
        ? '/team-leader/calls'
        : '/employee/calls';

  const followUpsPath = isSuper
    ? '/super-admin/followups'
    : isBranch
      ? '/branch-admin/followups'
      : isTL
        ? '/team-leader/followups'
        : '/employee/followups';

  return (
    <div className="space-y-5">
      {/* Page Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            {isSuper && 'Super Admin Dashboard'}
            {isBranch && `${user.branchName} — Branch Dashboard`}
            {isTL && 'Team Leader Dashboard'}
            {isEmp && `Welcome, ${user.name}`}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Live database summary · Scope: {user.branchName}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {(isEmp || isSuper) && (
            <button
              type="button"
              onClick={handleSimulateIncomingCall}
              disabled={simulatingIncoming}
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <PhoneIncoming className="h-3.5 w-3.5 text-blue-600" />
              {simulatingIncoming ? 'Dispatching...' : 'Simulate Incoming Call'}
            </button>
          )}
          {isEmp ? (
            <Link
              to="/employee/calling"
              className="inline-flex items-center gap-1.5 rounded bg-[#2563EB] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              Open Calling Desk
            </Link>
          ) : (
            <Link
              to={leadsPath}
              className="inline-flex items-center gap-1.5 rounded bg-[#2563EB] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              Manage Leads
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Top KPI Grid (6 metrics for Super Admin, 4-6 scoped metrics for others) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {isSuper && (
          <StatCard
            label="Total Branches"
            value={summary.totalBranches}
            subtext="Active locations"
            icon={Building2}
            accent="navy"
          />
        )}
        {!isEmp && (
          <StatCard
            label={isTL ? 'Team Members' : 'Total Employees'}
            value={summary.totalEmployees}
            subtext="Unique extensions"
            icon={Users}
            accent="indigo"
          />
        )}
        <StatCard
          label="Total Customers"
          value={summary.totalCustomers}
          subtext="Unique accounts"
          icon={UserCheck}
          accent="blue"
        />
        <StatCard
          label={isEmp ? 'My Assigned Leads' : 'Total Leads'}
          value={summary.totalLeads}
          subtext={`${summary.conversionRate}% conversion`}
          icon={TrendingUp}
          accent="blue"
        />
        <StatCard
          label="Calls Today"
          value={summary.callsToday}
          subtext={`${summary.totalCalls} total logged`}
          icon={PhoneCall}
          accent="indigo"
        />
        <StatCard
          label="Total Conversions"
          value={summary.convertedLeads}
          subtext={`Avg call ${formatDuration(summary.averageCallDurationSeconds)}`}
          icon={CheckCircle2}
          accent="emerald"
        />
        {(isEmp || isBranch || isTL) && (
          <StatCard
            label="Pending Follow-ups"
            value={summary.pendingFollowUps}
            subtext={summary.overdueFollowUps > 0 ? `${summary.overdueFollowUps} overdue` : 'On schedule'}
            icon={CalendarClock}
            accent={summary.overdueFollowUps > 0 ? 'amber' : 'blue'}
          />
        )}
      </div>

      {/* Charts Row 1: Monthly Call Activity & Lead Conversion Trends + Incoming vs Outgoing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-md border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Monthly Call Activity &amp; Conversion Trends</h3>
              <p className="text-xs text-slate-500">6-month rolling call volume vs converted leads</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.monthlyActivity} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="calls"
                  name="Total Calls"
                  stroke="#2563EB"
                  fill="#DBEAFE"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="conversions"
                  name="Conversions"
                  stroke="#1B2A4A"
                  fill="#E2E8F0"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-md border border-slate-200 bg-white p-5 flex flex-col">
          <h3 className="text-sm font-semibold text-slate-900">Incoming vs Outgoing Calls</h3>
          <p className="text-xs text-slate-500 mb-4">Direction split across central lines</p>
          <div className="h-52 w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.callDirectionSplit}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {charts.callDirectionSplit.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-center">
            <div>
              <p className="text-xs text-slate-500">Outgoing</p>
              <p className="text-base font-bold font-mono text-slate-900 tabular-nums">
                {charts.callDirectionSplit[0]?.value ?? 0}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Incoming</p>
              <p className="text-base font-bold font-mono text-slate-900 tabular-nums">
                {charts.callDirectionSplit[1]?.value ?? 0}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Branch-wise Performance + Employee Productivity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {isSuper && (
          <div className="lg:col-span-6 rounded-md border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">Branch-Wise Performance</h3>
            <p className="text-xs text-slate-500 mb-4">Calls, leads, and conversions per branch</p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.branchPerformance} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="location" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="totalLeads" name="Leads" fill="#1E293B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="totalCalls" name="Calls" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="conversions" name="Conversions" fill="#1B2A4A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        <div className={`${isSuper ? 'lg:col-span-6' : 'lg:col-span-12'} rounded-md border border-slate-200 bg-white p-5`}>
          <h3 className="text-sm font-semibold text-slate-900">Employee Productivity</h3>
          <p className="text-xs text-slate-500 mb-4">Logged calls and conversions per telecaller</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.employeeProductivity} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="calls" name="Calls" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="conversions" name="Conversions" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Super Admin Branch Performance Table */}
      {isSuper && (
        <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Branch Performance Overview</h3>
              <p className="text-xs text-slate-500">Top-performing branches ranked by live conversion rate</p>
            </div>
            <Link
              to="/super-admin/branches"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              Manage Branches
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-5">Branch</th>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4 text-right">Employees</th>
                  <th className="py-3 px-4 text-right">Leads</th>
                  <th className="py-3 px-4 text-right">Calls</th>
                  <th className="py-3 px-4 text-right">Conversions</th>
                  <th className="py-3 px-5 text-right">Conv. Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {[...charts.branchPerformance]
                  .sort((a, b) => b.conversionRate - a.conversionRate)
                  .map((b) => (
                    <tr key={b.branchId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5">
                        <p className="font-semibold text-slate-900">{b.branchName}</p>
                        <p className="text-xs text-slate-500">{b.location}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600">{b.branchCode}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{b.employeeCount}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{b.totalLeads}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{b.totalCalls}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {b.conversions}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-blue-700">
                        {b.conversionRate}%
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bottom 3-Column Operational Feed: Recent Calls, Pending Follow-ups, Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Recent Calls */}
        <div className="rounded-md border border-slate-200 bg-white overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Recent Calls</h3>
            <Link to={callsPath} className="text-xs font-semibold text-blue-600 hover:text-blue-700">
              View All
            </Link>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {recentCalls.length === 0 ? (
              <p className="p-5 text-xs text-slate-500">No calls logged yet in this scope.</p>
            ) : (
              recentCalls.map((call) => (
                <div key={call._id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{call.customerName}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {call.employeeName} · {call.callType} · <span className="font-mono">{formatDuration(call.durationSeconds)}</span>
                    </p>
                  </div>
                  <StatusLabel value={call.disposition || call.callStatus} />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Pending Follow-ups */}
        <div className="rounded-md border border-slate-200 bg-white overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Pending Follow-ups</h3>
            <Link to={followUpsPath} className="text-xs font-semibold text-blue-600 hover:text-blue-700">
              View All
            </Link>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {upcomingFollowUps.length === 0 ? (
              <p className="p-5 text-xs text-slate-500">All follow-ups are completed.</p>
            ) : (
              upcomingFollowUps.map((f) => (
                <div key={f._id} className="px-5 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{f.customerName}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {f.employeeName} · {new Date(f.scheduledAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <StatusLabel value={f.effectiveStatus} />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Activities */}
        <div className="rounded-md border border-slate-200 bg-white overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">Recent Activities</h3>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {recentActivities.length === 0 ? (
              <p className="p-5 text-xs text-slate-500">No recent activities recorded.</p>
            ) : (
              recentActivities.map((act) => (
                <div key={act._id} className="px-5 py-3">
                  <p className="text-xs font-medium text-slate-900 leading-snug">{act.summary}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {act.actorName} · {new Date(act.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
