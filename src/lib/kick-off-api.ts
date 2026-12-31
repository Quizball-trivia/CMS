// Kick Off in HQ (`/admin/kick-off`): the categories its matches are dealt from, and every question with its answer.
// Not in the generated OpenAPI spec, so it goes through the shared `apiClient` with hand-written types.

import { apiClient } from '@/services';

export const KICK_OFF_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type KickOffDifficulty = (typeof KICK_OFF_DIFFICULTIES)[number];
export type KickOffText = Partial<Record<string, string>>;
/** One checker's latest word on a question as it reads now. Checkers answer without seeing our answer. */
export interface KickOffCheck { checker: string; model: string | null; verdict: string; how: 'known' | 'web' | 'unsure'; note: string | null; url: string | null; at: string }
/** Each question counted once: kept by a person, agreed by two checkers, doubted, or waiting. `approved` = the first two. */
export interface KickOffChecked { total: number; approved: number; byTwo: number; byPerson: number; doubted: number; waiting: number; last: string | null }
export interface KickOffCategory {
  id: string; name: KickOffText; questions: Record<KickOffDifficulty, number>; stats: Record<KickOffDifficulty, number>;
  kinds: Array<{ kind: string; count: number }>; offered: boolean; blocked: string[]; problems: number; off: number; checked: KickOffChecked;
}
export interface KickOffProblem { id: string; categoryId: string; type: 'question' | 'stat'; prompt: string; problems: string[] }
export interface KickOffOverview {
  rules: { draftPool: number; draftShown: number; draftMin: number; questionsNeeded: number; statsNeeded: number; languages: number };
  categories: KickOffCategory[]; checked: KickOffChecked; uncategorised: number; problems: KickOffProblem[];
  /** Live number questions by where they come from. */
  statSources: { bank: number; matchData: number };
}
export interface KickOffItem {
  id: string; type: 'question' | 'stat'; difficulty: KickOffDifficulty; enabled: boolean; prompt: KickOffText;
  options: KickOffText[]; correctIndex: number | null; value: number | null; unit: KickOffText; kind: string | null; source: string | null;
  incomplete: boolean; problems: string[]; updatedAt: string;
  /** Its last change (microseconds): sent back with a switch, so one from an older page is refused. */
  revision: string;
  /** The version as it reads now: switching on sends it, so a question changed since is not approved unseen. */
  hash: string;
  checks: KickOffCheck[]; approved: boolean;
  /** Off, and may be switched on here (two AI models agree, or this very version was live). */
  canSwitchOn: boolean;
}
export interface KickOffCategoryDetail { id: string; name: KickOffText; items: KickOffItem[] }

export interface KickOffRound { number: number; status: 'checking' | 'done' | 'held' | 'failed'; size: number; result: { confirmed: number; switchedOff: number; secondLook: number; added: number; turnedDown: number } | null; error: string | null; at: string }
export interface KickOffDay { day: string; added?: number; switched_on?: number; switched_off?: number; rewritten?: number; removed?: number }
export interface KickOffChange { id: string; action: string; actor: string | null; reason: string | null; at: string; prompt: string | null; categoryId: string | null }
export interface KickOffCare { on: boolean; perDay: number; notRunning?: string | null; agents: Array<{ slug: string; name: string; model: string; status: string }>; rounds: KickOffRound[]; days: KickOffDay[]; changes: KickOffChange[] }

/** The ranked games' Runway: they draw from a pool, so their runway is what is in it, where it comes from, and its thinnest parts. */
export interface RankedThin { id: string | null; name: string; have: number; need: number; what: string }
export interface FactStock {
  built: string; total: number; left: number;
  thin: Array<{ id: string; name: string; left: number }>;
  sources: Array<{ name: string; version: string }>;
}

export interface RankedGame {
  key: string; label: string; unit: string; live: number; detail: string[]; source: string; how: string; thinnest: RankedThin[];
  added7d: number | null; off7d: number | null; state: 'healthy' | 'short' | 'empty'; canWrite: boolean;
  /** Kick Off: number questions the facts counted each night can still give; null before the first count. */
  facts?: FactStock | null;
}
export type WriteKind = 'mcq' | 'stat';
export interface WriteRequest {
  id: string; categoryId: string | null; categoryName: string | null; kind: WriteKind; wanted: number;
  status: 'waiting' | 'writing' | 'checking' | 'done' | 'failed' | 'cancelled'; written: number; passed: number; note: string | null;
  requestedBy: string; requestedAt: string; finishedAt: string | null; checkOff: boolean;
}
export interface RankedRunway { games: RankedGame[]; requests: WriteRequest[]; writer: { on: boolean; perDay: Partial<Record<WriteKind, number>>; checkOn: boolean; checkWhy?: string | null; runsHere?: boolean } }

const BASE = '/admin/kick-off';

export const kickOffApi = {
  overview: () => apiClient.get<KickOffOverview>(BASE),
  category: (id: string) => apiClient.get<KickOffCategoryDetail>(`${BASE}/categories/${encodeURIComponent(id)}`),
  care: () => apiClient.get<KickOffCare>(`${BASE}/care`),
  setCare: (on: boolean) => apiClient.put<{ on: boolean }>(`${BASE}/care`, { on }),
  runway: () => apiClient.get<RankedRunway>(`${BASE}/runway`),
  write: (body: { categoryId: string | null; kind: WriteKind; wanted: number; requestKey?: string }) => apiClient.post<WriteRequest>(`${BASE}/write`, body),
  cancelWrite: (id: string) => apiClient.delete<WriteRequest>(`${BASE}/write/${encodeURIComponent(id)}`),
  setDailyWriter: (on: boolean) => apiClient.put<{ on: boolean }>(`${BASE}/write/daily`, { on }),
  /** Returns the change it made (an older server does not): only with that can exactly this be turned back. `changed` false: somebody had done it already. */
  setEnabled: (id: string, enabled: boolean, hash: string, revision: string) => apiClient.put<{ id: string; enabled: boolean; revision?: string; changed?: boolean }>(`${BASE}/items/${encodeURIComponent(id)}`, { enabled, hash, revision }),
};
