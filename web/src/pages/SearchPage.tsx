import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import type { Filters, PagedResult, PlayerSummary } from '../api/types';

const POSITIONS = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB', 'SPEC'];
const PAGE_SIZE = 25;

export function SearchPage() {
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
        <h1 id="search-title">Player search</h1>
        <p className="muted">Every player with a regular-season snap or stat line from 2023 through 2025.</p>
      </div>

      <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="grow">
          Name
          <input type="search" value={text} placeholder="e.g. Taylor" onChange={(e) => setText(e.target.value)} autoFocus />
        </label>
        <label>
          Position
          <select value={position} onChange={(e) => update({ position: e.target.value })}>
            <option value="">All</option>
            {POSITIONS.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label>
          Team
          <select value={team} onChange={(e) => update({ team: e.target.value })}>
            <option value="">All</option>
            {(filters?.teams ?? []).map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
      </form>

      {error && <p className="error" role="alert">{error}</p>}
      {result && (
        <>
          <p className="result-count" aria-live="polite">{result.total.toLocaleString()} players</p>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">Player</th><th scope="col">Pos</th><th scope="col">Team</th>
                  <th scope="col" className="num">Age</th><th scope="col">College</th><th scope="col" className="num">Last season</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((p) => (
                  <tr key={p.playerId}>
                    <td><Link to={`/players/${p.playerId}`}>{p.displayName}</Link></td>
                    <td>{p.position ?? '–'}</td>
                    <td>{p.team ?? '–'}</td>
                    <td className="num">{p.age ?? '–'}</td>
                    <td>{p.college ?? '–'}</td>
                    <td className="num">{p.lastSeason ?? '–'}</td>
                  </tr>
                ))}
                {result.items.length === 0 && (
                  <tr><td colSpan={6} className="muted empty">No players match those filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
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
