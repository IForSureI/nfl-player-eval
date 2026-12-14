import { fmtEpa, fmtNum, fmtPct } from './format';

const PCT = new Set(['target_share', 'snap_share', 'completion_pct', 'catch_rate', 'td_rate', 'int_rate', 'sack_rate']);
const ONE_DECIMAL = new Set(['yards_per_target', 'yards_per_carry', 'yards_per_attempt', 'adot']);

/** Formats a percentile metric's value the way the rest of the app shows it. */
export function fmtPercentileValue(key: string, v: number | null | undefined): string {
  if (v == null) return '–';
  if (PCT.has(key)) return fmtPct(v, 1);
  if (key.startsWith('epa_') || key.includes('_epa_')) return fmtEpa(v, 3);
  if (ONE_DECIMAL.has(key)) return fmtNum(v, 1);
  return fmtNum(v);
}

/** A scout's shorthand for a percentile band. */
export function percentileWord(p: number | null): string {
  if (p == null) return '';
  if (p >= 90) return 'elite';
  if (p >= 70) return 'strong';
  if (p >= 40) return 'average';
  if (p >= 20) return 'weak';
  return 'poor';
}

/** "1st", "22nd", "83rd", "11th". */
export function ordinal(n: number): string {
  const s = n % 100;
  if (s >= 11 && s <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

export const GROUP_PLURAL: Record<string, string> = {
  QB: 'quarterbacks', RB: 'running backs', WR: 'wide receivers', TE: 'tight ends',
  OL: 'offensive linemen', DL: 'defensive linemen', LB: 'linebackers', DB: 'defensive backs', SPEC: 'specialists',
};
