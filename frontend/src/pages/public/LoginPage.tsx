import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, Users } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getRoleHomePath, type DemoAccount } from '../../types';

export function LoginPage() {
  const { login, isAuthenticated, user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(getRoleHomePath(user.role), { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  useEffect(() => {
    let active = true;
    api
      .get<{ enabled: boolean; accounts: DemoAccount[] }>('/auth/demo-accounts')
      .then(({ data }) => {
        if (active && data.enabled) {
          setDemoAccounts(data.accounts);
        }
      })
      .catch(() => {
        // Demo helper unavailable in production
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await login(email.trim(), password);
      showToast('success', `Welcome back, ${signedInUser.name}`, `${signedInUser.branchName}`);
      navigate(getRoleHomePath(signedInUser.role), { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoQuickSignIn = async (account: DemoAccount) => {
    setEmail(account.email);
    setPassword(account.password);
    setError(null);
    setSubmitting(true);
    try {
      const signedInUser = await login(account.email, account.password);
      showToast('success', `Signed in as ${account.label}`, signedInUser.name);
      navigate(getRoleHomePath(signedInUser.role), { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col">
      {/* Simple Top Header Bar */}
      <header className="bg-[#1B2A4A] text-white border-b border-slate-700">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded bg-[#2563EB] text-white font-bold text-xs">
              MC
            </div>
            <div>
              <span className="text-sm font-bold text-white">MY CONNECT</span>
              <span className="hidden sm:inline text-xs text-slate-300 ml-2">
                Enterprise Telecalling ERP &amp; CRM Platform
              </span>
            </div>
          </div>
          <span className="text-xs text-slate-300">Employee &amp; Admin Portal</span>
        </div>
      </header>

      {/* Centered Login Content */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center">
            <h1 className="text-xl font-bold text-slate-900">MY CONNECT</h1>
            <p className="mt-1 text-xs text-slate-600">
              One Platform. Every Branch. Every Customer. Every Connection.
            </p>
          </div>

          <div className="rounded-md border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">Sign In</h2>
            <p className="mt-1 text-xs text-slate-500">
              Enter your registered email address and password to continue.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-medium text-slate-700">
                  Email Address
                </label>
                <div className="relative mt-1">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@myconnect.io"
                    className="w-full rounded border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-medium text-slate-700">
                  Password
                </label>
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          </div>

          {/* Development-Only Demo Login Helper */}
          {demoAccounts.length > 0 && (
            <div className="rounded-md border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#1B2A4A]" />
                  <h3 className="text-xs font-semibold text-slate-800">Demo Accounts (Development Mode)</h3>
                </div>
                <span className="text-[11px] font-mono text-slate-500">4 Roles</span>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Click any role below to test its dashboard and permissions. Hidden in production mode.
              </p>

              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleDemoQuickSignIn(acc)}
                    className="text-left rounded border border-slate-200 bg-slate-50 px-3 py-2 hover:border-blue-400 hover:bg-blue-50/50 disabled:opacity-60"
                  >
                    <p className="text-xs font-semibold text-slate-900 truncate">{acc.label}</p>
                    <p className="text-[11px] text-slate-600 truncate">{acc.name}</p>
                    <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">{acc.email}</p>
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-[11px] text-slate-500 font-mono">
                Demo Password: {demoAccounts[0]?.password}
              </p>
            </div>
          )}
        </div>
      </main>

      <footer className="py-3 text-center text-xs text-slate-500 border-t border-slate-200 bg-white">
        MY CONNECT – Enterprise Telecalling ERP &amp; CRM Platform
      </footer>
    </div>
  );
}
