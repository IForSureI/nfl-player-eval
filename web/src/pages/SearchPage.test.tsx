import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SearchPage } from './SearchPage';

const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

afterEach(() => vi.unstubAllGlobals());

describe('SearchPage', () => {
  it('passes URL filters to the API and links each result to its profile', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.startsWith('/api/meta/filters')) return json({ teams: ['HOU', 'IND'], positionGroups: ['RB'], seasons: [2025] });
      return json({
        items: [{ playerId: '00-0036223', displayName: 'Jonathan Taylor', position: 'RB', positionGroup: 'RB',
          team: 'IND', college: 'Wisconsin', age: 27, status: 'ACT', lastSeason: 2025 }],
        total: 1, page: 1, pageSize: 25,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<MemoryRouter initialEntries={['/?q=taylor&position=RB&team=IND']}><SearchPage /></MemoryRouter>);

    const link = await screen.findByRole('link', { name: 'Jonathan Taylor' });
    expect(link).toHaveAttribute('href', '/players/00-0036223');
    expect(screen.getByText('1 players')).toBeInTheDocument();
    const searchCall = fetchMock.mock.calls.map((c) => c[0]).find((u) => u.startsWith('/api/players'));
    expect(searchCall).toContain('q=taylor');
    expect(searchCall).toContain('position=RB');
    expect(searchCall).toContain('team=IND');
  });

  it('shows an empty state', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => url.startsWith('/api/meta')
      ? json({ teams: [], positionGroups: [], seasons: [] })
      : json({ items: [], total: 0, page: 1, pageSize: 25 })));
    render(<MemoryRouter><SearchPage /></MemoryRouter>);
    expect(await screen.findByText(/no players match/i)).toBeInTheDocument();
  });
});
