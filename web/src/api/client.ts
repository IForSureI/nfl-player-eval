import type {
  DataLoad, Filters, Leaderboard, PagedResult, PlayerProfile, PlayerSummary,
  ScoutingConfig, ScoutReport, ScoutReportRequest,
} from './types';

const BASE = import.meta.env.VITE_API_BASE ?? '';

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
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Accept: 'application/json', ...(init?.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, body?.title ?? `Request failed (${res.status})`, body?.errors ?? {});
  }
  return body as T;
}

const qs = (params: Record<string, string | number | undefined | null>) => {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') search.set(k, String(v));
  const s = search.toString();
  return s ? `?${s}` : '';
};

export const api = {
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
  dataLoads: () => request<DataLoad[]>('/api/meta/data-loads'),
};
