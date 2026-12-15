import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RequireAuth } from '../auth/RequireAuth';
import { Layout } from '../components/Layout';
import { signInAs, userWith, withProviders } from '../test/auth';
import { LoginPage } from './LoginPage';

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

function app(path: string) {
  return withProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route path="/" element={<p>Search home</p>} />
        <Route path="/users" element={<RequireAuth permission="manageUsers"><p>User admin</p></RequireAuth>} />
      </Route>
    </Routes>,
    path,
  );
}

beforeEach(() => signInAs(null));
afterEach(() => vi.unstubAllGlobals());

describe('sign-in', () => {
  it('sends signed-out users to the login page', () => {
    render(app('/'));
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('signs in and shows the role-aware shell', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => url === '/api/auth/login'
      ? json({ token: 't', expiresAtUtc: new Date(Date.now() + 60_000).toISOString(), user: userWith('Coach') })
      : json([])));
    render(app('/'));
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/username/i), 'coach');
    await user.type(screen.getByLabelText(/password/i), 'secret-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Search home')).toBeInTheDocument();
    expect(screen.getByText('Coach')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
  });

  it('shows one generic error on a failed sign-in', async () => {
    vi.stubGlobal('fetch', vi.fn(() => json({ title: 'Sign-in failed' }, 401)));
    render(app('/'));
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/username/i), 'coach');
    await user.type(screen.getByLabelText(/password/i), 'nope-nope-nope');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Username or password is incorrect.')).toBeInTheDocument();
  });

  it('shows the Users link only to admins and blocks the page for other roles', () => {
    vi.stubGlobal('fetch', vi.fn(() => json([])));
    signInAs(userWith('Admin'));
    const { unmount } = render(app('/users'));
    expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument();
    expect(screen.getByText('User admin')).toBeInTheDocument();
    unmount();

    signInAs(userWith('Scout'));
    render(app('/users'));
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Your role (Scout) cannot open this page.');
  });

  it('sends the bearer token on API calls', () => {
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) => json([]));
    vi.stubGlobal('fetch', fetchMock);
    signInAs(userWith('Analyst'));
    render(app('/'));
    const headers = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer test-token');
  });
});

describe('guest sign-in', () => {
  it('is hidden unless the build turns it on', () => {
    signInAs(null);
    render(withProviders(<LoginPage />, '/login'));
    expect(screen.queryByRole('button', { name: /guest/i })).toBeNull();
  });
});
