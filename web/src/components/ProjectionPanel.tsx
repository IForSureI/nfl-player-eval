import type { PlayerProjection, PlayerProjections } from '../api/types';
import { fmtError, fmtMetric } from '../lib/format';

const W = 320;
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
      <rect x={x(p.bandLow)} y={H / 2 - 6} width={Math.max(2, x(p.bandHigh) - x(p.bandLow))} height={12} className="band" />
      <line x1={x(p.lastSeasonValue)} x2={x(p.lastSeasonValue)} y1={H / 2 - 11} y2={H / 2 + 11} className="last" />
      <circle cx={x(p.projected)} cy={H / 2} r={6} className="point" />
    </svg>
  );
}

function Verdict({ p }: { p: PlayerProjection }) {
  const v = p.validation;
  return (
    <>
      <strong>{v.beatsBaseline ? 'Beats baseline' : 'Does not beat baseline'}</strong>{' '}
      <span>MAE {fmtError(p.metric, v.modelMae)} vs {fmtError(p.metric, v.baselineMae)} (n={v.nValidation})</span>
    </>
  );
}

/** The metric a scout reads first for each position. */
const PRIMARY: Record<string, string> = { QB: 'epa_per_play', RB: 'carry_share', WR: 'target_share', TE: 'target_share' };

/**
 * The projection capsule on a player's file: the position's headline metric large, its 80% band and
 * last-season tick, and the validation verdict against the repeat-last-season baseline.
 */
export function ProjectionPanel({ data, position }: { data: PlayerProjections | null; position?: string | null }) {
  if (!data?.run) {
    return <div className="capsule empty-capsule"><p>No projection run is active.</p></div>;
  }
  if (data.projections.length === 0) {
    return (
      <div className="capsule empty-capsule">
        <p className="capsule-season">{data.run.targetSeason} projection</p>
        <p className="capsule-band">
          No {data.run.targetSeason} projection. The model only projects QB, RB, WR and TE with enough{' '}
          {data.run.validationPair.split('->')[1]} volume.
        </p>
      </div>
    );
  }
  const want = PRIMARY[position ?? ''];
  const main = data.projections.find((p) => p.metric === want) ?? data.projections[0];
  const others = data.projections.filter((p) => p !== main);
  const season = data.run.targetSeason;

  return (
    <section className="capsule" aria-label={`${season} projection`}>
      <p className="capsule-season">{season} projection from his {season - 1} season, model {data.run.modelName}</p>
      <p className="capsule-metric">{main.label}</p>
      <p className="capsule-value">{fmtMetric(main.metric, main.projected)}</p>
      <p className="capsule-band">
        80% band <span>{fmtMetric(main.metric, main.bandLow)} to {fmtMetric(main.metric, main.bandHigh)}</span>.
        Last season {fmtMetric(main.metric, main.lastSeasonValue)}.
      </p>
      <IntervalRow p={main} />
      <p className="capsule-verdict"><Verdict p={main} /></p>
      {others.length > 0 && (
        <ul className="capsule-others">
          {others.map((p) => (
            <li key={p.metric}>
              <span>{p.label}</span>
              <span className="v">{fmtMetric(p.metric, p.projected)}</span>
              <span className="why">
                <span>{fmtMetric(p.metric, p.bandLow)} to {fmtMetric(p.metric, p.bandHigh)}</span>, last season{' '}
                {fmtMetric(p.metric, p.lastSeasonValue)}. <Verdict p={p} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="capsule-note">
        The band comes from {data.run.validationPair.replace('->', ' to ')} validation errors. The dot is the
        projection, the dark tick is last season.
      </p>
    </section>
  );
}
