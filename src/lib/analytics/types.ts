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
  id: string;
  columns: string[];
  rows: Record<string, TileValue>[];
  note: string | null;
  computedAt: string;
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
