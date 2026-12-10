import mongoose, { Schema } from 'mongoose';

/**
 * Complete Mongoose Models for MY CONNECT Enterprise Telecalling ERP & CRM.
 * All 9 required collections with references, validation, timestamps, and branch-level indexes.
 */

const BranchSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    location: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    contactNumber: { type: String, required: true, trim: true },
    branchAdminId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true },
);
BranchSchema.index({ location: 1, status: 1 });

const DepartmentSchema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, default: '', trim: true },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true },
);

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    employeeId: { type: String, required: true, unique: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    phone: { type: String, required: true, trim: true },
    role: {
      type: String,
      enum: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'TEAM_LEADER', 'EMPLOYEE'],
      required: true,
    },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    teamLeaderId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    designation: { type: String, required: true, trim: true },
    extensionNumber: { type: String, required: true, unique: true, trim: true },
    joiningDate: { type: String, required: true },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
    availability: { type: String, enum: ['ONLINE', 'ON_CALL', 'AWAY', 'OFFLINE'], default: 'OFFLINE' },
  },
  { timestamps: true },
);
UserSchema.index({ branchId: 1, role: 1 });
UserSchema.index({ teamLeaderId: 1 });

const LeadNoteSchema = new Schema(
  {
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true },
    content: { type: String, required: true, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const LeadSchema = new Schema(
  {
    customerName: { type: String, required: true, trim: true },
    phoneNumber: { type: String, required: true, trim: true },
    email: { type: String, default: '', lowercase: true, trim: true },
    companyName: { type: String, default: '', trim: true },
    location: { type: String, default: '', trim: true },
    leadSource: { type: String, default: 'Direct', trim: true },
    assignedEmployeeId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    status: {
      type: String,
      enum: ['New', 'Assigned', 'Contacted', 'Interested', 'Not Interested', 'Follow-up Required', 'Converted', 'Lost'],
      default: 'New',
    },
    priority: { type: String, enum: ['Low', 'Medium', 'High', 'Urgent'], default: 'Medium' },
    nextFollowUpDate: { type: Date, default: null },
    notes: { type: [LeadNoteSchema], default: [] },
  },
  { timestamps: true },
);
LeadSchema.index({ branchId: 1, status: 1 });
LeadSchema.index({ branchId: 1, assignedEmployeeId: 1 });

const CallSchema = new Schema(
  {
    leadId: { type: Schema.Types.ObjectId, ref: 'Lead', required: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String, required: true },
    employeeId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    virtualNumberUsed: { type: String, required: true },
    callType: { type: String, enum: ['Outgoing', 'Incoming'], default: 'Outgoing' },
    callStatus: { type: String, enum: ['Calling', 'Answered', 'Missed', 'Failed', 'Completed'], default: 'Calling' },
    durationSeconds: { type: Number, default: 0, min: 0 },
    disposition: {
      type: String,
      enum: ['Interested', 'Not Interested', 'No Answer', 'Busy', 'Call Back Later', 'Converted', null],
      default: null,
    },
    notes: { type: String, default: '' },
    recordingEligible: { type: Boolean, default: true },
    recordingProviderStatus: {
      type: String,
      enum: ['PENDING_TELEPHONY_INTEGRATION', 'NOT_APPLICABLE'],
      default: 'PENDING_TELEPHONY_INTEGRATION',
    },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
CallSchema.index({ branchId: 1, startedAt: -1 });
CallSchema.index({ employeeId: 1, startedAt: -1 });

const FollowUpSchema = new Schema(
  {
    leadId: { type: Schema.Types.ObjectId, ref: 'Lead', required: true },
    customerName: { type: String, required: true },
    employeeId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    scheduledAt: { type: Date, required: true },
    notes: { type: String, default: '' },
    status: { type: String, enum: ['Pending', 'Completed', 'Overdue', 'Rescheduled'], default: 'Pending' },
  },
  { timestamps: true },
);
FollowUpSchema.index({ branchId: 1, scheduledAt: 1 });
FollowUpSchema.index({ employeeId: 1, status: 1 });

const NotificationSchema = new Schema(
  {
    recipientId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
    type: {
      type: String,
      enum: ['LEAD_ASSIGNED', 'CALL_LOGGED', 'INCOMING_CALL', 'FOLLOW_UP_DUE', 'SYSTEM'],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    isRead: { type: Boolean, default: false },
    relatedId: { type: String, default: null },
  },
  { timestamps: true },
);
NotificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });

const ActivityLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, enum: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'TEAM_LEADER', 'EMPLOYEE'], required: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
    action: { type: String, required: true },
    entityType: {
      type: String,
      enum: ['BRANCH', 'DEPARTMENT', 'USER', 'LEAD', 'CALL', 'FOLLOW_UP', 'TELEPHONY', 'ORG'],
      required: true,
    },
    entityId: { type: String, default: null },
    summary: { type: String, required: true },
  },
  { timestamps: true },
);
ActivityLogSchema.index({ branchId: 1, createdAt: -1 });

const VirtualNumberSubSchema = new Schema(
  {
    label: { type: String, required: true },
    number: { type: String, required: true },
    purpose: { type: String, enum: ['Primary Inbound & IVR', 'Primary Outbound & Failover'], required: true },
    status: { type: String, enum: ['Active', 'Standby'], default: 'Active' },
  },
  { _id: false },
);

const TelephonyConfigSchema = new Schema(
  {
    organizationName: { type: String, required: true, default: 'MY CONNECT Enterprise' },
    organizationTagline: { type: String, default: 'One Platform. Every Branch. Every Customer. Every Connection.' },
    organizationEmail: { type: String, default: 'ops@myconnect.enterprise' },
    organizationTimezone: { type: String, default: 'Asia/Kolkata' },
    provider: { type: String, enum: ['SIMULATED_MVP', 'EXOTEL_READY', 'PLIVO_READY'], default: 'SIMULATED_MVP' },
    virtualNumbers: {
      type: [VirtualNumberSubSchema],
      validate: {
        validator: (arr: unknown[]) => Array.isArray(arr) && arr.length === 2,
        message: 'Organization must maintain strictly two central virtual numbers.',
      },
    },
    autoRecordEligibleCalls: { type: Boolean, default: true },
    recordingRetentionDays: { type: Number, default: 90, min: 7, max: 365 },
    branchTelephonyRestricted: { type: Boolean, default: true, immutable: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

export const BranchModel = mongoose.models.Branch || mongoose.model('Branch', BranchSchema);
export const DepartmentModel = mongoose.models.Department || mongoose.model('Department', DepartmentSchema);
export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const LeadModel = mongoose.models.Lead || mongoose.model('Lead', LeadSchema);
export const CallModel = mongoose.models.Call || mongoose.model('Call', CallSchema);
export const FollowUpModel = mongoose.models.FollowUp || mongoose.model('FollowUp', FollowUpSchema);
export const NotificationModel = mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
export const ActivityLogModel = mongoose.models.ActivityLog || mongoose.model('ActivityLog', ActivityLogSchema);
export const TelephonyConfigModel =
  mongoose.models.TelephonyConfig || mongoose.model('TelephonyConfig', TelephonyConfigSchema);
