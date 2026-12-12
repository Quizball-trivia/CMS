export type TileDisplay =
  | 'table' | 'number' | 'line' | 'area' | 'bar' | 'stackedBar' | 'hbar' | 'pie' | 'worldMap' | 'funnel' | 'retention' | 'paths';

export interface TileLayout { x: number; y: number; w: number; h: number }

/** type 'line': drawn as a line over a bar chart (PostHog "display as line"). */
export interface SeriesSetting { column: string; label?: string; color?: string; type?: 'line' }

export interface InsightTileDef {
  kind: 'insight';
  /** PostHog insight id; the backend serves the database version under the same id. */
  id: string;
  name: string;
  description: string;
  layout: TileLayout | null;
  display: TileDisplay;
  x?: string;
  y?: SeriesSetting[];
  /** Pivot this column into one series per value (PostHog "series breakdown column"). */
  breakdown?: string;
  legend?: boolean;
  seriesHint?: string[];
  steps?: string[];
  /** What the tile waits for when the database cannot answer it yet. */
  needs: 'web' | 'mobile';
}

export interface TextTileDef { kind: 'text'; id: string; body: string; layout: TileLayout | null }

export type TileDef = InsightTileDef | TextTileDef;

export interface DashboardDef {
  slug: string;
  posthogId: number;
  name: string;
  description: string;
  tags: string[];
  pinned: boolean;
  createdAt: string;
  tiles: TileDef[];
}

export type TileValue = string | number | null;
export interface TileResult {
  engine?: 'clickhouse';
  id: string;
  columns: string[];
  rows: Record<string, TileValue>[];
  note: string | null;
  computedAt: string;
}

export interface TilesBatchResult {
  tiles: Record<string, TileResult>;
  missing: string[];
  errors: Record<string, string>;
}

export type PersonKind = 'member' | 'guest' | 'freecroco';
export interface PersonRow {
  kind: PersonKind;
  id: string;
  name: string | null;
  email: string | null;
  country: string | null;
  firstSeen: string;
  lastSeen: string | null;
  lastSeenIsDay: boolean;
}
export interface PersonsPage { total: number; persons: PersonRow[] }

export type PropValue = string | number | boolean | null;
export type PersonDetailKind = 'registered' | 'guest';
export interface PersonStats {
  /** YYYY-MM-DD, Georgia day the account / guest journey was created. */
  firstSeen: string | null;
  /** YYYY-MM-DD, first Georgia day with a game. */
  firstPlayed: string | null;
  /** YYYY-MM-DD */
  lastSeen: string | null;
  activeDays: number;
  activeDays30: number;
  gamesPlayed: number;
  matches: number;
  wins: number;
  coins: number | null;
  xp: number | null;
  rankedTier: string | null;
  rankedRp: number | null;
  purchases: number;
  /** Money spent per currency (lowercase ISO code), in minor units; coin purchases are coinsSpent. */
  money: { currency: string; cents: number }[];
  coinsSpent: number;
  /** null = our tracking can't attribute web activity here (guests, or tracking unavailable). */
  pageviews: number | null;
  sessions: number | null;
  /** ISO */
  lastTracked: string | null;
}
export interface PersonDetail {
  kind: PersonDetailKind;
  id: string;
  name: string | null;
  email: string | null;
  country: string | null;
  avatarUrl: string | null;
  createdAt: string | null;
  /** False when web numbers are unknown (not zero). */
  tracked: boolean;
  distinctIds: string[];
  /** Guest journeys that became this member; their activity joins the feed. */
  linkedGuests: string[];
  /** More linked journeys/browsers than one profile reads: totals are a lower bound. */
  identityTruncated: boolean;
  /** Guest only: the member this guest became (their play is counted there since the link). */
  mergedInto: string | null;
  stats: PersonStats;
  /** Most played first. */
  games: { mode: string; plays: number; days: number; lastDay: string }[];
  matchModes: { mode: string; matches: number; wins: number }[];
  /** Flat, PostHog names ($initial_referring_domain, $browser, email, …). */
  properties: Record<string, PropValue>;
}
export interface PersonEvent {
  id: string;
  at: string;
  event: string;
  source: 'web' | 'server';
  path: string | null;
  host: string | null;
  country: string | null;
  browser: string | null;
  os: string | null;
  deviceType: string | null;
  props: Record<string, PropValue>;
}
/** tracked false: our event store isn't available, so an empty page means unknown, not none. */
export interface PersonEventsPage { events: PersonEvent[]; nextBefore: string | null; tracked: boolean }
