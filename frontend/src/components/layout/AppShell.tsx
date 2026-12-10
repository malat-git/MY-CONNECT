import React, { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CalendarClock,
  Headphones,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PhoneCall,
  PhoneIncoming,
  Radio,
  Settings,
  Sliders,
  UserCircle2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { formatRoleLabel, type AvailabilityStatus, type UserRole } from '../../types';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

function getNavForRole(role: UserRole): NavItem[] {
  switch (role) {
    case 'SUPER_ADMIN':
      return [
        { label: 'Dashboard', to: '/super-admin/dashboard', icon: LayoutDashboard },
        { label: 'Branches', to: '/super-admin/branches', icon: Building2 },
        { label: 'Employees', to: '/super-admin/employees', icon: Users },
        { label: 'Departments', to: '/super-admin/departments', icon: Briefcase },
        { label: 'CRM & Leads', to: '/super-admin/leads', icon: UserCog },
        { label: 'Call Management', to: '/super-admin/calling', icon: PhoneCall },
        { label: 'Call History', to: '/super-admin/calls', icon: History },
        { label: 'Follow-ups', to: '/super-admin/followups', icon: CalendarClock },
        { label: 'Analytics', to: '/super-admin/analytics', icon: BarChart3 },
        { label: 'Notifications', to: '/super-admin/notifications', icon: Bell },
        { label: 'Telephony Settings', to: '/super-admin/telephony', icon: Radio },
        { label: 'Organization', to: '/super-admin/settings', icon: Settings },
      ];
    case 'BRANCH_ADMIN':
      return [
        { label: 'Dashboard', to: '/branch-admin/dashboard', icon: LayoutDashboard },
        { label: 'Employees', to: '/branch-admin/employees', icon: Users },
        { label: 'Team Management', to: '/branch-admin/teams', icon: Briefcase },
        { label: 'Leads & CRM', to: '/branch-admin/leads', icon: UserCog },
        { label: 'Lead Assignment', to: '/branch-admin/lead-assignment', icon: Sliders },
        { label: 'Branch Calls', to: '/branch-admin/calls', icon: History },
        { label: 'Follow-ups', to: '/branch-admin/followups', icon: CalendarClock },
        { label: 'Reports', to: '/branch-admin/reports', icon: BarChart3 },
        { label: 'Notifications', to: '/branch-admin/notifications', icon: Bell },
      ];
    case 'TEAM_LEADER':
      return [
        { label: 'Dashboard', to: '/team-leader/dashboard', icon: LayoutDashboard },
        { label: 'My Team', to: '/team-leader/team', icon: Users },
        { label: 'Team Leads', to: '/team-leader/leads', icon: UserCog },
        { label: 'Call Monitoring', to: '/team-leader/calls', icon: Headphones },
        { label: 'Follow-ups', to: '/team-leader/followups', icon: CalendarClock },
        { label: 'Performance', to: '/team-leader/performance', icon: BarChart3 },
        { label: 'Notifications', to: '/team-leader/notifications', icon: Bell },
      ];
    case 'EMPLOYEE':
      return [
        { label: 'Dashboard', to: '/employee/dashboard', icon: LayoutDashboard },
        { label: 'My Leads', to: '/employee/leads', icon: UserCog },
        { label: 'Calling Interface', to: '/employee/calling', icon: PhoneCall },
        { label: 'My Call History', to: '/employee/calls', icon: History },
        { label: 'My Follow-ups', to: '/employee/followups', icon: CalendarClock },
        { label: 'Notifications', to: '/employee/notifications', icon: Bell },
        { label: 'My Profile', to: '/employee/profile', icon: UserCircle2 },
      ];
  }
}

export function AppShell() {
  const { user, logout, updateAvailability } = useAuth();
  const { unreadCount, incomingCall, dismissIncomingCall } = useSocket();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = useMemo(() => (user ? getNavForRole(user.role) : []), [user]);

  const currentNav = useMemo(
    () => navItems.find((n) => location.pathname.startsWith(n.to)) || navItems[0],
    [navItems, location.pathname],
  );

  if (!user) return null;

  const notificationPath =
    user.role === 'SUPER_ADMIN'
      ? '/super-admin/notifications'
      : user.role === 'BRANCH_ADMIN'
        ? '/branch-admin/notifications'
        : user.role === 'TEAM_LEADER'
          ? '/team-leader/notifications'
          : '/employee/notifications';

  const callingPath = user.role === 'SUPER_ADMIN' ? '/super-admin/calling' : '/employee/calling';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleAvailabilityChange = async (next: AvailabilityStatus) => {
    try {
      await updateAvailability(next);
      showToast('info', 'Availability Updated', `Status changed to ${next.replace('_', ' ')}`);
    } catch {
      showToast('error', 'Failed to update status');
    }
  };

  const handleAcceptIncoming = () => {
    if (!incomingCall) return;
    const targetLeadId = incomingCall.leadId;
    dismissIncomingCall();
    navigate(`${callingPath}?leadId=${targetLeadId}&type=Incoming`);
  };

  const renderNavLinks = (onClickItem?: () => void) => (
    <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1" aria-label="Primary Navigation">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isNotif = item.label === 'Notifications';
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onClickItem}
            className={({ isActive }) =>
              `flex items-center justify-between gap-2.5 rounded px-3 py-2 text-sm font-medium whitespace-nowrap ${
                isActive
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {isNotif && unreadCount > 0 && (
              <span className="rounded bg-white/15 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-white tabular-nums">
                {unreadCount}
              </span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-[#1B2A4A] text-white border-r border-slate-300/20">
        <div className="h-14 flex items-center gap-2.5 px-4 border-b border-white/10 shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-[#2563EB] text-white font-bold text-xs">
            MC
          </div>
          <div className="min-w-0">
            <span className="block text-sm font-bold text-white whitespace-nowrap">MY CONNECT</span>
            <span className="block text-[11px] text-slate-300 truncate">Telecalling ERP &amp; CRM</span>
          </div>
        </div>

        {renderNavLinks()}

        <div className="border-t border-white/10 p-3.5 shrink-0 bg-[#16233E]">
          <div className="text-xs text-slate-300">
            <p className="font-semibold text-white truncate">{user.name}</p>
            <p className="mt-0.5 truncate">
              {formatRoleLabel(user.role)} · Ext. <span className="font-mono">{user.extensionNumber}</span>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 truncate">{user.branchName}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 w-full flex items-center justify-center gap-2 rounded border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-64 max-w-[85vw] flex-col bg-[#1B2A4A] text-white shadow-lg">
            <div className="h-14 flex items-center justify-between px-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded bg-[#2563EB] text-white font-bold text-xs">
                  MC
                </div>
                <span className="text-sm font-bold">MY CONNECT</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(() => setMobileMenuOpen(false))}
            <div className="border-t border-white/10 p-3.5">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 rounded border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-60">
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap">{formatRoleLabel(user.role)}</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <h1 className="font-semibold text-slate-800 truncate">{currentNav?.label || 'Dashboard'}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <label className="sr-only" htmlFor="availability-select">
              Availability status
            </label>
            <select
              id="availability-select"
              value={user.availability}
              onChange={(e) => void handleAvailabilityChange(e.target.value as AvailabilityStatus)}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ONLINE">Online</option>
              <option value="AWAY">Away</option>
              <option value="ON_CALL">On Call</option>
              <option value="OFFLINE">Offline</option>
            </select>

            <Link
              to={notificationPath}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative rounded border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            <div className="hidden md:flex items-center gap-2 pl-2.5 border-l border-slate-200">
              <div className="flex h-7 w-7 items-center justify-center rounded bg-[#1B2A4A] text-xs font-semibold text-white">
                {user.name
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')}
              </div>
              <div className="text-left leading-tight">
                <p className="text-xs font-semibold text-slate-800 whitespace-nowrap">{user.name}</p>
                <p className="text-[11px] text-slate-500 whitespace-nowrap">{user.branchName}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Real-Time Simulated Incoming Call Notification Banner */}
        {incomingCall && (
          <div className="bg-[#1B2A4A] text-white px-4 sm:px-6 py-2.5 border-b border-slate-700 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-blue-600 text-white">
                <PhoneIncoming className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">
                  Simulated Incoming Call · {incomingCall.customerName} ({incomingCall.companyName})
                </p>
                <p className="text-xs text-slate-300 font-mono">
                  {incomingCall.customerPhone} · Routed via Central Line {incomingCall.virtualNumberUsed}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={dismissIncomingCall}
                className="rounded border border-white/20 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap"
              >
                Dismiss
              </button>
              {(user.role === 'EMPLOYEE' || user.role === 'SUPER_ADMIN') && (
                <button
                  type="button"
                  onClick={handleAcceptIncoming}
                  className="rounded bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  Open Calling Screen
                </button>
              )}
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1360px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
