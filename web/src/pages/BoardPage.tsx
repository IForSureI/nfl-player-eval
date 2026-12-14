import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import type { Filters, Leaderboard } from '../api/types';
import { boardColumns, downloadCsv, sortRows } from '../lib/boardTable';
import { GradeChip } from '../components/GradeChip';
import { fmtEpa, fmtMoney, fmtNum, fmtPct, seasonLabel } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';
import { MAX_COMPARE } from '../lib/compare';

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
  const [colSort, setColSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  usePageTitle(`${position} board`);
  const navigate = useNavigate();
  const [picked, setPicked] = useState<string[]>([]);
  const togglePick = (id: string) =>
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length < MAX_COMPARE ? [...cur, id] : cur));

  // The minimum is typed, so wait for a pause before asking for a new board. null means not editing.
  const [minText, setMinText] = useState<string | null>(null);
  useEffect(() => {
    if (minText === null) return undefined;
    const id = setTimeout(() => {
      const n = Number(minText);
      set('min', minText === '' || !Number.isFinite(n) ? '' : String(Math.min(Math.max(Math.round(n), 0), 2000)));
      setMinText(null);
    }, 400);
    return () => clearTimeout(id);
  }, [minText]); // eslint-disable-line react-hooks/exhaustive-deps

  const [filters, setFilters] = useState<Filters | null>(null);
  useEffect(() => { api.filters().then((f) => { setSeasons(f.seasons); setFilters(f); }).catch(() => setSeasons([])); }, []);

  useEffect(() => {
    let live = true;
    api.leaderboard(position, { season, sort, minVolume, limit: 60 })
      .then((b) => { if (live) { setBoard(b); setError(null); setColSort(null); } })
      .catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [position, season, sort, minVolume]);

  const columns = board ? boardColumns(board) : [];
  const rows = board ? sortRows(board.rows, columns, colSort) : [];
  const toggleSort = (key: string) =>
    setColSort((cur) => (cur?.key === key ? { key, dir: cur.dir === -1 ? 1 : -1 } : { key, dir: key === 'player' || key === 'team' ? 1 : -1 }));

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
        <span>{position} in</span>{' '}
        <label>
          <span className="sr-only">Season</span>
          <select value={season ?? board?.season ?? ''} onChange={(e) => set('season', e.target.value)}>
            {seasons.map((s) => <option key={s} value={s}>{seasonLabel(s, filters)}</option>)}
          </select>
        </label>
        <span>, ranked by</span>{' '}
        <label>
          <span className="sr-only">Sort by</span>
          <select value={sort} onChange={(e) => set('sort', e.target.value)}>
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v.toLowerCase()}</option>)}
          </select>
        </label>
        <span>, with at least</span>{' '}
        <label>
          <span className="sr-only">Minimum {board?.volumeLabel.toLowerCase() ?? 'volume'}</span>
          <input type="number" min={0} max={2000} step={10} value={minText ?? minVolume ?? board?.minVolume ?? ''}
            onChange={(e) => setMinText(e.target.value)} />
        </label>
        {' '}<span>{board?.volumeLabel.toLowerCase() ?? 'plays'}.</span>
      </form>

      {error && <p className="error" role="alert">{error}</p>}
      {!board && !error && <p className="muted" role="status">Loading the board…</p>}
      {board && (
        <>
          <div className="board-tools">
            <p className="muted">Click a column name to re-sort these rows. The # column keeps the board's ranking. Check up to {MAX_COMPARE} players to compare them.</p>
            <span className="board-actions">
              <button type="button" className="btn-ghost" disabled={picked.length < 2}
                onClick={() => navigate(`/compare?ids=${picked.join(',')}${season ? `&season=${season}` : `&season=${board.season}`}`)}>
                Compare {picked.length ? `${picked.length} ` : ''}checked
              </button>
              <button type="button" className="btn-ghost" onClick={() => downloadCsv(board, columns, rows)}>Download CSV</button>
            </span>
          </div>
          <div className="table-wrap">
            <table className="data board">
              <caption className="sr-only">
                {board.position} board, {board.season}, sorted by {SORTS[board.sort]}, minimum {board.minVolume} {board.volumeLabel.toLowerCase()}
              </caption>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c.key} scope="col" className={`${c.num ? 'num' : ''}${c.key === 'epa' ? ' key' : ''}`}
                      aria-sort={colSort?.key === c.key ? (colSort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                      {c.sortable === false ? c.label : (
                        <button type="button" className="th-sort" onClick={() => toggleSort(c.key)} title={c.title}>
                          {c.label}{colSort?.key === c.key ? (colSort.dir === 1 ? ' ↑' : ' ↓') : ''}
                        </button>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.playerId}>
                    <td className="num rank">{r.rank}</td>
                    <td>
                      <span className="pick">
                        <input type="checkbox" checked={picked.includes(r.playerId)} onChange={() => togglePick(r.playerId)}
                          disabled={!picked.includes(r.playerId) && picked.length >= MAX_COMPARE}
                          aria-label={`Compare ${r.displayName}`} />
                        <Link to={`/players/${r.playerId}`}>{r.displayName}</Link>
                      </span>
                    </td>
                    <td>{r.team ?? '–'}</td>
                    <td className="num">{r.games}</td>
                    <td className="num">{fmtPct(r.offenseSnapShare)}</td>
                    <td className="num">{fmtNum(r.volume)}</td>
                    <td className="num key">{fmtEpa(r.epaPerPlay, 3)}</td>
                    <td className="num">{fmtEpa(r.totalEpa, 1)}</td>
                    {board.extraColumns.map((c) => <td key={c} className="num">{fmtExtra(c, r.extra[c])}</td>)}
                    <td className="num">{fmtMoney(r.currentApyMusd)}</td>
                    <td className="num"><GradeChip grade={r.latestScoutGrade} label="Latest scout grade" /></td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr><td colSpan={columns.length} className="muted empty">No qualified players.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <details className="glossary">
            <summary>What the columns mean</summary>
            <dl>
              <dt>EPA</dt><dd>Expected points added, from nflverse's nflfastR model: how much each play changed the points a team should expect to score on that drive. Positive is good for the offense.</dd>
              <dt>EPA/play</dt><dd>Total EPA divided by the volume column. Dropbacks (pass attempts plus sacks) for QB, carries for RB, targets for WR and TE.</dd>
              <dt>Snap %</dt><dd>Average share of the team's offensive snaps in the games he played.</dd>
              <dt>Target share</dt><dd>Average share of the team's targets in the games he played.</dd>
              <dt>aDOT</dt><dd>Average depth of target: air yards per target.</dd>
              <dt>APY</dt><dd>Average per year of the player's active contract in the OverTheCap data, in millions.</dd>
              <dt>Scout</dt><dd>The latest overall grade from a scout report on the 20-80 scale, where 50 is an average starter.</dd>
            </dl>
          </details>
        </>
      )}
    </section>
  );
}
