import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { KickOffCare, KickOffItem, KickOffOverview, RankedRunway, WriteRequest } from '@/lib/kick-off-api';

const h = vi.hoisted(() => ({ overview: vi.fn(), category: vi.fn(), setEnabled: vi.fn(), care: vi.fn(), setCare: vi.fn(), runway: vi.fn(), write: vi.fn(), cancelWrite: vi.fn(), setDailyWriter: vi.fn() }));
vi.mock('@/lib/kick-off-api', async (original) => ({ ...(await original<typeof import('@/lib/kick-off-api')>()), kickOffApi: h }));
const harness = vi.hoisted(() => ({ overview: vi.fn(), setPolicy: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: harness }));
vi.mock('@/services', () => ({ apiClient: {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { default: KickOffPage } = await import('../content/kick-off/page');

// Invented categories, questions and answers.
const by = (n: number) => ({ easy: n, medium: n, hard: n });
const overview = (over: Partial<KickOffOverview> = {}): KickOffOverview => ({
  rules: { draftPool: 14, draftShown: 14, draftMin: 12, questionsNeeded: 30, statsNeeded: 12, languages: 12 },
  categories: [
    { id: 'thin', name: { en: 'Moon League' }, questions: by(9), stats: by(1), kinds: [{ kind: 'shirt_number', count: 3 }], offered: false, blocked: ['3 more questions needed', '9 more number questions needed'], problems: 1, off: 2, checked: { total: 30, approved: 20, byTwo: 20, byPerson: 0, doubted: 4, waiting: 6, last: '2026-12-20T10:00:00Z' } },
    { id: 'full', name: { en: 'Star Cup' }, questions: by(20), stats: by(4), kinds: [{ kind: 'goal_minute', count: 12 }], offered: true, blocked: [], problems: 0, off: 0, checked: { total: 72, approved: 72, byTwo: 72, byPerson: 0, doubted: 0, waiting: 0, last: '2026-12-20T10:00:00Z' } },
  ],
  checked: { total: 102, approved: 92, byTwo: 90, byPerson: 2, doubted: 4, waiting: 6, last: '2026-12-20T10:00:00Z' }, uncategorised: 0, statSources: { bank: 3, matchData: 9 }, problems: [{ id: 'q1', categoryId: 'thin', type: 'question', prompt: 'Who wore the silver boots?', problems: ['Asked twice'] }], ...over,
});
const stat = (id: string, value: number, over: Partial<KickOffItem> = {}): KickOffItem => ({
  id, type: 'stat', difficulty: 'easy', enabled: true, prompt: { en: `Invented number ${id}`, ka: `KA ${id}` }, options: [], correctIndex: null, value, unit: { en: 'goals' }, kind: 'goal_minute', source: 'Invented data', incomplete: false, problems: [], updatedAt: '2026-12-19T10:00:00Z', revision: `r-${id}`, hash: `h-${id}`, checks: [], approved: true, canSwitchOn: false, ...over,
});
const care = (over: Partial<KickOffCare> = {}): KickOffCare => ({ on: false, perDay: 100, agents: [], rounds: [], days: [], changes: [], ...over });
const request = (over: Partial<WriteRequest> = {}): WriteRequest => ({
  id: 'r1', categoryId: 'thin', categoryName: 'Moon League', kind: 'stat', wanted: 10, status: 'waiting', written: 0, passed: 0, note: null, requestedBy: 'a test', requestedAt: '2026-12-20T10:00:00Z', finishedAt: null, checkOff: false, ...over,
});
const runway = (over: Partial<RankedRunway> = {}): RankedRunway => ({ games: [], requests: [], writer: { on: false, perDay: { mcq: 10, stat: 10 }, checkOn: true }, ...over });
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><KickOffPage /></QueryClientProvider>);

beforeEach(() => {
  h.overview.mockReset().mockResolvedValue(overview());
  h.care.mockReset().mockResolvedValue(care());
  h.setCare.mockReset().mockResolvedValue({ on: true });
  h.category.mockReset();
  h.setEnabled.mockReset().mockResolvedValue({ id: 's1', enabled: false });
  h.runway.mockReset().mockResolvedValue(runway());
  h.write.mockReset().mockResolvedValue(request());
  h.cancelWrite.mockReset().mockResolvedValue(request({ status: 'cancelled' }));
  h.setDailyWriter.mockReset().mockResolvedValue({ on: true });
  // A server without the agents' switch: that part of the page stays away.
  harness.overview.mockReset().mockResolvedValue({ policies: [], classic: { categories: [] } });
  harness.setPolicy.mockReset().mockResolvedValue({ key: 'classic.kick_off.on', value: true });
  sessionStorage.clear();
});
afterEach(cleanup);

it('says which categories are in the draft, why one is not, and what to check', async () => {
  show();
  const row = (await screen.findByRole('button', { name: 'Moon League' })).closest('tr')!;
  expect(within(row).getByText('No: 3 more questions needed, 9 more number questions needed')).toBeTruthy();
  expect(within(screen.getByRole('button', { name: 'Star Cup' }).closest('tr')!).getByText('Yes')).toBeTruthy();
  expect(screen.getByText('1 of 2')).toBeTruthy();
  expect(screen.getByText('Who wore the silver boots?')).toBeTruthy();
  // Each question counted once: the parts add up to the total.
  expect(screen.getByText('90 agreed by two AI models; 2 kept by a person, 4 a checker says are wrong, 6 not agreed by two yet.')).toBeTruthy();
  expect(screen.getByText('90 of 102')).toBeTruthy();
});

it('says where the number questions come from, and that matches are dealt at random while too few can be drafted', async () => {
  h.overview.mockResolvedValue(overview({ rules: { draftPool: 14, draftShown: 8, draftMin: 12, questionsNeeded: 30, statsNeeded: 12, languages: 12 } }));
  show();
  expect(await screen.findByText(/Only 8 can be drafted now \(12 are needed\), so matches deal 12 categories at random/)).toBeTruthy();
  expect(screen.getByText(/9 counted from match, squad, league and transfer data.*; 3 taken from the question bank/)).toBeTruthy();
});

it('shows every answer, lowest first, and switches one off', async () => {
  h.category.mockResolvedValue({ id: 'full', name: { en: 'Star Cup' }, items: [...Array.from({ length: 12 }, (_, i) => stat(`n${i}`, 40 + i)), stat('s1', 7)] });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Star Cup' }));
  const items = await screen.findAllByText(/^Invented number/);
  expect(items[0].textContent).toBe('Invented number s1');
  fireEvent.click(screen.getAllByRole('button', { name: 'Switch off' })[0]);
  await waitFor(() => expect(h.setEnabled).toHaveBeenCalledWith('s1', false, 'h-s1', 'r-s1'));
});

it('offers Switch on only for a question that may go back on', async () => {
  h.category.mockResolvedValue({ id: 'full', name: { en: 'Star Cup' }, items: [stat('s1', 7, { enabled: false, canSwitchOn: true }), stat('s2', 8, { enabled: false, canSwitchOn: false })] });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Star Cup' }));
  fireEvent.click(await screen.findByRole('button', { name: /Switched off/ }));
  const buttons = await screen.findAllByRole('button', { name: 'Switch on' });
  expect(buttons.map((b) => (b as HTMLButtonElement).disabled)).toEqual([false, true]);
});

it('warns before a switch takes the category out of the draft', async () => {
  h.category.mockResolvedValue({ id: 'full', name: { en: 'Star Cup' }, items: Array.from({ length: 12 }, (_, i) => stat(`n${i}`, i)) });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Star Cup' }));
  fireEvent.click((await screen.findAllByRole('button', { name: 'Switch off' }))[0]);
  expect(h.setEnabled).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Switch off anyway' }));
  await waitFor(() => expect(h.setEnabled).toHaveBeenCalledWith('n0', false, 'h-n0', 'r-n0'));
});

it('marks the right option of a multiple-choice question, in the chosen language', async () => {
  h.category.mockResolvedValue({ id: 'full', name: { en: 'Star Cup' }, items: [stat('q', 0, { type: 'question', value: null, options: [{ en: 'Comet', ka: 'KA Comet' }, { en: 'Nova', ka: 'KA Nova' }], correctIndex: 1 })] });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Star Cup' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Multiple choice 1' }));
  expect(screen.getByText('Nova (right answer)')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'ka' } });
  expect(screen.getByText('KA Nova (right answer)')).toBeTruthy();
});

