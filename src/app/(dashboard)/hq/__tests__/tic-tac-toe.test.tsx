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
  cells: [11, 12, 13, 14, 15, 16, 17, 18, 19], pointless: [], offReason: null, blockedWhy: [], ...over,
});
const overview = (over: Partial<GridOverview> = {}): GridOverview => ({
  answersUpdatedAt: '2030-01-02T10:00:00Z', players: 500, conditions: 60, packs: [{ theme: 'european', boards: 11, live: 7, daily: 1, pointless: 2, unanswerable: 1, off: 0 }], liveWithPointless: 0, withPointless: 2, untranslated: { conditions: 0, players: 0 },
  typed: { accepted: 75, known: 20, unknown: 5 }, readyUntil: '2030-01-03', days: [{ day: '2030-01-03', boardId: 'b1', reserved: false, pointless: false, state: 'daily' }], ...over,
});
const night = (over: Partial<GridNight> = {}): GridNight => ({
  night: '2030-01-02', ranAt: '2030-01-02T04:30:00Z', status: 'updated', note: null, rightTyped: 1000, rightInGame: 970, rightBefore: 970, rightAfter: 994, playersAdded: 3, factsAdded: 41, waiting: 6, ...over,
});
let client: QueryClient;
const show = () => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><TicTacToePage /></QueryClientProvider>);
};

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
  expect((await screen.findAllByText(/football records of 1 Jan 2030/)).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/14 days of typed names/).length).toBeGreaterThan(0);
  expect(screen.queryByText(/^0$|\b0 days of typed names/)).toBeNull();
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

it('says what each night read, and warns when the football records are old', async () => {
  h.updates.mockResolvedValue({ late: false, versions: [], nights: [
    night({ sources: { footballDb: '2029-12-01', typedNights: 14 } }),
    night({ night: '2030-01-01', sources: { footballDb: '2029-12-28', typedNights: 1 } }),
    night({ night: '2029-12-31' }),
  ] });
  show();
  const old = (await screen.findAllByText(/football records of 1 Dec 2029 \(32 days old\)/))[0];
  expect(old.className).toContain('amber');
  expect(screen.getAllByText(/14 days of typed names/).length).toBeGreaterThan(0);
  const fresh = screen.getAllByText(/football records of 28 Dec 2029 \(4 days old\)/)[0];
  expect(fresh.className).not.toContain('amber');
  expect(screen.getAllByText(/1 day of typed names/).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/^Read:/).length).toBe(4);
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

it('before any morning was saved, says it has not run, with no alert (the backend never calls that late)', async () => {
  h.updates.mockResolvedValue({ late: false, nights: [], versions: [] });
  show();
  expect(await screen.findByText('The morning check has not run yet.')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText('No set of answers has been in use yet.')).toBeTruthy();
});

it('shows a count an update did not record as a dash, never a crash or a zero', async () => {
  h.updates.mockResolvedValue({ late: false, nights: [], versions: [
    { label: 'old', at: '2030-01-02T04:30:00Z', active: true, nightly: false, players: 503, facts: null, names: null, boards: null, blocked: null, added: { players: 3, facts: null, names: null } },
  ] });
  show();
  expect(await screen.findByText('503 footballers · – facts · – spellings')).toBeTruthy();
  expect(screen.getByText('+3 footballers')).toBeTruthy();
});

it('says when the updates could not be refreshed, keeping the last ones', async () => {
  h.updates.mockResolvedValue({ late: false, nights: [night()], versions: [] });
  show();
  expect((await screen.findAllByText('99.4%')).length).toBeGreaterThan(0);
  h.updates.mockRejectedValue(new Error('down'));
  await client.refetchQueries({ queryKey: ['tic-tac-toe', 'updates'] });
  expect(await screen.findByText(/Couldn't refresh/)).toBeTruthy();
  expect(screen.getAllByText('99.4%').length).toBeGreaterThan(0);
});

it('daily boards are ready until the end of the run players get, and a held day is named', async () => {
  h.overview.mockResolvedValue(overview({ readyUntil: '2030-01-03', days: [
    { day: '2030-01-03', boardId: 'b1', reserved: false, pointless: false, state: 'daily' }, { day: '2030-01-04', boardId: null, reserved: true, pointless: false, state: null },
    { day: '2030-01-05', boardId: 'b1', reserved: false, pointless: false, state: 'daily' },
  ] }));
  show();
  expect(await screen.findByText('3 Jan 2030')).toBeTruthy();
  expect(screen.getByText('1 to replace')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /^Daily boards/ }));
  expect(await screen.findByText('Held, not published: players do not get it')).toBeTruthy();
});

it('warns when boards in play have a pointless square', async () => {
  h.overview.mockResolvedValue(overview({ liveWithPointless: 4 }));
  show();
  expect((await screen.findByRole('alert')).textContent).toContain('4 boards in play have a pointless square');
  fireEvent.click(screen.getByRole('button', { name: 'Show them' }));
  await waitFor(() => expect(h.boards).toHaveBeenLastCalledWith(expect.objectContaining({ state: 'live', pointless: true })));
});

it('a warning shortcut starts the board list afresh: no pack, search or page left over', async () => {
  h.overview.mockResolvedValue(overview({ liveWithPointless: 4 }));
  h.boards.mockResolvedValue({ total: 60, boards: [board()] });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Boards' }));
  fireEvent.change(await screen.findByLabelText('Search rows and columns'), { target: { value: 'Moon' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
  await waitFor(() => expect(h.boards).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'Moon', offset: 24 })));
  fireEvent.click(screen.getByRole('button', { name: 'Show them' }));
  await waitFor(() => expect(h.boards).toHaveBeenLastCalledWith({ theme: undefined, state: 'live', pointless: true, q: undefined, limit: 24, offset: 0 }));
  expect((screen.getByLabelText('Search rows and columns') as HTMLInputElement).value).toBe('');
});

it('never shows the boards of other filters while new ones load', async () => {
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Boards' }));
  expect(await screen.findByRole('button', { name: /Moon City/ })).toBeTruthy();
  h.boards.mockReturnValue(new Promise(() => {}));
  fireEvent.change(screen.getByLabelText('State'), { target: { value: 'off' } });
  expect(await screen.findByText('Loading…')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Moon City/ })).toBeNull();
  expect(screen.queryByText('No board matches.')).toBeNull();
});

