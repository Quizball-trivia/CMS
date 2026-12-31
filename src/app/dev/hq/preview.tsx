'use client';

import { Suspense, useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import HqDepartmentPage from '@/app/(dashboard)/hq/[department]/page';
import EditorAnswersPage from '@/app/(dashboard)/hq/answers/page';
import EditorGoalsPage from '@/app/(dashboard)/hq/goals/page';
import HqAgentsPage from '@/app/(dashboard)/hq/agents/page';
import HqContentGapsPage from '@/app/(dashboard)/hq/content-gaps/page';
import HqContentOldPage from '@/app/(dashboard)/hq/content/old/page';
import HqContentPage from '@/app/(dashboard)/hq/content/page';
import HqEngineeringPage from '@/app/(dashboard)/hq/engineering/page';
import HqFeedbackPage from '@/app/(dashboard)/hq/feedback/page';
import HqGamesPage from '@/app/(dashboard)/hq/games/page';
import HqLocalDeskPage from '@/app/(dashboard)/hq/local/page';
import HqHomePage from '@/app/(dashboard)/hq/page';
import HqTableDerbyPage from '@/app/(dashboard)/hq/partners/table-derby/page';
import HqRevenuePage from '@/app/(dashboard)/hq/revenue/page';
import AgentReviewPage from '@/app/(dashboard)/agents/review/page';
import GameStudioPage from '@/app/(dashboard)/hq/studio/page';
import type { LocalDeskEditorItem } from '@/app/(dashboard)/hq/local/local-desk.types';
import { whoOf } from '@/app/(dashboard)/hq/content/mark-does';
import { EnvironmentBanner, Header, Sidebar } from '@/components/layout';
import { accessOf, type EditorAccess } from '@/lib/editor-pages';
import { contentGapsApi } from '@/lib/content-gaps-api';
import { harnessApi } from '@/lib/harness-api';
import { hqApi } from '@/lib/hq-api';
import { agentsApi } from '@/lib/agents-api';
import { kickOffApi } from '@/lib/kick-off-api';
import { questionsService } from '@/services/questions.service';
import { AuthContext } from '@/providers/auth-provider';
import type { AskContentBody, AskedContent, ContentDesk, CountryGame, CountryLevel, CountryList, CountryView, EditorAnswers, EditorGoals, EditorLast, HarnessAgentLatest, HarnessMade, HarnessMadeQuery, HarnessContentDay, HarnessContentMap, HarnessEngTask, HarnessFeedback, HarnessGameChange, HarnessGameLineDetail, HarnessGameLines, HarnessGames, HarnessShelfPage, HarnessMaker, HarnessMakers, HarnessTransfers, HarnessTransferScout, HarnessOverview, HarnessRefused, HarnessRefusedAnswer, HarnessReports, HqAnalytics, HqMainNumbers, HqMoney, HqPurchase, HqStripeMoney, HqTableDerby, GoalBoards, GoalCard, GoalDecision, KickOffCopies, KickOffCopy, KickOffCopyPair, AgentReviewQueue } from '@/types';

export interface HqSnapshot {
  takenAt: string;
  overview: HarnessOverview;
  games: HarnessGames;
  analytics: HqAnalytics;
  /** Optional: GET /admin/harness/games/changes items. */
  gameChanges?: HarnessGameChange[];
  /** Optional: GET /admin/harness/content/map, and days of it keyed "game|YYYY-MM-DD". */
  contentMap?: HarnessContentMap;
  contentDays?: Record<string, HarnessContentDay>;
  /** Optional: GET /admin/harness/reports. */
  reports?: HarnessReports;
  /** Optional: GET /admin/harness/feedback. */
  feedback?: HarnessFeedback;
  /** Optional: GET /admin/harness/engineering tasks. */
  engineering?: HarnessEngTask[];
  /** Optional: GET /admin/hq/analytics/main. Without it the home page says the main numbers could not load. */
  mainNumbers?: HqMainNumbers;
  /** Optional: GET /admin/hq/partners/table-derby, for /dev/hq/partners/table-derby. */
  tableDerby?: HqTableDerby;
  /** Optional: GET /admin/hq/money, its purchases and /money/stripe, for /dev/hq/revenue. */
  money?: { sales: HqMoney; purchases: HqPurchase[]; stripe: HqStripeMoney };
}

type Api = Record<string, (...args: unknown[]) => Promise<unknown>>;
/** Which of the questions that passed Kick Off has, takes in later, or never gets: read off each question, until the server counts it. */
const takenOf = (mine: HarnessMade['items']) => {
  const passed = mine.filter((i) => i.state === 'live');
  const waits = passed.filter((i) => !i.inKickOff && /waits for its turn/.test(i.steps.at(-1)?.says ?? '')).length;
  const taken = passed.filter((i) => i.inKickOff).length;
  return { in: taken, waits, not: passed.length - taken - waits };
};
/** Who wrote and checked a question, where the list of today's questions knows it, until the server sends it with every question. */
async function withWriters(page: HarnessShelfPage): Promise<HarnessShelfPage> {
  const made = (await saved('made').catch(() => null)) as HarnessMade | null;
  const by = new Map((made?.items ?? []).map((i) => [i.item.title, i.steps]));
  return {
    ...page,
    items: page.items.map((i) => {
      const steps = by.get(i.title);
      if (!steps) return i;
      return { ...i, ...whoOf(steps) };
    }),
  };
}
/** What this copy was saved without: the pages treat it like a server from before. */
const notThere = () => Promise.reject(Object.assign(new Error('Not in the preview snapshot'), { status: 404 }));
const offline = () => Promise.reject(new Error('Not in the preview snapshot'));
const moved = new Map<string, Partial<HarnessMaker>>();
const decided = new Map<string, Partial<HarnessRefusedAnswer>>();
interface SavedCountries { list: CountryList; views: Record<string, CountryView>; games: Record<string, CountryGame> }
const goals = new Map<string, Partial<GoalCard>>();
/** Taken out by hand, until a reload. */
const outs = new Map<string, string>();
/** Questions whose text is changed meanwhile: the third of each list refuses its first "Bring it back", to see what the page says. */
const deskNewText = new Set<string>();
/** Turkey on the local desk: invented questions, enough of them to look through a list of more than one page. */
const TURKISH = { open: 5, seen: 41, out: 23 } as const;
const turkish = (list: keyof typeof TURKISH) => Array.from({ length: TURKISH[list] }, (_, i) => {
  const club = ['Tarnwick', 'Orvel', 'Dunmere', 'Quaxley'][i % 4]!;
  const year = 1950 + i;
  const names = ['Arlan Moss', 'Teo Varga', 'Ilan Bruck', 'Mato Selik'];
  const right = names[i % 4]!;
  const text = (prompt: string) => ({ heading: '', prompt, options: names, expected: right });
  return {
    id: `tr-${list}-${i + 1}`, key: String(i + 100), country: 'tr', game: 'moneyDrop', gameName: 'Money Drop', gameNameKa: 'ფულის ვარდნა', level: 'medium', where: 'Money Drop', whereKa: 'ფულის ვარდნა', madeBy: 'HQ', madeAt: '', madeAtKa: '', textHash: `h${i}${deskNewText.has(`tr-${list}-${i + 1}`) ? 'new' : ''}`,
    previewEn: text(`${deskNewText.has(`tr-${list}-${i + 1}`) ? 'Corrected: who' : 'Who'} scored twice for ${club} in the ${year} Tarn Cup final?`), previewKa: text(`ვინ გაიტანა ორი გოლი ${year} წლის ტარნის თასის ფინალში (${club})?`),
    proof: { quote: `${right} scored both goals for ${club} in the ${year} final, in front of 12,000 people.`, sourceTitle: `Tarn Cup ${year}`, sourceUrl: 'https://tarn.example/cup' },
    checks: (['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const).map((key) => ({ key, state: 'passed', detail: '' })),
    ...(list === 'out' ? { against: [{ id: `no-${i}`, at: '2026-12-31T10:00:00Z', by: 'Tarn Editor', note: i % 3 ? 'Too hard for the country.' : '', change: false, since: i % 5 === 0 }] } : {}),
  };
});
/** Decisions on the local desk, until a reload: decision → question. */
const deskDecided = new Map<string, string>();
/** Decisions on an editor's goals and answers, until a reload. */
const editorSaid: Array<{ page: 'goals' | 'answers'; of: string; word: EditorLast['word']; title: string }> = [];
const lastSaid = (page: 'goals' | 'answers'): EditorLast | null => { const d = editorSaid.filter((x) => x.page === page).at(-1); return d ? { id: d.of, title: d.title, word: d.word, at: new Date().toISOString(), changed: false } : null; };
const levels = new Map<string, CountryLevel>();
const asked: AskedContent[] = [];
const CHANCE: Record<CountryLevel, number> = { never: 0, less: 0.4, normal: 1, more: 1.8, most: 2.6 };
const withLevels = (g: CountryGame): CountryGame => ({ ...g, rows: g.rows.map((r) => { const level = levels.get(`${g.code}/${g.key}/${r.key}`) ?? r.level; return { ...r, level, by: level === r.level ? r.by : 'You', chance: r.chance === null ? null : Math.min(1, r.chance * CHANCE[level]) }; }) });
async function saved(name: string): Promise<unknown> {
  const res = await fetch(`/dev/hq-flow?name=${name}`);
  if (!res.ok) throw new Error(`Nothing saved for ${name}`);
  return res.json();
}

/** Points every HQ API call at the snapshot, so the real pages render it and nothing reaches a backend. Returns the undo. */
function installSnapshot(snapshot: HqSnapshot): () => void {
  const undo: Array<() => void> = [];
  const patch = (api: unknown, over: Api) => {
    const target = api as Api;
    const original = { ...target };
    for (const key of Object.keys(target)) target[key] = offline;
    Object.assign(target, over);
    undo.push(() => Object.assign(target, original));
  };
  const previewEditors: LocalDeskEditorItem[] = [
    {
      userId: '00000000-0000-4000-8000-00000000p101',
      email: 'tato@alazani.invalid',
      name: 'Tato Alazani',
      addedAt: '2026-12-29T10:00:00.000Z',
      lastSignInAt: '2026-12-29T18:00:00.000Z',
      rights: { desk: true, goals: true, answers: true },
    },
    {
      userId: '00000000-0000-4000-8000-00000000p102',
      email: 'nino@kura.invalid',
      name: 'Nino Kura',
      addedAt: '2026-12-29T11:00:00.000Z',
      lastSignInAt: null,
      rights: { desk: true, goals: false, answers: false },
    },
  ];
  // Kick Off's copies beside their questions: { board, lists: { answer: [...] }, pairs: { id: pair } }.
  type SavedCopies = { board: KickOffCopies; lists: Record<string, KickOffCopy[]>; pairs: Record<string, KickOffCopyPair> };
  const copies = saved('kick-off-copies').catch(() => null) as Promise<SavedCopies | null>;
  const pairOf = async (id: unknown) => (await copies)?.pairs[String(id)] ?? notThere();
  patch(kickOffApi, {
    setEnabled: async (id: unknown, enabled: unknown) => {
      const pair = await pairOf(id);
      Object.assign(pair, { enabled: Boolean(enabled), revision: String(Number(pair.revision) + 1) });
      return { id, enabled, revision: pair.revision };
    },
  });
  // The agents' review queue (/dev/hq/review).
  const queue = () => saved('agents-review').catch(() => ({ count: 0, groups: [] })) as Promise<AgentReviewQueue>;
  patch(agentsApi, {
    getReviewQueue: queue,
    getReviewCount: async () => ({ count: (await queue()).count }),
    approveQuestion: async () => undefined,
  });
  patch(questionsService, {
    getById: async (id: unknown) => {
      type Said = { title: string; lines: Array<{ text: string; mark?: string }> };
      const item = ((await saved('made')) as HarnessMade).items.find((i) => i.item.id === id)?.item;
      const text = ((await saved('made-texts')) as Record<string, Record<string, Said>>)[String(id)] ?? (item && { en: { title: item.title, lines: item.lines as Said['lines'] } });
      if (!text) throw new Error('Not in the preview snapshot');
      const by = (pick: (t: Said) => string) => Object.fromEntries(Object.entries(text).map(([lang, t]) => [lang, pick(t)]));
      return { id, prompt: by((t) => t.title), payload: { options: text.en.lines.map((l, i) => ({ text: by((t) => t.lines[i]?.text ?? ''), is_correct: l.mark === 'right' })) } };
    },
  });
  patch(harnessApi, {
    overview: async () => structuredClone(snapshot.overview),
    games: async () => structuredClone(snapshot.games),
    gameChanges: async () => ({ items: structuredClone(snapshot.gameChanges ?? []) }),
    reports: async () => structuredClone(snapshot.reports ?? { items: [], agents: [], profile: '' }),
    engineering: async () => ({ tasks: structuredClone(snapshot.engineering ?? []) }),
    days: async () => ({ games: [] }),
    contentMap: async (days: unknown) => {
      if (!snapshot.contentMap) throw new Error('No content map in the snapshot');
      // The snapshot may hold more days than were asked for.
      const map = structuredClone(snapshot.contentMap);
      const n = Math.min(map.days.length, Number(days) || map.days.length);
      return { ...map, days: map.days.slice(0, n), games: map.games.map((g) => (g.calendar ? { ...g, calendar: { ...g.calendar, cells: g.calendar.cells.slice(0, n) } } : g)) };
    },
    // Read again on every ask, from its own file: the live map moves when something keeps that file fresh.
    contentFlow: () => saved('flow'),
    // Two numbers the server does not send yet: how many a player can get, and what is on its way or thrown out per game.
    gameLines: async () => {
      const list = (await saved('games')) as HarnessGameLines;
      const grid = (await saved('games&path=football-grid&for=list').catch(() => null)) as HarnessGameLineDetail | null;
      const playable = grid?.shelves[0]?.groups.reduce((t, g) => t + g.live, 0);
      return { ...list, games: list.games.map((g) => (g.key === 'football-grid' && playable ? { ...g, playable } : g)) };
    },
    gameLine: async (game: unknown) => {
      const line = (await saved(`games&path=${encodeURIComponent(String(game))}`)) as HarnessGameLineDetail;
      return line.first ? { ...line, first: { ...line.first, page: await withWriters(line.first.page) } } : line;
    },
    gameItems: async (game: unknown, shelf: unknown, query: unknown) =>
      withWriters(await saved(`games&path=${encodeURIComponent(`${String(game)}/${String(shelf)}?${new URLSearchParams(Object.entries(query as Record<string, unknown>).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))}`)}`) as HarnessShelfPage),
    answerChecks: () => saved('checks'),
    tryAnswer: (body: unknown) => saved(`try&body=${encodeURIComponent(JSON.stringify(body))}`),
    // Decisions on goals live here until a reload.
    goalBoards: async () => {
      const saw = (await saved('goal-boards')) as GoalBoards;
      return { ...saw, cards: saw.cards.map((c) => ({ ...c, ...goals.get(c.id) })) };
    },
    decideGoal: async (id: unknown, body: unknown) => {
      const { action, note } = body as GoalDecision;
      goals.set(String(id), { state: action === 'publish' ? 'live' : action === 'again' ? 'draw' : 'refused', reason: action === 'refuse' ? note ?? '' : '', by: 'You', at: new Date().toISOString() });
      return {};
    },
    undoGoal: async (id: unknown) => { goals.set(String(id), { state: 'undone', by: 'You', at: new Date().toISOString() }); return {}; },
    football: () => saved('football'),
    footballSummary: () => saved('football'),
    refused: async () => {
      const list = (await saved('refused')) as HarnessRefused;
      const answers = list.answers.map((a) => ({ ...a, ...decided.get(a.id) }));
      return { ...list, answers };
    },
    decideRefused: async (id: unknown, state: unknown) => {
      const was = ((await saved('refused')) as HarnessRefused).answers.find((a) => a.id === id);
      if (!was) throw new Error('Answer not found');
      decided.set(String(id), { state: state as 'ready' | 'held', stateBy: 'You, in the preview', stateAt: new Date().toISOString() });
      return { ...was, ...decided.get(String(id)) };
    },
    playerReports: async (page: unknown) => ({ total: 0, page: Number(page) || 0, pageSize: 25, items: [] }),
    playerReportFine: async () => ({ state: 'fine', said: 'Closed in preview' }),
    footballPeople: (q: unknown) => saved(`football-people&q=${encodeURIComponent(String(q))}`),
    footballClub: (id: unknown) => saved(`football&club=${encodeURIComponent(String(id))}`),
    // Levels of the countries live here until a reload.
    countries: async () => {
      const savedAll = (await saved('countries')) as SavedCountries;
      return {
        ...savedAll.list,
        countries: savedAll.list.countries.map((c) => {
          const loc = savedAll.views[c.code]?.local;
          if (!loc || c.code === 'other') return c;
          const openCats = loc.categories?.filter((x) => x.state === 'open') ?? [];
          const closedCats = loc.categories?.filter((x) => x.state !== 'open') ?? [];
          const waiting = closedCats.reduce((t, x) => t + (x.state === 'filling' ? x.questions : x.bank), 0);
          const quizEmpty = (loc.quiz?.['party-quiz']?.reduce((t, x) => t + x.questions, 0) ?? 0) === 0 ? 1 : 0;
          const missing = (openCats.length === 0 && waiting === 0 ? 1 : 0)
            + (loc.boards === 0 && loc.ahead['grid-daily'] === 0 ? 1 : 0)
            + (loc.packs.length === 0 ? 1 : 0)
            + (loc.ahead['shared-player'] === 0 ? 1 : 0)
            + (loc.ahead.tenable === 0 ? 1 : 0)
            + (loc.ahead['football-race'] === 0 ? 1 : 0)
            + quizEmpty;
          const making = openCats.length === 0 && waiting > 0 ? 1 : 0;
          return { ...c, missing, making };
        }),
      };
    },
    questionByHand: async (id: unknown) => ({ id: String(id), status: outs.has(String(id)) ? 'archived' : 'published', can: !outs.has(String(id)), why: null, taken: outs.has(String(id)) ? { by: 'you', at: outs.get(String(id))! } : null, version: '1' }),
    takeQuestionOut: async (id: unknown) => { const at = new Date().toISOString(); outs.set(String(id), at); return { id: String(id), status: 'archived', can: false, why: null, taken: { by: 'you', at }, version: '2' }; },
    undoTakeQuestionOut: async (id: unknown) => { outs.delete(String(id)); return { id: String(id), left: null }; },
    // An editor's three pages (?as=editor). What they decide lives here until a reload.
    localDeskMe: async () => {
      const [goalsLeft, answersLeft, desk] = await Promise.all([harnessApi.editorGoals(), harnessApi.editorAnswers(), harnessApi.localDesk()]);
      return { localEditor: true, role: 'local_editor', rights: { desk: true, goals: true, answers: true }, waiting: { desk: Object.values(desk.openCountsByCountry ?? {}).reduce((n, c) => n + c, 0), goals: goalsLeft.goals.length, answers: answersLeft.total } };
    },
    editorGoals: async () => ({ goals: ((await saved('editor-goals')) as EditorGoals['goals']).filter((g) => !editorSaid.some((d) => d.of === g.id)), last: lastSaid('goals') }),
    editorAnswers: async () => {
      const all = (await saved('editor-answers')) as Pick<EditorAnswers, 'doubts' | 'refused'>;
      const left = <T extends { id: string }>(list: T[]) => list.filter((x) => !editorSaid.some((d) => d.of === x.id));
      const [doubts, refused] = [left(all.doubts), left(all.refused)];
      return { doubts, refused, total: doubts.length + refused.length, last: lastSaid('answers') };
    },
    editorDecideGoal: async (v: unknown) => {
      const { id, word } = v as { id: string; word: EditorLast['word'] };
      editorSaid.push({ page: 'goals', of: id, word, title: ((await saved('editor-goals')) as EditorGoals['goals']).find((g) => g.id === id)?.title ?? '' });
      return { state: '' };
    },
    editorDecideAnswer: async (v: unknown) => {
      const { id, word } = v as { id: string; word: EditorLast['word'] };
      const all = (await saved('editor-answers')) as Pick<EditorAnswers, 'doubts' | 'refused'>;
      editorSaid.push({ page: 'answers', of: id, word, title: all.doubts.find((d) => d.id === id)?.title ?? all.refused.find((a) => a.id === id)?.answer ?? '' });
      return { note: '' };
    },
    editorUndo: async (_page: unknown, id: unknown) => { editorSaid.splice(editorSaid.findIndex((d) => d.of === id), 1); return { undone: true, note: '' }; },
    localDeskEditorsRight: async (userId: unknown, right: unknown, on: unknown) => {
      const one = previewEditors.find((e) => e.userId === userId);
      if (one?.rights) one.rights = { ...one.rights, [String(right)]: on === true };
      return { userId, rights: one?.rights };
    },
    localDeskEditors: async () => ({ items: [...previewEditors] }),
    localDeskEditorsAdd: async (email: unknown) => {
      const clean = String(email ?? '').trim().toLowerCase();
      const existing = previewEditors.find((e) => e.email === clean);
      if (existing) return { editor: existing, alreadyActive: true };
      const added = {
        userId: `preview-editor-${clean}`,
        email: clean,
        name: clean.split('@')[0] || 'Editor',
        addedAt: new Date().toISOString(),
        lastSignInAt: null,
        rights: { desk: true, goals: false, answers: false },
      };
      previewEditors.push(added);
      return { editor: added, alreadyActive: false };
    },
    localDeskEditorsDisable: async (userId: unknown) => {
      const idx = previewEditors.findIndex((e) => e.userId === String(userId));
      if (idx >= 0) previewEditors.splice(idx, 1);
      return { userId: String(userId), active: false as const, changed: idx >= 0 };
    },
    localDesk: async (country?: unknown, filter?: unknown, _game?: unknown, look?: unknown) => {
      const raw = (await saved('local-desk')) as Record<string, unknown>;
      const chosen = typeof country === 'string' && country ? country : 'ge';
      const activeFilter = filter === 'failed' ? 'failed' : 'open';
      const decided = new Set(deskDecided.values());
      const allQueue = Array.isArray(raw.reviewQueue)
        ? (raw.reviewQueue as Array<{ id: string; game: string; country: string; blockedReason?: string; checks?: Array<{ state: string }> }>).filter((i) => i.game !== 'ticTacToe' && !decided.has(i.id))
        : [];
      const isFailed = (item: { blockedReason?: string; checks?: Array<{ state: string }> }) =>
        Boolean(item.blockedReason || item.checks?.some((c) => c.state === 'failed'));
      const openCounts: Record<string, number> = { ge: 0, tr: 0, es: 0, it: 0, uk: 0, fr: 0, de: 0, br: 0 };
      const failedCounts: Record<string, number> = { ge: 0, tr: 0, es: 0, it: 0, uk: 0, fr: 0, de: 0, br: 0 };
      for (const item of allQueue) {
        if (isFailed(item)) failedCounts[item.country] = (failedCounts[item.country] ?? 0) + 1;
        else openCounts[item.country] = (openCounts[item.country] ?? 0) + 1;
      }
      const filtered = allQueue.filter((i) => i.country === chosen && (activeFilter === 'failed' ? isFailed(i) : !isFailed(i)));
      const activeCounts = activeFilter === 'failed' ? failedCounts : openCounts;
      const countries = Array.isArray(raw.countries)
        ? (raw.countries as Array<Record<string, unknown>>).map((c) => ({
            ...c,
            reviewCount: openCounts[String(c.code)] ?? 0,
            // One country as it is when questions go live after our checks.
            ...(c.code === 'tr' ? { gate: 'spot_check' } : {}),
          }))
        : [];
      const needs = Array.isArray(raw.needs)
        ? (raw.needs as Array<Record<string, unknown>>).map((n) => {
            const game = String(n.game ?? '');
            const makerAvailable = game !== 'missingXi' && game !== 'ticTacToe';
            const count = Number(n.count ?? 0);
            return {
              ...n,
              orderBatchMax: Math.min(5, Math.max(1, count)),
              places: Number(n.places ?? 1),
              makerAvailable,
              makerNote: makerAvailable ? null : `${game === 'missingXi' ? 'Missing XI' : 'Tic Tac Toe'} cannot start from HQ yet.`,
              makerNoteKa: makerAvailable ? null : 'HQ-დან ჯერ ვერ იწყება.',
            };
          })
        : [];
      const rawSummary = (raw.madeSummary ?? {}) as Record<string, number>;
      const lists = { open: turkish('open'), seen: turkish('seen'), out: turkish('out') };
      const left = (list: keyof typeof TURKISH) => lists[list].filter((i) => !decided.has(i.id));
      const listed = filter === 'seen' || filter === 'out' ? filter : 'open';
      const looked = chosen === 'tr' && filter !== 'failed' ? left(listed) : null;
      const { at, step, find } = (look ?? {}) as { at?: string; step?: string; find?: string };
      const found = looked?.findIndex((x) => x.id === find) ?? -1;
      const before = at ? (looked ?? []).filter((x) => x.key < at).length : 0;
      const place = Math.max(0, Math.min(found >= 0 ? found : step === 'previous' ? before - 1 : step === 'next' && looked?.[before]?.key === at ? before + 1 : before, (looked?.length ?? 1) - 1));
      const from = Math.floor(place / 20) * 20;
      return {
        ...raw,
        selectedCountry: chosen,
        ...(chosen === 'tr' ? { gate: 'spot_check', live: { total: left('open').length + left('seen').length, seen: left('seen').length, out: left('out').length, held: 4 } } : {}),
        filter: looked ? listed : activeFilter,
        from, index: place - from, missing: Boolean(find) && found < 0,
        pageSize: 20,
        reviewTotal: looked ? looked.length : activeCounts[chosen] ?? 0,
        openTotal: chosen === 'tr' ? left('open').length : openCounts[chosen] ?? 0,
        failedTotal: failedCounts[chosen] ?? 0,
        hasMore: false,
        reviewCountsByCountry: activeCounts,
        openCountsByCountry: openCounts,
        failedCountsByCountry: failedCounts,
        reviewedToday: deskDecided.size,
        countries,
        needs,
        reviewQueue: looked ? looked.slice(from, from + 20) : filtered,
        orders: Array.isArray(raw.orders) ? raw.orders : [],
        nightlyCap: raw.nightlyCap ?? {
          nightDay: new Date().toISOString().slice(0, 10),
          maxTotal: 20,
          usedTotal: 0,
          remainingTotal: 20,
          maxPerGameCountry: 5,
          usedByGameCountry: {},
        },
        madeSummary: {
          liveDays: rawSummary.liveDays ?? 0,
          builtSwitchedOffDays: rawSummary.builtSwitchedOffDays ?? 0,
          openQuestions: rawSummary.openQuestions ?? rawSummary.waitingChecks ?? 0,
          failedQuestions: rawSummary.failedQuestions ?? rawSummary.failedChecks ?? 0,
        },
        agent: {
          name: "Tato's Scout",
          seatConnected: false,
          seatLabel: 'Your agent has no AI account yet',
          seatLabelKa: 'შენს აგენტს AI ანგარიში ჯერ არ აქვს',
          isOn: false,
          status: 'unconnected',
          weeklyUsed: null,
          weeklyLimit: null,
          resetsAt: null,
          resetsAtKa: null,
        },
      };
    },
    localDeskReview: async (itemId: unknown, body: unknown) => {
      const b = body as { game: string; market: string; action: string; reason?: string };
      const decisionId = `preview-dec-${Date.now()}`;
      deskDecided.set(decisionId, String(itemId));
      const desk = await harnessApi.localDesk(b.market);
      return {
        decisionId,
        itemId: String(itemId),
        game: b.game,
        market: b.market,
        action: b.action,
        mark: b.action === 'good' ? 'good' : 'bad',
        hardStop: b.reason === 'fact_wrong',
        removedMarkets: b.reason === 'fact_wrong' ? [b.market] : [],
        reportedToCheckLine: false,
        reportId: null,
        by: 'Preview editor',
        reviewTotal: desk.reviewTotal,
        reviewCountsByCountry: desk.reviewCountsByCountry,
        reviewedToday: desk.reviewedToday,
        desk,
      };
    },
    localDeskBringBack: async (itemId: unknown, body: unknown) => {
      const id = String(itemId);
      if (id === 'tr-out-3' && !deskNewText.has(id)) { deskNewText.add(id); throw Object.assign(new Error('This question was changed meanwhile.'), { status: 409 }); }
      deskDecided.set(`back-${id}`, id);
      return { itemId: id, market: (body as { market: string }).market, left: 0, desk: await harnessApi.localDesk((body as { market: string }).market) };
    },
    localDeskUndoDecision: async (decisionId: unknown) => {
      const itemId = deskDecided.get(String(decisionId)) ?? '';
      deskDecided.delete(String(decisionId));
      const desk = await harnessApi.localDesk('ge');
      return {
        decisionId: String(decisionId),
        itemId,
        game: 'moneyDrop',
        market: 'ge',
        country: 'ge',
        undone: true,
        restoredMarkets: [],
        reviewTotal: desk.reviewTotal,
        reviewCountsByCountry: desk.reviewCountsByCountry,
        reviewedToday: 0,
        desk,
      };
    },
    localDeskCreateOrder: async (body: unknown) => {
      const b = body as { game: string; market: string; count: number; difficulty?: string; topic?: string };
      const desk = await harnessApi.localDesk(b.market);
      return {
        id: `preview-order-${Date.now()}`,
        game: b.game,
        market: b.market,
        wanted: b.count,
        difficulty: b.difficulty ?? 'mixed',
        topic: b.topic ?? '',
        note: '',
        stage: 'waiting',
        ready: 0,
        refused: {},
        endedBy: null,
        waitsFor: null,
        canCancel: true,
        by: 'Preview editor',
        createdAt: new Date().toISOString(),
        desk,
      };
    },
    localDeskPress: async () => ({ order: null, givenUp: false }),
    localDeskGiveUpPress: async () => ({ order: null, givenUp: true }),
    localDeskCancelOrder: async (orderId: unknown) => {
      const desk = await harnessApi.localDesk('ge');
      return { id: String(orderId), state: 'cancelled', market: 'ge', desk };
    },
    localDeskConfirmIdea: async (ideaId: unknown) => {
      const desk = await harnessApi.localDesk('ge');
      return { ideaId: String(ideaId), status: 'ordered', desk };
    },
    localDeskDeclineIdea: async (ideaId: unknown) => ({ ideaId: String(ideaId), status: 'declined' }),
    country: async (market: unknown) => ((await saved('countries')) as SavedCountries).views[String(market)],
    countryGame: async (market: unknown, game: unknown) => withLevels(((await saved('countries')) as SavedCountries).games[`${String(market)}/${String(game)}`]),
    setCountryLevels: async (market: unknown, game: unknown, body: unknown) => {
      const { keys, level } = body as { keys: string[]; level: CountryLevel };
      for (const key of keys) levels.set(`${String(market)}/${String(game)}/${key}`, level);
      return withLevels(((await saved('countries')) as SavedCountries).games[`${String(market)}/${String(game)}`]);
    },
    // What is asked for lives here until a reload.
    desk: async () => { const desk = (await saved('desk')) as ContentDesk; return { ...desk, asked: [...asked, ...desk.asked] }; },
    countryAsked: async (market: unknown) => { const desk = (await saved('desk')) as ContentDesk; const mine = [...asked, ...desk.asked].filter((a) => a.market === market); return { asked: mine, peopleLately: mine.some((a) => a.kind === 'people' && a.status !== 'cancelled' && Date.now() - Date.parse(a.at) < 14 * 86_400_000) }; },
    askCategories: async () => {
      const { games } = (await saved('countries')) as SavedCountries;
      return { categories: (games['tr/zone-match']?.rows ?? []).filter((r) => !r.worldCup).map((r) => ({ id: r.key, name: r.name, home: r.home, only: false, questions: r.questions })) };
    },
    askForContent: async (body: unknown) => {
      const a = body as AskContentBody;
      const desk = (await saved('desk')) as ContentDesk;
      const offer = desk.games[a.game]!.offer;
      const one: AskedContent = { id: `new-${asked.length}`, kind: offer.kind!, game: a.game, market: a.market, about: a.about ?? '', category: null, unit: offer.unit, wanted: a.amount, made: 0, ready: 0, out: 0, days: [], held: 0, plain: 0, status: 'planned', by: 'You, in the preview', at: new Date().toISOString() };
      asked.unshift(one);
      return one;
    },
    cancelAsked: async (id: unknown) => {
      const one = asked.find((a) => a.id === id);
      if (one) one.status = 'cancelled';
      return one;
    },
    marks: async (query: unknown) => saved(`games&path=${encodeURIComponent(`marks?game=${(query as { game?: string }).game ?? ''}`)}`),
    setMark: async (game: unknown, shelf: unknown, body: unknown) => saved(`games&path=${encodeURIComponent(`marks/set?game=${game}&shelf=${shelf}&body=${encodeURIComponent(JSON.stringify(body))}`)}`),
    settleMark: async (id: unknown) => saved(`games&path=${encodeURIComponent(`marks/settle?id=${id}`)}`),
    // Switches move here and nowhere else: a reload puts them back.
    makers: async () => {
      const list = (await saved('makers')) as HarnessMakers;
      return { ...list, makers: list.makers.map((m) => { const now = { ...m, ...moved.get(m.id) }; return { ...now, state: moved.get(m.id)?.state ?? (now.isOn && m.state === 'off' ? 'silent' : m.state) }; }) };
    },
    switchMaker: async (id: unknown, on: unknown) => {
      moved.set(String(id), { isOn: Boolean(on), state: on ? undefined : 'off', switchedBy: 'You, in the preview', switchedAt: new Date().toISOString() });
      return { id, on };
    },
    runMaker: async (id: unknown) => {
      moved.set(String(id), { ...moved.get(String(id)), state: 'asked' });
      return { id, asked: true };
    },
    transferScout: () => saved('transfer-scout') as Promise<HarnessTransferScout>,
    transfers: async (query: unknown) => {
      const { league, state, q } = query as { league?: string; state?: string; q?: string };
      const all = (await saved('transfers')) as HarnessTransfers;
      return { ...all, moves: all.moves.filter((m) => (!league || m.league === league) && (!state || m.state === state) && (!q || `${m.name} ${m.from} ${m.to}`.toLowerCase().includes(q.toLowerCase()))).slice(0, 300) };
    },
    made: async (query: unknown) => {
      const { day, state, game, page = 0 } = query as HarnessMadeQuery;
      const all = (await saved('made')) as HarnessMade;
      const ofGame = all.items.filter((i) => (!day || day === all.day || i.id.endsWith(day.slice(-1))) && (!game || (i.game === 'ranked' ? 'zone-match' : i.game) === game));
      const items = ofGame.filter((i) => !state || i.state === state);
      const of = (st: string) => ofGame.filter((i) => i.state === st).length;
      const games = all.games.map((g) => { const mine = all.items.filter((i) => (i.game === 'ranked' ? 'zone-match' : i.game) === g.key); const has = (st: string) => mine.filter((i) => i.state === st).length; return mine.length === g.n ? { ...g, moving: has('moving') + has('person'), out: has('out'), ...(g.key === 'zone-match' && { taken: takenOf(mine) }) } : g; });
      return { ...all, games, ...(game && { counts: { all: ofGame.length, live: of('live'), out: of('out'), moving: of('moving'), person: of('person') } }), day: day ?? all.day, page, total: items.length, items: items.slice(page * 50, page * 50 + 50) };
    },
    madeTexts: async (id: unknown) => ({ texts: ((await saved('made-texts')) as Record<string, unknown>)[String(id)] ?? {} }),
    questionChecker: () => saved('question-checker'),
    doubtChecker: () => saved('doubt-checker').catch(notThere),
    setPolicy: async (key: unknown, value: unknown) => {
      const all = await copies;
      if (key !== 'copies.mode' || !all) return offline();
      all.board.mode = value as KickOffCopies['mode'];
      if (value !== 'off') all.board.stopped = null;
      return { key, value };
    },
    kickOffCopy: async (id: unknown) => structuredClone(await pairOf(id)),
    keepKickOffCopy: async (id: unknown, _hash: unknown, keep: unknown) => {
      Object.assign(await pairOf(id), { kept: keep });
      return { id, kept: keep };
    },
    kickOffCopies: async (query: unknown) => {
      const all = await copies;
      if (!all) return notThere();
      const { found } = (query ?? {}) as { found?: string };
      return { ...structuredClone(all.board), copies: found ? structuredClone(all.lists[found] ?? []) : [], next: null };
    },
    output: () => saved('output').catch(notThere),
    reads: () => saved('reads').catch(notThere),
    agentsWork: () => saved('agents-work'),
    agentLatest: async (slug: unknown) => ((await saved('agent-latest')) as Record<string, HarnessAgentLatest>)[String(slug)] ?? { agent: slug, outputs: [] },
    switchAgent: async (slug: unknown, on: unknown) => {
      snapshot.overview.agents = snapshot.overview.agents.map((a) => (a.slug === slug ? { ...a, status: on ? 'active' : 'paused' } : a));
      return { slug, on };
    },
    contentDay: async (game: unknown, day: unknown) =>
      structuredClone(snapshot.contentDays?.[`${String(game)}|${String(day)}`] ?? { game: String(game), name: String(game), day: String(day), stored: false, number: null, sections: [], languages: [], storedAt: null }),
    dayRounds: async () => ({ items: [] }),
    feedback: async () =>
      structuredClone(snapshot.feedback ?? { items: [], total: 0, stats: { last7Days: 0, last30Days: 0, bugs: 0, translated: 0 }, waiting: 0, newSinceRecap: 0, recap: null, reading: false, readError: null, pastEmails: { running: false, scanned: 0, found: 0, added: 0, error: null, startedBy: null, finishedAt: null, possible: false } }),
  });
  patch(hqApi, { analytics: async () => structuredClone(snapshot.analytics), posthog: async () => ({ connected: false }),
    mainNumbers: async () => {
      if (!snapshot.mainNumbers) throw new Error('No main numbers in the snapshot');
      return structuredClone(snapshot.mainNumbers);
    },
    tableDerby: async () => {
      if (!snapshot.tableDerby) throw new Error('No Table Derby figures in the snapshot');
      return structuredClone(snapshot.tableDerby);
    },
    money: async (days: unknown) => {
      if (!snapshot.money) throw new Error('No sales in the snapshot');
      return { ...structuredClone(snapshot.money.sales), days: Number(days) };
    },
    purchases: async () => ({ total: snapshot.money?.purchases.length ?? 0, page: 1, pageSize: 50, items: structuredClone(snapshot.money?.purchases ?? []) }),
    stripeMoney: async () => {
      if (!snapshot.money) throw new Error('No Stripe figures in the snapshot');
      return structuredClone(snapshot.money.stripe);
    },
  });
  patch(contentGapsApi, { list: async () => ({ items: [] }), summary: async () => ({ items: [] }), listFixes: async () => ({ items: [] }) });
  return () => undo.forEach((f) => f());
}

// One installation per document. Links leave by a full page load (leaveByFullLoad); an exit that is not a link (the
// sign-in redirect when a real session expires) unmounts the preview, which puts the real API back a tick later. The
// tick is for development, where React mounts twice: the second mount calls the undo off.
let uninstall: (() => void) | null = null;
let pendingUninstall: ReturnType<typeof setTimeout> | null = null;
/** The clock of the saved answers: "today" and "8h ago" mean what they meant when they were saved. */
function stopClock(takenAt: string): void {
  const Real = Date;
  const late = Real.now() - Date.parse(takenAt) - 30_000;
  window.Date = new Proxy(Real, {
    construct: (of, args) => Reflect.construct(of, args.length === 0 ? [Real.now() - late] : args),
    get: (of, key) => (key === 'now' ? () => Real.now() - late : Reflect.get(of, key)),
  });
}
let clock = false;
function install(snapshot: HqSnapshot): void {
  if (!clock) stopClock(snapshot.takenAt);
  clock = true;
  if (pendingUninstall) clearTimeout(pendingUninstall);
  pendingUninstall = null;
  uninstall ??= installSnapshot(snapshot);
}
function scheduleUninstall(): void {
  pendingUninstall = setTimeout(() => {
    uninstall?.();
    uninstall = null;
    pendingUninstall = null;
  }, 0);
}

/** HQ pages the preview can show, by the path they have in the real dashboard. */
const PREVIEW_PATH = /^\/hq(?:\/(content-gaps|content\/old|content|local|games|agents|feedback|engineering|revenue|studio|competitions|marketing|partners\/table-derby|partners|investors))?\/?(\?.*)?$/;

/**
 * Every link out of a preview page is a full page load: an HQ page opens as its preview (/hq/games → /dev/hq/games),
 * anything else as itself, so the real dashboard starts from a fresh document and never reads preview data.
 */
function leaveByFullLoad(event: React.MouseEvent): void {
  const link = (event.target as HTMLElement).closest('a[href]');
  const href = link?.getAttribute('href');
  if (!href || !href.startsWith('/') || link?.getAttribute('target') === '_blank' || event.metaKey || event.ctrlKey) return;
  event.preventDefault();
  const hq = PREVIEW_PATH.exec(href);
  window.location.assign(hq ? `/dev/hq${hq[1] ? `/${hq[1]}` : ''}${hq[2] ?? ''}` : href);
}

const PAGES = {
  home: HqHomePage,
  content: HqContentPage,
  local: HqLocalDeskPage,
  goals: EditorGoalsPage,
  answers: EditorAnswersPage,
  games: HqGamesPage,
  'content-gaps': HqContentGapsPage,
  agents: HqAgentsPage,
  feedback: HqFeedbackPage,
  engineering: HqEngineeringPage,
  revenue: HqRevenuePage,
  studio: GameStudioPage,
  review: AgentReviewPage,
  competitions: HqDepartmentPage,
  marketing: HqDepartmentPage,
  partners: HqDepartmentPage,
  investors: HqDepartmentPage,
} as const;
const ADMIN = { id: 'preview', email: 'preview@quizball.io', role: 'admin', nickname: 'Preview' };
/** /dev/hq/local?as=editor: what a local editor sees, who is no admin. */
const EDITOR = { id: 'preview-editor', email: 'editor@quizball.io', role: 'local_editor', nickname: 'Tato' };

function Frame() {
  // The page is in the path (/dev/hq/content), so a page's own tabs, which rewrite the query, stay on that page.
  const [, , , page = 'home', sub] = usePathname().split('/');
  const Page = page === 'partners' && sub === 'table-derby' ? HqTableDerbyPage : page === 'content' && sub === 'old' ? HqContentOldPage : (PAGES[page as keyof typeof PAGES] ?? HqHomePage);
  return (
    <>
      <EnvironmentBanner />
      <div className="flex min-h-screen" onClickCapture={leaveByFullLoad}>
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Header />
          <main className="flex-1 p-4 md:p-6 lg:p-8">
            <div className="mx-auto max-w-[1800px] space-y-6">
              <Page />
            </div>
          </main>
        </div>
      </div>
    </>
  );
}

export function HqPreview({ snapshot }: { snapshot: HqSnapshot }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }));
  // Browser only: the snapshot replaces the API objects of this tab before any page asks for data.
  const ready = useSyncExternalStore(() => () => undefined, () => true, () => false);
  // Installed before any page asks for data. The snapshot comes from the server with the document, so it cannot
  // change underneath.
  useState(() => (typeof window === 'undefined' ? null : install(snapshot)));
  useEffect(() => {
    install(snapshot);
    return scheduleUninstall;
  }, [snapshot]);
  const [editor, setEditor] = useState<EditorAccess>();
  const refreshEditor = useCallback(async () => setEditor(accessOf(await harnessApi.localDeskMe())), []);
  const asEditor = ready && new URLSearchParams(window.location.search).get('as') === 'editor';
  useEffect(() => {
    if (!asEditor) return;
    const first = setTimeout(() => void refreshEditor());
    return () => clearTimeout(first);
  }, [asEditor, refreshEditor]);
  if (!ready) return null;
  return (
    <AuthContext.Provider value={{ user: (asEditor ? { ...EDITOR, editor } : ADMIN) as never, refreshEditor: asEditor ? refreshEditor : undefined, isLoading: false, isAuthenticated: true, login: async () => undefined, logout: async () => undefined }}>
      <QueryClientProvider client={client}>
        <Suspense fallback={null}>
          <Frame />
        </Suspense>
      </QueryClientProvider>
    </AuthContext.Provider>
  );
}
