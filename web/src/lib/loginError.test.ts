import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import { loginError } from './loginError';

describe('loginError', () => {
  it('tells the user what happened and what to do', () => {
    expect(loginError(new ApiError(401, 'x'))).toBe('Username or password is incorrect.');
    expect(loginError(new ApiError(429, 'Request failed (429)'))).toBe('Too many attempts. Wait a minute and try again.');
    const lock = 'Too many failed sign-ins for this username. Try again in 15 minutes.';
    expect(loginError(new ApiError(429, lock))).toBe(lock);
    expect(loginError(new ApiError(500, 'boom'))).toMatch(/server had a problem/);
    expect(loginError(new TypeError('Failed to fetch'))).toMatch(/Could not reach the server/);
  });
});
