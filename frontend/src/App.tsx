import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { ToastProvider } from './context/ToastContext';
import { AnalyticsPage } from './pages/analytics/AnalyticsPage';
import { BranchesPage } from './pages/branches/BranchesPage';
import { CallingPage } from './pages/calling/CallingPage';
import { CallHistoryPage } from './pages/calls/CallHistoryPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { DepartmentsPage } from './pages/departments/DepartmentsPage';
import { EmployeesPage } from './pages/employees/EmployeesPage';
import { FollowUpsPage } from './pages/followups/FollowUpsPage';
import { LeadsPage } from './pages/leads/LeadsPage';
import { NotificationsPage } from './pages/notifications/NotificationsPage';
import { ProfilePage } from './pages/profile/ProfilePage';
import { LoginPage } from './pages/public/LoginPage';
import { NotFoundPage } from './pages/public/NotFoundPage';
import { UnauthorizedPage } from './pages/public/UnauthorizedPage';
import { OrganizationSettingsPage } from './pages/settings/OrganizationSettingsPage';
import { TelephonySettingsPage } from './pages/settings/TelephonySettingsPage';
import { getRoleHomePath } from './types';

function HomeRedirect() {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getRoleHomePath(user.role)} replace />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <SocketProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<HomeRedirect />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />

              {/* SUPER ADMIN Routes */}
              <Route
                path="/super-admin"
                element={
                  <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                    <AppShell />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="branches" element={<BranchesPage />} />
                <Route path="employees" element={<EmployeesPage />} />
                <Route path="departments" element={<DepartmentsPage />} />
                <Route path="leads" element={<LeadsPage />} />
                <Route path="calling" element={<CallingPage />} />
                <Route path="calls" element={<CallHistoryPage />} />
                <Route path="followups" element={<FollowUpsPage />} />
                <Route path="analytics" element={<AnalyticsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="telephony" element={<TelephonySettingsPage />} />
                <Route path="settings" element={<OrganizationSettingsPage />} />
              </Route>

              {/* BRANCH ADMIN Routes */}
              <Route
                path="/branch-admin"
                element={
                  <ProtectedRoute allowedRoles={['BRANCH_ADMIN']}>
                    <AppShell />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="employees" element={<EmployeesPage />} />
                <Route path="teams" element={<EmployeesPage mode="TEAM" />} />
                <Route path="leads" element={<LeadsPage />} />
                <Route path="lead-assignment" element={<LeadsPage assignmentMode />} />
                <Route path="calls" element={<CallHistoryPage />} />
                <Route path="followups" element={<FollowUpsPage />} />
                <Route path="reports" element={<AnalyticsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
              </Route>

              {/* TEAM LEADER Routes */}
              <Route
                path="/team-leader"
                element={
                  <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
                    <AppShell />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="team" element={<EmployeesPage mode="TEAM" />} />
                <Route path="leads" element={<LeadsPage />} />
                <Route path="calls" element={<CallHistoryPage />} />
                <Route path="followups" element={<FollowUpsPage />} />
                <Route path="performance" element={<AnalyticsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
              </Route>

              {/* EMPLOYEE Routes */}
              <Route
                path="/employee"
                element={
                  <ProtectedRoute allowedRoles={['EMPLOYEE']}>
                    <AppShell />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="leads" element={<LeadsPage />} />
                <Route path="calling" element={<CallingPage />} />
                <Route path="calls" element={<CallHistoryPage />} />
                <Route path="followups" element={<FollowUpsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="profile" element={<ProfilePage />} />
              </Route>

              {/* 404 Not Found */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </SocketProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
