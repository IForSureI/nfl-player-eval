import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { api, configureAuth } from '../api/client';
import type { User } from '../api/types';

interface Session {
  token: string;
  expiresAtUtc: string;
  user: User;
}

interface AuthState {
  user: User | null;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => void;
}

const STORAGE_KEY = 'player-eval.session';
const AuthContext = createContext<AuthState | null>(null);

// sessionStorage clears when the tab closes. Tokens also expire on the server after 8 hours.
function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const s = raw ? (JSON.parse(raw) as Session) : null;
    return s && Date.parse(s.expiresAtUtc) > Date.now() ? s : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(loadSession);

  const signOut = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    setSession(null);
  }, []);

  // Set during render, not in an effect: child effects run first and their requests need the token.
  configureAuth(() => loadSession()?.token ?? null, signOut);

  const signIn = useCallback(async (username: string, password: string) => {
    const res = await api.login(username, password);
    const next: Session = { token: res.token, expiresAtUtc: res.expiresAtUtc, user: res.user };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSession(next);
  }, []);

  const value = useMemo(() => ({ user: session?.user ?? null, signIn, signOut }), [session, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
