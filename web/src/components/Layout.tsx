import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { api } from '../api/client';
import type { DataLoad } from '../api/types';
import { useAuth } from '../auth/useAuth';
import { can } from '../auth/permissions';

export function Layout() {
  const { user, signOut } = useAuth();
  const [loads, setLoads] = useState<DataLoad[]>([]);
  useEffect(() => {
    api.dataLoads().then(setLoads).catch(() => setLoads([]));
  }, []);
  const pulled = loads.length
    ? new Date(Math.max(...loads.map((l) => Date.parse(l.pulledAtUtc)))).toISOString().slice(0, 10)
    : null;

  return (
    <div className="shell">
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">PE</span>
          <span>Player Evaluation</span>
        </div>
        <nav aria-label="Main">
          <NavLink to="/" end>Search</NavLink>
          <NavLink to="/board/WR">Position boards</NavLink>
          <NavLink to="/pref-boards">Draft &amp; FA boards</NavLink>
          <NavLink to="/projections">Projections</NavLink>
          {can(user, 'manageUsers') && <NavLink to="/users">Users</NavLink>}
        </nav>
        {user && (
          <div className="whoami">
            <span>{user.displayName}</span>
            <span className={`role-badge role-${user.role.toLowerCase()}`}>{user.role}</span>
            <button className="btn-link" onClick={signOut}>Sign out</button>
          </div>
        )}
      </header>
      <main id="main">
        <Outlet />
      </main>
      <footer className="footer">
        Data: nflverse (players, player_stats, snap_counts, contracts via OverTheCap)
        {pulled ? `, pulled ${pulled}` : ''}. Regular season only. Not affiliated with the NFL, any NFL club or OverTheCap.
      </footer>
    </div>
  );
}
