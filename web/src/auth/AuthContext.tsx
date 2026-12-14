import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { IS_DEMO, api, configureAuth } from '../api/client';
import { DEMO_USER } from '../api/demo';
import type { User } from '../api/types';
import { AuthContext } from './useAuth';

interface Session {
  token: string;
  expiresAtUtc: string;
  user: User;
}

const STORAGE_KEY = 'player-eval.session';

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

  // The live demo has no accounts: everyone browses as a read-only guest with the Coach role's view.
  const user = IS_DEMO ? DEMO_USER : session?.user ?? null;
  const value = useMemo(() => ({ user, signIn, signOut }), [user, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
