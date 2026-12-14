import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PlayerProjections, ProjectionMetric } from '../api/types';
import { ProjectionPanel } from './ProjectionPanel';

const metric = (m: string, modelMae: number, baselineMae: number): ProjectionMetric => ({
  metric: m, label: m, nTrain: 300, nValidation: 87, modelMae, baselineMae, beatsBaseline: modelMae < baselineMae,
  bandLow: -0.1, bandHigh: 0.1, bandCoverage: 0.8,
});

const data: PlayerProjections = {
  playerId: '00-0036223',
  run: { projectionRunId: 1, modelName: 'ridge-v1', targetSeason: 2026, trainPairs: '2023->2024', validationPair: '2024->2025',
    notes: null, createdAtUtc: '', isActive: true, metrics: [] },
  projections: [
    { metric: 'target_share', label: 'Target share', season: 2026, projected: 0.12, bandLow: 0.07, bandHigh: 0.16,
      lastSeasonValue: 0.11, lastSeasonVolume: 55, validation: metric('target_share', 0.0285, 0.0304) },
    { metric: 'carry_share', label: 'Carry share', season: 2026, projected: 0.6, bandLow: 0.47, bandHigh: 0.73,
      lastSeasonValue: 0.65, lastSeasonVolume: 323, validation: metric('carry_share', 0.0909, 0.0881) },
  ],
};

describe('ProjectionPanel', () => {
  it('shows projection, band, last season and an honest verdict per metric', () => {
    render(<ProjectionPanel data={data} />);
    expect(screen.getByText('12.0%')).toBeInTheDocument();
    expect(screen.getByText('7.0% to 16.0%')).toBeInTheDocument();
    expect(screen.getByText('Beats baseline')).toBeInTheDocument();
    expect(screen.getByText('Does not beat baseline')).toBeInTheDocument();
    expect(screen.getByText(/MAE 9\.09 pts vs 8\.81 pts \(n=87\)/)).toBeInTheDocument();
  });

  it('explains when there is no projection', () => {
    render(<ProjectionPanel data={{ ...data, projections: [] }} />);
    expect(screen.getByText(/No 2026 projection/)).toBeInTheDocument();
    render(<ProjectionPanel data={null} />);
    expect(screen.getByText(/No projection run is active/)).toBeInTheDocument();
  });
});
