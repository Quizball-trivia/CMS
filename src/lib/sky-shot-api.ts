// Sky Shot in HQ (`/admin/sky-shot`): the question library, the days built from it and the judge's verdicts.
// Not in the generated OpenAPI spec, so it goes through the shared `apiClient` with hand-written types.

import { apiClient } from '@/services';

export const SKY_LOCALES = ['en', 'ka', 'es', 'tr', 'ru', 'pt', 'de', 'fr', 'el'] as const;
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
}
export interface SkyQuestion { id: string; status: SkyStatus; source: string; note: string; version: number; content: SkyContent; problems: string[] }
export interface SkyDay { day: string; number: number; locked: boolean; kicks: Array<{ id: string; question: SkyText; answers: number; open: boolean }> }
export interface SkyDays { today: string; perDay: number; waiting: number; days: SkyDay[] }
export interface SkyJudgement {
  id: string; questionId: string; question: SkyText | null; typed: string; fits: boolean; name: string | null; tier: number | null;
  knownAnswer: string | null; refused: boolean; asked: number; review: 'pending' | 'confirmed' | 'changed' | 'merged'; at: string;
}

const BASE = '/admin/sky-shot';

export const skyShotApi = {
  questions: () => apiClient.get<{ questions: SkyQuestionSummary[] }>(`${BASE}/questions`),
  question: (id: string) => apiClient.get<SkyQuestion>(`${BASE}/questions/${id}`),
  createQuestion: (body: { content: SkyContent; status: 'draft' | 'ready'; note: string }) => apiClient.post<{ id: string }>(`${BASE}/questions`, body),
  updateQuestion: (id: string, body: { version: number; content?: SkyContent; status?: SkyStatus; note?: string }) =>
    apiClient.put<{ id: string; version: number; daysUpdated: number }>(`${BASE}/questions/${id}`, body),
  days: () => apiClient.get<SkyDays>(`${BASE}/days`),
  buildDays: (days: number) => apiClient.post<{ built: number; ready: number; from: string | null; through: string | null }>(`${BASE}/days/build`, { days }),
  swap: (day: string, kick: number, questionId: string) => apiClient.post<{ day: string }>(`${BASE}/days/${day}/swap`, { kick, questionId }),
  judgements: (review: 'pending' | 'all') => apiClient.get<{ judgements: SkyJudgement[] }>(`${BASE}/judgements`, { review }),
  decide: (id: string, body: { action: 'agree' | 'set' | 'merge'; fits?: boolean; name?: string; tier?: number }) =>
    apiClient.post<{ id: string; daysUpdated: number }>(`${BASE}/judgements/${id}`, body),
};
