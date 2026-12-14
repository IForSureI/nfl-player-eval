import type { PlayerProjection, PlayerProjections } from '../api/types';
import { fmtError, fmtMetric } from '../lib/format';

const W = 360;
const H = 34;
const PAD = 10;

/** One interval row: 80% band, projected point, last-season tick. One axis, one metric. */
function IntervalRow({ p }: { p: PlayerProjection }) {
  const lo = Math.min(p.bandLow, p.lastSeasonValue);
  const hi = Math.max(p.bandHigh, p.lastSeasonValue);
  const span = hi - lo || 1;
  const min = p.metric === 'epa_per_play' ? lo - span * 0.15 : Math.max(0, lo - span * 0.15);
  const max = hi + span * 0.15;
  const x = (v: number) => PAD + ((v - min) / (max - min)) * (W - 2 * PAD);
  const zero = p.metric === 'epa_per_play' && min < 0 && max > 0 ? x(0) : null;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="interval" aria-hidden="true">
      {zero !== null && <line x1={zero} x2={zero} y1={4} y2={H - 4} className="zero" />}
      <rect x={x(p.bandLow)} y={H / 2 - 5} width={Math.max(2, x(p.bandHigh) - x(p.bandLow))} height={10} rx={5} className="band" />
      <line x1={x(p.lastSeasonValue)} x2={x(p.lastSeasonValue)} y1={H / 2 - 10} y2={H / 2 + 10} className="last" />
      <circle cx={x(p.projected)} cy={H / 2} r={5} className="point" />
    </svg>
  );
}

export function ProjectionPanel({ data }: { data: PlayerProjections | null }) {
  if (!data?.run) return <p className="muted">No projection run is active.</p>;
  if (data.projections.length === 0) {
    return (
      <p className="muted">
        No {data.run.targetSeason} projection. The model only projects QB, RB, WR and TE with enough {data.run.validationPair.split('->')[1]} volume.
      </p>
    );
  }
  const season = data.run.targetSeason;
  return (
    <div className="projection">
      <p className="muted projection-intro">
        {season} projection from model <strong>{data.run.modelName}</strong>. The bar is the 80% band from{' '}
        {data.run.validationPair.replace('->', ' to ')} validation errors. The dot is the projection and the tick is last season.
      </p>
      <table className="data projection-table">
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col" className="num">{season} proj.</th>
            <th scope="col" className="num">80% band</th>
            <th scope="col" className="num">Last season</th>
            <th scope="col"><span className="sr-only">Band chart</span></th>
            <th scope="col">Validation error vs baseline</th>
          </tr>
        </thead>
        <tbody>
          {data.projections.map((p) => (
            <tr key={p.metric}>
              <th scope="row">{p.label}</th>
              <td className="num key">{fmtMetric(p.metric, p.projected)}</td>
              <td className="num">{fmtMetric(p.metric, p.bandLow)} to {fmtMetric(p.metric, p.bandHigh)}</td>
              <td className="num">{fmtMetric(p.metric, p.lastSeasonValue)}</td>
              <td><IntervalRow p={p} /></td>
              <td>
                <span className={p.validation.beatsBaseline ? 'verdict good' : 'verdict bad'}>
                  {p.validation.beatsBaseline ? 'Beats baseline' : 'Does not beat baseline'}
                </span>{' '}
                <span className="muted">
                  MAE {fmtError(p.metric, p.validation.modelMae)} vs {fmtError(p.metric, p.validation.baselineMae)} (n={p.validation.nValidation})
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