it('shows who checked a question, the page they looked at, and an objection in words', async () => {
  const at = '2026-12-20T10:00:00Z';
  h.category.mockResolvedValue({ id: 'full', name: { en: 'Star Cup' }, items: [stat('s1', 7, { approved: false, checks: [
    { checker: 'fable', model: null, verdict: 'ok', how: 'web', note: null, url: 'https://example.org/proof', at }, { checker: 'neon', model: null, verdict: 'stale', how: 'known', note: 'beaten in May', url: null, at }] })] });
  show();
  expect(await screen.findByText('90 of 102')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Star Cup' }));
  expect(await screen.findByText('Fable 5.2 agrees')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'looked it up' }).getAttribute('href')).toBe('https://example.org/proof');
  expect(screen.getByText('Neon says it changes with time').parentElement!.textContent).toContain('beaten in May');
});

it('shows what the daily check did and why, and switches it on', async () => {
  h.care.mockResolvedValue(care({
    days: [{ day: '2026-12-20', added: 3, switched_off: 2 }],
    rounds: [{ number: 4, status: 'done', size: 20, result: { confirmed: 14, switchedOff: 2, secondLook: 1, added: 3, turnedDown: 0 }, error: null, at: '2026-12-20T10:00:00Z' }, { number: 3, status: 'held', size: 20, result: null, error: 'Too much turned down at once.', at: '2026-12-19T10:00:00Z' }],
    changes: [{ id: 'q9', action: 'switched_off', actor: 'daily check', reason: 'Codex: gave another answer', at: '2026-12-20T10:00:00Z', prompt: 'Who won the comet cup?', categoryId: 'full' }],
  }));
  show();
  expect(await screen.findByText('14 confirmed, 2 switched off, 3 added, 1 to look at again')).toBeTruthy();
  expect(screen.getByText('Too much turned down at once.')).toBeTruthy();
  expect(screen.getByText('Switched off: Who won the comet cup?')).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: 'Switch on' })[0]!);
  await waitFor(() => expect(h.setCare).toHaveBeenCalledWith(true));
});

