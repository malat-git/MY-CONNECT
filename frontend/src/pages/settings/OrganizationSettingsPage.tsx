import React, { useCallback, useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api, extractErrorMessage } from '../../api/client';
import { TableSkeleton } from '../../components/common/TableSkeleton';
import { useToast } from '../../context/ToastContext';
import type { ActivityLogItem } from '../../types';

interface OrgSettings {
  organizationName: string;
  organizationTagline: string;
  organizationEmail: string;
  organizationTimezone: string;
  updatedAt: string;
}

export function OrganizationSettingsPage() {
  const { showToast } = useToast();
  const [org, setOrg] = useState<OrgSettings | null>(null);
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get<{ organization: OrgSettings; activityLogs: ActivityLogItem[] }>(
        '/settings/organization',
      );
      setOrg(data.organization);
      setLogs(data.activityLogs);
    } catch (err) {
      showToast('error', 'Failed to load organization settings', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org) return;
    setSaving(true);
    try {
      const { data } = await api.put<{ organization: OrgSettings }>('/settings/organization', org);
      setOrg(data.organization);
      showToast('success', 'Organization Settings Updated', data.organization.organizationName);
      await loadData();
    } catch (err) {
      showToast('error', 'Update failed', extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading || !org) {
    return <TableSkeleton rows={5} columns={4} />;
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Organization Settings &amp; Audit Trail</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage corporate identity metadata and inspect organization-wide activity logs.
        </p>
      </div>

      <form onSubmit={handleSave} className="rounded-md border border-slate-200 bg-white p-6 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-100">Organization Profile</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="org-name" className="block text-xs font-semibold text-slate-700">
              Organization Name *
            </label>
            <input
              id="org-name"
              required
              value={org.organizationName}
              onChange={(e) => setOrg({ ...org, organizationName: e.target.value })}
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="org-email" className="block text-xs font-semibold text-slate-700">
              Operations Contact Email
            </label>
            <input
              id="org-email"
              type="email"
              value={org.organizationEmail}
              onChange={(e) => setOrg({ ...org, organizationEmail: e.target.value })}
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="org-tagline" className="block text-xs font-semibold text-slate-700">
              Platform Tagline
            </label>
            <input
              id="org-tagline"
              value={org.organizationTagline}
              onChange={(e) => setOrg({ ...org, organizationTagline: e.target.value })}
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="org-tz" className="block text-xs font-semibold text-slate-700">
              Default Timezone
            </label>
            <select
              id="org-tz"
              value={org.organizationTimezone}
              onChange={(e) => setOrg({ ...org, organizationTimezone: e.target.value })}
              className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York (EST)</option>
              <option value="Europe/London">Europe/London (GMT)</option>
            </select>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Organization Settings'}
          </button>
        </div>
      </form>

      <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Organization Audit Activity Log</h3>
        </div>
        <div className="divide-y divide-slate-100">
          {logs.map((log) => (
            <div key={log._id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-medium text-slate-900">{log.summary}</p>
                <p className="text-slate-500 mt-0.5">
                  {log.actorName} ({log.actorRole.replace('_', ' ')}) · <span className="font-mono">{log.action}</span>
                </p>
              </div>
              <span className="font-mono text-slate-400">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
