import type {
  BranchRecord,
  CallDisposition,
  CallRecord,
  FollowUpRecord,
  LeadPriority,
  LeadRecord,
  LeadStatus,
  UserRecord,
  UserRole,
  VirtualNumberConfig,
} from '../types';

/**
 * Generates a unique enterprise branch code based on city/location and existing codes.
 * Format: MC-<3-LETTER-PREFIX>-<3-DIGIT-SEQ>
 */
export function generateBranchCode(location: string, existingCodes: string[]): string {
  const cleaned = location.replace(/[^a-zA-Z]/g, '').toUpperCase();
  const prefix = (cleaned.slice(0, 3) || 'BRN').padEnd(3, 'X');
  const existingSet = new Set(existingCodes.map((c) => c.toUpperCase()));

  let seq = 1;
  while (seq < 9999) {
    const candidate = `MC-${prefix}-${String(seq).padStart(3, '0')}`;
    if (!existingSet.has(candidate)) {
      return candidate;
    }
    seq += 1;
  }
  return `MC-${prefix}-${Date.now().toString().slice(-4)}`;
}

/**
 * Generates a unique 4-digit employee extension number starting from 1001.
 */
export function generateUniqueExtension(existingExtensions: string[]): string {
  const used = new Set(existingExtensions.map((e) => e.trim()));
  for (let ext = 1001; ext <= 9999; ext += 1) {
    const candidate = String(ext);
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  throw new Error('Extension pool exhausted');
}

/**
 * Generates a unique Employee ID (e.g., EMP-1042).
 */
export function generateEmployeeId(existingIds: string[]): string {
  const used = new Set(existingIds.map((id) => id.toUpperCase()));
  let num = 1001;
  while (num < 99999) {
    const candidate = `EMP-${num}`;
    if (!used.has(candidate)) {
      return candidate;
    }
    num += 1;
  }
  return `EMP-${Date.now().toString().slice(-5)}`;
}

/**
 * Maps a call disposition to the authoritative Lead Status update.
 */
export function mapDispositionToLeadStatus(disposition: CallDisposition, hasFollowUp: boolean): LeadStatus {
  switch (disposition) {
    case 'Converted':
      return 'Converted';
    case 'Interested':
      return hasFollowUp ? 'Follow-up Required' : 'Interested';
    case 'Not Interested':
      return 'Not Interested';
    case 'Call Back Later':
      return 'Follow-up Required';
    case 'No Answer':
    case 'Busy':
      return hasFollowUp ? 'Follow-up Required' : 'Contacted';
  }
}

/**
 * Business rule #2: Organization must maintain strictly TWO central virtual numbers.
 */
export function validateCentralVirtualNumbers(numbers: unknown): { valid: boolean; error?: string } {
  if (!Array.isArray(numbers) || numbers.length !== 2) {
    return {
      valid: false,
      error: 'Organization telephony policy requires exactly two central virtual numbers.',
    };
  }

  const seen = new Set<string>();
  for (const item of numbers as VirtualNumberConfig[]) {
    if (!item || typeof item.number !== 'string' || typeof item.label !== 'string') {
      return { valid: false, error: 'Each central virtual number must include a valid label and number.' };
    }
    const normalized = item.number.replace(/[\s\-()]/g, '');
    if (!/^\+?\d{8,15}$/.test(normalized)) {
      return {
        valid: false,
        error: `Invalid virtual number format: "${item.number}". Use E.164 or 8-15 digit phone format.`,
      };
    }
    if (seen.has(normalized)) {
      return { valid: false, error: 'Both central virtual numbers must be distinct.' };
    }
    seen.add(normalized);
  }
  return { valid: true };
}

/**
 * Business rule #7: Employees must NEVER access call recordings.
 * Only SUPER_ADMIN and BRANCH_ADMIN are authorized administrators for recording metadata.
 */
export function canAccessCallRecording(role: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'BRANCH_ADMIN';
}

/**
 * Enforces strict data visibility isolation across roles:
 * - SUPER_ADMIN: organization-wide
 * - BRANCH_ADMIN: strictly own branch
 * - TEAM_LEADER: strictly own team members + self
 * - EMPLOYEE: strictly own records
 */
export function getVisibleEmployeeIds(
  actor: Pick<UserRecord, '_id' | 'role' | 'branchId'>,
  allUsers: Pick<UserRecord, '_id' | 'role' | 'branchId' | 'teamLeaderId'>[],
): Set<string> | null {
  if (actor.role === 'SUPER_ADMIN') {
    return null; // unrestricted
  }
  if (actor.role === 'BRANCH_ADMIN') {
    return new Set(allUsers.filter((u) => u.branchId === actor.branchId).map((u) => u._id));
  }
  if (actor.role === 'TEAM_LEADER') {
    return new Set(
      allUsers
        .filter((u) => u._id === actor._id || (u.teamLeaderId === actor._id && u.branchId === actor.branchId))
        .map((u) => u._id),
    );
  }
  return new Set([actor._id]);
}

export function filterLeadsByScope(
  actor: Pick<UserRecord, '_id' | 'role' | 'branchId'>,
  leads: LeadRecord[],
  allUsers: Pick<UserRecord, '_id' | 'role' | 'branchId' | 'teamLeaderId'>[],
): LeadRecord[] {
  if (actor.role === 'SUPER_ADMIN') return leads;
  if (actor.role === 'BRANCH_ADMIN') {
    return leads.filter((l) => l.branchId === actor.branchId);
  }
  const visibleIds = getVisibleEmployeeIds(actor, allUsers);
  return leads.filter(
    (l) => l.branchId === actor.branchId && l.assignedEmployeeId !== null && visibleIds?.has(l.assignedEmployeeId),
  );
}

export function filterCallsByScope(
  actor: Pick<UserRecord, '_id' | 'role' | 'branchId'>,
  calls: CallRecord[],
  allUsers: Pick<UserRecord, '_id' | 'role' | 'branchId' | 'teamLeaderId'>[],
): CallRecord[] {
  if (actor.role === 'SUPER_ADMIN') return calls;
  if (actor.role === 'BRANCH_ADMIN') {
    return calls.filter((c) => c.branchId === actor.branchId);
  }
  const visibleIds = getVisibleEmployeeIds(actor, allUsers);
  return calls.filter((c) => c.branchId === actor.branchId && visibleIds?.has(c.employeeId));
}

export function filterFollowUpsByScope(
  actor: Pick<UserRecord, '_id' | 'role' | 'branchId'>,
  followUps: FollowUpRecord[],
  allUsers: Pick<UserRecord, '_id' | 'role' | 'branchId' | 'teamLeaderId'>[],
): FollowUpRecord[] {
  if (actor.role === 'SUPER_ADMIN') return followUps;
  if (actor.role === 'BRANCH_ADMIN') {
    return followUps.filter((f) => f.branchId === actor.branchId);
  }
  const visibleIds = getVisibleEmployeeIds(actor, allUsers);
  return followUps.filter((f) => f.branchId === actor.branchId && visibleIds?.has(f.employeeId));
}

/**
 * Calculates live metrics strictly from actual database records (Rule #12: zero hardcoded fake stats).
 */
export interface ComputedMetrics {
  totalCalls: number;
  callsToday: number;
  answeredCalls: number;
  missedCalls: number;
  failedCalls: number;
  averageCallDurationSeconds: number;
  totalLeads: number;
  totalCustomers: number;
  convertedLeads: number;
  conversionRate: number;
  pendingFollowUps: number;
  overdueFollowUps: number;
}

export function computeLiveMetrics(
  leads: LeadRecord[],
  calls: CallRecord[],
  followUps: FollowUpRecord[],
  now: Date = new Date(),
): ComputedMetrics {
  const todayStr = now.toISOString().slice(0, 10);

  const totalCalls = calls.length;
  const callsToday = calls.filter((c) => c.startedAt.slice(0, 10) === todayStr).length;
  const answeredCalls = calls.filter((c) => c.callStatus === 'Answered' || c.callStatus === 'Completed').length;
  const missedCalls = calls.filter((c) => c.callStatus === 'Missed').length;
  const failedCalls = calls.filter((c) => c.callStatus === 'Failed').length;

  const completedDurations = calls.filter((c) => c.durationSeconds > 0).map((c) => c.durationSeconds);
  const averageCallDurationSeconds =
    completedDurations.length > 0
      ? Math.round(completedDurations.reduce((acc, s) => acc + s, 0) / completedDurations.length)
      : 0;

  const totalLeads = leads.length;
  const uniqueCustomers = new Set(leads.map((l) => l.phoneNumber.trim().toLowerCase())).size;
  const convertedLeads = leads.filter((l) => l.status === 'Converted').length;
  const conversionRate = totalLeads > 0 ? Number(((convertedLeads / totalLeads) * 100).toFixed(1)) : 0;

  const pendingFollowUps = followUps.filter((f) => f.status === 'Pending' || f.status === 'Rescheduled').length;
  const overdueFollowUps = followUps.filter(
    (f) => f.status === 'Overdue' || (f.status === 'Pending' && new Date(f.scheduledAt).getTime() < now.getTime()),
  ).length;

  return {
    totalCalls,
    callsToday,
    answeredCalls,
    missedCalls,
    failedCalls,
    averageCallDurationSeconds,
    totalLeads,
    totalCustomers: uniqueCustomers,
    convertedLeads,
    conversionRate,
    pendingFollowUps,
    overdueFollowUps,
  };
}

/**
 * Computes per-branch live performance statistics from real records.
 */
export function computeBranchPerformance(
  branches: BranchRecord[],
  users: UserRecord[],
  leads: LeadRecord[],
  calls: CallRecord[],
) {
  return branches.map((branch) => {
    const branchUsers = users.filter((u) => u.branchId === branch._id);
    const branchLeads = leads.filter((l) => l.branchId === branch._id);
    const branchCalls = calls.filter((c) => c.branchId === branch._id);
    const conversions = branchLeads.filter((l) => l.status === 'Converted').length;
    const conversionRate = branchLeads.length > 0 ? Number(((conversions / branchLeads.length) * 100).toFixed(1)) : 0;
    const answered = branchCalls.filter((c) => c.callStatus === 'Completed' || c.callStatus === 'Answered').length;

    return {
      branchId: branch._id,
      branchName: branch.name,
      branchCode: branch.code,
      location: branch.location,
      status: branch.status,
      employeeCount: branchUsers.length,
      totalLeads: branchLeads.length,
      totalCalls: branchCalls.length,
      answeredCalls: answered,
      conversions,
      conversionRate,
    };
  });
}

/**
 * Normalizes and validates raw rows imported from CSV/Excel files into Lead payload candidates.
 */
const VALID_PRIORITIES: LeadPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

export function normalizeImportedLeadRow(raw: Record<string, unknown>): {
  valid: boolean;
  data?: {
    customerName: string;
    phoneNumber: string;
    email: string;
    companyName: string;
    location: string;
    leadSource: string;
    priority: LeadPriority;
  };
  error?: string;
} {
  const get = (...keys: string[]) => {
    for (const k of keys) {
      const entry = Object.entries(raw).find(([rk]) => rk.trim().toLowerCase() === k.toLowerCase());
      if (entry && entry[1] !== undefined && entry[1] !== null && String(entry[1]).trim() !== '') {
        return String(entry[1]).trim();
      }
    }
    return '';
  };

  const customerName = get('customerName', 'Customer Name', 'name', 'Customer');
  const phoneNumber = get('phoneNumber', 'Phone Number', 'phone', 'Mobile');
  const email = get('email', 'Email', 'Email Address');
  const companyName = get('companyName', 'Company Name', 'company', 'Organization') || 'Independent';
  const location = get('location', 'Location', 'City') || 'Unspecified';
  const leadSource = get('leadSource', 'Lead Source', 'Source') || 'CSV Import';
  const rawPriority = get('priority', 'Priority');
  const priority = VALID_PRIORITIES.includes(rawPriority as LeadPriority)
    ? (rawPriority as LeadPriority)
    : 'Medium';

  if (!customerName || !phoneNumber) {
    return { valid: false, error: 'Missing required Customer Name or Phone Number' };
  }

  return {
    valid: true,
    data: { customerName, phoneNumber, email, companyName, location, leadSource, priority },
  };
}
