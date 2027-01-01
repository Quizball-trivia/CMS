import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { HarnessGame, HarnessGames, HarnessOverview, HqAnalytics, HqMainNumbers } from '@/types';

const h = vi.hoisted(() => ({ overview: undefined as unknown, games: undefined as unknown, gamesError: null as unknown, analytics: undefined as unknown, fixes: [] as unknown[], fixesError: null as unknown, main: undefined as unknown, mainError: null as unknown, online: undefined as unknown, onlineError: null as unknown, onlineAge: 0 }));
vi.mock('@/providers', () => ({ useAuth: () => ({ user: { role: 'admin', email: 'a@quizball.io' } }) }));
vi.mock('@/hooks', () => ({
  useHarnessOverview: () => ({ data: h.overview, error: null }),
  useHarnessGames: () => ({ data: h.games, error: h.gamesError }),
  useHqAnalytics: () => ({ data: h.analytics, error: null }),
  useHqMainNumbers: () => ({ data: h.main, error: h.mainError }),
  useHqOnlineNow: () => ({ data: h.online, error: h.onlineError, dataUpdatedAt: Date.parse('2026-11-27T10:00:00Z') - h.onlineAge }),
  useHqClock: () => new Date('2026-11-27T10:00:00Z'),
  useSetSeatEmail: () => ({ mutate: vi.fn(), isPending: false }),
  useRefreshAccounts: () => ({ mutate: vi.fn(), isPending: false }),
  useContentFixes: () => ({ data: h.fixes, error: h.fixesError }),
  useHarnessReports: () => ({ data: undefined, error: null }),
  useHarnessDays: () => ({ data: undefined, error: null }),
  useHarnessFeedback: () => ({ data: undefined, error: null }),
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
  h.gamesError = null;
  h.fixes = [];
  h.fixesError = null;
  h.main = undefined;
  h.mainError = null;
  h.online = undefined;
  h.onlineError = null;
  h.onlineAge = 0;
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
  expect(screen.getByText('Loading the week\'s numbers…')).toBeTruthy();
});

it('compares two whole weeks for the pulse and gives nothing when there are too few days', () => {
  expect(pulse({ series: series(30) })).toMatchObject({ newPlayers: { now: 140, before: 70 }, games: { now: 1050, before: 700 }, from: '2026-11-20', to: '2026-11-26' });
  expect(pulse({ series: series(10) })).toBeNull();
  expect(pulse(undefined)).toBeNull();
});

it('counts held content fixes in Needs you linking to Refused answers, and never gives the all-clear when they fail', () => {
  const o = overview({ runway: [], asks: [{ id: 'a', message: 'm', askedBy: null, status: 'answered', reply: '', actions: [], createdAt: '' }] as never });
  expect(needsYou(o, undefined, Date.parse('2026-11-27T10:00:00Z'), 54).map((i) => [i.key, i.text, i.href])).toEqual([
    ['asks', '1 answer from Ask HQ is waiting for you to apply or dismiss.', '/hq/content?tab=orders'],
    ['fixes', '54 older fixes wait for a person.', '/hq/content?tab=refused#older-fixes'],
  ]);
  // Everything loaded and empty, but the last refresh of held content fixes failed: no all-clear.
  h.overview = overview({ runway: [] });
  h.games = games([game('Fine', [1000, 1000], [800, 800])]);
  h.analytics = analytics;
  h.fixesError = new Error('refresh failed');
  render(<HqHomePage />);
  expect(screen.queryByText('Nothing needs you right now.')).toBeNull();
  expect(screen.getByRole('status').textContent).toBe('Could not check the held content fixes, so this list may be missing something.');
});

it('tells a person when built days wait for them, and what players report as broken', () => {
  const dayGame = (over: Record<string, unknown> = {}) => ({ game: 'pistas', label: 'Who Am I?', unit: 'footballer', ahead: 21, daysLeft: 11, storedThrough: '2026-12-09', storing: false, rounds: { planned: 0, written: 0, checked: 0, localized: 0, ready: 60 }, readyByDifficulty: { easy: 17, medium: 25, hard: 18 }, perDay: { easy: 3, medium: 4, hard: 3 }, builtLately: [], droppedLately: { count: 0, examples: [] }, planning: false, agent: 'active', ...over });
  const recap = (urgent: string[]) => ({ recap: { recap: { summary: 's', themes: [], praise: [], urgent } } });
  const items = needsYou(undefined, undefined, 0, undefined, { days: { games: [dayGame(), dayGame({ game: 'ultimo', label: 'Último', storing: true }), dayGame({ game: 'x', label: 'Empty', readyByDifficulty: { easy: 2, medium: 9, hard: 9 } })] } as never, feedback: recap(['Tenable does not accept Georgian typing (77).', 'Lag in penalties (21).']) as never });
  expect(items.map((i) => [i.key, i.area, i.href])).toEqual([['days-pistas', 'Content', '/hq/content?tab=days'], ['feedback', 'Feedback', '/hq/feedback']]);
  // 17 easy at 3 a day is 5 days, whatever the other difficulties could make.
  expect(items[0]!.text).toBe('Who Am I?: the Day Builder has rounds ready for 5 new days, and 11 days are left in the game. Nothing is stored until you have read some of them and turned storing on.');
  expect(items[1]!.text).toBe('Players report 2 things that may be broken: Tenable does not accept Georgian typing (77). (and 1 more)');
  expect(needsYou(undefined, undefined, 0, undefined, { feedback: recap([]) as never })).toEqual([]);
  expect(needsYou(undefined, undefined, 0)).toEqual([]);
});

const main = (over: Partial<HqMainNumbers> = {}): HqMainNumbers => ({
  generatedAt: '2026-11-27T10:00:00Z',
  visitors: { total: 50000, since: '2026-02-03', source: 'posthog' },
  played: { total: 16000, since: '2026-05-01' },
  registered: 4321,
  active: { last30Days: 9000, last7Days: 2500, last24Hours: 640 },
  countries: [{ country: 'GE', registered: 1500, played: 1400, active30: 600, active7: 90 }, { country: 'AR', registered: 700, played: 500, active30: 200, active7: 120 }],
  visitorCountries: [{ country: 'TR', visitors: 800 }, { country: 'BR', visitors: 700 }],
  ...over,
});

it('shows the main numbers: visitors, players, registered, and who played lately', () => {
  h.overview = overview();
  h.main = main();
  render(<HqHomePage />);
  const sec = screen.getByRole('heading', { name: /^Main numbers/ }).closest('section')!;
  // Before everything about the agents.
  expect(sec.compareDocumentPosition(screen.getByRole('heading', { name: /^Needs you/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(sec).getByRole('link', { name: /View all/ }).getAttribute('href')).toBe('/analytics');
  expect(sec.textContent).toMatch(/Unique visitors50,000since 3 Feb 2026/);
  expect(sec.textContent).toMatch(/Played at least one game16,00032% of visitors · since 1 May 2026/);
  expect(sec.textContent).toMatch(/Registered4,321/);
  expect(sec.textContent).toMatch(/Played in 30 days9,000/);
  expect(sec.textContent).toMatch(/Played in 7 days2,500/);
  expect(sec.textContent).toMatch(/Played today640/);
  // The countries are not on the home page.
  expect(within(sec).queryByRole('table')).toBeNull();
});

it('says so when the visitors count is not the whole history, could not be counted, or nothing loaded', () => {
  h.overview = overview();
  // Our own tracking holds less history than the plays, so no share of visitors is worked out from it, even when
  // it holds more visitors than there are players.
  h.main = main({ visitors: { total: 20000, since: '2026-11-29', source: 'own' } });
  const { unmount } = render(<HqHomePage />);
  let sec = screen.getByRole('heading', { name: /^Main numbers/ }).closest('section')!;
  expect(sec.textContent).toMatch(/Unique visitors20,000since 29 Nov 2026 only, from our own tracking/);
  expect(sec.textContent).toMatch(/Played at least one game16,000since 1 May 2026/);
  unmount();

  h.main = main({ visitors: null });
  const second = render(<HqHomePage />);
  sec = screen.getByRole('heading', { name: /^Main numbers/ }).closest('section')!;
  expect(sec.textContent).toMatch(/Unique visitors—could not be counted right now/);
  second.unmount();

  h.main = undefined;
  h.mainError = new Error('down');
  render(<HqHomePage />);
  expect(screen.getByText('Could not load the main numbers.')).toBeTruthy();
  h.mainError = null;
});

it('opens with who is online now and what they are doing', () => {
  h.overview = overview();
  h.online = { at: '2026-11-27T10:00:30Z', online: 1142, activity: { at: '2026-11-27T10:00:00Z', playing: 61, searching: 9, waiting: 0, games: [{ name: 'Auction', players: 41 }, { name: 'Kick Off', players: 20 }] } };
  const { rerender } = render(<HqHomePage />);
  const card = screen.getByRole('region', { name: 'Online now' });
  expect(card.compareDocumentPosition(screen.getByRole('heading', { name: /^Main numbers/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(card).getByText('1,142')).toBeTruthy();
  expect(within(card).getByText('61 in a match · 9 searching for one')).toBeTruthy();
  expect(within(card).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['Auction 41', 'Kick Off 20']);

  // A split the server could not renew says how old it is.
  h.online = { ...(h.online as object), at: '2026-11-27T10:01:10Z' };
  rerender(<HqHomePage />);
  expect(within(card).getByText('61 in a match · 9 searching for one (counted 70 seconds ago)')).toBeTruthy();

  // A count that stopped updating is not shown as live, and one that could not be made is never a zero.
  h.onlineError = new Error('down');
  rerender(<HqHomePage />);
  expect(within(card).getByText('Not updating right now. This is the last count.')).toBeTruthy();
  h.onlineError = null;
  // The same when nothing failed but no answer has come for a while (offline, or a request that hangs).
  h.onlineAge = 21_000;
  rerender(<HqHomePage />);
  expect(within(card).getByText('Not updating right now. This is the last count.')).toBeTruthy();
  h.onlineAge = 0;
  h.online = { ...(h.online as object), online: null };
  rerender(<HqHomePage />);
  expect(within(card).getByText('—')).toBeTruthy();
  expect(within(card).getByText('Could not be counted right now.')).toBeTruthy();
  expect(within(card).queryAllByRole('listitem')).toEqual([]);
});

it('breaks each main number down by country, and the list adds up to the number', () => {
  h.overview = overview();
  h.main = main();
  render(<HqHomePage />);
  const open = (name: string) => {
    fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Enter' });
    const rows = screen.getAllByRole('menuitem').map((r) => r.textContent);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    return rows;
  };
  expect(open('Registered by country')).toEqual(['🇬🇪Georgia1,50035%', '🇦🇷Argentina70016%', 'Partner players, and accounts with no country2,12149%']);
  // Its own order: Argentina played more this week.
  expect(open('Played in 7 days by country')).toEqual(['🇦🇷Argentina1204.8%', '🇬🇪Georgia903.6%', 'Guests, partner players, and accounts with no country2,29092%']);
  // Another stretch of time than the number above it, so no shares of it.
  expect(open('Unique visitors by country')).toEqual(['🇹🇷Türkiye800', '🇧🇷Brazil700']);
  // Not kept by country.
  expect(screen.queryByRole('button', { name: 'Played today by country' })).toBeNull();
});

it('shows no country list that is not complete', () => {
  h.overview = overview();
  // Saved in the browser by the version before: the ten biggest countries only, and the rest would read as "no country".
  const { visitorCountries: _gone, ...old } = main();
  h.main = old as typeof h.main;
  const { unmount } = render(<HqHomePage />);
  expect(screen.queryByRole('button', { name: /by country$/ })).toBeNull();
  unmount();
  // The 7 days are missing for one country: the other lists stay.
  const m = main();
  h.main = { ...m, countries: m.countries.map((c, i) => (i === 0 ? { ...c, active7: null } : c)) };
  render(<HqHomePage />);
  expect(screen.queryByRole('button', { name: 'Played in 7 days by country' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Registered by country' })).toBeTruthy();
});
