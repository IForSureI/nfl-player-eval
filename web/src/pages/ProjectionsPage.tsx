import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import type { ProjectionBoard, ProjectionRun } from '../api/types';
import { useAuth } from '../auth/useAuth';
import { can } from '../auth/permissions';
import { fmtError, fmtMetric } from '../lib/format';

const METRICS: Record<string, { label: string; positions: string[] }> = {
  target_share: { label: 'Target share', positions: ['WR', 'TE', 'RB'] },
  carry_share: { label: 'Carry share', positions: ['RB'] },
  epa_per_play: { label: 'EPA per play', positions: ['QB', 'RB', 'WR', 'TE'] },
};

export function ProjectionsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const metric = params.get('metric') ?? 'target_share';
  const position = params.get('position') ?? METRICS[metric]?.positions[0] ?? '';
  const [runs, setRuns] = useState<ProjectionRun[]>([]);
  const [board, setBoard] = useState<ProjectionBoard | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadRuns = useCallback(() => api.projectionRuns().then(setRuns), []);
  useEffect(() => { loadRuns().catch(() => setRuns([])); }, [loadRuns]);
  useEffect(() => {
    let live = true;
    api.projectionBoard({ metric, position, limit: 40 })
      .then((b) => { if (live) setBoard(b); })
      .catch(() => { if (live) setBoard(null); });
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
        <p className="muted">
          Next-season usage and efficiency from a ridge regression on the prior season. Each metric shows its
          validation error next to a naive baseline that repeats last season. Where the model does not beat the
          baseline, the page says so.
        </p>
      </div>
      {message && <p className="notice" role="status">{message}</p>}

      <div className="panel">
        <h2>Model runs</h2>
        <p className="muted projection-intro">Mean absolute error on the validation season: model vs repeating last season.</p>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Run</th><th scope="col">Model</th><th scope="col">Target</th><th scope="col">Validated on</th>
                {Object.values(METRICS).map((m) => <th key={m.label} scope="col">{m.label} MAE</th>)}
                <th scope="col"><span className="sr-only">Status</span></th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.projectionRunId}>
                  <td>#{r.projectionRunId}</td>
                  <td>{r.modelName}</td>
                  <td>{r.targetSeason}</td>
                  <td>{r.validationPair.replace('->', ' to ')}</td>
                  {Object.keys(METRICS).map((k) => {
                    const m = r.metrics.find((x) => x.metric === k);
                    return (
                      <td key={k}>
                        {m ? (
                          <span className={m.beatsBaseline ? 'verdict-text good' : 'verdict-text bad'}>
                            {fmtError(k, m.modelMae)} vs {fmtError(k, m.baselineMae)} {m.beatsBaseline ? '(better)' : '(worse)'}
                          </span>
                        ) : '–'}
                      </td>
                    );
                  })}
                  <td>
                    {r.isActive ? <strong>Active</strong>
                      : can(user, 'manageProjections') && <button className="btn-ghost" onClick={() => activate(r)}>Make active</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <h2>{active ? `${active.targetSeason} projected leaders` : 'Projected leaders'}</h2>
        <form className="filters" onSubmit={(e) => e.preventDefault()}>
          <label>Metric
            <select value={metric} onChange={(e) => set({ metric: e.target.value, position: METRICS[e.target.value].positions[0] })}>
              {Object.entries(METRICS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
            </select>
          </label>
          <label>Position
            <select value={position} onChange={(e) => set({ position: e.target.value })}>
              {METRICS[metric].positions.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
        </form>
        {board ? (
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
                    <td className="num muted">{r.rank}</td>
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
      </div>
    </section>
  );
}
