import { Router } from 'express';
import { store } from '../config/store';
import { requireAuth } from '../middleware/auth';
import {
  computeBranchPerformance,
  computeLiveMetrics,
  filterCallsByScope,
  filterFollowUpsByScope,
  filterLeadsByScope,
  getVisibleEmployeeIds,
} from '../utils/businessRules';
import { escapeCsvCell } from '../utils/security';

const router = Router();
router.use(requireAuth);

router.get('/dashboard', (req, res) => {
  const actor = req.user!;
  const visibleEmpIds = getVisibleEmployeeIds(actor, store.db.users);

  const scopedUsers = store.db.users.filter((u) => (visibleEmpIds === null ? true : visibleEmpIds.has(u._id)));
  const scopedBranches =
    actor.role === 'SUPER_ADMIN'
      ? store.db.branches
      : store.db.branches.filter((b) => b._id === actor.branchId);
  const scopedLeads = filterLeadsByScope(actor, store.db.leads, store.db.users);
  const scopedCalls = filterCallsByScope(actor, store.db.calls, store.db.users);
  const scopedFollowUps = filterFollowUpsByScope(actor, store.db.followUps, store.db.users);

  const metrics = computeLiveMetrics(scopedLeads, scopedCalls, scopedFollowUps);
  const branchPerformance = computeBranchPerformance(scopedBranches, store.db.users, scopedLeads, scopedCalls);

  // Monthly call activity & lead conversion trend (last 6 months, calculated from live DB records)
  const monthlyMap = new Map<
    string,
    { month: string; calls: number; incoming: number; outgoing: number; leads: number; conversions: number }
  >();
  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    monthlyMap.set(key, { month: label, calls: 0, incoming: 0, outgoing: 0, leads: 0, conversions: 0 });
  }

  for (const call of scopedCalls) {
    const key = call.startedAt.slice(0, 7);
    const bucket = monthlyMap.get(key);
    if (bucket) {
      bucket.calls += 1;
      if (call.callType === 'Incoming') bucket.incoming += 1;
      else bucket.outgoing += 1;
    }
  }
  for (const lead of scopedLeads) {
    const key = lead.createdAt.slice(0, 7);
    const bucket = monthlyMap.get(key);
    if (bucket) {
      bucket.leads += 1;
      if (lead.status === 'Converted') bucket.conversions += 1;
    }
  }

  // Incoming vs Outgoing call split
  const incomingCount = scopedCalls.filter((c) => c.callType === 'Incoming').length;
  const outgoingCount = scopedCalls.filter((c) => c.callType === 'Outgoing').length;
  const callDirectionSplit = [
    { name: 'Outgoing', value: outgoingCount },
    { name: 'Incoming', value: incomingCount },
  ];

  // Employee productivity (top performers in scope)
  const employeeProductivity = scopedUsers
    .filter((u) => u.role === 'EMPLOYEE' || u.role === 'TEAM_LEADER')
    .map((u) => {
      const empCalls = scopedCalls.filter((c) => c.employeeId === u._id);
      const empLeads = scopedLeads.filter((l) => l.assignedEmployeeId === u._id);
      const conversions = empLeads.filter((l) => l.status === 'Converted').length;
      const answered = empCalls.filter((c) => c.callStatus === 'Completed' || c.callStatus === 'Answered').length;
      return {
        employeeId: u._id,
        name: u.name,
        extension: u.extensionNumber,
        availability: u.availability,
        calls: empCalls.length,
        answeredCalls: answered,
        leads: empLeads.length,
        conversions,
        conversionRate: empLeads.length > 0 ? Number(((conversions / empLeads.length) * 100).toFixed(1)) : 0,
      };
    })
    .sort((a, b) => b.calls - a.calls)
    .slice(0, 8);

  // Recent calls
  const recentCalls = [...scopedCalls]
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
    .slice(0, 6)
    .map((c) => {
      const emp = store.db.users.find((u) => u._id === c.employeeId);
      const br = store.db.branches.find((b) => b._id === c.branchId);
      return {
        _id: c._id,
        customerName: c.customerName,
        customerPhone: c.customerPhone,
        employeeName: emp?.name || 'Unknown',
        branchName: br?.name || 'Unknown',
        callType: c.callType,
        callStatus: c.callStatus,
        durationSeconds: c.durationSeconds,
        disposition: c.disposition,
        startedAt: c.startedAt,
      };
    });

  // Pending / upcoming follow-ups
  const upcomingFollowUps = scopedFollowUps
    .filter((f) => f.status !== 'Completed')
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
    .slice(0, 6)
    .map((f) => {
      const emp = store.db.users.find((u) => u._id === f.employeeId);
      return {
        ...f,
        effectiveStatus:
          f.status === 'Pending' && new Date(f.scheduledAt).getTime() < Date.now() ? 'Overdue' : f.status,
        employeeName: emp?.name || 'Unknown',
      };
    });

  // Recent activities scoped by branch
  const recentActivities = store.db.activityLogs
    .filter((a) => (actor.role === 'SUPER_ADMIN' ? true : a.branchId === actor.branchId || a.actorId === actor._id))
    .slice(0, 8);

  res.json({
    summary: {
      totalBranches: scopedBranches.length,
      totalEmployees: scopedUsers.length,
      ...metrics,
    },
    charts: {
      monthlyActivity: Array.from(monthlyMap.values()),
      branchPerformance,
      callDirectionSplit,
      employeeProductivity,
    },
    recentCalls,
    upcomingFollowUps,
    recentActivities,
  });
});

