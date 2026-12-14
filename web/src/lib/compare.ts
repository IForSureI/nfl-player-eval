import { SEASON_COLUMNS, type SeasonCol } from './seasonColumns';

export const MAX_COMPARE = 4;

/** Season columns where a bigger number is the better one, so the leader can be marked. */
export const HIGHER_IS_BETTER = new Set([
  'Off snaps', 'Snap %', 'Att', 'Cmp%', 'Yds', 'TD', 'EPA/db', 'Rush EPA', 'Car', 'Rush yds', 'Rush TD', 'EPA/car',
  'Tgt', 'Tgt share', 'Rec', 'Rec yds', 'Rec TD', 'EPA/tgt', 'Def snaps', 'Tkl', 'Sacks', 'PD',
]);

/** Reads the ids from ?ids=a,b. Keeps the first four distinct ones. */
export function parseIds(raw: string | null): string[] {
  return [...new Set((raw ?? '').split(',').map((s) => s.trim()).filter(Boolean))].slice(0, MAX_COMPARE);
}

/** Turns a formatted cell back into a number to find the row leader. "–" and text give null. */
export function cellNumber(text: string): number | null {
  const n = Number.parseFloat(text.replace(/[$,%M+]/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** Index of the single best value in a row, or null when there is no clear leader. */
export function leaderIndex(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v != null);
  if (present.length < 2) return null;
  const best = Math.max(...present);
  const at = values.flatMap((v, i) => (v === best ? [i] : []));
  return at.length === 1 ? at[0] : null;
}

/** Columns for the groups on the page: one group's own set, or the union when groups differ. */
export function columnsFor(groups: string[]): SeasonCol[] {
  const seen = new Set<string>();
  const cols: SeasonCol[] = [];
  for (const g of groups.length ? groups : ['SPEC']) {
    for (const c of SEASON_COLUMNS[g] ?? SEASON_COLUMNS.SPEC) {
      if (c.label === 'Season' || seen.has(c.label)) continue;
      seen.add(c.label);
      cols.push(c);
    }
  }
  return cols;
}
