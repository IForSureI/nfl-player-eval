import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { Role, User } from '../api/types';
import { AuthProvider } from '../auth/AuthContext';

export const userWith = (role: Role, userId = 1): User => ({
  userId, username: role.toLowerCase(), displayName: `Test ${role}`, role, isActive: true,
  createdAtUtc: '2026-01-01T00:00:00Z', lastLoginUtc: null,
});

/** Puts a signed-in session in sessionStorage, the same way a real sign-in does. */
export function signInAs(user: User | null) {
  sessionStorage.clear();
  if (user) {
    sessionStorage.setItem('player-eval.session', JSON.stringify({
      token: 'test-token', expiresAtUtc: new Date(Date.now() + 3_600_000).toISOString(), user,
    }));
  }
}

export function withProviders(ui: ReactNode, path = '/') {
  return (
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>{ui}</AuthProvider>
    </MemoryRouter>
  );
}
