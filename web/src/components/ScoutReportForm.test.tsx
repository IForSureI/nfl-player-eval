import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import type { ScoutingConfig, ScoutReport, ScoutReportRequest } from '../api/types';
import { ScoutReportForm } from './ScoutReportForm';

const config: ScoutingConfig = {
  minGrade: 20, maxGrade: 80, step: 5,
  projections: ['Pro Bowl', 'Starter', 'Rotational'],
  traitsByGroup: { WR: ['Release', 'Route Running', 'Hands'], QB: ['Accuracy'] },
};

const saved = (body: ScoutReportRequest): ScoutReport => ({
  ...body, scoutReportId: 1, authorUserId: 7, playerName: 'Test', positionGroup: 'WR', summary: body.summary,
  createdAtUtc: '', updatedAtUtc: '',
});

function setup(save = vi.fn(async (b: ScoutReportRequest, _id?: number) => saved(b))) {
  const onSaved = vi.fn();
  render(<ScoutReportForm authorName="Test Scout" playerId="00-0000001" playerName="Avery Flanker" scoutingGroup="WR"
    config={config} onSaved={onSaved} save={save} />);
  return { save, onSaved, user: userEvent.setup() };
}

describe('ScoutReportForm', () => {
  it('shows the signed-in user as the author', () => {
    setup();
    expect(screen.getByText('Test Scout')).toBeInTheDocument();
  });

  it('shows only the traits for the player position group and the 20-80 grade options', () => {
    setup();
    expect(screen.getByLabelText('Route Running')).toBeInTheDocument();
    expect(screen.queryByLabelText('Accuracy')).not.toBeInTheDocument();
    const overall = screen.getByLabelText(/overall grade/i) as HTMLSelectElement;
    const values = Array.from(overall.options).map((o) => o.value).filter(Boolean);
    expect(values[0]).toBe('20');
    expect(values.at(-1)).toBe('80');
    expect(values).toHaveLength(13);
  });

  it('blocks submit and explains what is missing', async () => {
    const { save, user } = setup();
    await user.click(screen.getByRole('button', { name: /save report/i }));
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByText('Pick an overall grade.')).toBeInTheDocument();
    expect(screen.getByText('Grade at least one trait.')).toBeInTheDocument();
    expect(screen.getByLabelText(/overall grade/i)).toHaveAttribute('aria-invalid', 'true');
    await user.selectOptions(screen.getByLabelText(/overall grade/i), '55');
    expect(screen.queryByText('Pick an overall grade.')).not.toBeInTheDocument();
  });

  it('sends a clean payload with only graded traits', async () => {
    const { save, onSaved, user } = setup();
    await user.selectOptions(screen.getByLabelText(/overall grade/i), '60');
    await user.selectOptions(screen.getByLabelText(/projection/i), 'Starter');
    await user.selectOptions(screen.getByLabelText('Hands'), '65');
    await user.type(screen.getByLabelText(/summary/i), 'Strong hands.');
    await user.click(screen.getByRole('button', { name: /save report/i }));

    expect(save).toHaveBeenCalledOnce();
    const [body, id] = save.mock.calls[0];
    expect(id).toBeUndefined();
    expect(body).toMatchObject({
      playerId: '00-0000001', author: 'Test Scout', overallGrade: 60, projection: 'Starter',
      summary: 'Strong hands.', traits: [{ trait: 'Hands', grade: 65 }],
    });
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it('shows field errors returned by the API', async () => {
    const save = vi.fn(async () => {
      throw new ApiError(400, 'One or more validation errors occurred.', { reportDate: ['Report date cannot be in the future.'] });
    });
    const { user } = setup(save);
    await user.selectOptions(screen.getByLabelText(/overall grade/i), '50');
    await user.selectOptions(screen.getByLabelText(/projection/i), 'Rotational');
    await user.selectOptions(screen.getByLabelText('Release'), '50');
    await user.click(screen.getByRole('button', { name: /save report/i }));
    expect(await screen.findByText('Report date cannot be in the future.')).toBeInTheDocument();
  });
});
