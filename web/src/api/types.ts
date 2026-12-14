// Shapes returned by the PlayerEval API (camelCase JSON from ASP.NET Core).

export interface PagedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PlayerSummary {
  playerId: string;
  displayName: string;
  position: string | null;
  positionGroup: string | null;
  team: string | null;
  college: string | null;
  age: number | null;
  status: string | null;
  lastSeason: number | null;
}

export interface Contract {
  team: string;
  yearSigned: number;
  years: number | null;
  valueMusd: number | null;
  apyMusd: number | null;
  guaranteedMusd: number | null;
  apyCapPct: number | null;
  isActive: boolean;
}

export interface SeasonLine {
  season: number;
  team: string | null;
  games: number;
  offenseSnaps: number;
  offenseSnapShare: number | null;
  attempts: number;
  completions: number;
  passingYards: number;
  passingTds: number;
  interceptions: number;
  sacksSuffered: number;
  passingEpa: number | null;
  epaPerDropback: number | null;
  carries: number;
  rushingYards: number;
  rushingTds: number;
  rushingEpa: number | null;
  epaPerCarry: number | null;
  targets: number;
  receptions: number;
  receivingYards: number;
  receivingTds: number;
  targetShare: number | null;
  receivingEpa: number | null;
  epaPerTarget: number | null;
  adot: number | null;
  defenseSnaps: number;
  tackles: number;
  sacks: number;
  defInterceptions: number;
  passesDefended: number;
}

export interface WeekPoint {
  week: number;
  opponent: string | null;
  offenseSnaps: number | null;
  offenseSnapShare: number | null;
  targets: number;
  carries: number;
  attempts: number;
  totalEpa: number | null;
}

export interface ScoutReportSummary {
  scoutReportId: number;
  author: string;
  reportDate: string;
  overallGrade: number;
  projection: string;
}

export interface PlayerProfile {
  playerId: string;
  displayName: string;
  position: string | null;
  positionGroup: string | null;
  scoutingGroup: string;
  team: string | null;
  status: string | null;
  birthDate: string | null;
  age: number | null;
  heightIn: number | null;
  weightLb: number | null;
  college: string | null;
  rookieSeason: number | null;
  yearsOfExperience: number | null;
  draft: { year: number | null; round: number | null; pick: number | null; team: string | null };
  headshotUrl: string | null;
  seasons: SeasonLine[];
  weeklySeason: number | null;
  weekly: WeekPoint[];
  currentContract: Contract | null;
  contractHistory: Contract[];
  scoutReports: ScoutReportSummary[];
}

export interface LeaderboardRow {
  rank: number;
  playerId: string;
  displayName: string;
  team: string | null;
  games: number;
  offenseSnaps: number;
  offenseSnapShare: number | null;
  volume: number;
  epaPerPlay: number | null;
  totalEpa: number | null;
  extra: Record<string, number | null>;
  latestScoutGrade: number | null;
  currentApyMusd?: number | null;
}

export interface Leaderboard {
  position: string;
  season: number;
  sort: string;
  volumeLabel: string;
  minVolume: number;
  extraColumns: string[];
  rows: LeaderboardRow[];
}

export interface TraitGrade {
  trait: string;
  grade: number;
}

