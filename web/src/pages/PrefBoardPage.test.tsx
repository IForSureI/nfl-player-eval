import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Board, BoardEntry, BoardHistory } from '../api/types';
import { signInAs, userWith, withProviders } from '../test/auth';
import { PrefBoardPage } from './PrefBoardPage';

const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
const entry = (entryId: number, tierId: number, tierRank: number, rank: number, name: string, grades = 0): BoardEntry => ({
  entryId, tierId, tierRank, rank, playerId: `00-000000${entryId}`, displayName: name, position: 'WR', team: 'IND', age: 26,
  note: entryId === 1 ? 'Best route runner available' : null,
  grades: grades ? { reportCount: 2, averageOverall: 57.5, latestOverall: 60, latestReportDate: '2026-11-01' }
    : { reportCount: 0, averageOverall: null, latestOverall: null, latestReportDate: null },
  currentApyMusd: entryId === 1 ? 22 : null,
});
const board: Board = {
  boardId: 7, name: '2027 FA receivers', boardType: 'free_agent', season: 2027, createdBy: 'Test Scout', updatedAtUtc: '',
  tiers: [{ tierId: 1, name: 'Priority', sortOrder: 1 }, { tierId: 2, name: 'Target', sortOrder: 2 }],
  entries: [entry(1, 1, 1, 1, 'Avery Flanker', 1), entry(2, 1, 2, 2, 'Blake Slot'), entry(3, 2, 1, 3, 'Casey Reserve')],
};
const history: BoardHistory[] = [{
  historyId: 9, playerId: '00-0000002', playerName: 'Blake Slot', action: 'move', fromRank: 3, toRank: 2,
  fromTier: 'Target', toTier: 'Priority', changedBy: 'Test Scout', changedAtUtc: '2026-12-13T15:00:00Z',
}];

function stub() {
  const fetchMock = vi.fn((url: string, _init?: RequestInit) => {
    if (url === '/api/boards/7/history') return json(history);
    return json(board);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const page = () => withProviders(<Routes><Route path="/pref-boards/:boardId" element={<PrefBoardPage />} /></Routes>, '/pref-boards/7');

afterEach(() => vi.unstubAllGlobals());

describe('PrefBoardPage', () => {
  it('shows tiers, ranks, grade roll-up and the change history', async () => {
    stub();
    signInAs(userWith('Coach'));
    render(page());
    const priority = await screen.findByRole('region', { name: /Priority/ });
    expect(within(priority).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByLabelText('Average scout grade 58 on the 20 to 80 scale')).toBeInTheDocument();
    expect(screen.getByLabelText('Latest scout grade 60 on the 20 to 80 scale')).toBeInTheDocument();
    expect(screen.getByText('Best route runner available')).toBeInTheDocument();
    expect(screen.getByText(/from #3 to #2 \(Target to Priority\)/)).toBeInTheDocument();
  });

  it('is view-only for coaches', async () => {
    stub();
    signInAs(userWith('Coach'));
    render(page());
    await screen.findByText('Avery Flanker');
    expect(screen.queryByRole('button', { name: /Move .* up/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Add player')).not.toBeInTheDocument();
    expect(screen.getByTestId('entry-1')).toHaveAttribute('draggable', 'false');
  });

  it('lets scouts re-rank with the keyboard buttons, crossing into the next tier', async () => {
    const fetchMock = stub();
    signInAs(userWith('Scout'));
    render(page());
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Move Blake Slot down' }));
    const call = fetchMock.mock.calls.find(([url]) => url.endsWith('/move'))!;
    expect(call[0]).toBe('/api/boards/7/entries/2/move');
    expect(JSON.parse(call[1]!.body as string)).toEqual({ tierId: 2, tierRank: 1 });
    expect(screen.getByTestId('entry-1')).toHaveAttribute('draggable', 'true');
  });
});
