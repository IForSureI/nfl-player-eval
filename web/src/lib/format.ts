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
  d.year == null ? 'Undrafted' : `${d.year} R${d.round ?? '?'} #${d.pick ?? '?'}${d.team ? ` (${d.team})` : ''}`;

/** 20-80 scale bands used to color grade chips. */
export function gradeBand(grade: number): 'elite' | 'plus' | 'avg' | 'below' | 'poor' {
  if (grade >= 70) return 'elite';
  if (grade >= 60) return 'plus';
  if (grade >= 50) return 'avg';
  if (grade >= 40) return 'below';
  return 'poor';
}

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
