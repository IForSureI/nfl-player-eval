import { useId, useState } from 'react';
import type { WeekPoint } from '../api/types';
import { fmtEpa, fmtPct } from '../lib/format';

interface Props {
  season: number;
  weeks: WeekPoint[];
  /** Set when the season is still being played. */
  throughWeek?: number | null;
}

const W = 1000;
const PANEL = 90;
const PAD_L = 44;
const PAD_R = 8;
const GAP = 28;

/**
 * Two small multiples on one week axis: offense snap share (usage) on top and total EPA
 * (efficiency, diverging around zero) below. Separate panels instead of a dual axis.
 */
export function WeeklyChart({ season, weeks, throughWeek }: Props) {
  const titleId = useId();
  const [hover, setHover] = useState<WeekPoint | null>(null);
  if (weeks.length === 0) return <p className="muted">No weekly data for this player.</p>;

  const maxWeek = Math.max(18, ...weeks.map((w) => w.week));
  const slot = (W - PAD_L - PAD_R) / maxWeek;
  const barW = Math.max(4, slot - 4);
  const x = (week: number) => PAD_L + (week - 1) * slot + (slot - barW) / 2;

  const epaVals = weeks.map((w) => w.totalEpa ?? 0);
  const epaMax = Math.max(1, ...epaVals.map(Math.abs));
  const top2 = PANEL + GAP;
  const zeroY = top2 + PANEL / 2;
  const epaY = (v: number) => zeroY - (v / epaMax) * (PANEL / 2);
  const H = top2 + PANEL + 22;

  const totalEpa = epaVals.reduce((a, b) => a + b, 0);
  const shares = weeks.filter((w) => w.offenseSnapShare != null).map((w) => w.offenseSnapShare as number);
  const avgShare = shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : null;

  return (
    <figure className="chart">
      <figcaption id={titleId} className="chart-title">
        {season} weekly usage and efficiency
        <span className="chart-sub">
          , regular season{throughWeek ? ` through Week ${throughWeek}` : ''}, {weeks.length} games
        </span>
      </figcaption>
      <div className="chart-readout" aria-live="polite">
        {hover ? (
          <>
            <strong>Week {hover.week}</strong>
            {hover.opponent ? ` vs ${hover.opponent}` : ''}: {hover.offenseSnaps ?? '–'} snaps (
            {fmtPct(hover.offenseSnapShare)}), {hover.targets} targets, {hover.carries} carries
            {hover.attempts ? `, ${hover.attempts} attempts` : ''}, EPA {fmtEpa(hover.totalEpa)}
          </>
        ) : (
          <>Average snap share {fmtPct(avgShare)}, total EPA {fmtEpa(totalEpa, 1)}. Hover or focus a week for detail.</>
        )}
      </div>
      <div className="chart-scroll">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-labelledby={titleId}
        aria-describedby={`${titleId}-desc`}
        onMouseLeave={() => setHover(null)}
      >
        <desc id={`${titleId}-desc`}>
          Bars show offense snap share by week and total EPA by week. The table below lists every value.
        </desc>
        {/* panel 1: snap share */}
        <text x={PAD_L + 2} y={10} className="axis-label">Snap share</text>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={PAD_L} x2={W - PAD_R} y1={PANEL - t * (PANEL - 16)} y2={PANEL - t * (PANEL - 16)} className="grid" />
            <text x={PAD_L - 6} y={PANEL - t * (PANEL - 16) + 4} className="tick" textAnchor="end">{t * 100}%</text>
          </g>
        ))}
        {weeks.map((w) => {
          const h = (w.offenseSnapShare ?? 0) * (PANEL - 16);
          return (
            <rect key={`s${w.week}`} x={x(w.week)} y={PANEL - h} width={barW} height={Math.max(h, 0)}
              className={`bar-usage${hover?.week === w.week ? ' is-hover' : ''}`} />
          );
        })}

        {/* panel 2: EPA, diverging at zero */}
        <text x={PAD_L + 2} y={top2 - 8} className="axis-label">Total EPA</text>
        <line x1={PAD_L} x2={W - PAD_R} y1={zeroY} y2={zeroY} className="zero" />
        <text x={PAD_L - 6} y={top2 + 4} className="tick" textAnchor="end">{fmtEpa(epaMax, 0)}</text>
        <text x={PAD_L - 6} y={zeroY + 4} className="tick" textAnchor="end">0</text>
        <text x={PAD_L - 6} y={top2 + PANEL + 4} className="tick" textAnchor="end">{fmtEpa(-epaMax, 0)}</text>
        {weeks.map((w) => {
          const v = w.totalEpa ?? 0;
          const y = v >= 0 ? epaY(v) : zeroY;
          return (
            <rect key={`e${w.week}`} x={x(w.week)} y={y} width={barW} height={Math.abs(epaY(v) - zeroY)}
              className={`${v >= 0 ? 'bar-pos' : 'bar-neg'}${hover?.week === w.week ? ' is-hover' : ''}`} />
          );
        })}

        {/* week labels and hover targets wider than the marks */}
        {Array.from({ length: maxWeek }, (_, i) => i + 1).map((wk) => (
          <text key={`l${wk}`} x={PAD_L + (wk - 1) * slot + slot / 2} y={H - 4} className="tick" textAnchor="middle">
            {wk % 2 === 1 ? wk : ''}
          </text>
        ))}
        {weeks.map((w) => (
          <rect key={`h${w.week}`} data-testid={`week-${w.week}`} x={PAD_L + (w.week - 1) * slot} y={0} width={slot}
            height={H - 18} fill="transparent" className="week-target" tabIndex={0}
            aria-label={`Week ${w.week}: ${fmtPct(w.offenseSnapShare)} of snaps, EPA ${fmtEpa(w.totalEpa)}`}
            onMouseEnter={() => setHover(w)} onFocus={() => setHover(w)}>
            <title>{`Week ${w.week}: ${fmtPct(w.offenseSnapShare)} snaps, EPA ${fmtEpa(w.totalEpa)}`}</title>
          </rect>
        ))}
      </svg>
      </div>
      <p className="chart-legend" aria-hidden="true">
        <span><i className="swatch use" />Snap share</span>
        <span><i className="swatch pos" />Positive EPA week</span>
        <span><i className="swatch neg" />Negative EPA week</span>
      </p>
      <details className="chart-table">
        <summary>Show data table</summary>
        <table>
          <thead>
            <tr><th scope="col">Week</th><th scope="col">Opp</th><th scope="col">Snaps</th><th scope="col">Share</th>
              <th scope="col">Tgt</th><th scope="col">Car</th><th scope="col">Att</th><th scope="col">EPA</th></tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.week}>
                <td>{w.week}</td><td>{w.opponent ?? '–'}</td><td>{w.offenseSnaps ?? '–'}</td>
                <td>{fmtPct(w.offenseSnapShare)}</td><td>{w.targets}</td><td>{w.carries}</td><td>{w.attempts}</td>
                <td>{fmtEpa(w.totalEpa)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
