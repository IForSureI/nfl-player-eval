import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import type { Filters, TeamSummary } from '../api/types';
import { fmtMoney, seasonLabel, teamName } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';

export function TeamsPage() {
  usePageTitle('Teams');
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState<Filters | null>(null);
  const [teams, setTeams] = useState<TeamSummary[] | null>(null);
  const [error, setError] = useState(false);
  const asked = Number(params.get('season')) || undefined;
  const season = filters && asked && filters.seasons.includes(asked) ? asked : filters?.seasons[0];

  useEffect(() => { api.filters().then(setFilters).catch(() => setError(true)); }, []);
  useEffect(() => {
    if (season == null) return undefined;
    let live = true;
    api.teams(season).then((t) => { if (live) { setTeams(t); setError(false); } }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [season]);

  return (
    <section aria-labelledby="teams-title">
      <div className="page-head">
        <h1 id="teams-title">Teams</h1>
        <p>
          Every club's season by position group: who played, how much, how well, and what each player is paid on his
          current contract. Totals count the contracts each club holds now. Open a team for its full sheet.
        </p>
      </div>
      {filters && (
        <form className="sentence" onSubmit={(e) => e.preventDefault()} aria-label="Season">
          <span>Rosters from</span>{' '}
          <label><span className="sr-only">Season</span>
            <select value={season} onChange={(e) => setParams({ season: e.target.value }, { replace: true })}>
              {filters.seasons.map((s) => <option key={s} value={s}>{seasonLabel(s, filters)}</option>)}
            </select>
          </label>
        </form>
      )}
      {error && <p className="notice error" role="alert">Could not load the teams. Reload to try again.</p>}
      {!teams && !error && <p className="muted" role="status">Loading teams…</p>}
      {teams && (
        <ul className="team-grid">
          {teams.map((t) => (
            <li key={t.team}>
              <Link to={`/teams/${t.team}${season ? `?season=${season}` : ''}`}>
                <span className="team-code">{t.team}</span>
                <span className="team-name">{teamName(t.team)}</span>
                <span className="team-meta">{t.playerCount} players, {fmtMoney(t.totalApyMusd)} APY under contract</span>
                {t.topPlayerName && <span className="team-meta muted">Most snaps: {t.topPlayerName}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
