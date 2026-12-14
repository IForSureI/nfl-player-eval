import { describe, expect, it } from 'vitest';
import { userWith } from '../test/auth';
import { can, canChangeReport } from './permissions';

describe('permissions mirror the API policies', () => {
  it.each([
    ['Scout', { writeScoutReports: true, manageProjections: false, editBoards: true, manageUsers: false }],
    ['Analyst', { writeScoutReports: false, manageProjections: true, editBoards: false, manageUsers: false }],
    ['Coach', { writeScoutReports: false, manageProjections: false, editBoards: false, manageUsers: false }],
    ['Admin', { writeScoutReports: true, manageProjections: true, editBoards: true, manageUsers: true }],
  ] as const)('%s', (role, expected) => {
    const u = userWith(role);
    for (const [permission, allowed] of Object.entries(expected)) {
      expect(can(u, permission as keyof typeof expected)).toBe(allowed);
    }
  });

  it('nobody can do anything when signed out', () => {
    expect(can(null, 'writeScoutReports')).toBe(false);
  });

  it('scouts change only their own reports, admins change any', () => {
    expect(canChangeReport(userWith('Scout', 5), { authorUserId: 5 })).toBe(true);
    expect(canChangeReport(userWith('Scout', 5), { authorUserId: 6 })).toBe(false);
    expect(canChangeReport(userWith('Admin', 1), { authorUserId: 6 })).toBe(true);
    expect(canChangeReport(userWith('Coach', 6), { authorUserId: 6 })).toBe(false);
  });
});
