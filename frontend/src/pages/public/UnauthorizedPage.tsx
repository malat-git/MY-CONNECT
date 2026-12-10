import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getRoleHomePath } from '../../types';

export function UnauthorizedPage() {
  const { user } = useAuth();
  const homePath = user ? getRoleHomePath(user.role) : '/login';

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-md border border-slate-200 bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-md bg-red-50 text-red-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <p className="mt-4 text-xs font-mono font-semibold text-red-600">403 · Access Restricted</p>
        <h1 className="mt-2 text-xl font-bold text-slate-900">Unauthorized Access</h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Your current role does not have permission to view this module or perform this action. Branch and role access
          controls are enforced by MY CONNECT security policies.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            to={homePath}
            className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
