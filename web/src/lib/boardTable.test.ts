import { describe, expect, it } from 'vitest';
import type { Leaderboard, LeaderboardRow } from '../api/types';
import { boardColumns, sortRows } from './boardTable';

const row = (rank: number, name: string, epa: number | null, extra: number | null): LeaderboardRow => ({
  rank, playerId: String(rank), displayName: name, team: 'IND', games: 17, offenseSnaps: 500, offenseSnapShare: 0.8,
  volume: 100, epaPerPlay: epa, totalEpa: 10, extra: { aDOT: extra }, latestScoutGrade: null,
});
const board: Leaderboard = {
  position: 'WR', season: 2025, sort: 'epa_per_play', volumeLabel: 'Targets', minVolume: 50, extraColumns: ['aDOT'],
  rows: [row(1, 'Cole', 0.5, 9), row(2, 'Abe', 0.3, null), row(3, 'Bo', null, 14)],
};
const cols = boardColumns(board);

describe('board table sorting', () => {
  it('has one column per cell, extra columns included', () => {
    expect(cols.map((c) => c.label)).toEqual(['#', 'Player', 'Team', 'G', 'Snap %', 'Targets', 'EPA/play', 'Total EPA', 'aDOT', 'APY', 'Scout']);
  });

  it('sorts numbers either way and keeps missing values last', () => {
    expect(sortRows(board.rows, cols, { key: 'x:aDOT', dir: -1 }).map((r) => r.displayName)).toEqual(['Bo', 'Cole', 'Abe']);
    expect(sortRows(board.rows, cols, { key: 'x:aDOT', dir: 1 }).map((r) => r.displayName)).toEqual(['Cole', 'Bo', 'Abe']);
    expect(sortRows(board.rows, cols, { key: 'epa', dir: 1 }).map((r) => r.displayName)).toEqual(['Abe', 'Cole', 'Bo']);
  });

  it('sorts names alphabetically and leaves the board order alone with no sort', () => {
    expect(sortRows(board.rows, cols, { key: 'player', dir: 1 }).map((r) => r.displayName)).toEqual(['Abe', 'Bo', 'Cole']);
    expect(sortRows(board.rows, cols, null)).toBe(board.rows);
  });
});
