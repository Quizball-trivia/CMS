// Tic Tac Toe in HQ (`/admin/football-grid/hq`): the boards, the answers in every square and what was refused.
// Not in the generated OpenAPI spec, so it goes through the shared `apiClient` with hand-written types.

import { apiClient } from '@/services';

export type GridBoardState = 'live' | 'daily' | 'pointless' | 'unanswerable' | 'off';
export interface GridPack { theme: string; boards: number; live: number; daily: number; pointless: number; unanswerable: number; off: number }
export interface GridOverview {
  answersUpdatedAt: string | null; players: number; conditions: number; packs: GridPack[]; liveWithPointless: number;
  /** Rows and columns, and footballers, not written in every language. */
  untranslated: { conditions: number; players: number };
  /** null: too slow to count this time. */
  typed: { accepted: number; known: number; unknown: number } | null;
  days: Array<{ day: string; boardId: string; pointless: boolean; state: GridBoardState | null }>;
}
export interface GridBoard {
  id: string; releaseId: string; theme: string; difficulty: string; state: GridBoardState; inPool: boolean; judged: boolean;
  rows: string[]; columns: string[]; cells: number[]; pointless: number[]; offReason: string | null;
}
export interface GridTest { accepted: boolean; ambiguous: boolean; player: string | null; sharedBy: number; lacks: string[] }
export interface GridCondition { key: string; label: string; family: string; players: number; boards: number; missing: string[] }
export interface GridRefused {
  days: number;
  /** Null (here and below): the read took too long. */
  shortNames: Array<{ typed: string; player: string; times: number }> | null;
  doubts: { total: number; rows: Array<{ player: string; has: string; lacks: string; refused: number }> } | null;
  most: Array<{ player: string; lacks: string; withLabel: string; times: number; people: number }> | null;
}

export interface GridUpdate {
  label: string; at: string; active: boolean; nightly: boolean; players: number; facts: number; names: number; boards: number; blocked: number | null;
  /** Against the update before it; null for the oldest one shown. */
  added: { players: number; facts: number; names: number } | null;
}
export interface GridNight {
  night: string; ranAt: string; status: 'updated' | 'nothing_new' | 'stopped' | 'failed'; note: string | null;
  rightTyped: number; rightInGame: number; rightBefore: number; rightAfter: number; playersAdded: number; factsAdded: number; waiting: number;
  /** What the night read; null for nights saved before this was recorded. */
  sources?: { footballDb?: string; typedNights?: number; freshPlayers?: number } | null;
}
export interface GridUpdates { versions: GridUpdate[]; nights: GridNight[]; late: boolean }

const BASE = '/admin/football-grid';

export const ticTacToeApi = {
  updates: () => apiClient.get<GridUpdates>(`${BASE}/hq/updates`),
  overview: () => apiClient.get<GridOverview>(`${BASE}/hq/overview`),
  boards: (query: { theme?: string; state?: GridBoardState; q?: string; limit: number; offset: number }) =>
    apiClient.get<{ total: number; boards: GridBoard[] }>(`${BASE}/hq/boards`, query),
  board: (id: string) => apiClient.get<{ board: GridBoard; squares: string[][] }>(`${BASE}/hq/boards/${id}`),
  test: (id: string, cell: number, text: string) => apiClient.post<GridTest>(`${BASE}/hq/boards/${id}/test`, { cell, text }),
  conditions: () => apiClient.get<{ conditions: GridCondition[]; unnamed: Array<{ player: string; missing: string[] }> }>(`${BASE}/hq/conditions`),
  refused: () => apiClient.get<GridRefused>(`${BASE}/hq/refused`),
  switchBoard: (board: Pick<GridBoard, 'id' | 'releaseId'>, on: boolean, reason: string) =>
    apiClient.post<unknown>(`${BASE}/content/quarantines`, { releaseId: board.releaseId, boardId: board.id, action: on ? 'enable' : 'disable', reason }),
};
