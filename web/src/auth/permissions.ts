import type { Role, ScoutReport, User } from '../api/types';

// Mirrors the API policies. The API is the real gate. The UI only hides what a role cannot do.
const RULES: Record<string, Role[]> = {
  writeScoutReports: ['Scout', 'Admin'],
  manageProjections: ['Analyst', 'Admin'],
  editBoards: ['Scout', 'Admin'],
  manageUsers: ['Admin'],
};

export type Permission = keyof typeof RULES;

export const can = (user: User | null, permission: Permission) =>
  !!user && RULES[permission].includes(user.role);

/** Scouts change their own reports. Admins change any report. */
export const canChangeReport = (user: User | null, report: Pick<ScoutReport, 'authorUserId'>) =>
  !!user && (user.role === 'Admin' || (user.role === 'Scout' && report.authorUserId === user.userId));
