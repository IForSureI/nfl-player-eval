import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayerPercentiles } from '../api/types';
import { PercentilePanel } from './PercentilePanel';

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const data = (season: number, qualified = true): PlayerPercentiles => ({
  playerId: 'p', season, group: 'WR', volumeLabel: 'Targets', minVolume: 50, poolSize: 78, qualified, seasons: [2026, 2025],
  metrics: [
    { key: 'targets', label: 'Targets', value: 166, percentile: 97, lowerIsBetter: false, neutral: false },
    { key: 'epa_per_target', label: 'EPA per target', value: 0.574, percentile: 99, lowerIsBetter: false, neutral: false },
    { key: 'adot', label: 'Depth of target', value: 9.4, percentile: 30, lowerIsBetter: false, neutral: true },
  ],
  comparables: [{ playerId: 'q', displayName: 'Tyreek Hill', season: 2023, team: 'MIA', distance: 0.55, values: { targets: 171, epa_per_target: 0.6 } }],
});

afterEach(() => vi.unstubAllGlobals());

describe('PercentilePanel', () => {
  it('ranks each metric, keeps neutral ones uncolored and lists the closest seasons', async () => {
    const fetchMock = vi.fn((url: string) => json(data(url.includes('season=2025') ? 2025 : 2026, !url.includes('season=2025'))));
    vi.stubGlobal('fetch', fetchMock);
    render(<MemoryRouter><PercentilePanel playerId="p" filters={null} /></MemoryRouter>);
    expect(await screen.findByText(/Percentile among the 78 wide receivers with at least 50 targets in 2026/)).toBeInTheDocument();
    const epa = screen.getByText('EPA per target', { selector: '.pct-label' }).closest('li')!;
    expect(within(epa).getByText('+0.574')).toBeInTheDocument();
    expect(within(epa).getByText('99th')).toBeInTheDocument();
    expect(screen.getByText('Depth of target', { selector: '.pct-label' }).closest('li')).toHaveClass('neutral');
    expect(screen.getByRole('link', { name: 'Tyreek Hill' })).toHaveAttribute('href', '/players/q');

    await userEvent.setup().selectOptions(screen.getByLabelText('Season'), '2025');
    expect(await screen.findByText(/treat these as a small sample/)).toBeInTheDocument();
  });

  it('renders nothing for groups without percentiles', async () => {
    vi.stubGlobal('fetch', vi.fn(() => json({}, 404)));
    const { container } = render(<MemoryRouter><PercentilePanel playerId="p" filters={null} /></MemoryRouter>);
    await new Promise((r) => setTimeout(r, 20));
    expect(container).toBeEmptyDOMElement();
  });
});