it('says why a board is blocked, and keeps input within what the server takes', async () => {
  h.board.mockResolvedValue({ board: board({ state: 'unanswerable', judged: false, blockedWhy: ['Cell 4 has fewer than two recognizable answers'] }), squares: [] });
  show();
  await openBoard();
  expect(await screen.findByText('Cell 4 has fewer than two recognizable answers')).toBeTruthy();
  expect(screen.getByText('Blocked: failed the answer check')).toBeTruthy();
  expect(screen.getByLabelText('Search rows and columns').getAttribute('maxlength')).toBe('80');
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
    conditions: [
      { id: 'd1', key: 'a', label: 'Moon City', family: 'club', players: null, boards: 2, missing: ['ka', 'el'] }, { id: 'd2', key: 'b', label: 'Vesper', family: 'country', players: 9, boards: 2, missing: [] },
    ],
    unnamed: [{ player: 'Ivo Quill', missing: ['ru'] }], unnamedTotal: 3,
  });
  show();
  expect((await screen.findByRole('alert')).textContent).toContain('1 row or column and 1 footballer.');
  fireEvent.click(screen.getByRole('button', { name: 'Show them' }));
  expect(await screen.findByText('Missing in Georgian, Greek')).toBeTruthy();
  expect(screen.getByText('Russian')).toBeTruthy();
  expect(screen.getByText('Not linked')).toBeTruthy();
  expect(screen.getByText('the first 1 of 3')).toBeTruthy();
  expect(screen.queryByText('Vesper')).toBeNull();
  // Cleared by hand, then asked for again: the filter comes back.
  fireEvent.click(screen.getByRole('checkbox', { name: 'Missing a language' }));
  expect(await screen.findByText('Vesper')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Show them' }));
  await waitFor(() => expect(screen.queryByText('Vesper')).toBeNull());
});

it('marks a daily board a person switched off, which its day still plays', async () => {
  h.overview.mockResolvedValue(overview({ days: [{ day: '2030-01-03', boardId: 'b1', reserved: false, pointless: false, state: 'off' }] }));
  show();
  expect(await screen.findByText('1 to replace')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /^Daily boards/ }));
  expect(await screen.findByText('Switched off, still set for this day')).toBeTruthy();
});

it('lists the refused answers that look like our mistake', async () => {
  h.refused.mockResolvedValue({
    days: 3, shortNames: [{ typed: 'bo', player: 'Bo Quill', times: 9 }],
    doubts: { total: 2, rows: [{ player: 'Jo Quill', has: 'Moon City', lacks: 'Lumen League', refused: 1 }, { player: 'Bo Quill', has: 'Moon City', lacks: 'Lumen League', refused: 0 }] },
    most: null,
  });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Refused answers' }));
  expect(await screen.findByText('refused once in squares that ask for Lumen League')).toBeTruthy();
  expect(screen.getByText('9 times')).toBeTruthy();
  expect(screen.getByText(/took too long/)).toBeTruthy();
});

it('says when refusals could not be counted, never showing nobody hit it', async () => {
  h.refused.mockResolvedValue({ days: 3, shortNames: null, most: null, doubts: { total: 1, rows: [{ player: 'Bo Quill', has: 'Moon City', lacks: 'Lumen League', refused: null }] } });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Refused answers' }));
  expect(await screen.findByText('refusals not counted')).toBeTruthy();
});

