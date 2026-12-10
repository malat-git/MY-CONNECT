export type UserRole = 'SUPER_ADMIN' | 'BRANCH_ADMIN' | 'TEAM_LEADER' | 'EMPLOYEE';
export type AvailabilityStatus = 'ONLINE' | 'ON_CALL' | 'AWAY' | 'OFFLINE';

export type LeadStatus =
  | 'New'
  | 'Assigned'
  | 'Contacted'
  | 'Interested'
  | 'Not Interested'
  | 'Follow-up Required'
  | 'Converted'
  | 'Lost';

export type LeadPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type CallDisposition =
  | 'Interested'
  | 'Not Interested'
  | 'No Answer'
  | 'Busy'
  | 'Call Back Later'
  | 'Converted';

export type FollowUpStatus = 'Pending' | 'Completed' | 'Overdue' | 'Rescheduled';

export interface AuthUser {
  _id: string;
  name: string;
  employeeId: string;
  email: string;
  phone: string;
  role: UserRole;
  branchId: string | null;
  branchName: string;
  branchCode: string | null;
  departmentId: string | null;
  departmentName: string;
  teamLeaderId: string | null;
  teamLeaderName: string | null;
  designation: string;
  extensionNumber: string;
  joiningDate: string;
  status: 'Active' | 'Inactive';
  availability: AvailabilityStatus;
  createdAt: string;
  stats?: {
    assignedLeads: number;
    totalCalls: number;
    answeredCalls?: number;
    conversions: number;
    pendingFollowUps?: number;
  };
}

export interface Branch {
  _id: string;
  name: string;
  code: string;
  location: string;
  address: string;
  contactNumber: string;
  branchAdminId: string | null;
  branchAdminName: string;
  branchAdminEmail?: string | null;
  status: 'Active' | 'Inactive';
  employeeCount: number;
  totalLeads: number;
  totalCalls: number;
  conversions: number;
  conversionRate: number;
  createdAt: string;
}

export interface Department {
  _id: string;
  name: string;
  code: string;
  description: string;
  status: 'Active' | 'Inactive';
  employeeCount: number;
  createdAt: string;
}

export interface LeadNote {
  _id: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface Lead {
  _id: string;
  customerName: string;
  phoneNumber: string;
  email: string;
  companyName: string;
  location: string;
  leadSource: string;
  assignedEmployeeId: string | null;
  assignedEmployeeName: string;
  assignedEmployeeExtension: string | null;
  branchId: string;
  branchName: string;
  branchCode: string;
  status: LeadStatus;
  priority: LeadPriority;
  nextFollowUpDate: string | null;
  notes: LeadNote[];
  callCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CallItem {
  _id: string;
  leadId: string;
  customerName: string;
  customerPhone: string;
  companyName: string;
  employeeId: string;
  employeeName: string;
  employeeExtension: string;
  branchId: string;
  branchName: string;
  virtualNumberUsed: string;
  callType: 'Outgoing' | 'Incoming';
  callStatus: 'Calling' | 'Answered' | 'Missed' | 'Failed' | 'Completed';
  durationSeconds: number;
  disposition: CallDisposition | null;
  notes: string;
  canViewRecording: boolean;
  recordingEligible: boolean;
  recordingProviderStatus: 'PENDING_TELEPHONY_INTEGRATION' | 'NOT_APPLICABLE' | 'RESTRICTED';
  startedAt: string;
  endedAt: string | null;
}

export interface FollowUpItem {
  _id: string;
  leadId: string;
  customerName: string;
  customerPhone: string;
  companyName: string;
  employeeId: string;
  employeeName: string;
  employeeExtension: string;
  branchId: string;
  branchName: string;
  scheduledAt: string;
  notes: string;
  status: FollowUpStatus;
  effectiveStatus: FollowUpStatus;
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  recipientId: string;
  branchId: string | null;
  type: 'LEAD_ASSIGNED' | 'CALL_LOGGED' | 'INCOMING_CALL' | 'FOLLOW_UP_DUE' | 'SYSTEM';
  title: string;
  message: string;
  isRead: boolean;
  relatedId: string | null;
  createdAt: string;
}

export interface ActivityLogItem {
  _id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  branchId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  createdAt: string;
}

export interface IncomingCallEvent {
  leadId: string;
  customerName: string;
  customerPhone: string;
  companyName: string;
  virtualNumberUsed: string;
  branchId: string;
}

export interface DemoAccount {
  role: UserRole;
  label: string;
  name: string;
  email: string;
  password: string;
  branchName: string;
  extension: string;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return 'Super Admin';
    case 'BRANCH_ADMIN':
      return 'Branch Admin';
    case 'TEAM_LEADER':
      return 'Team Leader';
    case 'EMPLOYEE':
      return 'Employee';
  }
}

export function getRoleHomePath(role: UserRole): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return '/super-admin/dashboard';
    case 'BRANCH_ADMIN':
      return '/branch-admin/dashboard';
    case 'TEAM_LEADER':
      return '/team-leader/dashboard';
    case 'EMPLOYEE':
      return '/employee/dashboard';
  }
}
