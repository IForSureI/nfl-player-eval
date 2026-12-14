import { useEffect, useState } from 'react';
import { Link, NavLink, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import type { Leaderboard } from '../api/types';
import { GradeChip } from '../components/GradeChip';
import { fmtEpa, fmtNum, fmtPct } from '../lib/format';

const POSITIONS = ['QB', 'RB', 'WR', 'TE'];
const SORTS: Record<string, string> = {
  epa_per_play: 'EPA per play',
  total_epa: 'Total EPA',
  volume: 'Volume',
  snap_share: 'Snap share',
};
const PCT_COLUMNS = new Set(['Target share', 'Cmp%']);
const DECIMAL_COLUMNS = new Set(['aDOT', 'Yds/target', 'Yds/att', 'Yds/carry']);
const EPA_COLUMNS = new Set(['Rush EPA', 'Rec EPA']);

function fmtExtra(col: string, v: number | null) {
  if (PCT_COLUMNS.has(col)) return fmtPct(v, 1);
  if (DECIMAL_COLUMNS.has(col)) return fmtNum(v, 1);
  if (EPA_COLUMNS.has(col)) return fmtEpa(v, 1);
  return fmtNum(v);
}

export function BoardPage() {
  const { position = 'WR' } = useParams();
  const [params, setParams] = useSearchParams();
  const season = params.get('season') ? Number(params.get('season')) : undefined;
  const sort = params.get('sort') ?? 'epa_per_play';
  const minVolume = params.get('min') ? Number(params.get('min')) : undefined;

  const [seasons, setSeasons] = useState<number[]>([]);
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  useEffect(() => { api.filters().then((f) => setSeasons(f.seasons)).catch(() => setSeasons([])); }, []);

  useEffect(() => {
    let live = true;
    api.leaderboard(position, { season, sort, minVolume, limit: 60 })
      .then((b) => { if (live) { setBoard(b); setError(null); } })
      .catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [position, season, sort, minVolume]);

  return (
    <section aria-labelledby="board-title">
      <div className="page-head">
        <h1 id="board-title">Position boards</h1>
        <p>
          Regular-season usage and EPA efficiency. EPA per play divides total EPA by the volume column
          (dropbacks for QB, carries for RB, targets for WR and TE).
        </p>
      </div>

      <nav className="tabs" aria-label="Position">
        {POSITIONS.map((p) => (
          <NavLink key={p} to={`/board/${p}${params.toString() ? `?${params}` : ''}`}>{p}</NavLink>
        ))}
      </nav>

      <form className="sentence" onSubmit={(e) => e.preventDefault()} aria-label="Board settings">
        <span>{position} in</span>
        <label>
          <span className="sr-only">Season</span>
          <select value={season ?? board?.season ?? ''} onChange={(e) => set('season', e.target.value)}>
            {seasons.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <span>, ranked by</span>
        <label>
          <span className="sr-only">Sort by</span>
          <select value={sort} onChange={(e) => set('sort', e.target.value)}>
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v.toLowerCase()}</option>)}
          </select>
        </label>
        <span>, with at least</span>
        <label>
          <span className="sr-only">Minimum {board?.volumeLabel.toLowerCase() ?? 'volume'}</span>
          <input type="number" min={0} max={2000} step={10} value={minVolume ?? board?.minVolume ?? ''}
            onChange={(e) => set('min', e.target.value)} />
        </label>
        <span>{board?.volumeLabel.toLowerCase() ?? 'plays'}.</span>
      </form>

      {error && <p className="error" role="alert">{error}</p>}
      {board && (
        <div className="table-wrap">
          <table className="data board">
            <caption className="sr-only">
              {board.position} board, {board.season}, sorted by {SORTS[board.sort]}, minimum {board.minVolume} {board.volumeLabel.toLowerCase()}
            </caption>
            <thead>
              <tr>
                <th scope="col" className="num">#</th>
                <th scope="col">Player</th>
                <th scope="col">Team</th>
                <th scope="col" className="num">G</th>
                <th scope="col" className="num">Snap %</th>
                <th scope="col" className="num">{board.volumeLabel}</th>
                <th scope="col" className="num key">EPA/play</th>
                <th scope="col" className="num">Total EPA</th>
                {board.extraColumns.map((c) => <th key={c} scope="col" className="num">{c}</th>)}
                <th scope="col" className="num">Scout</th>
              </tr>
            </thead>
            <tbody>
              {board.rows.map((r) => (
                <tr key={r.playerId}>
                  <td className="num rank">{r.rank}</td>
                  <td><Link to={`/players/${r.playerId}`}>{r.displayName}</Link></td>
                  <td>{r.team ?? '–'}</td>
                  <td className="num">{r.games}</td>
                  <td className="num">{fmtPct(r.offenseSnapShare)}</td>
                  <td className="num">{fmtNum(r.volume)}</td>
                  <td className={`num key ${r.epaPerPlay != null && r.epaPerPlay < 0 ? 'neg' : ''}`}>{fmtEpa(r.epaPerPlay, 3)}</td>
                  <td className="num">{fmtEpa(r.totalEpa, 1)}</td>
                  {board.extraColumns.map((c) => <td key={c} className="num">{fmtExtra(c, r.extra[c])}</td>)}
                  <td className="num"><GradeChip grade={r.latestScoutGrade} label="Latest scout grade" /></td>
                </tr>
              ))}
              {board.rows.length === 0 && (
                <tr><td colSpan={9 + board.extraColumns.length} className="muted empty">No qualified players.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
