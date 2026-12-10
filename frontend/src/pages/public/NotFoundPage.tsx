import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getRoleHomePath } from '../../types';

export function NotFoundPage() {
  const { user } = useAuth();
  const homePath = user ? getRoleHomePath(user.role) : '/login';

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-md border border-slate-200 bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-md bg-slate-100 text-slate-600">
          <Compass className="h-6 w-6" />
        </div>
        <p className="mt-4 text-xs font-mono font-semibold text-slate-500">404 · Not Found</p>
        <h1 className="mt-2 text-xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          The workspace route you requested does not exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to={homePath}
            className="inline-flex rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            Back to Workspace
          </Link>
        </div>
      </div>
    </div>
  );
}
