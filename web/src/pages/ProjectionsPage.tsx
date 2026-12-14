import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import type { ProjectionBoard, ProjectionRun } from '../api/types';
import { useAuth } from '../auth/useAuth';
import { can } from '../auth/permissions';
import { fmtError, fmtMetric } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';

const METRICS: Record<string, { label: string; positions: string[] }> = {
  target_share: { label: 'Target share', positions: ['WR', 'TE', 'RB'] },
  carry_share: { label: 'Carry share', positions: ['RB'] },
  epa_per_play: { label: 'EPA per play', positions: ['QB', 'RB', 'WR', 'TE'] },
};

export function ProjectionsPage() {
  usePageTitle('Projections');
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  // A hand-edited or stale link falls back to the defaults instead of breaking the page.
  const asked = params.get('metric') ?? '';
  const metric = asked in METRICS ? asked : 'target_share';
  const askedPos = params.get('position') ?? '';
  const position = METRICS[metric].positions.includes(askedPos) ? askedPos : METRICS[metric].positions[0];
  const [runs, setRuns] = useState<ProjectionRun[]>([]);
  const [board, setBoard] = useState<ProjectionBoard | null | 'loading' | 'error'>('loading');
  const [message, setMessage] = useState<string | null>(null);

  const loadRuns = useCallback(() => api.projectionRuns().then(setRuns), []);
  useEffect(() => { loadRuns().catch(() => setRuns([])); }, [loadRuns]);
  useEffect(() => {
    let live = true;
    api.projectionBoard({ metric, position, limit: 40 })
      .then((b) => { if (live) setBoard(b); })
      .catch((e) => { if (live) setBoard((e as { status?: number })?.status === 404 ? null : 'error'); });
    return () => { live = false; };
  }, [metric, position, runs]);

  async function activate(run: ProjectionRun) {
    try {
      await api.activateRun(run.projectionRunId);
      setMessage(`Run ${run.projectionRunId} is now active.`);
      await loadRuns();
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : 'Could not activate the run.');
    }
  }

  const set = (patch: Record<string, string>) => setParams({ metric, position, ...patch }, { replace: true });
  const active = runs.find((r) => r.isActive);

  return (
    <section aria-labelledby="proj-title">
      <div className="page-head">
        <h1 id="proj-title">Projections</h1>
        <p>
          Next-season usage and efficiency from a ridge regression on the prior season. Each metric shows its
          validation error next to a naive baseline that repeats last season. Where the model does not beat the
          baseline, the page says so.
        </p>
      </div>
      {message && <p className="notice" role="status">{message}</p>}

      <section className="panel" aria-labelledby="runs-title">
        <h2 id="runs-title">Model runs</h2>
        <p className="projection-intro">Mean absolute error on the validation season, model against repeating last season.</p>
        <ul className="runs">
          {runs.map((r) => (
            <li key={r.projectionRunId}>
              <span>
                <span className="run-name">Run {r.projectionRunId}, {r.modelName}</span>
                <span className="muted"> {r.isActive ? 'active' : ''}</span>
                <br />
                <span className="muted">Projects {r.targetSeason}, validated on {r.validationPair.replace('->', ' to ')}</span>
              </span>
              {Object.entries(METRICS).map(([k, meta]) => {
                const m = r.metrics.find((x) => x.metric === k);
                return (
                  <span key={k} className="run-metric">
                    <span className="lbl">{meta.label}</span>
                    {m ? (
                      <span className={m.beatsBaseline ? 'verdict-text good' : 'verdict-text bad'}>
                        {fmtError(k, m.modelMae)} vs {fmtError(k, m.baselineMae)} {m.beatsBaseline ? '(better)' : '(worse)'}
                      </span>
                    ) : '–'}
                  </span>
                );
              })}
              <span>
                {!r.isActive && can(user, 'manageProjections') && <button className="btn-ghost" onClick={() => activate(r)}>Make active</button>}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>{active ? `${active.targetSeason} projected leaders` : 'Projected leaders'}</h2>
        <form className="sentence" onSubmit={(e) => e.preventDefault()} aria-label="Leader settings">
          <span>Leaders in</span>{' '}
          <label><span className="sr-only">Metric</span>
            <select value={metric} onChange={(e) => set({ metric: e.target.value, position: METRICS[e.target.value].positions[0] })}>
              {Object.entries(METRICS).map(([k, m]) => <option key={k} value={k}>{m.label.toLowerCase()}</option>)}
            </select>
          </label>
          {' '}<span>among</span>{' '}
          <label><span className="sr-only">Position</span>
            <select value={position} onChange={(e) => set({ position: e.target.value })}>
              {METRICS[metric].positions.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
        </form>
        {board === 'loading' ? <p className="muted" role="status">Loading projections…</p>
          : board === 'error' ? <p className="notice error" role="alert">Could not load projections. Reload to try again.</p>
          : board ? (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th scope="col" className="num">#</th><th scope="col">Player</th><th scope="col">Team</th>
                  <th scope="col" className="num key">Projected</th><th scope="col" className="num">80% band</th>
                  <th scope="col" className="num">Last season</th><th scope="col" className="num">Last volume</th></tr>
              </thead>
              <tbody>
                {board.rows.map((r) => (
                  <tr key={r.playerId}>
                    <td className="num rank">{r.rank}</td>
                    <td><Link to={`/players/${r.playerId}`}>{r.displayName}</Link></td>
                    <td>{r.team ?? '–'}</td>
                    <td className="num key">{fmtMetric(metric, r.projected)}</td>
                    <td className="num">{fmtMetric(metric, r.bandLow)} to {fmtMetric(metric, r.bandHigh)}</td>
                    <td className="num">{fmtMetric(metric, r.lastSeasonValue)}</td>
                    <td className="num">{r.lastSeasonVolume}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="muted">No active projection run.</p>}
      </section>
    </section>
  );
}
