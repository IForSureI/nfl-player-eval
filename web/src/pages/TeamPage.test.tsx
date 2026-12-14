import { render, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SeasonLine, TeamRoster } from '../api/types';
import { signInAs, userWith, withProviders } from '../test/auth';
import { TeamPage } from './TeamPage';
import { TeamsPage } from './TeamsPage';

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const line = (over: Partial<SeasonLine>): SeasonLine => ({
  season: 2026, team: 'IND', games: 13, offenseSnaps: 587, offenseSnapShare: 0.76, attempts: 0, completions: 0, passingYards: 0,
  passingTds: 0, interceptions: 0, sacksSuffered: 0, passingEpa: null, epaPerDropback: null, carries: 240, rushingYards: 1000,
  rushingTds: 10, rushingEpa: -9.9, epaPerCarry: -0.041, targets: 53, receptions: 40, receivingYards: 320, receivingTds: 1,
  targetShare: 0.1, receivingEpa: null, epaPerTarget: -0.089, adot: 1, defenseSnaps: 0, tackles: 0, sacks: 0,
  defInterceptions: 0, passesDefended: 0, ...over,
} as SeasonLine);
const roster: TeamRoster = {
  team: 'IND', season: 2026, throughWeek: 14, seasons: [2026, 2025], playerCount: 2, totalApyMusd: 22, playersWithContract: 1,
  groups: [
    { group: 'RB', apyMusd: 22, players: [{ playerId: '00-0036223', displayName: 'Jonathan Taylor', position: 'RB', age: 27, apyMusd: 22, contractThrough: 2027, contractTeam: 'Colts', line: line({}) }] },
    { group: 'DB', apyMusd: 0, players: [{ playerId: '00-0000001', displayName: 'Test Corner', position: 'CB', age: 24, apyMusd: 0.41, contractThrough: 2026, contractTeam: 'Falcons', line: line({ offenseSnaps: 0, defenseSnaps: 700, tackles: 50 }) }] },
  ],
};

function stub() {
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    if (url.startsWith('/api/teams/IND')) return json(roster);
    if (url.startsWith('/api/teams/ZZ')) return json({}, 404);
    if (url.startsWith('/api/teams')) return json([{ team: 'IND', playerCount: 62, totalApyMusd: 263.9, topPlayerId: 'x', topPlayerName: 'Quenton Nelson' }]);
    return json({ seasons: [2026, 2025], teams: [], positionGroups: [], inProgressSeason: 2026, throughWeek: 14 });
  }));
}

afterEach(() => vi.unstubAllGlobals());

describe('team pages', () => {
  it('shows a team by position group with contracts, offense and defense columns', async () => {
    stub();
    signInAs(userWith('Coach'));
    render(withProviders(<Routes><Route path="/teams/:team" element={<TeamPage />} /></Routes>, '/teams/IND'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Colts' })).toBeInTheDocument();
    expect(screen.getByText(/2 players logged a snap or a stat for IND in 2026 through Week 14/)).toBeInTheDocument();
    const rb = screen.getByRole('region', { name: 'Running backs' });
    const row = within(rb).getByRole('row', { name: /Jonathan Taylor/ });
    expect(within(row).getByText('$22M')).toBeInTheDocument();
    expect(within(row).getByText('2027')).toBeInTheDocument();
    const db = screen.getByRole('region', { name: 'Defensive backs' });
    expect(within(db).getByRole('columnheader', { name: 'Def snaps' })).toBeInTheDocument();
    expect(within(db).getByText('700')).toBeInTheDocument();
    expect(within(db).getByText('now Falcons')).toBeInTheDocument(); // released, signed elsewhere
    expect(within(rb).queryByText(/^now /)).not.toBeInTheDocument();
  });

  it('says so when a team has no players that season', async () => {
    stub();
    signInAs(userWith('Coach'));
    render(withProviders(<Routes><Route path="/teams/:team" element={<TeamPage />} /></Routes>, '/teams/ZZ'));
    expect(await screen.findByRole('alert')).toHaveTextContent('No players for ZZ');
  });

  it('lists teams with their size, money and snap leader', async () => {
    stub();
    signInAs(userWith('Coach'));
    render(withProviders(<Routes><Route path="/teams" element={<TeamsPage />} /></Routes>, '/teams'));
    const link = await screen.findByRole('link', { name: /Colts/ });
    expect(link).toHaveAttribute('href', '/teams/IND?season=2026');
    expect(link).toHaveTextContent('62 players, $263.9M APY under contract');
    expect(link).toHaveTextContent('Most snaps: Quenton Nelson');
  });
});