export interface ScoutReport {
  scoutReportId: number;
  playerId: string;
  playerName: string;
  author: string;
  authorUserId: number | null;
  reportDate: string;
  positionGroup: string;
  overallGrade: number;
  projection: string;
  summary: string | null;
  traits: TraitGrade[];
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface ScoutReportRequest {
  playerId: string;
  author: string;
  reportDate: string;
  overallGrade: number;
  projection: string;
  summary: string;
  traits: TraitGrade[];
}

export interface ScoutingConfig {
  minGrade: number;
  maxGrade: number;
  step: number;
  projections: string[];
  traitsByGroup: Record<string, string[]>;
}

export interface Filters {
  teams: string[];
  positionGroups: string[];
  seasons: number[];
  /** The latest season when it is still being played, with its latest loaded week. Null otherwise. */
  inProgressSeason: number | null;
  throughWeek: number | null;
}

export interface DataLoad {
  sourceName: string;
  sourceUrl: string;
  pulledAtUtc: string;
  rowsRead: number;
  rowsLoaded: number;
  rowsRejected: number;
  notes: string | null;
}

export type Role = 'Scout' | 'Analyst' | 'Coach' | 'Admin';

export interface User {
  userId: number;
  username: string;
  displayName: string;
  role: Role;
  isActive: boolean;
  createdAtUtc: string;
  lastLoginUtc: string | null;
}

export interface LoginResponse {
  token: string;
  expiresAtUtc: string;
  user: User;
}

export interface CreateUserRequest {
  username: string;
  displayName: string;
  role: Role;
  password: string;
}

export interface UpdateUserRequest {
  displayName?: string;
  role?: Role;
  isActive?: boolean;
  password?: string;
}

export interface ProjectionMetric {
  metric: string;
  label: string;
  nTrain: number;
  nValidation: number;
  modelMae: number;
  baselineMae: number;
  beatsBaseline: boolean;
  bandLow: number;
  bandHigh: number;
  bandCoverage: number;
}

export interface ProjectionRun {
  projectionRunId: number;
  modelName: string;
  targetSeason: number;
  trainPairs: string;
  validationPair: string;
  notes: string | null;
  createdAtUtc: string;
  isActive: boolean;
  metrics: ProjectionMetric[];
}

export interface PlayerProjection {
  metric: string;
  label: string;
  season: number;
  projected: number;
  bandLow: number;
  bandHigh: number;
  lastSeasonValue: number;
  lastSeasonVolume: number;
  validation: ProjectionMetric;
}

export interface PlayerProjections {
  playerId: string;
  run: ProjectionRun | null;
  projections: PlayerProjection[];
}

export interface ProjectionRow {
  rank: number;
  playerId: string;
  displayName: string;
  team: string | null;
  positionGroup: string;
  projected: number;
  bandLow: number;
  bandHigh: number;
  lastSeasonValue: number;
  lastSeasonVolume: number;
}

export interface ProjectionBoard {
  metric: string;
  label: string;
  position: string | null;
  season: number;
  validation: ProjectionMetric;
  rows: ProjectionRow[];
}

export type BoardType = 'draft' | 'free_agent';

export interface BoardSummary {
  boardId: number;
  name: string;
  boardType: BoardType;
  season: number;
  entryCount: number;
  createdBy: string;
  updatedAtUtc: string;
}

export interface BoardTier {
  tierId: number;
  name: string;
  sortOrder: number;
}

export interface GradeRollup {
  reportCount: number;
  averageOverall: number | null;
  latestOverall: number | null;
  latestReportDate: string | null;
}

export interface BoardEntry {
  entryId: number;
  tierId: number;
  rank: number;
  tierRank: number;
  playerId: string;
  displayName: string;
  position: string | null;
  team: string | null;
  age: number | null;
  note: string | null;
  grades: GradeRollup;
  currentApyMusd: number | null;
}

export interface Board {
  boardId: number;
  name: string;
  boardType: BoardType;
  season: number;
  createdBy: string;
  createdByUserId: number;
  updatedAtUtc: string;
  tiers: BoardTier[];
  entries: BoardEntry[];
}

export interface BoardHistory {
  historyId: number;
  playerId: string;
  playerName: string;
  action: 'add' | 'move' | 'remove';
  fromRank: number | null;
  toRank: number | null;
  fromTier: string | null;
  toTier: string | null;
  changedBy: string;
  changedAtUtc: string;
}

export interface TeamPlayer {
  playerId: string;
  displayName: string;
  position: string | null;
  age: number | null;
  apyMusd: number | null;
  contractThrough: number | null;
  line: SeasonLine;
  /** The club on his active contract, as OverTheCap names it (for example "Falcons" or "PHI/NE"). */
  contractTeam?: string | null;
}

export interface TeamGroup {
  group: string;
  apyMusd: number;
  players: TeamPlayer[];
}

export interface TeamRoster {
  team: string;
  season: number;
  throughWeek: number | null;
  seasons: number[];
  playerCount: number;
  totalApyMusd: number;
  playersWithContract: number;
  groups: TeamGroup[];
}

export interface TeamSummary {
  team: string;
  playerCount: number;
  totalApyMusd: number;
  topPlayerId: string | null;
  topPlayerName: string | null;
}

export interface Percentile {
  key: string;
  label: string;
  value: number | null;
  percentile: number | null;
  lowerIsBetter: boolean;
  neutral: boolean;
}

export interface ComparableSeason {
  playerId: string;
  displayName: string;
  season: number;
  team: string | null;
  distance: number;
  values: Record<string, number | null>;
}

export interface PlayerPercentiles {
  playerId: string;
  season: number;
  group: string;
  volumeLabel: string;
  minVolume: number;
  poolSize: number;
  qualified: boolean;
  seasons: number[];
  metrics: Percentile[];
  comparables: ComparableSeason[];
}
