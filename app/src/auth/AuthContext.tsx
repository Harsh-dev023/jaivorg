import { useQueryClient } from '@tanstack/react-query';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { api, clearTokens, getRefreshToken, loadTokens, saveTokens, setSignedOutHandler } from '../api/client';
import type { AuthResponse, User } from '../api/types';
import { getJSON, setJSON } from '../lib/kv';
import { registerForPush } from '../lib/push';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthValue {
  status: Status;
  user: User | null;
  isAdmin: boolean;
  login(identifier: string, password: string, asAdmin?: boolean): Promise<User>;
  register(data: Record<string, unknown>): Promise<User>;
  logout(): Promise<void>;
  setUser(user: User): void;
}

const AuthContext = createContext<AuthValue | null>(null);
const USER_KEY = 'jaivorg.user';
let pushToken: string | null = null;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUserState] = useState<User | null>(null);
  const qc = useQueryClient();

  const setUser = useCallback((u: User | null) => {
    setUserState(u);
    void setJSON(USER_KEY, u);
  }, []);

  const signOutLocal = useCallback(() => {
    setUser(null);
    setStatus('signedOut');
    qc.clear();
  }, [qc, setUser]);

  useEffect(() => {
    setSignedOutHandler(signOutLocal);
    (async () => {
      const hasTokens = await loadTokens();
      if (!hasTokens) return setStatus('signedOut');
      // show the cached profile straight away: farmers often open the app with no signal
      const cached = await getJSON<User | null>(USER_KEY, null);
      if (cached) {
        setUserState(cached);
        setStatus('signedIn');
      }
      try {
        const me = await api.get<User>('/api/auth/me/');
        setUser(me);
        setStatus('signedIn');
        if (me.role === 'user') registerForPush().then((t) => (pushToken = t));
      } catch {
        if (!cached) setStatus('signedOut');
      }
    })();
  }, [setUser, signOutLocal]);

  const afterAuth = useCallback(
    async (res: AuthResponse) => {
      await saveTokens(res);
      setUser(res.user);
      setStatus('signedIn');
      if (res.user.role === 'user') registerForPush().then((t) => (pushToken = t));
      return res.user;
    },
    [setUser],
  );

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      isAdmin: user?.role === 'admin' || user?.role === 'super_admin',
      login: async (identifier, password, asAdmin) =>
        afterAuth(await api.post<AuthResponse>(asAdmin ? '/api/auth/admin-login/' : '/api/auth/login/', { identifier, password })),
      register: async (data) => afterAuth(await api.post<AuthResponse>('/api/auth/register/', data)),
      logout: async () => {
        try {
          await api.post('/api/auth/logout/', { refresh: getRefreshToken(), device_token: pushToken });
        } catch {}
        await clearTokens();
        signOutLocal();
      },
      setUser: (u) => setUser(u),
    }),
    [status, user, afterAuth, signOutLocal, setUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
