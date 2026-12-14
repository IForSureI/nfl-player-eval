import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, api } from '../api/client';
import type { Role, User } from '../api/types';
import { useAuth } from '../auth/useAuth';
import { usePageTitle } from '../lib/usePageTitle';

const ROLES: Role[] = ['Scout', 'Analyst', 'Coach', 'Admin'];
const blank = { username: '', displayName: '', role: 'Scout' as Role, password: '' };

export function UsersPage() {
  usePageTitle('Users');
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => api.users().then(setUsers), []);
  useEffect(() => { load().catch(() => setUsers([])); }, [load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    try {
      const u = await api.createUser(form);
      setForm(blank);
      setErrors({});
      setNotice(`Created ${u.username}.`);
      await load();
    } catch (err) {
      setErrors(err instanceof ApiError ? err.fieldErrors : {});
    }
  }

  async function change(u: User, patch: { role?: Role; isActive?: boolean }) {
    try {
      await api.updateUser(u.userId, patch);
      setNotice(`Updated ${u.username}.`);
      await load();
    } catch (err) {
      setNotice(err instanceof ApiError ? Object.values(err.fieldErrors).flat().join(' ') || err.message : 'Update failed.');
    }
  }

  const err = (k: string) => errors[k]?.length ? <p className="field-error" role="alert">{errors[k].join(' ')}</p> : null;

  return (
    <section aria-labelledby="users-title">
      <div className="page-head">
        <h1 id="users-title">Users</h1>
        <p className="muted">Admins add staff and set roles. Scouts write reports and edit boards. Analysts manage projections. Coaches read.</p>
      </div>
      {notice && <p className="notice" role="status">{notice}</p>}
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr><th scope="col">Username</th><th scope="col">Name</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Last sign-in</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.userId}>
                <td>{u.username}</td>
                <td>{u.displayName}</td>
                <td>
                  <select aria-label={`Role for ${u.username}`} value={u.role} disabled={u.userId === me?.userId}
                    onChange={(e) => change(u, { role: e.target.value as Role })}>
                    {ROLES.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </td>
                <td>{u.isActive ? 'Active' : <span className="muted">Inactive</span>}</td>
                <td>{u.lastLoginUtc ? u.lastLoginUtc.slice(0, 16).replace('T', ' ') : '–'}</td>
                <td>
                  {u.userId !== me?.userId && (
                    <button className="btn-ghost" onClick={() => change(u, { isActive: !u.isActive })}>
                      {u.isActive ? 'Deactivate' : 'Reactivate'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form className="panel user-form" onSubmit={create} aria-labelledby="new-user-title">
        <h2 id="new-user-title">Add a user</h2>
        <div className="form-grid">
          <label>Username<input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="off" />{err('username')}</label>
          <label>Display name<input value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />{err('displayName')}</label>
          <label>Role
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              {ROLES.map((r) => <option key={r}>{r}</option>)}
            </select>{err('role')}
          </label>
          <label>Temporary password<input type="password" value={form.password} autoComplete="new-password"
            onChange={(e) => setForm({ ...form, password: e.target.value })} />{err('password')}</label>
        </div>
        <div className="form-actions"><button className="btn-primary" type="submit">Add user</button></div>
      </form>
    </section>
  );
}
