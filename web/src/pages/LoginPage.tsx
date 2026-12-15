import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { loginError } from '../lib/loginError';
import { RegTarget } from '../components/Layout';
import { useAuth } from '../auth/useAuth';
import { GUEST_SIGN_IN } from '../api/client';
import { usePageTitle } from '../lib/usePageTitle';

export function LoginPage() {
  usePageTitle('Sign in');
  const { user, signIn, signInAsGuest } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={from} replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(username, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(loginError(err));
    } finally {
      setBusy(false);
    }
  }

  async function onGuest() {
    setBusy(true);
    setError(null);
    try {
      await signInAsGuest();
      navigate(from, { replace: true });
    } catch (err) {
      setError(loginError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-shell">
      <form className="login-card" onSubmit={onSubmit} aria-labelledby="login-title">
        <div className="brand login-brand"><RegTarget />Player Evaluation</div>
        <h1 id="login-title">Sign in</h1>
        <p className="muted">Football operations access. Your role decides what you can change.</p>
        {error && <p className="field-error" role="alert">{error}</p>}
        <label>
          Username
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        <button type="submit" className="btn-primary" disabled={busy || !username || !password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        {GUEST_SIGN_IN && (
          <>
            <button type="button" className="btn-ghost" onClick={onGuest} disabled={busy}>
              Look around as a guest
            </button>
            <p className="muted">Guests can open every page and change nothing.</p>
          </>
        )}
      </form>
    </div>
  );
}
