import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import type { Filters, PlayerPercentiles } from '../api/types';
import { seasonLabel } from '../lib/format';
import { fmtPercentileValue, GROUP_PLURAL, ordinal, percentileWord } from '../lib/percentiles';

/** Where a player's season ranks in his position group, and the closest seasons by other players. */
export function PercentilePanel({ playerId, filters }: { playerId: string; filters: Filters | null }) {
  const [season, setSeason] = useState<number | undefined>(undefined);
  const [data, setData] = useState<PlayerPercentiles | null | 'none'>(null);

  useEffect(() => {
    let live = true;
    api.percentiles(playerId, season)
      .then((d) => { if (live) setData(d); })
      .catch(() => { if (live) setData('none'); });
    return () => { live = false; };
  }, [playerId, season]);

  if (data === 'none' || data === null) return null;
  const label = seasonLabel(data.season, filters);
  const group = GROUP_PLURAL[data.group] ?? data.group;
  const metricLabel = new Map(data.metrics.map((m) => [m.key, m.label]));
  const keyMetrics = data.metrics.filter((m) => !m.neutral).slice(0, 3).map((m) => m.key);

  return (
    <section className="block ranks" aria-labelledby="ranks-title">
      <div className="section-head">
        <h2 id="ranks-title">Where he ranks</h2>
        {data.seasons.length > 1 && (
          <label className="inline-select">
            <span className="sr-only">Season</span>
            <select value={data.season} onChange={(e) => setSeason(Number(e.target.value))}>
              {data.seasons.map((s) => <option key={s} value={s}>{seasonLabel(s, filters)}</option>)}
            </select>
          </label>
        )}
      </div>
      <p className="muted ranks-pool">
        Percentile among the {data.poolSize} {group} with at least {data.minVolume} {data.volumeLabel.toLowerCase()} in {label}.
        {!data.qualified && ` He had fewer than ${data.minVolume}, so treat these as a small sample.`}
      </p>
      <div className="ranks-grid">
        <ol className="pct-list">
          {data.metrics.map((m) => (
            <li key={m.key} className={m.neutral ? 'neutral' : undefined}>
              <span className="pct-label">{m.label}{m.lowerIsBetter && <span className="muted"> (lower is better)</span>}</span>
              <span className="pct-value">{fmtPercentileValue(m.key, m.value)}</span>
              <span className="pct-bar" aria-hidden="true">
                <span style={{ width: `${m.percentile ?? 0}%` }} />
              </span>
              <span className="pct-num">
                {m.percentile == null ? '–' : ordinal(m.percentile)}
                <span className="sr-only"> percentile{m.neutral ? '' : `, ${percentileWord(m.percentile)}`}</span>
              </span>
            </li>
          ))}
        </ol>
        {data.comparables.length > 0 && (
          <div className="comps">
            <h3>Closest seasons</h3>
            <p className="muted">Other {group}' qualified seasons from every loaded year with the nearest profile on these metrics.</p>
            <div className="table-wrap">
            <table className="data comps-table">
              <thead>
                <tr>
                  <th scope="col">Season</th>
                  {keyMetrics.map((k) => <th key={k} scope="col" className="num">{metricLabel.get(k)}</th>)}
                </tr>
              </thead>
              <tbody>
                {data.comparables.map((c) => (
                  <tr key={`${c.playerId}-${c.season}`}>
                    <td><Link to={`/players/${c.playerId}`}>{c.displayName}</Link> <span className="muted">{c.season}{c.team ? `, ${c.team}` : ''}</span></td>
                    {keyMetrics.map((k) => <td key={k} className="num">{fmtPercentileValue(k, c.values[k])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
