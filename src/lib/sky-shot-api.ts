// Sky Shot in HQ (`/admin/sky-shot`): the question library, the days built from it and the judge's verdicts.
// Not in the generated OpenAPI spec, so it goes through the shared `apiClient` with hand-written types.

import { apiClient } from '@/services';

export const SKY_LOCALES = ['en', 'ka', 'es', 'tr', 'ru', 'pt', 'de', 'fr', 'el', 'it', 'id', 'ar'] as const;
export type SkyLocale = (typeof SKY_LOCALES)[number];
export type SkyText = { en: string } & Partial<Record<Exclude<SkyLocale, 'en'>, string>>;
export const SKY_KINDS = ['footballer', 'person', 'club', 'national_team', 'place', 'brand', 'term', 'other'] as const;
export type SkyKind = (typeof SKY_KINDS)[number];
export type SkyStatus = 'draft' | 'ready' | 'dropped';

export interface SkyAnswer { id: string; name: SkyText; alt: string[]; tier: number }
export interface SkyContent { kind: SkyKind; question: SkyText; rule: string; open: boolean; answers: SkyAnswer[] }
export interface SkyQuestionSummary {
  id: string; status: SkyStatus; source: string; kind: SkyKind; question: SkyText; open: boolean; answers: number; note: string;
  version: number; usedOn: string | null; pendingJudgements: number; updatedAt: string;
  /** Answers at each rarity, most obvious first. */
  tiers: number[];
  /** Languages the question or any of its answers lacks. */
  missingLanguages: string[];
  reviews: SkyReview[];
}
export interface SkyReview { by: string; slot?: 'facts' | 'players'; verdict: 'approved' | 'changes'; note: string; at: string; changedSince: boolean }
export interface SkyOrigin {
  builtAt?: string; found: Record<string, number>; proved: Record<string, number>; sources: string[]; leftOut: Array<{ name: string; why: string }>; reviews: SkyReview[];
  /** By answer id; an answer written by hand has none. */
  answers: Record<string, { from: string[]; fact: string; check: string }>;
}
export interface SkyChange {
  id: string; at: string; questionId: string; actor: 'pipeline' | 'learner' | 'hq'; kind: 'question' | 'edit' | 'answer' | 'spelling' | 'settled' | 'disputed'; detail: string; source: string | null;
}
export interface SkyProgress {
  total: { questions: number; answers: number; waiting: number };
  perDay: Array<{ day: string; games: number; unknown: number; searched: number; answers: number; spellings: number; questions: number; edits: number }>;
  changes: Array<SkyChange & { question: SkyText | null }>;
}
export interface SkyQuestion { id: string; status: SkyStatus; source: string; note: string; version: number; content: SkyContent; problems: string[]; origin: SkyOrigin; changes: SkyChange[] }
export interface SkyDay { day: string; number: number; locked: boolean; kicks: Array<{ id: string; question: SkyText; answers: number; open: boolean }> }
/** startsOn: the first day players get (before it, days are counted from it, as the runway counts them). */
export interface SkyDays { today: string; startsOn?: string; perDay: number; waiting: number; liveCheck: boolean; days: SkyDay[] }
export interface SkyJudgement {
  id: string; questionId: string; question: SkyText | null; typed: string; fits: boolean; name: string | null; tier: number | null;
  knownAnswer: string | null; refused: boolean; unsure: boolean; searched: boolean; source: string | null; asked: number; review: 'pending' | 'confirmed' | 'changed' | 'merged'; at: string;
  /** The verdict as it stands: sent back with a decision, so that a newer one is never overwritten. */
  rev: number;
}

const BASE = '/admin/sky-shot';

export interface SkyBuilderRequest { id: number; questions: number; state: 'waiting' | 'working' | 'done' | 'failed'; askedAt: string; finishedAt: string | null; made: number; note: string }
export interface SkyBuilder {
  unused: number;
  daysInLibrary: number;
  drafts: number;
  status: { seenAt: string; running: boolean; doing: string; detail: Record<string, unknown> } | null;
  request: SkyBuilderRequest | null;
}

export const skyShotApi = {
  builder: () => apiClient.get<SkyBuilder>(`${BASE}/builder`),
  askBuilder: (questions: number) => apiClient.post<SkyBuilderRequest>(`${BASE}/builder/requests`, { questions }),
  questions: () => apiClient.get<{ questions: SkyQuestionSummary[] }>(`${BASE}/questions`),
  question: (id: string) => apiClient.get<SkyQuestion>(`${BASE}/questions/${id}`),
  createQuestion: (body: { content: SkyContent; status: 'draft' | 'ready'; note: string }) => apiClient.post<{ id: string }>(`${BASE}/questions`, body),
  updateQuestion: (id: string, body: { version: number; content?: SkyContent; status?: SkyStatus; note?: string }) =>
    apiClient.put<{ id: string; version: number; daysUpdated: number }>(`${BASE}/questions/${id}`, body),
  days: () => apiClient.get<SkyDays>(`${BASE}/days`),
  buildDays: (days: number) => apiClient.post<{ built: number; ready: number; from: string | null; through: string | null }>(`${BASE}/days/build`, { days }),
  /** `replaces`: the question seen in that place; refused when someone changed the day meanwhile. */
  swap: (day: string, kick: number, questionId: string, replaces: string) => apiClient.post<{ day: string }>(`${BASE}/days/${day}/swap`, { kick, questionId, replaces }),
  progress: () => apiClient.get<SkyProgress>(`${BASE}/progress`),
  judgements: (review: 'pending' | 'all') => apiClient.get<{ judgements: SkyJudgement[] }>(`${BASE}/judgements`, { review }),
  decide: (id: string, body: { action: 'agree' | 'set' | 'merge'; rev: number; fits?: boolean; name?: string; tier?: number }) =>
    apiClient.post<{ id: string; daysUpdated: number }>(`${BASE}/judgements/${id}`, body),
};