it('a daily board that failed the answer check says so, whatever the reason', async () => {
  h.overview.mockResolvedValue(overview({ days: [{ day: '2030-01-03', boardId: 'b1', reserved: false, pointless: false, state: 'unanswerable' }] }));
  show();
  fireEvent.click(await screen.findByRole('button', { name: /^Daily boards/ }));
  expect(await screen.findByText('Failed the answer check')).toBeTruthy();
});

it('shows a failed refresh even when the last result was empty', async () => {
  h.boards.mockResolvedValue({ total: 0, boards: [] });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Boards' }));
  expect(await screen.findByText('No board matches.')).toBeTruthy();
  h.boards.mockRejectedValue(new Error('down'));
  await client.refetchQueries({ queryKey: ['tic-tac-toe', 'boards'] });
  expect(await screen.findByText(/Couldn't refresh/)).toBeTruthy();
  expect(screen.getByText('No board matches.')).toBeTruthy();
});

it('keeps the switch locked until the board has loaded again after a change', async () => {
  h.board.mockResolvedValue({ board: board({ state: 'off', offReason: 'Wrong label' }), squares: [] });
  show();
  await openBoard();
  const on = await screen.findByRole('button', { name: 'Let players get this board again' });
  h.board.mockReturnValue(new Promise(() => {}));
  fireEvent.click(on);
  await waitFor(() => expect(h.switchBoard).toHaveBeenCalledTimes(1));
  await waitFor(() => expect((screen.getByRole('button', { name: 'Let players get this board again' }) as HTMLButtonElement).disabled).toBe(true));
  fireEvent.click(screen.getByRole('button', { name: 'Let players get this board again' }));
  expect(h.switchBoard).toHaveBeenCalledTimes(1);
});

it('opens a board from an older server that does not say why it is blocked', async () => {
  const old: Partial<GridBoard> = board({ state: 'unanswerable' });
  delete old.blockedWhy;
  h.board.mockResolvedValue({ board: old, squares: [] });
  show();
  await openBoard();
  expect(await screen.findByText('Blocked: failed the answer check')).toBeTruthy();
});

it('a failed board refresh can be tried again from the board', async () => {
  show();
  await openBoard();
  await screen.findByRole('button', { name: 'Switch board off' });
  h.board.mockRejectedValueOnce(new Error('down'));
  await client.refetchQueries({ queryKey: ['tic-tac-toe', 'board'] });
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull());
});

it('a morning that added only spellings does not say it added nothing', async () => {
  h.updates.mockResolvedValue({ late: false, versions: [], nights: [night({ playersAdded: 0, factsAdded: 0 })] });
  show();
  expect((await screen.findAllByText('Spellings only')).length).toBeGreaterThan(0);
});

it('only footballers missing a language: no "Nothing matches" above their list', async () => {
  h.overview.mockResolvedValue(overview({ untranslated: { conditions: 0, players: 1 } }));
  h.conditions.mockResolvedValue({ conditions: [], unnamed: [{ player: 'Ivo Quill', missing: ['ka'] }], unnamedTotal: 1 });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Show them' }));
  expect(await screen.findByText('Ivo Quill')).toBeTruthy();
  expect(screen.queryByText('Nothing matches.')).toBeNull();
});

it('a switch on its way keeps the board locked after it is closed and opened again', async () => {
  h.board.mockResolvedValue({ board: board({ state: 'off', offReason: 'Wrong label' }), squares: [] });
  h.switchBoard.mockReturnValue(new Promise(() => {}));
  show();
  await openBoard();
  fireEvent.click(await screen.findByRole('button', { name: 'Let players get this board again' }));
  await waitFor(() => expect(h.switchBoard).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole('button', { name: 'Close board' }));
  fireEvent.click(await screen.findByRole('button', { name: /Moon City/ }));
  const again = await screen.findByRole('button', { name: 'Let players get this board again' });
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect((again as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(again);
  expect(h.switchBoard).toHaveBeenCalledTimes(1);
});

it('the page buttons wait while the next page loads', async () => {
  h.boards.mockResolvedValue({ total: 60, boards: [board()] });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Boards' }));
  await screen.findByRole('button', { name: /Moon City/ });
  h.boards.mockReturnValue(new Promise(() => {}));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect((screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(true));
  expect((screen.getByRole('button', { name: 'Previous' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByRole('status', { name: '' }).textContent).toBe('Loading boards…');
  expect(screen.getByText('Loading page 2…')).toBeTruthy();
});

it('after a switch the board is read again even while it is closed, and an older read is dropped', async () => {
  h.board.mockResolvedValue({ board: board({ state: 'off', offReason: 'Wrong label' }), squares: [] });
  let finish: (value: unknown) => void = () => {};
  h.switchBoard.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  show();
  await openBoard();
  fireEvent.click(await screen.findByRole('button', { name: 'Let players get this board again' }));
  fireEvent.click(screen.getByRole('button', { name: 'Close board' }));
  const reads = h.board.mock.calls.length;
  h.board.mockResolvedValue({ board: board({ state: 'live' }), squares: [] });
  finish({});
  await waitFor(() => expect(h.board.mock.calls.length).toBeGreaterThan(reads));
  fireEvent.click(await screen.findByRole('button', { name: /Moon City/ }));
  expect(await screen.findByRole('button', { name: 'Switch board off' })).toBeTruthy();
  expect(h.switchBoard).toHaveBeenCalledTimes(1);
});

it('says plainly when the game here still deals boards that fail the check', async () => {
  h.overview.mockResolvedValue(overview({ checksEnforced: false, liveWithPointless: 2 }));
  h.board.mockResolvedValue({ board: board({ state: 'unanswerable', judged: false }), squares: [] });
  h.boards.mockResolvedValue({ total: 1, boards: [board({ state: 'unanswerable', judged: false })] });
  show();
  expect(await screen.findByText(/does not use the answer check yet/)).toBeTruthy();
  expect(screen.getByText(/The game here still gives them to players/)).toBeTruthy();
  expect(screen.getByText(/still gives failing boards to players/)).toBeTruthy();
  expect(screen.queryByText(/New games do not get a failing board/)).toBeNull();
  expect(screen.getByText(/A day that already holds one still plays it/)).toBeTruthy();
  fireEvent.click(await screen.findByRole('button', { name: 'Boards' }));
  expect(await screen.findByRole('button', { name: /Moon City.*still given to players here/ })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Moon City.*Blocked/ })).toBeNull();
  await openBoard();
  expect(await screen.findByText(/still gives it to players/)).toBeTruthy();
  expect(screen.getByText('Failed the answer check, still given to players here')).toBeTruthy();
  // Still dealt here, so it can be switched off.
  fireEvent.change(screen.getByLabelText('Stop giving this board to players'), { target: { value: 'Bad square' } });
  fireEvent.click(screen.getByRole('button', { name: 'Switch board off' }));
  await waitFor(() => expect(h.switchBoard).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1', state: 'unanswerable' }), false, 'Bad square'));
});

it('a daily board from an older release is still played, not one to replace', async () => {
  h.overview.mockResolvedValue(overview({ days: [{ day: '2030-01-03', boardId: 'old', reserved: false, found: true, pointless: false, state: null }] }));
  show();
  fireEvent.click(await screen.findByRole('button', { name: /^Daily boards/ }));
  expect(await screen.findByText('From an older release, still played')).toBeTruthy();
  expect(screen.queryByText('Board not found')).toBeNull();
  expect(screen.queryByText('1 to replace')).toBeNull();
});

it('a switch reads that board again, not every board ever opened', async () => {
  h.board.mockImplementation(async (id: string) => ({ board: board({ id, state: 'off', offReason: 'Wrong label' }), squares: [] }));
  show();
  await openBoard();
  await screen.findByRole('button', { name: 'Let players get this board again' });
  await client.prefetchQuery({ queryKey: ['tic-tac-toe', 'board', 'other'], queryFn: () => h.board('other') });
  h.board.mockClear();
  fireEvent.click(screen.getByRole('button', { name: 'Let players get this board again' }));
  await waitFor(() => expect(h.board).toHaveBeenCalledWith('b1'));
  expect(h.board).not.toHaveBeenCalledWith('other');
});

it('switching a board back on promises only what this server does', async () => {
  const { toast } = await import('sonner');
  for (const checksEnforced of [true, false]) {
    vi.mocked(toast.success).mockClear();
    h.overview.mockResolvedValue(overview({ checksEnforced }));
    h.board.mockResolvedValue({ board: board({ state: 'off', offReason: 'Wrong label' }), squares: [] });
    show();
    await openBoard();
    fireEvent.click(await screen.findByRole('button', { name: 'Let players get this board again' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(checksEnforced ? 'Board switched back on. New games can get it again if its squares pass the checks and no day holds it.' : 'Board switched back on. New games can get it again unless a day holds it.'));
    cleanup();
  }
});

it('says a failing board stays on a day that already holds it', async () => {
  h.board.mockResolvedValue({ board: board({ state: 'unanswerable' }), squares: [] });
  show();
  expect(await screen.findByText(/New games do not get a failing board/)).toBeTruthy();
  await openBoard();
  expect(await screen.findByText('New games do not get this board. A day that already holds it still plays it.')).toBeTruthy();
});
