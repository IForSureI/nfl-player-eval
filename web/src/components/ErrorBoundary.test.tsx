import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

function Broken(): never {
  throw new Error('boom');
}

afterEach(() => vi.restoreAllMocks());

describe('ErrorBoundary', () => {
  it('replaces a crashed page with a message and a way back', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<MemoryRouter><ErrorBoundary><Broken /></ErrorBoundary></MemoryRouter>);
    expect(screen.getByRole('alert')).toHaveTextContent('This page hit a problem');
    expect(screen.getByRole('link', { name: 'go to player search' })).toHaveAttribute('href', '/');
  });
});
