import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Leaderboard, LeaderboardRow, PlayerSummary } from './types';
import { demoApi, filterBoard, searchIndex } from './demo';

const player = (playerId: string, displayName: string, position: string, team: string | null): PlayerSummary => ({
  playerId, displayName, position, positionGroup: position, team, college: null, age: null, status: 'ACT', lastSeason: 2025,
});

// The snapshot keeps the API's default order, so index position stands in for "latest season, then snaps".
const index = [
  player('1', 'Josh Allen', 'QB', 'BUF'),
  player('2', 'Jonathan Taylor', 'RB', 'IND'),
  player('3', 'Josh Downs', 'WR', 'IND'),
  player('4', 'Tyler Allen', 'WR', null),
];

describe('searchIndex', () => {
  it('matches names that contain the text and puts prefix matches first', () => {
    const r = searchIndex(index, { q: 'allen' });
    expect(r.items.map((p) => p.playerId)).toEqual(['1', '4']);
    const j = searchIndex(index, { q: 'jo' });
    expect(j.items.map((p) => p.playerId)).toEqual(['1', '2', '3']);
  });

  it('filters by position and team and pages the result', () => {
    expect(searchIndex(index, { team: 'ind' }).items.map((p) => p.playerId)).toEqual(['2', '3']);
    expect(searchIndex(index, { position: 'WR' }).total).toBe(2);
    const page2 = searchIndex(index, { pageSize: 3, page: 2 });
    expect(page2.items.map((p) => p.playerId)).toEqual(['4']);
    expect(page2.total).toBe(4);
  });
});

describe('filterBoard', () => {
  const row = (rank: number, volume: number): LeaderboardRow => ({
    rank, playerId: String(rank), displayName: `P${rank}`, team: null, games: 17, offenseSnaps: 500, offenseSnapShare: 0.8,
    volume, epaPerPlay: 0.1, totalEpa: 10, extra: {}, latestScoutGrade: null,
  });
  const board: Leaderboard = {
    position: 'WR', season: 2025, sort: 'epa_per_play', volumeLabel: 'Targets', minVolume: 50, extraColumns: [],
    rows: [row(1, 60), row(2, 120), row(3, 55), row(4, 150)],
  };

  it('raises the minimum and re-ranks the rows that remain', () => {
    const b = filterBoard(board, 100, 50);
    expect(b.minVolume).toBe(100);
    expect(b.rows.map((r) => [r.playerId, r.rank])).toEqual([['2', 1], ['4', 2]]);
  });

  it('never goes below the snapshot minimum and applies the limit', () => {
    const b = filterBoard(board, 10, 2);
    expect(b.minVolume).toBe(50);
    expect(b.rows).toHaveLength(2);
  });
});

describe('demo data loading', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('retries a file after a failed request instead of caching the failure', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError('network down'))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ pulledAtUtc: '2026-12-14T00:00:00Z' }]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(demoApi.dataLoads()).rejects.toThrow('network down');
    await Promise.resolve();
    await expect(demoApi.dataLoads()).resolves.toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
