import React, { createContext, useCallback, useContext, useState } from 'react';
import { api, extractErrorMessage, setAuthToken } from '../api/client';
import type { AuthUser, AvailabilityStatus } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateAvailability: (status: AvailabilityStatus) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const login = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    try {
      const { data } = await api.post<{ token: string; user: AuthUser }>('/auth/login', {
        email,
        password,
      });
      setAuthToken(data.token);
      setToken(data.token);
      setUser(data.user);
      return data.user;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Unable to sign in.'));
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      if (token) {
        await api.post('/auth/logout');
      }
    } catch {
      // ignore sign-out transport errors
    } finally {
      setAuthToken(null);
      setToken(null);
      setUser(null);
    }
  }, [token]);

  const refreshProfile = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await api.get<{ user: AuthUser }>('/auth/me');
      setUser(data.user);
    } catch {
      setAuthToken(null);
      setToken(null);
      setUser(null);
    }
  }, [token]);

  const updateAvailability = useCallback(async (availability: AvailabilityStatus) => {
    const { data } = await api.patch<{ user: AuthUser }>('/auth/availability', { availability });
    setUser(data.user);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        login,
        logout,
        refreshProfile,
        updateAvailability,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
