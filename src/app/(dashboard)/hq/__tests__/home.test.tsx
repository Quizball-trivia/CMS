import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { HarnessGame, HarnessGames, HarnessOverview, HqAnalytics } from '@/types';

const h = vi.hoisted(() => ({ overview: undefined as unknown, games: undefined as unknown, analytics: undefined as unknown, fixesError: null as unknown }));
vi.mock('@/providers', () => ({ useAuth: () => ({ user: { role: 'admin', email: 'a@quizball.io' } }) }));
vi.mock('@/hooks', () => ({
  useHarnessOverview: () => ({ data: h.overview, error: null }),
  useHarnessGames: () => ({ data: h.games, error: null }),
  useHqAnalytics: () => ({ data: h.analytics, error: null }),
  useHqClock: () => new Date('2026-11-27T10:00:00Z'),
  useContentFixes: () => ({ data: [], error: h.fixesError }),
  useHarnessReports: () => ({ data: undefined, error: null }),
  useHarnessDays: () => ({ data: undefined, error: null }),
  useHarnessFeedback: () => ({ data: undefined, error: null }),
  // The comedian has his own test; here he is not set up, so the page is as it was.
  useHarnessComedian: () => ({ data: undefined, error: null }),
  useAskComedian: () => ({ mutate: () => undefined, isPending: false, error: null }),
  useReactToComedian: () => ({ mutate: () => undefined, isPending: false, error: null }),
}));

const { default: HqHomePage } = await import('../page');
const { needsYou, pulse } = await import('../home');

const seat = (id: string, over: Partial<HarnessOverview['accounts'][number]> = {}): HarnessOverview['accounts'][number] => ({
  id, provider: 'claude', label: id, secretRef: 'X', status: 'active', reservedForPeople: false, softPct: 90, state: 'ok', blockedUntil: null, windows: {}, lastError: null, maxParallel: 2, running: 0, runsToday: 0, ...over,
});
const overview = (over: Partial<HarnessOverview> = {}): HarnessOverview => ({
  settings: { paused: false, pausedReason: null, maxConcurrentRuns: 5, dailyRunLimit: 100000, updatedAt: null },
  today: { runs: 900, costCents: 0, failed: 0, live: 342 },
  direction: '',
  show: { eventDate: '2026-11-30', episode: 302, showAt: '2026-11-30T18:00:00.000Z', loaded: true, loadedIsThisPack: true, pack: null },
  runway: [{ key: 'pistas', label: 'Pistas', storedThrough: '2026-12-09', calendarEnds: null, endsOn: '2026-12-09', daysLeft: 12, limitedBy: 'content' }, { key: 'draft', label: 'Football Draft', storedThrough: '2027-12-01', calendarEnds: null, endsOn: '2027-12-01', daysLeft: 369, limitedBy: 'content' }],
  allCategories: [], contentEvents: [], proposals: [], asks: [], needsYou: [], recentLive: [], requests: [],
  classic: { viewCap: 100, shortCategories: 19, totalShortage: 640, categories: [] },
  stages: [], jobs: [],
  accounts: [seat('Ultra', { running: 2 }), seat('Premium 1', { state: 'limit', blockedUntil: '2026-11-27T20:00:00Z' }), seat('Codex', { provider: 'codex', running: 1 })],
  queue: { running: 3, ready: 40, waiting: 0, nextAt: null, dailyLimitReached: false },
  agents: [], runs: [], events: [], policies: [],
  ...over,
} as HarnessOverview);
const game = (name: string, started: [number, number], finished: [number, number]): HarnessGame => ({
  key: name, name, group: 'daily', what: '', state: 'on', route: null, preview: null,
  stats: { started: { now: started[0], before: started[1] }, finished: { now: finished[0], before: finished[1] }, played: null },
});
const games = (list: HarnessGame[]): HarnessGames => ({ generatedAt: '2026-11-27T10:00:00Z', games: list });
// Real calendar days, oldest first, ending 27 Nov (today in the tests).
const series = (n: number) => Array.from({ length: n }, (_, i) => ({ date: new Date(Date.UTC(2026, 10, 27 - (n - 1 - i))).toISOString().slice(0, 10), newUsers: i < n - 8 ? 10 : 20, activePlayers: 0, matches: i < n - 8 ? 100 : 150 }));
const analytics = { series: series(30), actives: { dau: 1200, wau: 6400, mau: 21000 } } as unknown as HqAnalytics;

afterEach(() => {
  cleanup();
  h.fixesError = null;
});

