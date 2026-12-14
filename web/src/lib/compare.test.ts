import { describe, expect, it } from 'vitest';
import { cellNumber, columnsFor, leaderIndex, MAX_COMPARE, parseIds } from './compare';

describe('compare helpers', () => {
  it('keeps the first four distinct ids from the address', () => {
    expect(parseIds(' a, b,,a ,c,d,e')).toEqual(['a', 'b', 'c', 'd']);
    expect(parseIds(null)).toEqual([]);
    expect(MAX_COMPARE).toBe(4);
  });

  it('reads formatted cells back as numbers', () => {
    expect(cellNumber('+0.215')).toBe(0.215);
    expect(cellNumber('-0.04')).toBe(-0.04);
    expect(cellNumber('28.4%')).toBe(28.4);
    expect(cellNumber('1,204')).toBe(1204);
    expect(cellNumber('$22.5M')).toBe(22.5);
    expect(cellNumber('–')).toBeNull();
  });

  it('marks a leader only when one player is strictly best', () => {
    expect(leaderIndex([0.1, 0.3, null])).toBe(1);
    expect(leaderIndex([0.3, 0.3])).toBeNull();
    expect(leaderIndex([0.3, null])).toBeNull();
    expect(leaderIndex([-0.2, -0.1])).toBe(1);
  });

  it('uses one group\'s columns, or the union when groups differ, without the season column', () => {
    const wr = columnsFor(['WR']).map((c) => c.label);
    expect(wr).toContain('Tgt share');
    expect(wr).not.toContain('Season');
    const mixed = columnsFor(['QB', 'WR']).map((c) => c.label);
    expect(mixed).toContain('EPA/db');
    expect(mixed).toContain('EPA/tgt');
    expect(new Set(mixed).size).toBe(mixed.length);
  });
});
