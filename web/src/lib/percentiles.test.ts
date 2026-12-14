import { describe, expect, it } from 'vitest';
import { fmtPercentileValue, ordinal, percentileWord } from './percentiles';

describe('percentile helpers', () => {
  it('formats each metric like the rest of the app', () => {
    expect(fmtPercentileValue('target_share', 0.301)).toBe('30.1%');
    expect(fmtPercentileValue('epa_per_target', 0.574)).toBe('+0.574');
    expect(fmtPercentileValue('rec_epa_per_target', -0.089)).toBe('-0.089');
    expect(fmtPercentileValue('yards_per_carry', 4.1667)).toBe('4.2');
    expect(fmtPercentileValue('targets', 166)).toBe('166');
    expect(fmtPercentileValue('targets', null)).toBe('–');
  });

  it('writes ordinals and bands', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 83, 100].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '83rd', '100th']);
    expect(percentileWord(95)).toBe('elite');
    expect(percentileWord(50)).toBe('average');
    expect(percentileWord(5)).toBe('poor');
  });
});
