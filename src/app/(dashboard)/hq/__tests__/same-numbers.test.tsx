import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { HarnessGameLine, HarnessOverview } from '@/types';

const names = ['contentFlow', 'makers', 'agentsWork', 'agentLatest', 'gameLines', 'gameLine', 'gameItems', 'made', 'footballSummary', 'refused', 'questionChecker', 'desk', 'goalBoards', 'answerChecks', 'overview', 'marks'] as const;
const h = vi.hoisted(() => ({}) as Record<string, ReturnType<typeof vi.fn>>);
for (const name of names) h[name] = vi.fn();
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {}, ApiClientError: class extends Error {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { Now } = await import('../content/now');
const { AllGames } = await import('../content/all-games');
const { DaysReady } = await import('../content/days-ready');
const { GamePage } = await import('../content/one-game');
const { AgentsList } = await import('../content/agents-list');

// The pages of HQ → Content are opened one after the other on the same answers of the server, and must say the same
// numbers. Invented games and people; the keys of two games are HQ's own, because they are counted in their own way.
const NOW = Date.now();
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const line = (key: string, name: string, over: Partial<HarnessGameLine> = {}) => ({
  key, name, content: 'Invented questions', unit: ['question', 'questions'], stock: 900, daysLeft: null, storedThrough: null, sameAs: null, status: { tone: 'good', label: '', says: '' }, lastMadeAt: ago(60),
  made: [{ day: '2031-01-01', n: 40 }, { day: '2031-01-02', n: 9 }], makers: [{ key: 'line', name: 'The line', state: 'today', run: 'agents', reads: ['Web pages'], steps: [] }], ...over,
}) as unknown as HarnessGameLine;
const day = (left: number, through: string, today: number) => ({ unit: ['day', 'days'] as const, daysLeft: left, storedThrough: through, stock: 200, made: [{ day: '2031-01-01', n: 3 }, { day: '2031-01-02', n: today }] }) as unknown as Partial<HarnessGameLine>;
const games = [line('moon', 'Moon Quiz'), line('krill', 'Krill Days', day(23, '2031-01-25', 3)), line('sky-shot', 'Pebble Shot', day(13, '2031-01-15', 0)), line('football-grid', 'Grid', { stock: 5000, playable: 320, unit: ['board', 'boards'] } as never), line('ultimo', 'Hidden', day(1, '2031-01-03', 0))];
const agent = (slug: string, name: string, status = 'active') => ({ slug, name, description: '', model: 'gpt-9-sol', status, lastRunAt: ago(5) });
const maker = (id: string, over: object) => ({ id, name: `Program ${id}`, host: 'facts', on: 'facts', when: 'Every night', what: '', writes: '', ai: null, control: 'switch', isOn: true, connected: true, state: 'ok', says: '', runs: [], finishedAt: ago(60), ...over });
const job = (id: string, over: object = {}) => ({ id, title: `Job ${id}`, ok: false, detail: 'It brought nothing', ...over });
const data = { agents: [agent('fact-checker', 'Fact Checker'), agent('localizer', 'Localizer', 'paused')], settings: { paused: false }, runway: [], accounts: [], asks: [], ideas: [], stages: [], needsYou: [], policies: [], show: null, today: {} } as unknown as HarnessOverview;

beforeEach(() => {
  h.overview!.mockResolvedValue(data);
  h.contentFlow!.mockResolvedValue({ games: games.map((g) => ({ key: g.key, name: g.name, daysLeft: g.daysLeft, routes: [] })), makers: [], bank: {}, checks: {} });
  h.makers!.mockResolvedValue({ makers: [maker('pebbles', { state: 'failed', says: 'Stopped: exit-code, code 1', finishedAt: ago(400) }), maker('moss', { isOn: false, state: 'off' }), maker('sand', {}), maker('gate', { state: 'silent', connected: false, waits: true })] });
  h.agentsWork!.mockResolvedValue({ at: ago(0), ageMs: 0, hours: 24, made: {}, failed: 0, agents: [{ agent: 'fact-checker', model: 'gpt-9-sol', standIn: false, now: [{ id: 'j', doing: 'Checking a puzzle', game: 'moon', since: ago(1) }], queued: 0, made: [], failed: 0, lastAt: ago(1), failing: null }] });
  h.agentLatest!.mockImplementation(async (slug: string) => ({ agent: slug, outputs: [] }));
  h.gameLines!.mockResolvedValue({ at: ago(0), ageMs: 0, games });
  h.gameLine!.mockImplementation(async (key: string) => ({ ...games.find((g) => g.key === key)!, at: ago(0), shelves: [], problems: [], recipe: null, first: null }));
  const counts = { all: 50, live: 30, moving: 12, out: 7, person: 1 };
  h.made!.mockResolvedValue({ day: '2031-01-02', page: 0, total: 50, next: null, items: [], line: {}, out: [], days: [], counts, games: [{ key: 'moon', name: 'Moon Quiz', n: 50, live: 30, moving: 13, out: 7 }] });
  h.footballSummary!.mockResolvedValue({ totals: { people: 1000 }, check: { at: ago(300), passed: true, tests: [], watch: [job('pebbles', { detail: 'A person looked and mended it' }), job('source-old'), job('moss'), job('lost'), job('good', { ok: true })] } });
  h.refused!.mockResolvedValue({ days: [], answers: [] });
  h.questionChecker!.mockResolvedValue({ on: true, nights: [{ asked: 80 }], counts: { person: 2 } });
  h.desk!.mockResolvedValue({ markets: [], asked: [], games: Object.fromEntries(games.map((g) => [g.key, { name: g.name, keeps: g.daysLeft === null ? null : g.key === 'sky-shot' ? 14 : 30, offer: { kind: null } }])) });
  h.goalBoards!.mockResolvedValue({ cards: [] });
  h.answerChecks!.mockResolvedValue({ games: [] });
  h.marks!.mockResolvedValue({ marks: [] });
});
afterEach(cleanup);

const show = async (page: React.ReactElement, until: () => unknown) => {
  cleanup();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{page}</QueryClientProvider>);
  await waitFor(() => { expect(until()).toBeTruthy(); });
  return document.body.textContent!.replace(/\s+/g, ' ');
};
const today = () => show(<Now data={data} picture="steps" onPicture={vi.fn()} agent={null} onAgent={vi.fn()} onPage={vi.fn()} />, () => screen.queryByText(/things need you today|thing needs you today|thing is broken|things are broken/));
const how = () => show(<Now data={data} diagram picture="steps" onPicture={vi.fn()} agent={null} onAgent={vi.fn()} onPage={vi.fn()} />, () => screen.queryByRole('button', { name: /^Made by/ }));
const list = () => show(<AllGames now={NOW} onOpen={vi.fn()} />, () => screen.queryAllByText(/it is filled only up to 13 days/)[0] ?? null);
const days = () => show(<DaysReady rows={[]} onOpen={vi.fn()} />, () => screen.queryAllByText(/it is filled only up to 13 days/)[0] ?? null);
const one = (game: string) => show(<GamePage data={data} game={game} agent={null} onAgent={vi.fn()} onBack={vi.fn()} onQuestions={vi.fn()} />, () => screen.queryByRole('button', { name: /^In the game/ }));
const agents = (who: 'all' | 'needs' = 'all') => show(<AgentsList data={data} who={who} onWho={vi.fn()} game={null} onGame={vi.fn()} open={null} onOpen={vi.fn()} />, () => screen.queryByText('Job lost'));
const step = (name: RegExp) => screen.getByRole('button', { name }).textContent!;

