import type { SeasonLine } from '../api/types';
import { fmtEpa, fmtNum, fmtPct } from './format';

export type SeasonCol = { label: string; title?: string; value: (s: SeasonLine) => string };

const base: SeasonCol[] = [
  { label: 'Season', value: (s) => String(s.season) },
  { label: 'Team', value: (s) => s.team ?? '–' },
  { label: 'G', title: 'Games', value: (s) => String(s.games) },
];
const offenseUsage: SeasonCol[] = [
  { label: 'Off snaps', value: (s) => fmtNum(s.offenseSnaps) },
  { label: 'Snap %', title: 'Average offense snap share in games played', value: (s) => fmtPct(s.offenseSnapShare) },
];
const passing: SeasonCol[] = [
  { label: 'Att', value: (s) => fmtNum(s.attempts) },
  { label: 'Cmp%', value: (s) => fmtPct(s.attempts ? s.completions / s.attempts : null, 1) },
  { label: 'Yds', value: (s) => fmtNum(s.passingYards) },
  { label: 'TD', value: (s) => String(s.passingTds) },
  { label: 'INT', value: (s) => String(s.interceptions) },
  { label: 'Sk', title: 'Sacks taken', value: (s) => String(s.sacksSuffered) },
  { label: 'EPA/db', title: 'Passing EPA per dropback (attempts + sacks)', value: (s) => fmtEpa(s.epaPerDropback, 3) },
];
const rushing: SeasonCol[] = [
  { label: 'Car', value: (s) => fmtNum(s.carries) },
  { label: 'Rush yds', value: (s) => fmtNum(s.rushingYards) },
  { label: 'Rush TD', value: (s) => String(s.rushingTds) },
  { label: 'EPA/car', title: 'Rushing EPA per carry', value: (s) => fmtEpa(s.epaPerCarry, 3) },
];
const receiving: SeasonCol[] = [
  { label: 'Tgt', value: (s) => fmtNum(s.targets) },
  { label: 'Tgt share', title: 'Average weekly target share', value: (s) => fmtPct(s.targetShare, 1) },
  { label: 'Rec', value: (s) => fmtNum(s.receptions) },
  { label: 'Rec yds', value: (s) => fmtNum(s.receivingYards) },
  { label: 'Rec TD', value: (s) => String(s.receivingTds) },
  { label: 'aDOT', title: 'Air yards per target', value: (s) => fmtNum(s.adot, 1) },
  { label: 'EPA/tgt', title: 'Receiving EPA per target', value: (s) => fmtEpa(s.epaPerTarget, 3) },
];
const defense: SeasonCol[] = [
  { label: 'Def snaps', value: (s) => fmtNum(s.defenseSnaps) },
  { label: 'Tkl', value: (s) => fmtNum(s.tackles) },
  { label: 'Sacks', value: (s) => fmtNum(s.sacks, 1) },
  { label: 'INT', value: (s) => String(s.defInterceptions) },
  { label: 'PD', title: 'Passes defended', value: (s) => String(s.passesDefended) },
];

/** Season columns per scouting group. The compare page uses the same ones. */
export const SEASON_COLUMNS: Record<string, SeasonCol[]> = {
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
