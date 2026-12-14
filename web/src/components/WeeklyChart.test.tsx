import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { WeekPoint } from '../api/types';
import { WeeklyChart } from './WeeklyChart';

const weeks: WeekPoint[] = [
  { week: 1, opponent: 'MIA', offenseSnaps: 52, offenseSnapShare: 0.71, targets: 3, carries: 18, attempts: 0, totalEpa: 2.3 },
  { week: 2, opponent: 'DEN', offenseSnaps: 60, offenseSnapShare: 0.8, targets: 1, carries: 20, attempts: 0, totalEpa: -1.2 },
  { week: 4, opponent: 'LA', offenseSnaps: 48, offenseSnapShare: 0.66, targets: 2, carries: 15, attempts: 0, totalEpa: null },
];

describe('WeeklyChart', () => {
  it('is an accessible image with a data table fallback', () => {
    render(<WeeklyChart season={2025} weeks={weeks} />);
    expect(screen.getByRole('img', { name: /2025 weekly usage and efficiency/i })).toBeInTheDocument();
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(weeks.length + 1); // header + one per week
  });

  it('summarises the season and shows week detail on hover', () => {
    render(<WeeklyChart season={2025} weeks={weeks} />);
    expect(screen.getByText(/total EPA \+1\.1/)).toBeInTheDocument();
    fireEvent.mouseEnter(screen.getByTestId('week-2'));
    expect(screen.getByText('Week 2')).toBeInTheDocument();
    expect(screen.getByText(/vs DEN/)).toBeInTheDocument();
  });

  it('handles a player with no weekly rows', () => {
    render(<WeeklyChart season={2025} weeks={[]} />);
    expect(screen.getByText(/no weekly data/i)).toBeInTheDocument();
  });
});
