// Tic Tac Toe in HQ (`/admin/football-grid/hq`): the boards, the answers in every square and what was refused.
// Not in the generated OpenAPI spec, so it goes through the shared `apiClient` with hand-written types.

import { apiClient } from '@/services';

export type GridBoardState = 'live' | 'daily' | 'pointless' | 'unanswerable' | 'off';
export interface GridPack { theme: string; boards: number; live: number; daily: number; pointless: number; unanswerable: number; off: number }
export interface GridOverview {
  answersUpdatedAt: string | null; players: number; conditions: number; packs: GridPack[];
  /** Boards in play with a pointless square, and boards with one in play, blocked or kept for a day (the list's own rule). */
  liveWithPointless: number; withPointless: number;
  /** Rows and columns, and footballers, not written in every language. */
  untranslated: { conditions: number; players: number };
  /** null: too slow to count this time. Right or wrong names only; `unknown` is every wrong one not a footballer we know. */
  typed: { accepted: number; known: number; unknown: number } | null;
  /** The last day of the unbroken run of days players get, from today; null when today has none. */
  readyUntil: string | null;
  /** False where the game still deals boards that fail the check (an older picker): they are marked, not blocked. */
  checksEnforced?: boolean;
  /** `reserved`: held by the seed script, not published, so players do not get it. */
  days: Array<{ day: string; boardId: string | null; reserved: boolean; found?: boolean; pointless: boolean; state: GridBoardState | null }>;
}
export interface GridBoard {
  id: string; releaseId: string; theme: string; difficulty: string; state: GridBoardState; inPool: boolean; judged: boolean;
  rows: string[]; columns: string[]; cells: number[]; pointless: number[]; offReason: string | null;
  /** Why the answers in use do not deal it; empty when they do. */
  blockedWhy: string[];
}
export interface GridTest { accepted: boolean; ambiguous: boolean; player: string | null; sharedBy: number; lacks: string[] }
/** `players`: null when the row or column is not linked to the answers, so it has no list. */
export interface GridCondition { id: string; key: string; label: string; family: string; players: number | null; boards: number; missing: string[] }
export interface GridRefused {
  days: number;
  /** Null (here and below): the read took too long. */
  shortNames: Array<{ typed: string; player: string; times: number }> | null;
  /** `refused`: null when the read of recent play failed. */
  doubts: { total: number; rows: Array<{ player: string; has: string; lacks: string; refused: number | null }> } | null;
  most: Array<{ player: string; lacks: string; withLabel: string; times: number; people: number }> | null;
}

/** Counts are null when the version did not record them. */
export interface GridUpdate {
  label: string; at: string; active: boolean; nightly: boolean; players: number | null; facts: number | null; names: number | null; boards: number | null; blocked: number | null;
  /** Against the update before it; null for the oldest one shown. */
  added: { players: number | null; facts: number | null; names: number | null } | null;
}
/** One run of an update. Numbers are null when not measured; after, lost and skipped only when `compared`. */
export interface GridRun {
  id: string; night: string; ranAt: string; kind: 'nightly' | 'sweep'; status: 'updated' | 'nothing_new' | 'stopped' | 'failed';
  baseLabel: string | null; candidateLabel: string | null; compared: boolean;
  rightTyped: number | null; rightInGame: number | null; rightBefore: number | null; rightAfter: number | null; lost: number | null; skipped: number | null;
  playersAdded: number; factsAdded: number; waiting: number | null; typedNights: number | null; footballDb: string | null; note: string | null;
}
export interface GridInUse {
  id: string; label: string; activatedAt: string | null; players: number | null; facts: number | null; names: number | null;
  boards: { certified: number | null; pointless: number | null; rejected: number | null; unbound: number | null };
  rollout: { online: number; solo: number; daily: number } | null;
  /** The run that compared these answers with the ones before and switched them on; null when they went in another way. */
  check: GridRun | null;
  /** Stored facts by kind of condition and by kind of proof; null when too slow to count. */
  makeup: { total: number; families: Record<string, number>; proofs: { release: number; records: number; twin: number; other: number } } | null;
}
/**
 * Names checked in games. `byModel`: the AI gave a reading; `byCareer`: a checked career record decided; `cached`: an
 * earlier decision reused. Pending, timed out and unavailable checks had no decision. Review counts cover AI yes only.
 */
export interface GridLiveChecks {
  days: number; total: number; accepted: number; refused: number; unsure: number; pending: number; timeout: number; unavailable: number;
  byModel: number; byCareer: number; bySheet?: number; cached: number; searched: number; ranked: number;
  modelYes: number; awaitingReview: number; confirmed: number; overturned: number;
}
export interface GridNight {
  night: string; ranAt: string; status: 'updated' | 'nothing_new' | 'stopped' | 'failed'; note: string | null;
  rightTyped: number; rightInGame: number; rightBefore: number; rightAfter: number; playersAdded: number; factsAdded: number; waiting: number;
  /** What the night read: the football database's build date, nights of typed names. */
  sources?: { footballDb?: string; typedNights?: number; freshPlayers?: number } | null;
}
export interface GridUpdates {
  versions: GridUpdate[]; nights: GridNight[]; late: boolean;
  /** Older servers do not send these. */
  inUse?: GridInUse | null; runs?: GridRun[]; liveChecks?: GridLiveChecks | null; nightly?: boolean; lastNightlyAt?: string | null;
}

export type GridBoardsQuery = { theme?: string; state?: GridBoardState; pointless?: boolean; q?: string; limit: number; offset: number };

const BASE = '/admin/football-grid';

export const ticTacToeApi = {
  updates: () => apiClient.get<GridUpdates>(`${BASE}/hq/updates`),
  overview: () => apiClient.get<GridOverview>(`${BASE}/hq/overview`),
  boards: (query: GridBoardsQuery) =>
    apiClient.get<{ total: number; boards: GridBoard[] }>(`${BASE}/hq/boards`, query),
  board: (id: string) => apiClient.get<{ board: GridBoard; squares: string[][] }>(`${BASE}/hq/boards/${id}`),
  test: (id: string, cell: number, text: string) => apiClient.post<GridTest>(`${BASE}/hq/boards/${id}/test`, { cell, text }),
  /** `unnamed` is the first 500 of `unnamedTotal`. */
  conditions: () => apiClient.get<{ conditions: GridCondition[]; unnamed: Array<{ player: string; missing: string[] }>; unnamedTotal: number }>(`${BASE}/hq/conditions`),
  refused: () => apiClient.get<GridRefused>(`${BASE}/hq/refused`),
  switchBoard: (board: Pick<GridBoard, 'id' | 'releaseId'>, on: boolean, reason: string) =>
    apiClient.post<unknown>(`${BASE}/content/quarantines`, { releaseId: board.releaseId, boardId: board.id, action: on ? 'enable' : 'disable', reason }),
};
