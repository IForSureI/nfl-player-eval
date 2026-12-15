import type {
  Board, BoardHistory, BoardSummary, BoardType,
  CreateUserRequest, DataLoad, PlayerProjections, ProjectionBoard, ProjectionRun, Filters, Leaderboard, LoginResponse, PagedResult, PlayerProfile, PlayerSummary,
  ScoutingConfig, ScoutReport, ScoutReportRequest, UpdateUserRequest, User, PlayerPercentiles, TeamRoster, TeamSummary,
} from './types';
import { demoApi } from './demo';

/** The live demo build reads a static snapshot instead of the API. */
export const IS_DEMO = import.meta.env.VITE_DEMO === 'true';

/** A public deployment of the full app offers a read-only guest sign-in (the API's Guest:Enabled). */
export const GUEST_SIGN_IN = import.meta.env.VITE_GUEST === 'true';

const BASE = import.meta.env.VITE_API_BASE ?? '';

// The auth layer registers how to read the current token and what to do when the API says 401.
let tokenSource: () => string | null = () => null;
let onUnauthorized: () => void = () => {};
export function configureAuth(getToken: () => string | null, unauthorized: () => void) {
  tokenSource = getToken;
  onUnauthorized = unauthorized;
}

/** Error carrying the API's ValidationProblemDetails field errors, when present. */
export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string[]>;

  constructor(status: number, message: string, fieldErrors: Record<string, string[]> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = tokenSource();
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (res.status === 401 && token) onUnauthorized();
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const message = res.status === 403
      ? 'Your role does not allow this action.'
      : body?.detail ?? body?.title ?? `Request failed (${res.status})`;
    throw new ApiError(res.status, message, body?.errors ?? {});
  }
  return body as T;
}

const qs = (params: Record<string, string | number | undefined | null>) => {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') search.set(k, String(v));
  const s = search.toString();
  return s ? `?${s}` : '';
};

const liveApi = {
  login: (username: string, password: string) =>
    request<LoginResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  guestLogin: () => request<LoginResponse>('/api/auth/guest', { method: 'POST' }),
  me: () => request<User>('/api/auth/me'),
  users: () => request<User[]>('/api/users'),
  createUser: (body: CreateUserRequest) => request<User>('/api/users', { method: 'POST', body: JSON.stringify(body) }),
  updateUser: (id: number, body: UpdateUserRequest) =>
    request<User>(`/api/users/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  searchPlayers: (p: { q?: string; position?: string; team?: string; page?: number; pageSize?: number }) =>
    request<PagedResult<PlayerSummary>>(`/api/players${qs(p)}`),
  player: (id: string) => request<PlayerProfile>(`/api/players/${encodeURIComponent(id)}`),
  scoutReports: (playerId: string) =>
    request<ScoutReport[]>(`/api/players/${encodeURIComponent(playerId)}/scout-reports`),
  leaderboard: (position: string, p: { season?: number; sort?: string; minVolume?: number; limit?: number }) =>
    request<Leaderboard>(`/api/leaderboards/${encodeURIComponent(position)}${qs(p)}`),
  scoutingConfig: () => request<ScoutingConfig>('/api/scout-reports/config'),
  createScoutReport: (body: ScoutReportRequest) =>
    request<ScoutReport>('/api/scout-reports', { method: 'POST', body: JSON.stringify(body) }),
  updateScoutReport: (id: number, body: ScoutReportRequest) =>
    request<ScoutReport>(`/api/scout-reports/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteScoutReport: (id: number) => request<void>(`/api/scout-reports/${id}`, { method: 'DELETE' }),
  filters: () => request<Filters>('/api/meta/filters'),
  boards: () => request<BoardSummary[]>('/api/boards'),
  board: (id: number) => request<Board>(`/api/boards/${id}`),
  boardHistory: (id: number) => request<BoardHistory[]>(`/api/boards/${id}/history`),
  createBoard: (body: { name: string; boardType: BoardType; season: number }) =>
    request<Board>('/api/boards', { method: 'POST', body: JSON.stringify(body) }),
  deleteBoard: (id: number) => request<void>(`/api/boards/${id}`, { method: 'DELETE' }),
  addTier: (id: number, name: string) =>
    request<Board>(`/api/boards/${id}/tiers`, { method: 'POST', body: JSON.stringify({ name }) }),
  addBoardEntry: (id: number, body: { playerId: string; tierId: number; note?: string }) =>
    request<Board>(`/api/boards/${id}/entries`, { method: 'POST', body: JSON.stringify(body) }),
  moveBoardEntry: (id: number, entryId: number, body: { tierId: number; tierRank: number }) =>
    request<Board>(`/api/boards/${id}/entries/${entryId}/move`, { method: 'POST', body: JSON.stringify(body) }),
  removeBoardEntry: (id: number, entryId: number) =>
    request<Board>(`/api/boards/${id}/entries/${entryId}`, { method: 'DELETE' }),
  playerProjections: (id: string) => request<PlayerProjections>(`/api/players/${encodeURIComponent(id)}/projections`),
  projectionRuns: () => request<ProjectionRun[]>('/api/projections/runs'),
  activateRun: (id: number) => request<void>(`/api/projections/runs/${id}/activate`, { method: 'POST' }),
  projectionBoard: (p: { metric: string; position?: string; limit?: number }) =>
    request<ProjectionBoard>(`/api/projections${qs(p)}`),
  dataLoads: () => request<DataLoad[]>('/api/meta/data-loads'),
  teams: (season?: number) => request<TeamSummary[]>(`/api/teams${qs({ season })}`),
  team: (code: string, season?: number) => request<TeamRoster>(`/api/teams/${encodeURIComponent(code)}${qs({ season })}`),
  percentiles: (id: string, season?: number) =>
    request<PlayerPercentiles>(`/api/players/${encodeURIComponent(id)}/percentiles${qs({ season })}`),
};

export const api: typeof liveApi = IS_DEMO ? demoApi : liveApi;
