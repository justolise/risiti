import type { AuthResponse, PublicUser, RegisterInput } from '@risiti/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, SESSION_EXPIRED_EVENT, tokenStore } from './api';

export type User = PublicUser;
export type { RegisterInput };

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tokenStore.get()) { setLoading(false); return; }
    api<User>('/auth/me')
      .then(setUser)
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onExpired = () => {
      tokenStore.clear();
      setUser(null);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  const finish = useCallback(async (res: AuthResponse) => {
    tokenStore.set(res.accessToken);
    setUser(await api<User>('/auth/me'));
  }, []);

  const login = useCallback(
    async (email: string, password: string) =>
      finish(await api<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })),
    [finish],
  );

  const register = useCallback(
    async (input: RegisterInput) =>
      finish(await api<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(input) })),
    [finish],
  );

  const logout = useCallback(() => { tokenStore.clear(); setUser(null); }, []);

  const value = useMemo(() => ({ user, loading, login, register, logout }), [user, loading, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
