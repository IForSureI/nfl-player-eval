import type { SeasonLine } from '../api/types';
import { SEASON_COLUMNS } from '../lib/seasonColumns';

export function SeasonTable({ group, seasons, inProgress }: { group: string; seasons: SeasonLine[]; inProgress?: { season: number; week: number } | null }) {
  const cols = SEASON_COLUMNS[group] ?? SEASON_COLUMNS.SPEC;
  if (seasons.length === 0) return <p className="muted">No regular-season lines in the loaded seasons.</p>;
  return (
    <div className="table-wrap">
      <table className="data">
        <caption className="sr-only">Regular-season usage and efficiency, last three seasons</caption>
        <thead>
          <tr>
            {cols.map((c, i) => (
              <th key={c.label} scope="col" className={i > 1 ? 'num' : undefined} title={c.title}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {seasons.map((s) => (
            <tr key={s.season}>
              {cols.map((c, i) => (
                <td key={c.label} className={i > 1 ? 'num' : undefined}>
                  {c.value(s)}
                  {i === 0 && inProgress?.season === s.season && <abbr className="in-progress" title={`Through Week ${inProgress.week}`}>*</abbr>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {inProgress && seasons.some((s) => s.season === inProgress.season) && (
        <p className="table-note">* {inProgress.season} through Week {inProgress.week}. Snap counts for the latest week can arrive a few days after the game.</p>
      )}
    </div>
  );
}
