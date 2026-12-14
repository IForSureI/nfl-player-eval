import { describe, expect, it } from 'vitest';
import { seasonLabel, signedWith, fmtDraft, fmtEpa, fmtHeight, fmtMoney, fmtPct, gradeBand } from './format';

describe('format helpers', () => {
  it('formats height in feet and inches', () => {
    expect(fmtHeight(70)).toBe(`5'10"`);
    expect(fmtHeight(null)).toBe('–');
  });

  it('keeps the sign on EPA', () => {
    expect(fmtEpa(0.1234, 3)).toBe('+0.123');
    expect(fmtEpa(-1.5, 1)).toBe('-1.5');
    expect(fmtEpa(null)).toBe('–');
  });

  it('formats money stored in millions and percentages stored as fractions', () => {
    expect(fmtMoney(22)).toBe('$22M');
    expect(fmtMoney(19.348)).toBe('$19.35M');
    expect(fmtPct(0.0731, 1)).toBe('7.3%');
  });

  it('describes draft position or undrafted', () => {
    expect(fmtDraft({ year: 2020, round: 2, pick: 41, team: 'IND' })).toBe('2020, round 2, pick 41, IND');
    expect(fmtDraft({ year: null, round: null, pick: null, team: null })).toBe('Undrafted');
  });

  it('bands the 20-80 scale', () => {
    expect([80, 70, 65, 50, 45, 30].map(gradeBand)).toEqual(['elite', 'elite', 'plus', 'avg', 'below', 'poor']);
  });

  it('says where a traded contract was signed and where it is now', () => {
    expect(signedWith(2026, 'Colts')).toBe('Signed 2026 with the Colts');
    expect(signedWith(2024, 'PHI/NE')).toBe('Signed 2024 with the Eagles, now with the Patriots');
  });

  it('marks a season in progress with its latest week', () => {
    const f = { inProgressSeason: 2026, throughWeek: 14 };
    expect(seasonLabel(2026, f)).toBe('2026, through Week 14');
    expect(seasonLabel(2025, f)).toBe('2025');
    expect(seasonLabel(2026, null)).toBe('2026');
  });
});

describe('contract club', () => {
  it('reads the current club from OverTheCap team strings', async () => {
    const { contractClub, elsewhere } = await import('./format');
    expect(contractClub('Falcons')).toBe('Falcons');
    expect(contractClub('IND/SF')).toBe('49ers');
    expect(contractClub('PHI/NE')).toBe('Patriots');
    expect(elsewhere('IND/SF', '49ers')).toBe(false);
    expect(elsewhere('Falcons', 'Colts')).toBe(true);
    expect(elsewhere(null, 'Colts')).toBe(false);
  });
});

