import type { SeasonLine } from '../api/types';
import { fmtEpa, fmtNum, fmtPct } from '../lib/format';

type Col = { label: string; title?: string; value: (s: SeasonLine) => string };

const base: Col[] = [
  { label: 'Season', value: (s) => String(s.season) },
  { label: 'Team', value: (s) => s.team ?? '–' },
  { label: 'G', title: 'Games', value: (s) => String(s.games) },
];
const offenseUsage: Col[] = [
  { label: 'Off snaps', value: (s) => fmtNum(s.offenseSnaps) },
  { label: 'Snap %', title: 'Average offense snap share in games played', value: (s) => fmtPct(s.offenseSnapShare) },
];
const passing: Col[] = [
  { label: 'Att', value: (s) => fmtNum(s.attempts) },
  { label: 'Cmp%', value: (s) => fmtPct(s.attempts ? s.completions / s.attempts : null, 1) },
  { label: 'Yds', value: (s) => fmtNum(s.passingYards) },
  { label: 'TD', value: (s) => String(s.passingTds) },
  { label: 'INT', value: (s) => String(s.interceptions) },
  { label: 'Sk', title: 'Sacks taken', value: (s) => String(s.sacksSuffered) },
  { label: 'EPA/db', title: 'Passing EPA per dropback (attempts + sacks)', value: (s) => fmtEpa(s.epaPerDropback, 3) },
];
const rushing: Col[] = [
  { label: 'Car', value: (s) => fmtNum(s.carries) },
  { label: 'Rush yds', value: (s) => fmtNum(s.rushingYards) },
  { label: 'Rush TD', value: (s) => String(s.rushingTds) },
  { label: 'EPA/car', title: 'Rushing EPA per carry', value: (s) => fmtEpa(s.epaPerCarry, 3) },
];
const receiving: Col[] = [
  { label: 'Tgt', value: (s) => fmtNum(s.targets) },
  { label: 'Tgt share', title: 'Average weekly target share', value: (s) => fmtPct(s.targetShare, 1) },
  { label: 'Rec', value: (s) => fmtNum(s.receptions) },
  { label: 'Rec yds', value: (s) => fmtNum(s.receivingYards) },
  { label: 'Rec TD', value: (s) => String(s.receivingTds) },
  { label: 'aDOT', title: 'Air yards per target', value: (s) => fmtNum(s.adot, 1) },
  { label: 'EPA/tgt', title: 'Receiving EPA per target', value: (s) => fmtEpa(s.epaPerTarget, 3) },
];
const defense: Col[] = [
  { label: 'Def snaps', value: (s) => fmtNum(s.defenseSnaps) },
  { label: 'Tkl', value: (s) => fmtNum(s.tackles) },
  { label: 'Sacks', value: (s) => fmtNum(s.sacks, 1) },
  { label: 'INT', value: (s) => String(s.defInterceptions) },
  { label: 'PD', title: 'Passes defended', value: (s) => String(s.passesDefended) },
];

const COLUMNS: Record<string, Col[]> = {
  QB: [...base, ...offenseUsage, ...passing, { label: 'Rush EPA', value: (s) => fmtEpa(s.rushingEpa, 1) }],
  RB: [...base, ...offenseUsage, ...rushing, ...receiving.filter((c) => ['Tgt', 'Rec yds', 'EPA/tgt'].includes(c.label))],
  WR: [...base, ...offenseUsage, ...receiving],
  TE: [...base, ...offenseUsage, ...receiving],
  OL: [...base, ...offenseUsage],
  DL: [...base, ...defense],
  LB: [...base, ...defense],
  DB: [...base, ...defense],
  SPEC: base,
};

export function SeasonTable({ group, seasons, inProgress }: { group: string; seasons: SeasonLine[]; inProgress?: { season: number; week: number } | null }) {
  const cols = COLUMNS[group] ?? COLUMNS.SPEC;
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
