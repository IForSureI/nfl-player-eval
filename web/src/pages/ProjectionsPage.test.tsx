import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProjectionRun } from '../api/types';
import { signInAs, userWith, withProviders } from '../test/auth';
import { ProjectionsPage } from './ProjectionsPage';

const json = (body: unknown, status = 200) => Promise.resolve(new Response(status === 204 ? null : JSON.stringify(body), { status }));
const m = (metric: string, modelMae: number, baselineMae: number) => ({
  metric, label: metric, nTrain: 1, nValidation: 1, modelMae, baselineMae, beatsBaseline: modelMae < baselineMae,
  bandLow: -0.1, bandHigh: 0.1, bandCoverage: 0.8,
});
const run = (id: number, isActive: boolean): ProjectionRun => ({
  projectionRunId: id, modelName: `ridge-v${id}`, targetSeason: 2026, trainPairs: '2023->2024', validationPair: '2024->2025',
  notes: null, createdAtUtc: '', isActive, metrics: [m('target_share', 0.0285, 0.0304), m('carry_share', 0.0909, 0.0881)],
});

function stub() {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/projections/runs') return json([run(2, false), run(1, true)]);
    if (url.includes('/activate') && init?.method === 'POST') return json(null, 204);
    return json({ metric: 'target_share', label: 'Target share', position: 'WR', season: 2026, validation: m('target_share', 0.0285, 0.0304),
      rows: [{ rank: 1, playerId: '00-0039075', displayName: 'Puka Nacua', team: 'LA', positionGroup: 'WR', projected: 0.29,
        bandLow: 0.24, bandHigh: 0.33, lastSeasonValue: 0.3, lastSeasonVolume: 166 }] });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const page = () => withProviders(<Routes><Route path="/projections" element={<ProjectionsPage />} /></Routes>, '/projections');

afterEach(() => vi.unstubAllGlobals());

describe('ProjectionsPage', () => {
  it('labels each metric better or worse than the baseline', async () => {
    stub();
    signInAs(userWith('Coach'));
    render(page());
    expect((await screen.findAllByText(/2\.85 pts vs 3\.04 pts \(better\)/)).length).toBe(2);
    expect(screen.getAllByText(/9\.09 pts vs 8\.81 pts \(worse\)/).length).toBe(2);
    expect(await screen.findByRole('link', { name: 'Puka Nacua' })).toBeInTheDocument();
  });

  it('lets analysts activate a run and hides the button from coaches', async () => {
    const fetchMock = stub();
    signInAs(userWith('Coach'));
    const { unmount } = render(page());
    await screen.findAllByText(/\(better\)/);
    expect(screen.queryByRole('button', { name: 'Make active' })).not.toBeInTheDocument();
    unmount();

    signInAs(userWith('Analyst'));
    render(page());
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Make active' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/projections/runs/2/activate', expect.objectContaining({ method: 'POST' }));
    expect(await screen.findByText('Run 2 is now active.')).toBeInTheDocument();
  });

  it('falls back to the default metric when the address names one that does not exist', async () => {
    const fetchMock = stub();
    signInAs(userWith('Coach'));
    render(withProviders(<Routes><Route path="/projections" element={<ProjectionsPage />} /></Routes>, '/projections?metric=nope&position=K'));
    expect(await screen.findByRole('link', { name: 'Puka Nacua' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('metric=target_share') && String(url).includes('position=WR'))).toBe(true);
  });
});
