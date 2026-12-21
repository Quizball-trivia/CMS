import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GridBoard, GridInUse, GridNight, GridOverview, GridRun } from '@/lib/tic-tac-toe-api';

const h = vi.hoisted(() => ({ overview: vi.fn(), boards: vi.fn(), board: vi.fn(), test: vi.fn(), conditions: vi.fn(), refused: vi.fn(), switchBoard: vi.fn(), updates: vi.fn() }));
vi.mock('@/lib/tic-tac-toe-api', async (original) => ({ ...(await original<typeof import('@/lib/tic-tac-toe-api')>()), ticTacToeApi: h }));
vi.mock('@/services', () => ({ apiClient: {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { default: TicTacToePage } = await import('../content/tic-tac-toe/page');

// Invented clubs, countries and footballers.
const board = (over: Partial<GridBoard> = {}): GridBoard => ({
  id: 'b1', releaseId: 'r1', theme: 'european', difficulty: 'easy', state: 'live', inPool: true, judged: true, rows: ['Moon City', 'Star Cup winner', 'Vesper'], columns: ['Lumen League', 'Forward', 'Old Coach'],
  cells: [11, 12, 13, 14, 15, 16, 17, 18, 19], pointless: [], offReason: null, ...over,
});
const overview = (over: Partial<GridOverview> = {}): GridOverview => ({
  answersUpdatedAt: '2030-01-02T10:00:00Z', players: 500, conditions: 60, packs: [{ theme: 'european', boards: 11, live: 7, daily: 1, pointless: 2, unanswerable: 1, off: 0 }], liveWithPointless: 0, untranslated: { conditions: 0, players: 0 },
  typed: { accepted: 75, known: 20, unknown: 5 }, days: [{ day: '2030-01-03', boardId: 'b1', pointless: false, state: 'daily' }], ...over,
});
const night = (over: Partial<GridNight> = {}): GridNight => ({
  night: '2030-01-02', ranAt: '2030-01-02T04:30:00Z', status: 'updated', note: null, rightTyped: 1000, rightInGame: 970, rightBefore: 970, rightAfter: 994, playersAdded: 3, factsAdded: 41, waiting: 6, ...over,
});
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TicTacToePage /></QueryClientProvider>);

beforeEach(() => {
  Object.values(h).forEach((fn) => fn.mockReset());
  h.overview.mockResolvedValue(overview());
  h.boards.mockResolvedValue({ total: 1, boards: [board()] });
  h.board.mockResolvedValue({ board: board(), squares: [['Ivo Quill', 'Bo Quill'], ...Array.from({ length: 8 }, (_, i) => [`Square ${i + 1} Quill`])] });
  h.switchBoard.mockResolvedValue({});
  h.updates.mockResolvedValue({ versions: [], nights: [], late: false });
});
afterEach(cleanup);

const openBoard = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Boards' }));
  fireEvent.click(await screen.findByRole('button', { name: /Moon City/ }));
};

const run = (over: Partial<GridRun> = {}): GridRun => ({
  id: 'r1', night: '2030-01-02', ranAt: '2030-01-02T09:00:00Z', kind: 'sweep', status: 'updated', baseLabel: 'old-set', candidateLabel: 'lumen-set', compared: true,
  rightTyped: 1000, rightInGame: 960, rightBefore: 970, rightAfter: 990, lost: 0, skipped: 12, playersAdded: 300, factsAdded: 4000, waiting: 5, typedNights: 30, footballDb: '2030-01-01', note: null, ...over,
});
const inUse = (over: Partial<GridInUse> = {}): GridInUse => ({
  id: 'v1', label: 'lumen-set', activatedAt: '2030-01-02T09:30:00Z', players: 800, facts: 12000, names: 30000, boards: { certified: 11, pointless: 1, rejected: 0, unbound: 0 },
  rollout: { online: 100, solo: 100, daily: 100 }, check: run(), makeup: { total: 12000, families: { club: 9000, country: 3000 }, proofs: { release: 2000, records: 10000, twin: 0, other: 0 } }, ...over,
});

it('shows the answers in use with the check they passed and where their facts come from', async () => {
  h.updates.mockResolvedValue({ late: false, nights: [], versions: [], runs: [run(), run({ id: 'r0', kind: 'nightly', status: 'stopped', compared: true, lost: 2, ranAt: '2030-01-01T04:30:00Z' })], inUse: inUse(), liveChecks: null, nightly: true });
  show();
  expect(await screen.findByText('Answers in use')).toBeTruthy();
  expect(screen.getByText('All 970 answers accepted before passed the check.')).toBeTruthy();
  expect(screen.getByText(/1,000 right names players typed over 30 nights were judged again/)).toBeTruthy();
  expect(screen.getByText('Imported football facts')).toBeTruthy();
  expect(screen.getByText('2 lost')).toBeTruthy();
  expect(screen.getByText('Not available on this server yet.')).toBeTruthy();
});

it('never shows a passed check for answers switched on without one, and says when only part of the games use them', async () => {
  h.updates.mockResolvedValue({ late: false, nights: [], versions: [], runs: [], inUse: inUse({ check: null, makeup: null, rollout: { online: 50, solo: 100, daily: 100 } }) });
  show();
  expect(await screen.findByText(/No check recorded for these answers/)).toBeTruthy();
  expect(screen.queryByText(/passed the check/)).toBeNull();
  expect(screen.getByText(/online 50%/)).toBeTruthy();
});

it('still shows the update history when no answers are switched on, and says so', async () => {
  h.overview.mockRejectedValue(new Error('No answers are active for Tic Tac Toe'));
  h.updates.mockResolvedValue({ late: false, nights: [], versions: [], runs: [run({ status: 'failed', compared: false, lost: null, skipped: null, rightAfter: null, note: 'boom at /home/x' })], inUse: null, liveChecks: null });
  show();
  expect(await screen.findByText(/No set of answers is switched on/)).toBeTruthy();
  expect(screen.queryByText(/boom/)).toBeNull();
});

it('names the last morning check by the nightly run, not by a later big update', async () => {
  h.updates.mockResolvedValue({ late: true, nights: [night({ night: '2030-01-05' })], versions: [], runs: [], lastNightlyAt: '2030-01-02T04:30:00Z', nightly: true });
  show();
  expect(await screen.findByText(/The last one ran 2 Jan 2030/)).toBeTruthy();
});

it('says what a night read, and never shows a zero count as a source', async () => {
  h.updates.mockResolvedValue({ late: false, versions: [], nights: [night({ sources: { footballDb: '2030-01-01', typedNights: 14 } }), night({ night: '2030-01-01', sources: { typedNights: 0 } })] });
  show();
  expect((await screen.findAllByText('Football records of 1 Jan 2030, 14 nights of typed names')).length).toBeGreaterThan(0);
  expect(screen.queryByText(/^0$/)).toBeNull();
});

it('says when no new game uses the answers in use', async () => {
  h.updates.mockResolvedValue({ late: false, nights: [], versions: [], runs: [], inUse: inUse({ rollout: { online: 0, solo: 0, daily: 0 } }) });
  show();
  expect(await screen.findByText(/Rollout is 0% everywhere/)).toBeTruthy();
});

it('counts boards in play and blocked, and the share of right answers', async () => {
  show();
  expect(await screen.findByText('3 blocked')).toBeTruthy();
  expect(screen.getByText('75%')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('opens on what the morning check added and how many right names are accepted now', async () => {
  h.updates.mockResolvedValue({
    late: false, nights: [night(), night({ night: '2030-01-01', status: 'stopped', note: 'Right names that would no longer be accepted: 2.', rightAfter: 970, playersAdded: 0, factsAdded: 0 })],
    versions: [{ label: 'nightly-x', at: '2030-01-02T04:30:00Z', active: true, nightly: true, players: 503, facts: 9041, names: 800, boards: 11, blocked: 2, added: { players: 3, facts: 41, names: 12 } }],
  });
  show();
  const row = (await screen.findAllByText('99.4%')).map((cell) => cell.closest('tr')).find(Boolean)!;
  expect(row.textContent).toContain('97.0%');
  expect(row.textContent).toContain('3 footballers41 facts');
  expect(screen.getAllByText('Right names that would no longer be accepted: 2.').length).toBeGreaterThan(0);
  expect(screen.getByText('+3 footballers, +41 facts, +12 spellings')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('a night that did not finish shows no numbers, and a night that added only facts does not say 0 footballers', async () => {
  h.updates.mockResolvedValue({ late: false, versions: [], nights: [
    night({ night: '2030-01-03', status: 'failed', note: 'boom', rightTyped: 0, rightInGame: 0, rightBefore: 0, rightAfter: 0, playersAdded: 0, factsAdded: 0, waiting: 0 }),
    night({ playersAdded: 0, factsAdded: 7 }),
  ] });
  show();
  const failed = (await screen.findAllByText('Did not finish')).map((cell) => cell.closest('tr')).find(Boolean)!;
  expect(failed.textContent).not.toMatch(/\d+(\.\d)?%|Nothing/);
  const facts = screen.getAllByText('7 facts').map((cell) => cell.closest('tr')).find(Boolean)!;
  expect(facts.textContent).not.toContain('0 footballers');
  expect(facts.textContent).toContain('was 97.0%');
});

it('says the typed answers were too slow to count instead of showing zeros', async () => {
  h.overview.mockResolvedValue(overview({ typed: null }));
  show();
  expect((await screen.findAllByText('Too slow to count now')).length).toBe(2);
});

it('says when the morning check did not run', async () => {
  h.updates.mockResolvedValue({ late: true, nights: [night()], versions: [] });
  show();
  expect((await screen.findByRole('alert')).textContent).toContain('The morning check did not run. The last one was 2 Jan 2030.');
});

it('says the morning check is late even before any night was saved', async () => {
  h.updates.mockResolvedValue({ late: true, nights: [], versions: [] });
  show();
  expect((await screen.findByRole('alert')).textContent).toBe('The morning check did not run.');
  expect(screen.getByText('The morning check has not run yet.')).toBeTruthy();
});

it('warns when boards in play have a pointless square', async () => {
  h.overview.mockResolvedValue(overview({ liveWithPointless: 4 }));
  show();
  expect((await screen.findByRole('alert')).textContent).toContain('4 boards in play have a pointless square');
  fireEvent.click(screen.getByRole('button', { name: 'Show them' }));
  await waitFor(() => expect(h.boards).toHaveBeenLastCalledWith(expect.objectContaining({ state: 'pointless' })));
});

it('shows the footballers of a square and says why a name is refused there', async () => {
  h.test.mockResolvedValue({ accepted: false, ambiguous: false, player: 'Jo Quill', sharedBy: 1, lacks: ['Lumen League'] });
  show();
  await openBoard();
  expect(await screen.findByText('Ivo Quill, Bo Quill')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /^Star Cup winner and Forward/ }));
  expect(screen.getByText('Square 4 Quill')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Try a name in this square'), { target: { value: 'Jo Quill' } });
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect((await screen.findByText(/^Refused\./)).textContent).toBe('Refused. Jo Quill is not on the list for Lumen League.');
  expect(h.test).toHaveBeenCalledWith('b1', 4, 'Jo Quill');
});

it('switches a board off only with a reason', async () => {
  show();
  await openBoard();
  const off = await screen.findByRole('button', { name: 'Switch board off' });
  expect((off as HTMLButtonElement).disabled).toBe(true);
  const reason = screen.getByLabelText('Stop giving this board to players');
  fireEvent.submit(reason.closest('form')!);
  expect(h.switchBoard).not.toHaveBeenCalled();
  fireEvent.change(reason, { target: { value: 'Wrong label' } });
  fireEvent.click(off);
  await waitFor(() => expect(h.switchBoard).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1', releaseId: 'r1' }), false, 'Wrong label'));
});

it('warns about a missing language and lists what lacks it', async () => {
  h.overview.mockResolvedValue(overview({ untranslated: { conditions: 1, players: 1 } }));
  h.conditions.mockResolvedValue({
    conditions: [{ key: 'a', label: 'Moon City', family: 'club', players: 9, boards: 2, missing: ['ka', 'el'] }, { key: 'b', label: 'Vesper', family: 'country', players: 9, boards: 2, missing: [] }],
    unnamed: [{ player: 'Ivo Quill', missing: ['ru'] }],
  });
  show();
  expect((await screen.findByRole('alert')).textContent).toContain('1 row or column and 1 footballer.');
  fireEvent.click(screen.getByRole('button', { name: 'Show them' }));
  expect(await screen.findByText('Missing in Georgian, Greek')).toBeTruthy();
  expect(screen.getByText('Russian')).toBeTruthy();
  expect(screen.queryByText('Vesper')).toBeNull();
  // Cleared by hand, then asked for again: the filter comes back.
  fireEvent.click(screen.getByRole('checkbox', { name: 'Missing a language' }));
  expect(await screen.findByText('Vesper')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Show them' }));
  await waitFor(() => expect(screen.queryByText('Vesper')).toBeNull());
});

it('marks a daily board a person switched off, which its day still plays', async () => {
  h.overview.mockResolvedValue(overview({ days: [{ day: '2030-01-03', boardId: 'b1', pointless: false, state: 'off' }] }));
  show();
  expect(await screen.findByText('1 to replace')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /^Daily boards/ }));
  expect(await screen.findByText('Switched off, still set for this day')).toBeTruthy();
});

it('lists the refused answers that look like our mistake', async () => {
  h.refused.mockResolvedValue({
    days: 3, shortNames: [{ typed: 'bo', player: 'Bo Quill', times: 9 }],
    doubts: { total: 1, rows: [{ player: 'Jo Quill', has: 'Moon City', lacks: 'Lumen League', refused: 1 }] },
    most: null,
  });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Refused answers' }));
  expect(await screen.findByText('refused once')).toBeTruthy();
  expect(screen.getByText('9 times')).toBeTruthy();
  expect(screen.getByText(/took too long/)).toBeTruthy();
});