it('asks the writer for more, shows the requests with what passed, and cancels one still waiting', async () => {
  h.runway.mockResolvedValue(runway({ requests: [request(), request({ id: 'r2', kind: 'mcq', status: 'done', written: 8, passed: 6, note: '6 of 8 passed both checkers' })] }));
  show();
  expect(await screen.findByText('8 written, 6 passed both checks')).toBeTruthy();
  expect(screen.queryByText('Ranked games')).toBeNull();
  fireEvent.change(screen.getByDisplayValue('Number questions'), { target: { value: 'mcq' } });
  fireEvent.click(screen.getByRole('button', { name: 'Write more' }));
  await waitFor(() => expect(h.write.mock.calls[0]?.[0]).toMatchObject({ categoryId: null, kind: 'mcq', wanted: 10, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(h.cancelWrite.mock.calls[0]?.[0]).toBe('r1'));
  fireEvent.click(screen.getAllByRole('button', { name: 'Switch on' }).at(-1)!);
  await waitFor(() => expect(h.setDailyWriter.mock.calls[0]?.[0]).toBe(true));
});

it('asks again with the same key when the answer to a request never came, and with a new one after it did', async () => {
  h.runway.mockResolvedValue(runway({ requests: [] }));
  h.write.mockRejectedValueOnce(new Error('network')).mockResolvedValue(request({ kind: 'mcq' }));
  show();
  const button = await screen.findByRole('button', { name: 'Write more' });
  fireEvent.click(button);
  await waitFor(() => expect(h.write).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false));
  fireEvent.click(button);
  await waitFor(() => expect(h.write).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false));
  fireEvent.click(button);
  await waitFor(() => expect(h.write).toHaveBeenCalledTimes(3));
  const keys = h.write.mock.calls.map((c) => (c[0] as { requestKey: string }).requestKey);
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).not.toBe(keys[1]);
});