it('lists what needs a person in order of urgency, and says so when nothing does', () => {
  const o = overview({
    accounts: [seat('Codex', { provider: 'codex', state: 'auth' })],
    show: { eventDate: '2026-11-30', episode: 302, showAt: '', loaded: false, loadedIsThisPack: false, pack: { id: 'p', status: 'ready', approvedBy: null, updatedAt: '', counts: { total: 21, ok: 21, flagged: 0, notChecked: 0, checking: 0 }, rounds: [] } },
    stages: [{ mode: 'classic', stage: 'escalated', count: 2 }],
  });
  expect(needsYou(o, undefined, Date.parse('2026-11-27T10:00:00Z')).map((i) => i.key)).toEqual(['logins', 'show', 'stuck', 'runway']);
  expect(needsYou(overview({ runway: [] }), games([game('Fine', [1000, 1000], [800, 800])]))).toEqual([]);
  h.overview = overview({ runway: [] });
  h.games = games([game('Fine', [1000, 1000], [800, 800])]);
  h.analytics = undefined;
  render(<HqHomePage />);
  expect(screen.getByText('Nothing needs you right now.')).toBeTruthy();
  expect(screen.getByText('Loading the product numbers…')).toBeTruthy();
});

it('compares two whole weeks for the pulse and gives nothing when there are too few days', () => {
  expect(pulse({ series: series(30) })).toMatchObject({ newPlayers: { now: 140, before: 70 }, games: { now: 1050, before: 700 }, from: '2026-11-20', to: '2026-11-26' });
  expect(pulse({ series: series(10) })).toBeNull();
  expect(pulse(undefined)).toBeNull();
});

it('counts Ask HQ answers and held content fixes as things that need a person, and never gives the all-clear on stale data', () => {
  const o = overview({ runway: [], asks: [{ id: 'a', message: 'm', askedBy: null, status: 'answered', reply: '', actions: [], createdAt: '' }] as never });
  expect(needsYou(o, undefined, Date.parse('2026-11-27T10:00:00Z'), 3).map((i) => [i.key, i.text])).toEqual([
    ['asks', '1 answer from Ask HQ is waiting for you to apply or dismiss.'],
    ['fixes', '3 content fixes are held for a decision.'],
  ]);
  // Everything loaded and empty, but the last refresh of one source failed: no all-clear.
  h.overview = overview({ runway: [] });
  h.games = games([game('Fine', [1000, 1000], [800, 800])]);
  h.analytics = analytics;
  h.fixesError = new Error('refresh failed');
  render(<HqHomePage />);
  expect(screen.queryByText('Nothing needs you right now.')).toBeNull();
  expect(screen.getByRole('status').textContent).toBe('Could not check the held content fixes, so this list may be missing something.');
});

it('tells a person when built days wait for them, and what players report as broken', () => {
  const dayGame = (over: Record<string, unknown> = {}) => ({ game: 'pistas', label: 'Football Clues', unit: 'footballer', ahead: 21, daysLeft: 11, storedThrough: '2026-12-09', storing: false, rounds: { planned: 0, written: 0, checked: 0, localized: 0, ready: 60 }, readyByDifficulty: { easy: 17, medium: 25, hard: 18 }, perDay: { easy: 3, medium: 4, hard: 3 }, builtLately: [], droppedLately: { count: 0, examples: [] }, planning: false, agent: 'active', ...over });
  const recap = (urgent: string[]) => ({ recap: { recap: { summary: 's', themes: [], praise: [], urgent } } });
  const items = needsYou(undefined, undefined, 0, undefined, { days: { games: [dayGame(), dayGame({ game: 'ultimo', label: 'Último', storing: true }), dayGame({ game: 'x', label: 'Empty', readyByDifficulty: { easy: 2, medium: 9, hard: 9 } })] } as never, feedback: recap(['Tenable does not accept Georgian typing (77).', 'Lag in penalties (21).']) as never });
  expect(items.map((i) => [i.key, i.area, i.href])).toEqual([['days-pistas', 'Content', '/hq/content?tab=runway'], ['feedback', 'Feedback', '/hq/feedback']]);
  // 17 easy at 3 a day is 5 days, whatever the other difficulties could make.
  expect(items[0]!.text).toBe('Football Clues: the Day Builder has rounds ready for 5 new days, and 11 days are left in the game. Nothing is stored until you have read some of them and turned storing on.');
  expect(items[1]!.text).toBe('Players report 2 things that may be broken: Tenable does not accept Georgian typing (77). (and 1 more)');
  expect(needsYou(undefined, undefined, 0, undefined, { feedback: recap([]) as never })).toEqual([]);
  expect(needsYou(undefined, undefined, 0)).toEqual([]);
});
