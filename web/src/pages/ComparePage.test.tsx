import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayerProfile, SeasonLine } from '../api/types';
import { signInAs, userWith, withProviders } from '../test/auth';
import { ComparePage } from './ComparePage';

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

const line = (season: number, targets: number, share: number, epa: number): SeasonLine => ({
  season, team: 'LA', games: 17, offenseSnaps: 1000, offenseSnapShare: 0.9, attempts: 0, completions: 0, passingYards: 0,
  passingTds: 0, interceptions: 0, sacksSuffered: 0, passingEpa: null, epaPerDropback: null, carries: 0, rushingYards: 0,
  rushingTds: 0, rushingEpa: null, epaPerCarry: null, targets, receptions: 100, receivingYards: 1200, receivingTds: 8,
  targetShare: share, receivingEpa: null, epaPerTarget: epa, adot: 9, defenseSnaps: 0, tackles: 0, sacks: 0,
  defInterceptions: 0, passesDefended: 0,
} as SeasonLine);

const profile = (id: string, name: string, seasons: SeasonLine[], apy: number): PlayerProfile => ({
  playerId: id, displayName: name, position: 'WR', positionGroup: 'WR', scoutingGroup: 'WR', team: 'LA', status: 'ACT',
  birthDate: null, age: 25, heightIn: 72, weightLb: 200, college: 'BYU', rookieSeason: 2023, yearsOfExperience: 3,
  draft: { year: 2023, round: 5, pick: 177, team: 'LA' }, headshotUrl: null, seasons, weeklySeason: null, weekly: [],
  currentContract: { team: 'LA', yearSigned: 2023, years: 4, valueMusd: 4, apyMusd: apy, guaranteedMusd: 1, apyCapPct: 0.01, isActive: true },
  contractHistory: [], scoutReports: [],
});

const files: Record<string, PlayerProfile> = {
  a: profile('a', 'Puka Nacua', [line(2025, 166, 0.31, 0.57), line(2024, 79, 0.27, 0.4)], 1.0),
  b: profile('b', 'Jaxon Smith-Njigba', [line(2025, 160, 0.33, 0.5)], 3.6),
};

function stub() {
  const fetchMock = vi.fn((url: string) => {
    const m = url.match(/\/api\/players\/([^/?]+)(\/projections)?$/);
    if (m && m[2]) return json({ playerId: m[1], run: null, projections: [] });
    if (m) return files[m[1]] ? json(files[m[1]]) : json({ title: 'Not found' }, 404);
    if (url.startsWith('/api/players?')) return json({ items: [{ playerId: 'b', displayName: 'Jaxon Smith-Njigba', position: 'WR', positionGroup: 'WR', team: 'SEA', age: 24, college: 'Ohio State', lastSeason: 2025 }], total: 1, page: 1, pageSize: 8 });
    if (url === '/api/meta/filters') return json({ seasons: [2025, 2024], teams: [], positionGroups: [], inProgressSeason: null, throughWeek: null });
    return json({});
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const page = (path: string) => withProviders(<Routes><Route path="/compare" element={<ComparePage />} /></Routes>, path);

afterEach(() => vi.unstubAllGlobals());

describe('ComparePage', () => {
  it('puts the chosen players side by side and marks the leader in each row', async () => {
    stub();
    signInAs(userWith('Coach'));
    render(page('/compare?ids=a,b'));
    expect(await screen.findByRole('link', { name: 'Puka Nacua' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Jaxon Smith-Njigba' })).toBeInTheDocument();
    const share = screen.getByRole('row', { name: /Tgt share/ });
    expect(within(share).getByText('33.0%')).toHaveClass('lead');
    expect(within(share).getByText('31.0%')).not.toHaveClass('lead');
    const apy = screen.getByRole('row', { name: /APY/ });
    expect(within(apy).getByText('$3.6M')).toHaveClass('lead');
  });

  it('adds a player from search and says when an id does not exist', async () => {
    stub();
    signInAs(userWith('Coach'));
    render(page('/compare?ids=a,zz'));
    expect(await screen.findByText(/Not found \(zz\)/)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Add a player'), 'Jax');
    await user.click(await screen.findByRole('button', { name: 'Jaxon Smith-Njigba' }));
    expect(await screen.findByRole('link', { name: 'Jaxon Smith-Njigba' })).toBeInTheDocument();
    expect(screen.getByText('3 of 4 chosen')).toBeInTheDocument();
  });

  it('shows how to start when nothing is chosen', async () => {
    stub();
    signInAs(userWith('Coach'));
    render(page('/compare'));
    expect(await screen.findByText(/Add two or more players/)).toBeInTheDocument();
  });
});