it('says the same days left, with the same last day, on every page', async () => {
  const [b, c] = [await list(), await days()];
  for (const page of [b, c]) expect(page).toMatch(/Pebble Shot.*?13 days, to 15 Jan.*Krill Days.*?23 days, to 25 Jan/);
  expect(b).toMatch(/All \d+ games have questions for players\. 2 of 2 daily games are short of days\./);
  expect(c).toContain('Every daily game has 13 days or more ready. 2 of 2 are short.');
  for (const page of [b, c]) expect(page).toMatch(/Pebble Shot.*?For now it is filled only up to 13 days; more is being prepared.*?Krill Days/);
  await one('sky-shot');
  expect(step(/^In the game/)).toMatch(/13days ready, to 15 Jan.*Short: 13 of 30 days\. For now it is filled only up to 13 days/);
  await one('krill');
  expect(step(/^In the game/)).toMatch(/23days ready, to 25 Jan.*Short: 23 of 30 days, more are added by themselves/);
});
it('says the same started, checked, on the way and removed in the diagram and on the page of the game', async () => {
  await today();
  expect(screen.queryByRole('button', { name: /^Made by/ })).toBeNull();
  await how();
  expect([step(/^Made by/), step(/^Checked by/)]).toEqual([expect.stringMatching(/50started today/), expect.stringMatching(/37checked today30 passed, 7 removed\. 13 still on the way/)]);
  // One game has one number for its day, the one in its title: what came in.
  await one('moon');
  expect([step(/^Made by/), step(/^Checked by/)]).toEqual([expect.stringMatching(/9new questions today/), expect.stringMatching(/7 removed today\. 13 still on the way/)]);
  expect(step(/^Made by/) + step(/^Checked by/)).not.toMatch(/50|37|30/);
});
it('says the same number of what is in a game, without what is only stored', async () => {
  const row = (page: string, name: string) => within(screen.getByRole('button', { name }).closest('li')!).queryByText(/320|900/)?.textContent ?? page;
  expect(row(await list(), 'Tic Tac Toe')).toBe('320 boards');
  expect(await list()).not.toContain('4,680');
  await one('football-grid');
  expect(step(/^In the game/)).toMatch(/320boards players can get(?!4,680)/);
  await one('moon');
  expect(step(/^In the game/)).toMatch(/900questions players can get/);
  await today();
  fireEvent.click(screen.getByRole('button', { name: /^Show all games/ }));
  expect(row('', 'Moon Quiz')).toMatch(/^900 questions/);
});
it('counts the same broken things on Today, in the picture and on Agents, and nobody twice', async () => {
  await today();
  expect(screen.getByRole('status').textContent).toBe('3 things need you today.');
  expect(screen.getByRole('heading', { name: /^What you have to do/ }).textContent).toBe('What you have to do: 3 1 broken, 2 decisions');
  await how();
  expect(step(/^Comes from/)).toContain('1 broken');
  await agents();
  const count = (title: RegExp) => Number(screen.getByRole('heading', { name: title }).textContent!.match(/(\d+)$/)![1]);
  const [, all, programs] = document.body.textContent!.match(/(?:of|our) (\d+)(?: agents and (\d+) programs?)? (?:is|are) broken/)!;
  expect([count(/^Needs you/), count(/^At work now/)]).toEqual([2, 1]);
  expect(count(/^Needs you/) + count(/^At work now/) + count(/^Resting/) + Number(document.body.textContent!.match(/Switched off: (\d+)/)?.[1] ?? 0)).toBe(Number(all) + Number(programs ?? 0));
  await agents('needs');
  expect(screen.getAllByText('Job lost')).toHaveLength(1);
});

it('shows unknown-stock games in the open Today list with a plain notice instead of counting them as having enough', async () => {
  h.gameLines!.mockResolvedValue({ at: ago(0), ageMs: 0, games: [line('moon', 'Moon Quiz'), line('football-grid', 'Grid', { stock: 5000, playable: undefined, unit: ['board', 'boards'] } as never)] });
  await today();
  expect(screen.getByText('We do not know how much is left')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Show all games.*1 other game has enough/ })).toBeTruthy();
});
