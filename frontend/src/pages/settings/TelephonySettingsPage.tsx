import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Radio, Save, ShieldCheck } from 'lucide-react';
import { api, extractErrorMessage } from '../../api/client';
import { TableSkeleton } from '../../components/common/TableSkeleton';
import { useToast } from '../../context/ToastContext';

interface VirtualNumberItem {
  label: string;
  number: string;
  purpose: 'Primary Inbound & IVR' | 'Primary Outbound & Failover';
  status: 'Active' | 'Standby';
}

interface TelephonyConfig {
  provider: 'SIMULATED_MVP' | 'EXOTEL_READY' | 'PLIVO_READY';
  virtualNumbers: [VirtualNumberItem, VirtualNumberItem];
  autoRecordEligibleCalls: boolean;
  recordingRetentionDays: number;
  branchTelephonyRestricted: true;
  updatedAt: string;
}

export function TelephonySettingsPage() {
  const { showToast } = useToast();
  const [config, setConfig] = useState<TelephonyConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get<{ telephonyConfig: TelephonyConfig }>('/settings/telephony');
      setConfig(data.telephonyConfig);
    } catch (err) {
      showToast('error', 'Unable to load telephony settings', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleNumberChange = (index: 0 | 1, field: keyof VirtualNumberItem, value: string) => {
    setConfig((prev) => {
      if (!prev) return prev;
      const updated: [VirtualNumberItem, VirtualNumberItem] = [
        { ...prev.virtualNumbers[0] },
        { ...prev.virtualNumbers[1] },
      ];
      updated[index] = { ...updated[index], [field]: value } as VirtualNumberItem;
      return { ...prev, virtualNumbers: updated };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    try {
      const { data } = await api.put<{ telephonyConfig: TelephonyConfig }>('/settings/telephony', {
        provider: config.provider,
        virtualNumbers: config.virtualNumbers,
        autoRecordEligibleCalls: config.autoRecordEligibleCalls,
        recordingRetentionDays: config.recordingRetentionDays,
      });
      setConfig(data.telephonyConfig);
      showToast('success', 'Telephony Settings Saved', 'Central dual-number routing policy updated.');
    } catch (err) {
      showToast('error', 'Failed to save telephony settings', extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading || !config) {
    return <TableSkeleton rows={4} columns={3} />;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Central Telephony Configuration</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Super Admin Exclusive · Govern the organization&apos;s two central virtual numbers and recording policy.
        </p>
      </div>

      {/* Governance Enforcement Notice */}
      <div className="rounded-md border border-slate-200 bg-slate-950 text-white p-5 flex items-start gap-3.5">
        <ShieldCheck className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed">
          <p className="font-semibold text-sm text-white">Enterprise Telephony Governance Active</p>
          <p className="mt-1 text-slate-300">
            Per MY CONNECT policy, the entire organization operates strictly on{' '}
            <strong className="text-white">two central virtual numbers</strong>. Individual branches are prohibited from
            provisioning separate telephony accounts or numbers. All employee calls route through these lines using
            unique 4-digit extensions.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* Two Central Virtual Numbers */}
        <div className="rounded-md border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-slate-900">Central Virtual Numbers (Strictly 2 Lines)</h3>
            </div>
            <span className="text-xs font-mono text-slate-500">Locked Count: 2 / 2</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {([0, 1] as const).map((idx) => {
              const line = config.virtualNumbers[idx];
              return (
                <div key={idx} className="rounded border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <p className="text-xs font-semibold text-slate-900">
                    Line {idx + 1} · {line.purpose}
                  </p>
                  <div>
                    <label htmlFor={`vn-label-${idx}`} className="block text-xs font-medium text-slate-600">
                      Line Label
                    </label>
                    <input
                      id={`vn-label-${idx}`}
                      required
                      value={line.label}
                      onChange={(e) => handleNumberChange(idx, 'label', e.target.value)}
                      className="mt-1 w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor={`vn-num-${idx}`} className="block text-xs font-medium text-slate-600">
                      Virtual Phone Number *
                    </label>
                    <input
                      id={`vn-num-${idx}`}
                      required
                      value={line.number}
                      onChange={(e) => handleNumberChange(idx, 'number', e.target.value)}
                      className="mt-1 w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor={`vn-status-${idx}`} className="block text-xs font-medium text-slate-600">
                      Line Status
                    </label>
                    <select
                      id={`vn-status-${idx}`}
                      value={line.status}
                      onChange={(e) => handleNumberChange(idx, 'status', e.target.value)}
                      className="mt-1 w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    >
                      <option value="Active">Active</option>
                      <option value="Standby">Standby</option>
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Telephony Provider & Recording Policy */}
        <div className="rounded-md border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-100">
            Provider Adapter &amp; Automatic Call Recording Policy
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tel-provider" className="block text-xs font-semibold text-slate-700">
                Telephony Engine Mode
              </label>
              <select
                id="tel-provider"
                value={config.provider}
                onChange={(e) =>
                  setConfig({ ...config, provider: e.target.value as TelephonyConfig['provider'] })
                }
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="SIMULATED_MVP">Simulated MVP Telephony (No Credentials Required)</option>
                <option value="EXOTEL_READY">Exotel Integration Ready (Configure Server ENV)</option>
                <option value="PLIVO_READY">Plivo Integration Ready (Configure Server ENV)</option>
              </select>
            </div>
            <div>
              <label htmlFor="tel-retention" className="block text-xs font-semibold text-slate-700">
                Recording Retention Window (Days)
              </label>
              <input
                id="tel-retention"
                type="number"
                min={7}
                max={365}
                value={config.recordingRetentionDays}
                onChange={(e) => setConfig({ ...config, recordingRetentionDays: Number(e.target.value) })}
                className="mt-1.5 w-full rounded border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-start gap-3 rounded border border-slate-200 bg-slate-50/70 p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={config.autoRecordEligibleCalls}
              onChange={(e) => setConfig({ ...config, autoRecordEligibleCalls: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            <div className="text-xs">
              <p className="font-semibold text-slate-900">Enable Automatic Recording for Eligible Calls</p>
              <p className="text-slate-600 mt-0.5">
                Marks all answered incoming and outgoing calls for automatic cloud recording once Exotel or Plivo is
                connected. Access remains strictly restricted to Super Admins and Branch Admins.
              </p>
            </div>
          </label>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Lock className="h-3.5 w-3.5 text-slate-400" />
            <span>Branch-level telephony accounts are permanently disabled by backend policy.</span>
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving Policy...' : 'Save Telephony Configuration'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
