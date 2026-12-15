// Read-only client for the live demo. It reads a JSON snapshot exported from the API
// (tools/export_demo_data.py) instead of calling a server, so the demo needs no backend and no sign-in.
import type {
  Board, BoardHistory, BoardSummary, DataLoad, Filters, Leaderboard, PagedResult, PlayerProfile,
  PlayerProjections, PlayerSummary, ProjectionBoard, ProjectionRun, ScoutingConfig, ScoutReport, User,
  PlayerPercentiles, TeamRoster, TeamSummary,
} from './types';

export class DemoReadOnlyError extends Error {
  readonly status = 403;
  readonly fieldErrors: Record<string, string[]> = {};
  constructor() {
    super('The live demo is read-only.');
  }
}

export const DEMO_USER: User = {
  userId: 0,
  username: 'guest',
  displayName: 'Guest',
  role: 'Coach',
  isActive: true,
  createdAtUtc: '2026-12-14T00:00:00Z',
  lastLoginUtc: null,
};

const ROOT = `${import.meta.env.BASE_URL}demo-data/`;
const cache = new Map<string, Promise<unknown>>();

function load<T>(file: string): Promise<T> {
  if (!cache.has(file)) {
    const request = fetch(ROOT + file).then((res) => {
      if (!res.ok) throw Object.assign(new Error(res.status === 404 ? 'Not found.' : `Request failed (${res.status})`), { status: res.status });
      return res.json();
    });
    // A failed request is dropped from the cache, so a network blip doesn't stick until reload.
    request.catch(() => cache.delete(file));
    cache.set(file, request);
  }
  return cache.get(file) as Promise<T>;
}

interface PlayerFile {
  profile: PlayerProfile;
  reports: ScoutReport[];
  projections: PlayerProjections | null;
  /** Percentiles by season, for QB, RB, WR and TE only. */
  percentiles?: Record<string, PlayerPercentiles>;
}

const playerFile = (id: string) => load<PlayerFile>(`players/${encodeURIComponent(id)}.json`);
const readOnly = (): Promise<never> => Promise.reject(new DemoReadOnlyError());
const latestSeason = async () => (await load<Filters>('filters.json')).seasons[0];

/** Same matching and order as the API: name contains the text, prefix matches first, then the API's default order. */
export function searchIndex(
  index: PlayerSummary[],
  p: { q?: string; position?: string; team?: string; page?: number; pageSize?: number },
): PagedResult<PlayerSummary> {
  const q = p.q?.trim().toLowerCase() ?? '';
  const pos = p.position?.trim().toUpperCase() ?? '';
  const team = p.team?.trim().toUpperCase() ?? '';
  const rows = index
    .map((s, order) => ({ s, order }))
    .filter(({ s }) => (!q || s.displayName.toLowerCase().includes(q))
      && (!pos || s.positionGroup === pos || s.position === pos)
      && (!team || s.team === team))
    .sort((a, b) => {
      const pa = q && a.s.displayName.toLowerCase().startsWith(q) ? 0 : 1;
      const pb = q && b.s.displayName.toLowerCase().startsWith(q) ? 0 : 1;
      return pa - pb || a.order - b.order;
    });
  const pageSize = Math.min(Math.max(p.pageSize ?? 25, 1), 100);
  const page = Math.max(p.page ?? 1, 1);
  return {
    items: rows.slice((page - 1) * pageSize, page * pageSize).map((r) => r.s),
    total: rows.length,
    page,
    pageSize,
  };
}

/**
 * The snapshot holds each board at its default minimum volume. A higher minimum filters those rows
 * and re-ranks them. A lower one is not in the snapshot, so it stays at the default.
 */
export function filterBoard(board: Leaderboard, minVolume: number | undefined, limit: number): Leaderboard {
  const min = Math.max(minVolume ?? board.minVolume, board.minVolume);
  const rows = board.rows
    .filter((r) => r.volume >= min)
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1 }));
  return { ...board, minVolume: min, rows };
}

export const demoApi = {
  login: readOnly,
  guestLogin: readOnly,
  me: () => Promise.resolve(DEMO_USER),
  users: () => Promise.resolve([] as User[]),
  createUser: readOnly,
  updateUser: readOnly,
  searchPlayers: async (p: { q?: string; position?: string; team?: string; page?: number; pageSize?: number }) =>
    searchIndex(await load<PlayerSummary[]>('players.json'), p),
  player: async (id: string) => (await playerFile(id)).profile,
  scoutReports: async (id: string) => (await playerFile(id)).reports,
  leaderboard: async (position: string, p: { season?: number; sort?: string; minVolume?: number; limit?: number }) => {
    const seasons = (await load<Filters>('filters.json')).seasons;
    const season = p.season ?? seasons[0];
    const board = await load<Leaderboard>(`leaderboards/${position.toUpperCase()}-${season}-${p.sort ?? 'epa_per_play'}.json`);
    return filterBoard(board, p.minVolume, p.limit ?? 50);
  },
  scoutingConfig: () => load<ScoutingConfig>('scouting-config.json'),
  createScoutReport: readOnly,
  updateScoutReport: readOnly,
  deleteScoutReport: readOnly,
  filters: () => load<Filters>('filters.json'),
  boards: () => load<BoardSummary[]>('boards.json'),
  board: (id: number) => load<Board>(`boards/${id}.json`),
  boardHistory: (id: number) => load<BoardHistory[]>(`boards/${id}-history.json`),
  createBoard: readOnly,
  addTier: readOnly,
  deleteBoard: readOnly,
  addBoardEntry: readOnly,
  moveBoardEntry: readOnly,
  removeBoardEntry: readOnly,
  playerProjections: async (id: string) => {
    const p = (await playerFile(id)).projections;
    if (!p) throw Object.assign(new Error('No projections.'), { status: 404 });
    return p;
  },
  projectionRuns: () => load<ProjectionRun[]>('projection-runs.json'),
  activateRun: readOnly,
  projectionBoard: async (p: { metric: string; position?: string; limit?: number }) => {
    const board = await load<ProjectionBoard>(`projections/${p.metric}-${p.position ?? ''}.json`);
    return { ...board, rows: board.rows.slice(0, p.limit ?? 50) };
  },
  dataLoads: () => load<DataLoad[]>('data-loads.json'),
  teams: async (season?: number) => load<TeamSummary[]>(`teams/index-${season ?? await latestSeason()}.json`),
  team: async (code: string, season?: number) =>
    load<TeamRoster>(`teams/${code.toUpperCase()}-${season ?? await latestSeason()}.json`),
  percentiles: async (id: string, season?: number) => {
    const all = (await playerFile(id)).percentiles ?? {};
    const key = season != null ? String(season) : Object.keys(all).sort().at(-1);
    const p = key ? all[key] : undefined;
    if (!p) throw Object.assign(new Error('No percentiles.'), { status: 404 });
    return p;
  },
};
