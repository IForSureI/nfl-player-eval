import { describe, expect, it } from 'vitest';
import type { Board, BoardEntry } from '../api/types';
import { dropOnEntry, dropOnTier, step } from './boardMoves';

const e = (entryId: number, tierId: number, tierRank: number): BoardEntry => ({
  entryId, tierId, tierRank, rank: 0, playerId: `p${entryId}`, displayName: `P${entryId}`, position: 'WR', team: 'IND',
  age: 25, note: null, grades: { reportCount: 0, averageOverall: null, latestOverall: null, latestReportDate: null },
  currentApyMusd: null,
});

// Tier 10: entries 1, 2, 3. Tier 20: entry 4. Tier 30: empty.
const board: Board = {
  boardId: 1, name: 'B', boardType: 'draft', season: 2027, createdBy: 'x', createdByUserId: 1, updatedAtUtc: '',
  tiers: [{ tierId: 20, name: 'Tier 2', sortOrder: 2 }, { tierId: 10, name: 'Tier 1', sortOrder: 1 }, { tierId: 30, name: 'Tier 3', sortOrder: 3 }],
  entries: [e(1, 10, 1), e(2, 10, 2), e(3, 10, 3), e(4, 20, 1)],
};

describe('board moves', () => {
  it('dropping on an entry takes its slot', () => {
    expect(dropOnEntry(board, 3, 1)).toEqual({ tierId: 10, tierRank: 1 });
    expect(dropOnEntry(board, 1, 4)).toEqual({ tierId: 20, tierRank: 1 });
    expect(dropOnEntry(board, 2, 2)).toBeNull();
  });

  it('dropping on a tier appends, and is a no-op for the last entry of that tier', () => {
    expect(dropOnTier(board, 1, 30)).toEqual({ tierId: 30, tierRank: 1 });
    expect(dropOnTier(board, 1, 20)).toEqual({ tierId: 20, tierRank: 2 });
    expect(dropOnTier(board, 1, 10)).toEqual({ tierId: 10, tierRank: 3 });
    expect(dropOnTier(board, 3, 10)).toBeNull();
  });

  it('keyboard steps move one slot and cross tier edges', () => {
    expect(step(board, 2, -1)).toEqual({ tierId: 10, tierRank: 1 });
    expect(step(board, 1, -1)).toBeNull();
    expect(step(board, 3, 1)).toEqual({ tierId: 20, tierRank: 1 });
    expect(step(board, 4, -1)).toEqual({ tierId: 10, tierRank: 4 });
    expect(step(board, 4, 1)).toEqual({ tierId: 30, tierRank: 1 });
  });
});
