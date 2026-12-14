import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { IS_DEMO, api } from '../api/client';
import type { DataLoad } from '../api/types';
import { useAuth } from '../auth/useAuth';
import { can } from '../auth/permissions';

/** A printer's registration target: the mark used to line up plates. */
export function RegTarget({ className = 'reg-target' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="12" r="6.5" />
      <path d="M12 1v22M1 12h22" />
    </svg>
  );
}

function CropMark({ corner }: { corner: 'tl' | 'tr' | 'bl' | 'br' }) {
  return (
    <span className={`crop ${corner}`} aria-hidden="true">
      <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.2">
        <path d="M18 12V0M12 18H0" />
      </svg>
    </span>
  );
}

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
      <header className="masthead">
        <Link to="/" className="brand"><RegTarget />Player Evaluation</Link>
        {IS_DEMO ? (
          <p className="masthead-note">
            Live demo, read only. The full app adds sign-in, scout reports and board editing.{' '}
            <a href="https://github.com/IForSureI/nfl-player-eval">Code on GitHub</a>
          </p>
        ) : user && (
          <div className="whoami">
            <span>{user.displayName}, <span className="role-badge">{user.role}</span></span>
            <button className="btn-link" onClick={signOut}>Sign out</button>
          </div>
        )}
      </header>

      <div className="folder">
        <nav className="folder-tabs" aria-label="Main">
          <NavLink to="/" end>Players</NavLink>
          <NavLink to="/board/WR">Position boards</NavLink>
          <NavLink to="/pref-boards">Draft and FA boards</NavLink>
          <NavLink to="/projections">Projections</NavLink>
          {can(user, 'manageUsers') && <NavLink to="/users">Users</NavLink>}
        </nav>
        <div className="sheet-frame">
          <main id="main" className="sheet">
            <CropMark corner="tl" /><CropMark corner="tr" /><CropMark corner="bl" /><CropMark corner="br" />
            <Outlet />
          </main>
        </div>
      </div>

      <footer className="footer">
        <RegTarget />
        <p>
          Data from nflverse (players, player stats, snap counts, contracts via OverTheCap)
          {pulled ? `, pulled ${pulled}` : ''}. Regular season only. Not affiliated with the NFL, any NFL club or OverTheCap.
        </p>
      </footer>
    </div>
  );
}
