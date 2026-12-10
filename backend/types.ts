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

export type CallType = 'Outgoing' | 'Incoming';

export type CallStatus = 'Calling' | 'Answered' | 'Missed' | 'Failed' | 'Completed';

export type CallDisposition =
  | 'Interested'
  | 'Not Interested'
  | 'No Answer'
  | 'Busy'
  | 'Call Back Later'
  | 'Converted';

export type FollowUpStatus = 'Pending' | 'Completed' | 'Overdue' | 'Rescheduled';

export interface BranchRecord {
  _id: string;
  name: string;
  code: string;
  location: string;
  address: string;
  contactNumber: string;
  branchAdminId: string | null;
  status: 'Active' | 'Inactive';
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentRecord {
  _id: string;
  name: string;
  code: string;
  description: string;
  status: 'Active' | 'Inactive';
  createdAt: string;
  updatedAt: string;
}

export interface UserRecord {
  _id: string;
  name: string;
  employeeId: string;
  email: string;
  passwordHash: string;
  phone: string;
  role: UserRole;
  branchId: string | null;
  departmentId: string | null;
  teamLeaderId: string | null;
  designation: string;
  extensionNumber: string;
  joiningDate: string;
  status: 'Active' | 'Inactive';
  availability: AvailabilityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface LeadNote {
  _id: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface LeadRecord {
  _id: string;
  customerName: string;
  phoneNumber: string;
  email: string;
  companyName: string;
  location: string;
  leadSource: string;
  assignedEmployeeId: string | null;
  branchId: string;
  status: LeadStatus;
  priority: LeadPriority;
  nextFollowUpDate: string | null;
  notes: LeadNote[];
  createdAt: string;
  updatedAt: string;
}

export interface CallRecord {
  _id: string;
  leadId: string;
  customerName: string;
  customerPhone: string;
  employeeId: string;
  branchId: string;
  virtualNumberUsed: string;
  callType: CallType;
  callStatus: CallStatus;
  durationSeconds: number;
  disposition: CallDisposition | null;
  notes: string;
  recordingEligible: boolean;
  recordingProviderStatus: 'PENDING_TELEPHONY_INTEGRATION' | 'NOT_APPLICABLE';
  startedAt: string;
  endedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FollowUpRecord {
  _id: string;
  leadId: string;
  customerName: string;
  employeeId: string;
  branchId: string;
  scheduledAt: string;
  notes: string;
  status: FollowUpStatus;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationRecord {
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

export interface ActivityLogRecord {
  _id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  branchId: string | null;
  action: string;
  entityType: 'BRANCH' | 'DEPARTMENT' | 'USER' | 'LEAD' | 'CALL' | 'FOLLOW_UP' | 'TELEPHONY' | 'ORG';
  entityId: string | null;
  summary: string;
  createdAt: string;
}

export interface VirtualNumberConfig {
  label: string;
  number: string;
  purpose: 'Primary Inbound & IVR' | 'Primary Outbound & Failover';
  status: 'Active' | 'Standby';
}

export interface TelephonyConfigRecord {
  _id: string;
  organizationName: string;
  organizationTagline: string;
  organizationEmail: string;
  organizationTimezone: string;
  provider: 'SIMULATED_MVP' | 'EXOTEL_READY' | 'PLIVO_READY';
  virtualNumbers: [VirtualNumberConfig, VirtualNumberConfig];
  autoRecordEligibleCalls: boolean;
  recordingRetentionDays: number;
  branchTelephonyRestricted: true;
  updatedBy: string | null;
  updatedAt: string;
}

export interface DatabaseSnapshot {
  branches: BranchRecord[];
  departments: DepartmentRecord[];
  users: UserRecord[];
  leads: LeadRecord[];
  calls: CallRecord[];
  followUps: FollowUpRecord[];
  notifications: NotificationRecord[];
  activityLogs: ActivityLogRecord[];
  telephonyConfig: TelephonyConfigRecord;
}

export interface AuthUserPayload {
  userId: string;
  role: UserRole;
  branchId: string | null;
  email: string;
  name: string;
}
