import type { Leaderboard, LeaderboardRow } from '../api/types';

export type Col = { key: string; label: string; num: boolean; title?: string; sortable?: boolean; value: (r: LeaderboardRow) => number | string | null };

export function boardColumns(board: Leaderboard): Col[] {
  return [
    { key: 'rank', label: '#', num: true, value: (r) => r.rank },
    { key: 'player', label: 'Player', num: false, value: (r) => r.displayName },
    { key: 'team', label: 'Team', num: false, value: (r) => r.team },
    { key: 'games', label: 'G', num: true, title: 'Games', value: (r) => r.games },
    { key: 'snap', label: 'Snap %', num: true, value: (r) => r.offenseSnapShare },
    { key: 'volume', label: board.volumeLabel, num: true, value: (r) => r.volume },
    { key: 'epa', label: 'EPA/play', num: true, value: (r) => r.epaPerPlay },
    { key: 'total', label: 'Total EPA', num: true, value: (r) => r.totalEpa },
    ...board.extraColumns.map((c): Col => ({ key: `x:${c}`, label: c, num: true, value: (r) => r.extra[c] ?? null })),
    { key: 'apy', label: 'APY', num: true, title: 'Average per year of his active contract, $M', value: (r) => r.currentApyMusd ?? null },
    { key: 'scout', label: 'Scout', num: true, title: 'Latest overall scout grade', value: (r) => r.latestScoutGrade },
  ];
}

/** Missing values always sort last, whichever way the column is sorted. */
export function sortRows(rows: LeaderboardRow[], columns: Col[], by: { key: string; dir: 1 | -1 } | null) {
  if (!by) return rows;
  const col = columns.find((c) => c.key === by.key);
  if (!col) return rows;
  return [...rows].sort((a, b) => {
    const x = col.value(a);
    const y = col.value(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    const d = typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y)) : x - y;
    return d * by.dir || a.rank - b.rank;
  });
}

export function downloadCsv(board: Leaderboard, columns: Col[], rows: LeaderboardRow[]) {
  const cell = (v: number | string | null) => {
    if (v == null) return '';
    const s = typeof v === 'number' && !Number.isInteger(v) ? String(Number(v.toFixed(4))) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    ['player_id', ...columns.map((c) => c.label)].map(cell).join(','),
    ...rows.map((r) => [r.playerId, ...columns.map((c) => c.value(r))].map(cell).join(',')),
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\n') + '\n'], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${board.position}-${board.season}-${board.sort}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

