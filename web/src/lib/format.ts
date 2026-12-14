import type { BoardType } from '../api/types';

const dash = '–';

export const fmtHeight = (inches: number | null) =>
  inches == null ? dash : `${Math.floor(inches / 12)}'${inches % 12}"`;

export const fmtPct = (v: number | null | undefined, digits = 0) =>
  v == null ? dash : `${(v * 100).toFixed(digits)}%`;

export const fmtNum = (v: number | null | undefined, digits = 0) =>
  v == null ? dash : v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** EPA values keep their sign so negative plays read clearly. */
export const fmtEpa = (v: number | null | undefined, digits = 2) =>
  v == null ? dash : `${v > 0 ? '+' : ''}${v.toFixed(digits)}`;

/** Contract money is stored in millions of USD. */
export const fmtMoney = (musd: number | null | undefined) =>
  musd == null ? dash : `$${musd.toLocaleString('en-US', { maximumFractionDigits: 2 })}M`;

export const fmtDraft = (d: { year: number | null; round: number | null; pick: number | null; team: string | null }) =>
  d.year == null ? 'Undrafted' : `${d.year}, round ${d.round ?? '?'}, pick ${d.pick ?? '?'}${d.team ? `, ${d.team}` : ''}`;

const POSITIONS: Record<string, string> = {
  QB: 'Quarterback', RB: 'Running back', FB: 'Fullback', WR: 'Wide receiver', TE: 'Tight end',
  T: 'Offensive tackle', OT: 'Offensive tackle', G: 'Guard', OG: 'Guard', C: 'Center', OL: 'Offensive lineman',
  DE: 'Defensive end', DT: 'Defensive tackle', NT: 'Nose tackle', DL: 'Defensive lineman',
  LB: 'Linebacker', OLB: 'Outside linebacker', ILB: 'Inside linebacker', MLB: 'Middle linebacker',
  CB: 'Cornerback', S: 'Safety', SAF: 'Safety', FS: 'Free safety', SS: 'Strong safety', DB: 'Defensive back',
  K: 'Kicker', P: 'Punter', LS: 'Long snapper',
};
export const positionName = (code: string | null) => (code ? POSITIONS[code.toUpperCase()] ?? code : null);

const TEAMS: Record<string, string> = {
  ARI: 'Cardinals', ATL: 'Falcons', BAL: 'Ravens', BUF: 'Bills', CAR: 'Panthers', CHI: 'Bears', CIN: 'Bengals',
  CLE: 'Browns', DAL: 'Cowboys', DEN: 'Broncos', DET: 'Lions', GB: 'Packers', HOU: 'Texans', IND: 'Colts',
  JAX: 'Jaguars', KC: 'Chiefs', LA: 'Rams', LAR: 'Rams', LAC: 'Chargers', LV: 'Raiders', MIA: 'Dolphins',
  MIN: 'Vikings', NE: 'Patriots', NO: 'Saints', NYG: 'Giants', NYJ: 'Jets', PHI: 'Eagles', PIT: 'Steelers',
  SEA: 'Seahawks', SF: '49ers', TB: 'Buccaneers', TEN: 'Titans', WAS: 'Commanders',
};
export const teamName = (abbr: string | null) => (abbr ? TEAMS[abbr.toUpperCase()] ?? abbr : null);

const STATUSES: Record<string, string> = {
  ACT: 'active roster', RES: 'reserve list', INA: 'inactive', DEV: 'practice squad', CUT: 'released',
  RET: 'retired', UFA: 'free agent', RFA: 'restricted free agent', EXE: 'exempt',
};
export const statusName = (code: string) => STATUSES[code.toUpperCase()] ?? code;

/** 20-80 scale bands used to color grade chips. */
export function gradeBand(grade: number): 'elite' | 'plus' | 'avg' | 'below' | 'poor' {
  if (grade >= 70) return 'elite';
  if (grade >= 60) return 'plus';
  if (grade >= 50) return 'avg';
  if (grade >= 40) return 'below';
  return 'poor';
}

/** "2026, through Week 14" for a season in progress, the plain year otherwise. */
export const seasonLabel = (season: number, f: { inProgressSeason: number | null; throughWeek: number | null } | null) =>
  f && f.inProgressSeason === season && f.throughWeek ? `${season}, through Week ${f.throughWeek}` : String(season);

export const todayIso = () => {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60_000).toISOString().slice(0, 10);
};

/** Shares print as percentages, EPA per play keeps its sign. */
export const fmtMetric = (metric: string, v: number | null | undefined) =>
  metric === 'epa_per_play' ? fmtEpa(v, 3) : fmtPct(v, 1);

/** Errors on shares read better as percentage points. */
export const fmtError = (metric: string, v: number) =>
  metric === 'epa_per_play' ? v.toFixed(3) : `${(v * 100).toFixed(2)} pts`;

export const BOARD_TYPE_LABEL: Record<BoardType, string> = { draft: 'Draft', free_agent: 'Free agent' };

/** OverTheCap lists a traded contract as "PHI/NE": signed with the first team, now with the last. */
export function signedWith(year: number, team: string) {
  const parts = team.split('/').map((t) => t.trim()).filter(Boolean);
  if (parts.length < 2) return `Signed ${year} with the ${team}`;
  return `Signed ${year} with the ${teamName(parts[0])}, now with the ${teamName(parts[parts.length - 1])}`;
}

/**
 * The club holding a contract, as a nickname. OverTheCap writes one club ("Falcons") or, after a trade,
 * the signing club then the current one ("PHI/NE", "IND/SF"), sometimes as abbreviations.
 */
export function contractClub(team: string | null | undefined): string | null {
  if (!team) return null;
  const last = team.split('/').at(-1)!.trim();
  return TEAMS[last.toUpperCase()] ?? last;
}

/** True when his active contract is with another club than the one named, after a release or trade. */
export const elsewhere = (contractTeam: string | null | undefined, nick: string | null) =>
  !!contractTeam && !!nick && contractClub(contractTeam) !== nick;
