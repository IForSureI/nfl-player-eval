import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import type { Filters, PagedResult, PlayerSummary } from '../api/types';
import { positionName, teamName } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';

const POSITIONS = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB', 'SPEC'];
const PAGE_SIZE = 25;
const FEATURED: [string, string][] = [
  ['00-0036223', 'Jonathan Taylor'], ['00-0039075', 'Puka Nacua'], ['00-0034857', 'Josh Allen'], ['00-0039338', 'Brock Bowers'],
];

export function SearchPage() {
  usePageTitle('Players');
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const position = params.get('position') ?? '';
  const team = params.get('team') ?? '';
  const page = Number(params.get('page') ?? '1') || 1;

  const [text, setText] = useState(q);
  const [filters, setFilters] = useState<Filters | null>(null);
  const [result, setResult] = useState<PagedResult<PlayerSummary> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const update = useCallback((patch: Record<string, string>) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      if (!('page' in patch)) next.delete('page');
      return next;
    }, { replace: true });
  }, [setParams]);

  useEffect(() => {
    api.filters().then(setFilters).catch(() => setFilters(null));
  }, []);

  // Debounce typing into the URL so every keystroke does not hit the API.
  useEffect(() => {
    const id = setTimeout(() => { if (text !== q) update({ q: text }); }, 250);
    return () => clearTimeout(id);
  }, [text, q, update]);

  useEffect(() => {
    let live = true;
    api.searchPlayers({ q, position, team, page, pageSize: PAGE_SIZE })
      .then((r) => { if (live) { setResult(r); setError(null); } })
      .catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [q, position, team, page]);

  const pages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;

  return (
    <section aria-labelledby="search-title">
      <div className="page-head">
        <h1 id="search-title">Players</h1>
        <p>
          Every player with a regular-season snap or stat line from {filters?.seasons.at(-1) ?? 2023} through{' '}
          {filters?.inProgressSeason && filters.throughWeek ? `Week ${filters.throughWeek} of ${filters.inProgressSeason}` : filters?.seasons[0] ?? ''}. Open one for the full file.
        </p>
      </div>

      <form className="find" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="name-field">
          <span className="sr-only">Name</span>
          <input type="search" value={text} placeholder="Type a name, like Taylor" onChange={(e) => setText(e.target.value)} autoFocus />
        </label>
        <label>
          Team
          <select value={team} onChange={(e) => update({ team: e.target.value })}>
            <option value="">All teams</option>
            {(filters?.teams ?? []).map((t) => <option key={t} value={t}>{teamName(t)} ({t})</option>)}
          </select>
        </label>
      </form>
      <p className="try">
        Or start with a file:{' '}
        {FEATURED.map(([id, name], i) => (
          <span key={id}>{i > 0 && (i === FEATURED.length - 1 ? ' or ' : ', ')}<Link to={`/players/${id}`}>{name}</Link></span>
        ))}. Or open a <Link to="/teams">team sheet</Link>.
      </p>
      <div className="pos-switch" role="group" aria-label="Position">
        {['', ...POSITIONS].map((p) => (
          <button key={p || 'all'} type="button" aria-pressed={position === p} onClick={() => update({ position: p })}>
            {p || 'All'}
          </button>
        ))}
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {result && (
        <>
          <p className="result-count" aria-live="polite">{result.total.toLocaleString()} players</p>
          {result.items.length === 0 ? (
            <p className="muted empty">No players match those filters.</p>
          ) : (
            <ol className="index" start={(result.page - 1) * result.pageSize + 1}>
              {result.items.map((p) => (
                <li key={p.playerId}>
                  <Link to={`/players/${p.playerId}`}>
                    <span className="index-name">{p.displayName}</span>
                    <span className="index-role">
                      {positionName(p.position) ?? 'Player'}{p.team ? `, ${teamName(p.team)}` : ''}
                    </span>
                    <span className="index-meta">
                      {[p.age != null ? `Age ${p.age}` : null, p.college, p.lastSeason ? `Last played ${p.lastSeason}` : null]
                        .filter(Boolean).join(', ')}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          {pages > 1 && (
            <nav className="pager" aria-label="Pagination">
              <button className="btn-ghost" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>Previous</button>
              <span>Page {page} of {pages}</span>
              <button className="btn-ghost" disabled={page >= pages} onClick={() => update({ page: String(page + 1) })}>Next</button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
