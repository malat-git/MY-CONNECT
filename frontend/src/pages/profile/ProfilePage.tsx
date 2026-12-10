import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { StatusLabel } from '../../components/common/StatusLabel';
import { useAuth } from '../../context/AuthContext';
import { formatRoleLabel, type AuthUser } from '../../types';

export function ProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<AuthUser | null>(user);

  useEffect(() => {
    if (!user) return;
    api
      .get<{ employee: AuthUser }>(`/employees/${user._id}`)
      .then(({ data }) => setProfile(data.employee))
      .catch(() => setProfile(user));
  }, [user]);

  if (!profile) return null;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">My Profile</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Your corporate identity, assigned extension, and personal telecalling metrics.
        </p>
      </div>

      <div className="rounded-md border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-md bg-slate-900 text-lg font-bold text-white">
              {profile.name
                .split(' ')
                .map((p) => p[0])
                .slice(0, 2)
                .join('')}
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">{profile.name}</h3>
              <p className="text-sm text-slate-500">
                {profile.designation} · {formatRoleLabel(profile.role)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <StatusLabel value={profile.availability} />
            <StatusLabel value={profile.status} />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-b border-slate-100">
          <div>
            <p className="text-xs text-slate-500">Assigned Leads</p>
            <p className="mt-1 text-xl font-bold font-mono text-slate-900">{profile.stats?.assignedLeads ?? 0}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Calls</p>
            <p className="mt-1 text-xl font-bold font-mono text-slate-900">{profile.stats?.totalCalls ?? 0}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Conversions</p>
            <p className="mt-1 text-xl font-bold font-mono text-emerald-700">{profile.stats?.conversions ?? 0}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Pending Follow-ups</p>
            <p className="mt-1 text-xl font-bold font-mono text-blue-700">{profile.stats?.pendingFollowUps ?? 0}</p>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Employee ID</dt>
            <dd className="font-mono font-semibold text-slate-900 mt-0.5">{profile.employeeId}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Unique Extension Number</dt>
            <dd className="font-mono font-semibold text-blue-700 mt-0.5">Ext. {profile.extensionNumber}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Corporate Email</dt>
            <dd className="font-medium text-slate-900 mt-0.5">{profile.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Phone Number</dt>
            <dd className="font-mono font-medium text-slate-900 mt-0.5">{profile.phone}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Assigned Branch</dt>
            <dd className="font-medium text-slate-900 mt-0.5">{profile.branchName}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Department</dt>
            <dd className="font-medium text-slate-900 mt-0.5">{profile.departmentName}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Reporting Team Leader</dt>
            <dd className="font-medium text-slate-900 mt-0.5">{profile.teamLeaderName || 'Direct Report'}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Joining Date</dt>
            <dd className="font-mono font-medium text-slate-900 mt-0.5">{profile.joiningDate}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