router.get('/reports', (req, res) => {
  const actor = req.user!;
  const visibleEmpIds = getVisibleEmployeeIds(actor, store.db.users);
  const scopedUsers = store.db.users.filter((u) => (visibleEmpIds === null ? true : visibleEmpIds.has(u._id)));
  const scopedBranches =
    actor.role === 'SUPER_ADMIN'
      ? store.db.branches
      : store.db.branches.filter((b) => b._id === actor.branchId);
  const scopedLeads = filterLeadsByScope(actor, store.db.leads, store.db.users);
  const scopedCalls = filterCallsByScope(actor, store.db.calls, store.db.users);
  const scopedFollowUps = filterFollowUpsByScope(actor, store.db.followUps, store.db.users);

  const metrics = computeLiveMetrics(scopedLeads, scopedCalls, scopedFollowUps);
  const branchPerformance = computeBranchPerformance(scopedBranches, store.db.users, scopedLeads, scopedCalls);

  // Daily call statistics (last 7 days)
  const dailyStats: { day: string; total: number; answered: number; missed: number; failed: number }[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
    const dayCalls = scopedCalls.filter((c) => c.startedAt.slice(0, 10) === iso);
    dailyStats.push({
      day: label,
      total: dayCalls.length,
      answered: dayCalls.filter((c) => c.callStatus === 'Completed' || c.callStatus === 'Answered').length,
      missed: dayCalls.filter((c) => c.callStatus === 'Missed').length,
      failed: dayCalls.filter((c) => c.callStatus === 'Failed').length,
    });
  }

  // Weekly call statistics (last 4 weeks)
  const weeklyStats: { week: string; calls: number; conversions: number }[] = [];
  for (let w = 3; w >= 0; w -= 1) {
    const end = new Date();
    end.setDate(end.getDate() - w * 7);
    const start = new Date(end);
    start.setDate(end.getDate() - 6);
    const startMs = start.setHours(0, 0, 0, 0);
    const endMs = end.setHours(23, 59, 59, 999);
    const weekCalls = scopedCalls.filter((c) => {
      const t = new Date(c.startedAt).getTime();
      return t >= startMs && t <= endMs;
    });
    weeklyStats.push({
      week: `W${4 - w} (${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`,
      calls: weekCalls.length,
      conversions: weekCalls.filter((c) => c.disposition === 'Converted').length,
    });
  }

  // Lead status funnel breakdown
  const statuses = ['New', 'Assigned', 'Contacted', 'Interested', 'Follow-up Required', 'Converted', 'Not Interested', 'Lost'];
  const leadFunnel = statuses.map((s) => ({
    status: s,
    count: scopedLeads.filter((l) => l.status === s).length,
  }));

  // Employee-wise performance table
  const employeePerformance = scopedUsers
    .filter((u) => u.role === 'EMPLOYEE' || u.role === 'TEAM_LEADER')
    .map((u) => {
      const empCalls = scopedCalls.filter((c) => c.employeeId === u._id);
      const empLeads = scopedLeads.filter((l) => l.assignedEmployeeId === u._id);
      const empFollowUps = scopedFollowUps.filter((f) => f.employeeId === u._id);
      const branch = store.db.branches.find((b) => b._id === u.branchId);
      const answered = empCalls.filter((c) => c.callStatus === 'Completed' || c.callStatus === 'Answered').length;
      const conversions = empLeads.filter((l) => l.status === 'Converted').length;
      const avgDuration =
        empCalls.length > 0
          ? Math.round(empCalls.reduce((sum, c) => sum + c.durationSeconds, 0) / empCalls.length)
          : 0;
      return {
        employeeId: u._id,
        name: u.name,
        extension: u.extensionNumber,
        branchName: branch?.name || 'Organization',
        totalCalls: empCalls.length,
        answeredCalls: answered,
        avgDurationSeconds: avgDuration,
        assignedLeads: empLeads.length,
        conversions,
        conversionRate: empLeads.length > 0 ? Number(((conversions / empLeads.length) * 100).toFixed(1)) : 0,
        pendingFollowUps: empFollowUps.filter((f) => f.status !== 'Completed').length,
      };
    });

  res.json({
    metrics,
    dailyStats,
    weeklyStats,
    branchPerformance,
    employeePerformance,
    leadFunnel,
  });
});

router.get('/export/csv', (req, res) => {
  const actor = req.user!;
  const scopedBranches =
    actor.role === 'SUPER_ADMIN'
      ? store.db.branches
      : store.db.branches.filter((b) => b._id === actor.branchId);
  const scopedLeads = filterLeadsByScope(actor, store.db.leads, store.db.users);
  const scopedCalls = filterCallsByScope(actor, store.db.calls, store.db.users);
  const branchPerf = computeBranchPerformance(scopedBranches, store.db.users, scopedLeads, scopedCalls);

  const headers = [
    'Branch Name',
    'Branch Code',
    'Location',
    'Employees',
    'Total Leads',
    'Total Calls',
    'Answered Calls',
    'Conversions',
    'Conversion Rate (%)',
  ];

  const rows = branchPerf.map((b) =>
    [
      b.branchName,
      b.branchCode,
      b.location,
      b.employeeCount,
      b.totalLeads,
      b.totalCalls,
      b.answeredCalls,
      b.conversions,
      b.conversionRate,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="my-connect-analytics-report.csv"');
  res.send([headers.join(','), ...rows].join('\n'));
});

export default router;