it('shows how many number facts are left, when they were counted, and which categories are nearly out', async () => {
  const kickOff = { key: 'zone-match', label: 'Kick Off', unit: 'questions', live: 100, detail: [], source: '', how: '', thinnest: [], added7d: null, off7d: null, state: 'healthy' as const, canWrite: true };
  h.runway.mockResolvedValue(runway({ games: [{ ...kickOff, facts: { built: new Date(Date.now() - 3_600_000).toISOString(), total: 120, left: 45, thin: [{ id: 'thin', name: 'Moon League', left: 3 }], sources: [{ name: 'moon-db', version: 'v9' }] } }] }));
  show();
  expect(await screen.findByText('about 45 of 120')).toBeTruthy();
  expect(screen.getByText(/Moon League \(3\)/)).toBeTruthy();
  expect(screen.getByText(/^Counted /)).toBeTruthy();
  cleanup();
  h.runway.mockResolvedValue(runway({ games: [{ ...kickOff, facts: { built: '2026-01-01T00:00:00Z', total: 120, left: 45, thin: [], sources: [] } }] }));
  show();
  expect(await screen.findByText(/^Not counted since /)).toBeTruthy();
  cleanup();
  h.runway.mockResolvedValue(runway({ games: [{ ...kickOff, facts: null }] }));
  show();
  expect(await screen.findByText(/Number facts: not counted yet/)).toBeTruthy();
});

it('sends the same key after a reload when the answer to a request never came', async () => {
  h.runway.mockResolvedValue(runway({ requests: [] }));
  h.write.mockRejectedValueOnce(new Error('network')).mockResolvedValue(request({ kind: 'stat' }));
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Write more' }));
  await waitFor(() => expect(h.write).toHaveBeenCalledTimes(1));
  cleanup();
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Write more' }));
  await waitFor(() => expect(h.write).toHaveBeenCalledTimes(2));
  const keys = h.write.mock.calls.map((c) => (c[0] as { requestKey: string }).requestKey);
  expect(keys[1]).toBe(keys[0]);
  await waitFor(() => expect(sessionStorage.getItem('hq.kickoff.writeKeys')).toBe('{}'));
});

it('says why a switched-on daily check is not running', async () => {
  h.care.mockResolvedValue(care({ on: true, agents: [{ slug: 'a', name: 'Checker A', model: 'm', status: 'active' }, { slug: 'b', name: 'Checker B', model: 'm', status: 'active' }], notRunning: 'the daily check and the writer run on production only' }));
  show();
  expect(await screen.findByText('On, but not running: the daily check and the writer run on production only')).toBeTruthy();
});

it('says a written request waits when the daily check is off, not that it is being checked', async () => {
  h.runway.mockResolvedValue(runway({ requests: [request({ status: 'checking', written: 10, checkOff: true, note: 'Written; the daily check decides' })] }));
  show();
  expect(await screen.findByText('Waiting for the daily check')).toBeTruthy();
  expect(screen.getByText('The daily check cannot run now, so nobody checks these yet')).toBeTruthy();
  expect(screen.queryByText('Being checked')).toBeNull();
});

it('switches the question agents to Kick Off, and says what they fill first', async () => {
  const agents = (on: boolean) => ({
    policies: [{ key: 'classic.kick_off.on', value: on }, { key: 'classic.kick_off.per_day', value: 40 }, { key: 'classic.kick_off.target', value: 100 }],
    classic: { categories: [{ categoryId: 'a', name: 'Moon League', pool: 42, needed: 100, shortage: 50, inPipeline: 8, priority: 'normal' }, { categoryId: 'h', name: 'Comet Shield', pool: 2, needed: 100, shortage: 98, inPipeline: 0, priority: 'hold' }, { categoryId: 'b', name: 'Star Cup', pool: 100, needed: 100, shortage: 0, inPipeline: 0, priority: 'normal' }] },
  });
  harness.overview.mockResolvedValue(agents(false));
  show();
  const panel = (await screen.findByText(/Off: they write for the old quiz/)).closest('section')!;
  expect(within(panel).queryByText('Moon League')).toBeNull();
  harness.overview.mockResolvedValue(agents(true));
  fireEvent.click(within(panel).getByRole('button', { name: 'Switch on' }));
  await waitFor(() => expect(harness.setPolicy).toHaveBeenCalledWith('classic.kick_off.on', true));
  expect(await screen.findByText('On: up to 40 new questions a day, until every category has 100')).toBeTruthy();
  expect(within(panel).getByText('42 of 100, 8 being made')).toBeTruthy();
  expect(within(panel).queryByText('Star Cup')).toBeNull();
  expect(within(panel).queryByText('Comet Shield')).toBeNull();
  expect(within(panel).getByText(/daily check below is off/)).toBeTruthy();
});
