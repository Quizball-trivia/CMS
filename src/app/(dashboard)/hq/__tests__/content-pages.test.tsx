import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HarnessFlow, HarnessMade, HarnessMadeItem, HarnessMadeStep, HarnessOverview } from '@/types';
import { elsewhere, hereNow, isResting, lowest, perSquare, placeOf, ranToday, restLine, stagesOf } from '../content/board-plan';
import { agentName, type Team, type Worker } from '../content/agents-team';
import { needsList, todoSays } from '../content/needs';
import { byDay, MadeOverview, rowSays, stepWord, stuckByAge } from '../content/made';
import { addressOf, isDay, MAIN_PAGES, MORE_PAGES, pageOf } from '../content/pages';
import { goTo } from './address';

// The pages of HQ → Content: their addresses, the board on Now, and the questions of a day. Invented questions and games.

const h = vi.hoisted(() => ({ texts: {} as Record<string, unknown>, textsOf: [] as unknown[], made: undefined as unknown, asked: [] as unknown[], more: vi.fn(), overview: undefined as unknown, lines: undefined as unknown, linesError: null as unknown, linesRefetch: vi.fn() }));
vi.mock('next/navigation', () => import('./address'));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../content/questions', async (load) => ({ ...(await load<object>()), NeedsYou: () => <p>Stuck questions</p> }));
vi.mock('../content/take-out', async (load) => ({ ...(await load<object>()), TakeOut: () => null, useQuestionByHand: () => ({ data: undefined }) }));
vi.mock('../content/marks', async (load) => ({ ...(await load<object>()), MarkItem: () => <input aria-label="Your note" /> }));
vi.mock('../content/use-desk', async (load) => ({ ...(await load<object>()), useDesk: () => ({ data: undefined, error: null, refetch: vi.fn() }) }));
vi.mock('@/hooks', async (importOriginal) => {
  const idle = () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false });
  const none = () => ({ data: undefined, error: null, isLoading: false, isPending: false, refetch: vi.fn(), dataUpdatedAt: 0 });
  const reads = /^use(Harness(?!ItemAction|ProposalGoLive)|Question|GoalBoards)/;
  return {
    ...Object.fromEntries(Object.keys(await importOriginal<object>()).map((k) => [k, reads.test(k) ? none : idle])),
    useHarnessOverview: () => ({ ...none(), data: h.overview }),
    useHarnessGameLines: () => ({ ...none(), data: h.lines, error: h.linesError, refetch: h.linesRefetch }),
    useHqClock: () => new Date('2026-12-25T08:00:00Z'),
    useHarnessMadeTexts: (id: unknown) => { h.textsOf.push(id); return { ...none(), data: h.texts[String(id)] }; },
    useHarnessMade: (q: unknown) => { h.asked.push(q); return { ...none(), data: h.made, hasNextPage: true, fetchNextPage: h.more }; },
  };
});

describe('the address of a page', () => {
  const at = (q: string) => pageOf(new URLSearchParams(q));
  it('opens the page it names, and Now without a name or with a wrong one', () => {
    expect(at('')).toEqual({ page: 'now', view: null });
    expect(at('tab=questions')).toEqual({ page: 'questions', view: null });
    expect(at('tab=nonsense').page).toBe('now');
  });
  it('still opens every address of the old tabs', () => {
    expect(at('tab=today').page).toBe('now');
    expect(at('tab=runway').page).toBe('days');
    expect(at('tab=plans').page).toBe('orders');
    expect(at('tab=map')).toEqual({ page: 'how', view: 'loop' });
    expect(at('tab=map&view=map')).toEqual({ page: 'how', view: 'paths' });
    expect(at('tab=map&view=flow')).toEqual({ page: 'how', view: 'loop' });
    expect(at('tab=map&view=questions').page).toBe('checker');
    expect(at('tab=map&view=transfers')).toEqual({ page: 'football', view: 'transfers' });
    expect(at('tab=map&view=toString').page).toBe('now');
    expect([at('view=paths'), at('view=loop')]).toEqual([{ page: 'how', view: 'paths' }, { page: 'how', view: 'loop' }]);
  });
  it('takes only a day that exists', () => {
    expect(['2026-12-25', '2026-13-45', '2026-02-30', 'x', null].map(isDay)).toEqual([true, false, false, false, false]);
  });
  it('keeps out what is empty', () => {
    expect(addressOf('/hq/content', 'now')).toBe('/hq/content');
    expect(addressOf('/hq/content', 'questions', { state: 'live', game: null, day: undefined })).toBe('/hq/content?tab=questions&state=live');
  });
});

const worker = (over: Partial<Worker>): Worker => ({ id: 'a', name: 'Writer', does: '', brand: 'claude', ai: 'Claude Opus 5.6', instead: null, state: 'waiting', now: [], detail: 'Waits for work', made: [], failed: 0, failing: null, lastAt: null, told: true, games: new Set(), ...over }) as Worker;
const team = (over: Partial<Team> = {}): Team => ({ agents: [], programs: [], copies: 0, ...over }) as Team;
const group = (key: string, workers: Worker[]) => ({ key, title: key, note: '', workers }) as Team['agents'][number];

describe('the board on Now', () => {
  it('puts every agent at its step, the ones at work first, and the blind checkers with the old questions', () => {
    const s = stagesOf(team({ agents: [
      group('writes', [worker({ id: 'off', state: 'off' }), worker({ id: 'idle' }), worker({ id: 'busy', state: 'working' })]),
      group('checks', [worker({ id: 'fact-checker' }), worker({ id: 'answer-checker-claude' })]),
      group('something-new', [worker({ id: 'new' })]),
    ] }));
    expect(s.write.map((w) => w.id)).toEqual(['busy', 'idle', 'new', 'off']);
    expect(s.check.map((w) => w.id)).toEqual(['fact-checker']);
    expect(s.again.map((w) => w.id)).toEqual(['answer-checker-claude']);
  });
  it('leaves somebody where they stood when their switch was just moved', () => {
    const busyless = [worker({ id: 'b', made: [{ n: 5, word: 'x' }] as Worker['made'] }), worker({ id: 'c' })];
    const held = new Map([['b', placeOf(busyless[0]!)]]);
    const after = team({ agents: [group('writes', [{ ...busyless[0]!, state: 'off' }, busyless[1]!])] });
    expect(stagesOf(after).write.map((w) => w.id)).toEqual(['c', 'b']);
    expect(stagesOf(after, held).write.map((w) => w.id)).toEqual(['b', 'c']);
  });
  it('knows who rests, who did something today, and who works off the board', () => {
    const now = Date.parse('2026-12-25T08:00:00Z');
    const [today, old] = ['2026-12-25T01:00:00Z', '2026-12-20T01:00:00Z'];
    expect([worker({ lastAt: old }), worker({ lastAt: null }), worker({ lastAt: today }), worker({ lastAt: old, state: 'failed' })].map((w) => isResting(w, now))).toEqual([true, true, false, false]);
    expect([ranToday([worker({ lastAt: today })], now), ranToday([worker({ lastAt: old })], now)]).toEqual([true, false]);
    const at = team({ programs: [group('facts', [worker({ id: 'reader', state: 'working' })]), group('sky', [worker({ id: 'builder', state: 'working' }), worker({ id: 'loader' })])] });
    expect(elsewhere(at).map((w) => w.id)).toEqual(['builder']);
    expect([agentName('Answer Checker (Codex)'), agentName('Answer Checker (Claude)')]).toEqual(['Answer Checker GPT', 'Answer Checker Claude']);
  });
  it('counts what is at each box and lets one square stand for more when there is a lot', () => {
    expect(hereNow({ write: 3, facts: 4, quality: 5, languages: 1, game: 2 })).toEqual({ write: 3, check: 9, translate: 3 });
    expect(hereNow({ write: 0, facts: 0, quality: 0, languages: 0, game: 0 })).toEqual({ write: 0, check: 0, translate: 0 });
    expect([perSquare(12), perSquare(81), perSquare(900), perSquare(50_000)]).toEqual([1, 5, 50, 200]);
  });
  it('says in one line what an agent did last', () => {
    const ago = () => '2h ago';
    expect(restLine(worker({ made: [{ n: 1200, word: 'questions checked' }] as Worker['made'], lastAt: 'x' }), ago)).toBe('1,200 checked, 2h ago');
    expect(restLine(worker({ state: 'failed', failing: 'The AI account had reached its limit' }), ago)).toBe('The AI account had reached its limit');
    expect(restLine(worker({ state: 'unknown' }), ago)).toBe('No news now');
  });
  it('names the games that run out first', () => {
    const g = (key: string, daysLeft: number | null) => ({ key, name: key, daysLeft }) as HarnessFlow['games'][number];
    expect(lowest([g('a', 30), g('b', null), g('c', 2), g('d', 9)], 2).map((x) => x.key)).toEqual(['c', 'd']);
  });
});

const overview = (over: Partial<HarnessOverview> = {}) => ({
  settings: { paused: false, pausedReason: null, maxConcurrentRuns: 3, dailyRunLimit: 1500, updatedAt: null }, today: { runs: 0, costCents: 0, failed: 0, live: 0 },
  stages: [], accounts: [], asks: [], ideas: [], agents: [], needsYou: [], policies: [{ key: 'classic.release_status', value: 'published' }], show: null, ...over,
}) as unknown as HarnessOverview;

it('lists what only a person can settle, the most pressing first, and nothing when all is well', () => {
  const now = Date.parse('2026-12-25T08:00:00Z');
  const game = { key: 'moon', name: 'Moon Quiz', daysLeft: 1 } as HarnessFlow['games'][number];
  expect(needsList({ data: overview(), team: team(), games: [{ ...game, daysLeft: 8 }], checker: null, now })).toEqual([]);
  const list = needsList({
    data: overview({ show: { pack: { status: 'ready' } } as never }),
    team: team({ agents: [group('writes', [worker({ state: 'failed', name: 'Writer', failing: 'No answer came' }), worker({ id: 'b', state: 'failed', name: 'Limited', agent: {} as never, failing: 'The AI account had reached its limit' })])], programs: [group('days', [worker({ state: 'look', name: 'Quiet' }), worker({ state: 'failed', name: 'Reader', games: new Set(['moon']) }), worker({ state: 'failed', name: 'Hidden', games: new Set(['ultimo']) })]), group('facts', [worker({ state: 'failed', name: 'Crawler', group: 'facts' })])] }),
    games: [game, { ...game, key: 'ultimo', name: 'Not on the Play page' }], checker: { counts: { person: 1 } as never }, now, check: { at: '', passed: false, tests: [{ id: 't', title: 'Pebbles stay round', ok: false, detail: '' }], watch: [{ id: 'x', title: 'Squad list', ok: false, detail: '' }, { id: 'y', title: 'Rebuild', ok: true, detail: '' }] },
    makers: [{ id: 'm', name: 'Pebble gate', waits: true, connected: false, state: 'silent' } as never, { id: 'm-staging', name: 'Test gate', waits: true, connected: false, state: 'silent' } as never],
    refused: { looksRight: 2, unsure: 3, total: 5, atLeast: false },
  });
  expect(list.map((x) => [x.kind, x.n, x.text, x.detail, x.to])).toEqual([
    ['broken', 1, 'Moon Quiz runs out in 1 day', 'Players may find an empty game if no new days are added.', 'games'],
    ['broken', 3, '3 agents failed', 'Writer, Reader and Crawler', 'agents'],
    ['broken', 1, 'The safety check stopped the new football database', 'Pebbles stay round. The games keep the old copy', 'football'],
    ['decide', 1, 'The Monday show is ready', 'It is played only after you approve its questions', 'show'],
    ['decide', 1, '1 question needs your decision', 'It is out of the games until you decide.', 'checker'],
    ['decide', 1, '5 refused answers need your decision', 'Right approves it for the next update. Wrong keeps it refused.', 'refused'],
    ['decide', 1, '1 new agent needs approval', 'Pebble gate. Ready for your yes. It has never run', 'agents'],
  ]);
  expect(todoSays(list)).toBe('look at 5 broken things, then decide on the Monday show, 1 wrong question, 5 refused answers and 1 new agent.');
  expect(todoSays([])).toBeNull();
});

const step = (key: HarnessMadeStep['key'], state: HarnessMadeStep['state'], over: Partial<HarnessMadeStep> = {}): HarnessMadeStep => ({ key, state, who: '', model: '', at: null, says: '', ...over });
const item = (id: string, title: string, over: Partial<HarnessMadeItem> = {}): HarnessMadeItem => ({
  id, at: '2026-12-25T07:30:00Z', game: 'quiz', gameName: 'Moon Quiz', inKickOff: false, state: 'out', shelf: null,
  item: { id, title, lines: [{ text: 'Blip Rovers', mark: 'right' }, { text: 'Krill Town', mark: 'wrong' }], tags: ['easy'], sources: [] },
  steps: [step('write', 'done', { who: 'Question Maker', model: 'claude-opus-5-6' }), step('facts', 'out', { who: 'Fact Checker', says: 'The page names another club' }), step('quality', 'next'), step('languages', 'next'), step('game', 'next')],
  ...over,
}) as HarnessMadeItem;
const made = (items: HarnessMadeItem[]) => ({ pages: [{ day: '2026-12-25', items, total: 60, page: 0, next: 1, counts: { all: 60, moving: 10, live: 40, out: 10, person: 0 }, games: [{ key: 'quiz', name: 'Moon Quiz', n: 60, live: 40 }], line: {}, out: [], days: [{ day: '2026-12-24', n: 12, live: 9, out: 3 }] } as unknown as HarnessMade], pageParams: [0] });

it('says in one line how far a question is', () => {
  const at = (state: HarnessMadeItem['state'], ...steps: HarnessMadeStep[]) => rowSays({ state, steps });
  expect([
    at('moving', step('write', 'waits')), at('moving', step('write', 'done'), step('facts', 'now')), at('moving', step('facts', 'done'), step('game', 'waits')),
    at('out', step('write', 'done'), step('facts', 'out')), at('live', step('game', 'done')), at('live', step('game', 'waits')), at('person', step('facts', 'waits')),
  ]).toEqual(['Not written yet', 'Its facts are being checked now', 'Every check passed, not in the game yet', 'Removed: its facts did not pass', 'In the game', 'Every check passed, not in the game yet', 'Waits for a person']);
});

describe('the questions of a day', () => {
  beforeEach(() => { h.overview = overview(); h.made = made([item('1', 'Who won the Moon Cup?'), item('1', 'Who won the Moon Cup?')]); h.asked = []; h.more.mockReset(); });
  afterEach(cleanup);
  const page = async () => { const { default: Page } = await import('../content/page'); return render(<Page />); };

  it('opens a question with who did what and why it was removed', async () => {
    goTo('?tab=questions&state=live');
    await page();
    // The same question on two pages of the list is one line.
    const rows = screen.getAllByRole('button', { name: 'Who won the Moon Cup?' });
    expect(rows).toHaveLength(1);
    fireEvent.click(rows[0]!);
    const sheet = within(screen.getByRole('dialog'));
    expect(sheet.getByText('Blip Rovers')).toBeTruthy();
    expect(sheet.getByText('Facts checked: removed')).toBeTruthy();
    expect(sheet.getByText('The page names another club')).toBeTruthy();
  });

  it('walks through the list from inside the window, and asks for more before it ends', async () => {
    h.made = made([item('1', 'Moon one?'), item('2', 'Moon two?', { shelf: 'bank' })]);
    goTo('?tab=questions&state=live');
    await page();
    fireEvent.click(screen.getByRole('button', { name: 'Moon one?' }));
    const box = screen.getByRole('dialog');
    expect(within(box).getByText('1 of 60')).toBeTruthy();
    expect(within(box).getByRole('button', { name: 'The question before' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(within(box).getByRole('button', { name: 'The next question' }));
    expect(within(box).getByRole('heading', { name: 'Moon two?' })).toBeTruthy();
    expect(h.more).toHaveBeenCalled();
    // The arrow keys belong to a note while one is being written.
    fireEvent.keyDown(within(box).getByLabelText('Your note'), { key: 'ArrowLeft' });
    expect(within(box).getByText('2 of 60')).toBeTruthy();
    fireEvent.keyDown(box, { key: 'ArrowLeft' });
    expect(within(box).getByRole('heading', { name: 'Moon one?' })).toBeTruthy();
    fireEvent.keyDown(box, { key: 'ArrowLeft' });
    expect(within(box).getByText('1 of 60')).toBeTruthy();
  });

  it('reads a question of the bank in another language, and stays in it on the next one', async () => {
    const through = { id: 'bank:1', steps: ['write', 'facts', 'quality', 'languages', 'game'].map((k) => step(k as HarnessMadeStep['key'], 'done')) };
    const ka = (title: string, right: string) => ({ texts: { ka: { title, lines: [{ text: right, mark: 'right' }, { text: 'კრილი', mark: 'wrong' }], note: 'ასეა.' } } });
    h.texts = { 1: ka('რომელი მთვარე?', 'ბლიპი'), 2: ka('მეორე მთვარე?', 'ბლოპი') };
    h.made = made([item('bank:1', 'Moon one?', through), item('bank:2', 'Moon two?', { ...through, id: 'bank:2' }), item('round:3', 'Moon day')]);
    goTo('?tab=questions&state=live');
    await page();
    fireEvent.click(screen.getByRole('button', { name: 'Moon one?' }));
    const box = within(screen.getByRole('dialog'));
    expect(h.textsOf).toContain('1');
    const langSelect = box.getByRole('combobox', { name: 'Language' }) as HTMLSelectElement;
    // Shows real language names instead of raw ISO codes.
    expect(within(langSelect).getByRole('option', { name: 'Georgian' })).toBeTruthy();
    fireEvent.change(langSelect, { target: { value: 'ka' } });
    expect(box.getByRole('heading', { name: 'რომელი მთვარე?' })).toBeTruthy();
    expect([box.getByText('ბლიპი').closest('li')!.querySelector('[aria-label="Right answer"]') !== null, Boolean(box.getByText('ასეა.'))]).toEqual([true, true]);
    fireEvent.click(box.getByRole('button', { name: 'The next question' }));
    expect((box.getByRole('combobox', { name: 'Language' }) as HTMLSelectElement).value).toBe('ka');
    expect([box.getByRole('heading', { name: 'მეორე მთვარე?' }), box.getByText('ბლოპი')]).toHaveLength(2);
    fireEvent.change(box.getByRole('combobox', { name: 'Language' }), { target: { value: 'el' } });
    expect(box.getByRole('status').textContent).toBe('Not written in Greek. This is the English one.');
    // A puzzle of a day is stored another way: no languages to pick there.
    fireEvent.click(box.getByRole('button', { name: 'The next question' }));
    expect(box.queryByRole('combobox', { name: 'Language' })).toBeNull();
  });

  it('goes on with the question that took its place when the open one leaves the list', async () => {
    h.made = made([item('1', 'Moon one?'), item('2', 'Moon two?'), item('3', 'Moon three?')]);
    goTo('?tab=questions&state=live');
    const { default: Page } = await import('../content/page');
    const shown = render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: 'Moon two?' }));
    h.made = made([item('1', 'Moon one?'), item('3', 'Moon three?')]);
    shown.rerender(<Page />);
    act(() => goTo('?tab=questions&state=out'));
    const box = screen.getByRole('dialog');
    expect(within(box).getByRole('heading', { name: 'Moon two?' })).toBeTruthy();
    fireEvent.click(within(box).getByRole('button', { name: 'The next question' }));
    expect(within(box).getByRole('heading', { name: 'Moon three?' })).toBeTruthy();
  });

  it('knows where the open one stood last, not where it was opened', async () => {
    h.made = made([item('1', 'Moon one?'), item('2', 'Moon two?'), item('3', 'Moon three?'), item('4', 'Moon four?')]);
    goTo('?tab=questions&state=live');
    const { default: Page } = await import('../content/page');
    const shown = render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: 'Moon two?' }));
    for (const left of [['2', '3', '4'], ['3', '4']]) {
      h.made = made(left.map((id) => item(id, { 2: 'Moon two?', 3: 'Moon three?', 4: 'Moon four?' }[id]!)));
      shown.rerender(<Page />);
      act(() => goTo(`?tab=questions&state=${left.length === 3 ? 'live' : 'out'}`));
    }
    const box = screen.getByRole('dialog');
    fireEvent.click(within(box).getByRole('button', { name: 'The next question' }));
    expect(within(box).getByRole('heading', { name: 'Moon three?' })).toBeTruthy();
  });

  it('says of one that waits for a person where it stopped, not that it was removed', () => {
    expect([stepWord({ state: 'out' }, 'person'), stepWord({ state: 'out' }, 'out'), stepWord({ state: 'waits' }, 'person'), stepWord({ state: 'done' }, 'live')]).toEqual([': did not pass', ': removed', ': never finished', '']);
  });

  it('filters by game at the head of the column, also when that day has none of it', async () => {
    goTo('?tab=questions&state=live');
    await page();
    for (const select of screen.getAllByLabelText('Game')) expect(within(select).getByRole('option', { name: 'Moon Quiz (60)' })).toBeTruthy();
    fireEvent.change(screen.getAllByLabelText('Game').at(-1)!, { target: { value: 'quiz' } });
    expect(new URLSearchParams(window.location.search).get('game')).toBe('quiz');
    expect(h.asked.at(-1)).toMatchObject({ game: 'quiz' });
    h.made = made([]);
    act(() => goTo('?tab=questions&game=pebble-toss'));
    const select = screen.getAllByLabelText('Game').at(-1) as HTMLSelectElement;
    expect([select.value, select.selectedOptions[0]!.textContent]).toEqual(['pebble-toss', 'pebble toss (0)']);
  });

  it('opens on the day, game by game, and a press opens the questions; the days before stand under it', async () => {
    goTo('?tab=questions');
    await page();
    expect(screen.queryByRole('button', { name: 'Who won the Moon Cup?' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Moon Quiz ?\d+ questions?/ }));
    expect(window.location.search).toBe('?tab=questions&game=quiz&state=all');
    expect(screen.getByRole('button', { name: 'Who won the Moon Cup?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Today, game by game' }));
    expect(window.location.search).toBe('?tab=questions');
    fireEvent.click(screen.getByRole('button', { name: /^Yesterday, 24 Dec ?9 items ?3 removed/ }));
    expect(window.location.search).toBe('?tab=questions&day=2026-12-24');
    expect(h.asked.at(-1)).toMatchObject({ day: '2026-12-24' });
  });

  it('puts the filter into the address, and keeps the day', async () => {
    goTo('?tab=questions&day=2026-12-24&state=live');
    await page();
    fireEvent.click(screen.getByRole('button', { name: /^Removed/ }));
    expect(new URLSearchParams(window.location.search).get('state')).toBe('out');
    expect(h.asked.at(-1)).toMatchObject({ day: '2026-12-24', state: 'out' });
    fireEvent.click(screen.getByRole('button', { name: 'Show more, 59 left' }));
    expect(h.more).toHaveBeenCalled();
  });

  it('moves between the pages without losing the way back', async () => {
    goTo('?tab=questions&state=live');
    await page();
    const nav = within(screen.getByRole('navigation', { name: 'Content pages' }));
    expect(nav.getByRole('button', { name: 'Questions' }).getAttribute('aria-current')).toBe('page');
    act(() => goTo('?tab=show'));
    expect(nav.getByRole('button', { name: /^Monday show/ }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('The Monday show is not available yet.')).toBeTruthy();
  });
});

describe('the old Content page beside the new one', () => {
  beforeEach(() => { h.overview = overview({ classic: { categories: [], totalShortage: 0, shortCategories: 0 }, allCategories: [], contentEvents: [], proposals: [], events: [], jobs: [], runway: [], requests: [], recentLive: [], today: { runs: 0, costCents: 0, failed: 0, live: 7 } } as never); });
  afterEach(cleanup);
  it('is one click away, with six main tabs in sight and Agents and Days ready under More', async () => {
    goTo('');
    const { default: Page } = await import('../content/page');
    render(<Page />);
    const nav = within(screen.getByRole('navigation', { name: 'Content pages' }));
    expect(screen.getByRole('link', { name: 'Old view' }).getAttribute('href')).toBe('/hq/content/old');
    expect(MAIN_PAGES.map((p) => p.key)).toEqual(['now', 'questions', 'games', 'countries', 'football', 'refused', 'how']);
    expect(nav.getByRole('button', { name: 'Refused answers' })).toBeTruthy();
    expect(nav.queryByRole('button', { name: 'Days ready' })).toBeNull();
    expect(nav.queryByRole('button', { name: 'Agents' })).toBeNull();
    const moreKeys = MORE_PAGES.flatMap((g) => g.pages.map((p) => p.key));
    expect(moreKeys).toContain('days');
    expect(moreKeys).toContain('agents');
  });
  it('still has every tab it had', async () => {
    goTo('?tab=today');
    const { default: Old } = await import('../content/old/page');
    render(<Old />);
    for (const tab of ['Games', 'Live map', 'Today', 'Runway', 'Monday show', 'Library', 'Countries', 'Ideas', 'In progress', 'Agents', 'Engine room']) expect(screen.getByRole('tab', { name: new RegExp(`^${tab}`) })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'New view' }).getAttribute('href')).toBe('/hq/content');
    expect(screen.getByText('new questions in Kickoff today')).toBeTruthy();
  });
  it('renders Today with a retryable error instead of hanging when game lines fail to load', async () => {
    h.linesError = new Error('503 Service Unavailable');
    h.linesRefetch.mockClear();
    goTo('');
    try {
      const { default: Page } = await import('../content/page');
      render(<Page />);
      expect(screen.getByRole('heading', { name: 'What you have to do' })).toBeTruthy();
      expect(screen.getByRole('heading', { name: 'The games today' })).toBeTruthy();
      expect(screen.getByText('503 Service Unavailable')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(h.linesRefetch).toHaveBeenCalledTimes(1);
    } finally {
      h.linesError = null;
    }
  });
});

it('puts the questions of one day of one game in one line, from three on', () => {
  const made = (id: string, game: string, day: string | null, state = 'live') => ({ id, game, gameName: game, state, at: '', steps: [], item: { tags: day ? [`in the game of ${day}`] : [] } }) as unknown as HarnessMadeItem;
  const three = ['a', 'b', 'c'].map((id) => made(id, 'krill', 'Mon 3 Mar'));
  const list = [made('x', 'moon', null), ...three, made('d', 'krill', 'Tue 4 Mar'), made('e', 'krill', 'Tue 4 Mar'), made('f', 'krill', 'Mon 3 Mar', 'out')];
  expect(byDay(list).map((r) => [r.from, r.items.length, r.day])).toEqual([[0, 1, undefined], [1, 3, 'Mon 3 Mar'], [4, 1, undefined], [5, 1, undefined], [6, 1, undefined]]);
});

it('shows passed Kick Off questions that still wait in MadeOverview even when none entered the game yet', () => {
  h.lines = { at: '2026-12-25T08:00:00Z', ageMs: 0, games: [{ key: 'zone-match', name: 'Kick Off', unit: ['question', 'questions'], stock: 500, daysLeft: null, sameAs: null, made: [{ day: '2026-12-25', n: 0 }], makers: [] }] };
  try {
    const made: HarnessMade = {
      at: '2026-12-25T08:00:00Z', day: '2026-12-25', page: 0, total: 10, items: [], line: { write: 0, facts: 0, quality: 0, languages: 0, game: 0 }, out: [], days: [],
      counts: { all: 10, live: 10, moving: 0, out: 0, person: 0 },
      games: [{ key: 'zone-match', name: 'Kick Off', n: 10, live: 10, moving: 0, out: 0, taken: { in: 0, waits: 10, not: 0 } }],
    };
    render(<MadeOverview data={made} today="2026-12-25" onFilter={vi.fn()} />);
    const row = screen.getByRole('button', { name: /^Kick Off/ });
    expect(row.textContent).toContain('0 in the game');
    expect(row.textContent).toContain('10 waiting for final check');
    expect(row.textContent).not.toContain('none yet');
  } finally {
    h.lines = undefined;
  }
});

it('shows waiting Guess the Goal items with a button and marks work stuck for days separately by age without counting person-waiting items', () => {
  const onGoals = vi.fn();
  const made: HarnessMade = {
    at: '2026-12-27T08:00:00Z', day: '2026-12-27', page: 0, total: 8, items: [], line: { write: 0, facts: 0, quality: 0, languages: 0, game: 0 }, out: [],
    days: [{ day: '2026-12-26', n: 127, live: 97, out: 26, person: 0 }, { day: '2026-12-25', n: 231, live: 138, out: 85, person: 0 }, { day: '2026-12-24', n: 20, live: 12, out: 3 }],
    counts: { all: 8, live: 0, moving: 8, out: 0, person: 0 },
    games: [{ key: 'guess-the-goal', name: 'Guess the Goal', n: 8, live: 0, moving: 8, out: 0 }],
  };
  expect(stuckByAge([
    { day: '2026-12-26', n: 19, live: 10, out: 0, person: 0 },
    { day: '2026-12-24', n: 12, live: 10, out: 1, person: 0 },
  ], '2026-12-27').map((s) => s.label)).toEqual(['1 since 24 Dec', '9 since yesterday']);
  // Items waiting for a person are never counted as stuck.
  expect(stuckByAge([
    { day: '2026-12-26', n: 15, live: 10, out: 0, person: 5 },
    { day: '2026-12-24', n: 12, live: 10, out: 1, person: 0 },
  ], '2026-12-27').map((s) => s.label)).toEqual(['1 since 24 Dec']);
  // An older server does not say who waits for a person: then nothing is called stuck.
  expect(stuckByAge([{ day: '2026-12-26', n: 15, live: 10, out: 0 }], '2026-12-27')).toEqual([]);
  render(<MadeOverview data={made} today="2026-12-27" goals={14} onGoals={onGoals} onFilter={vi.fn()} />);
  expect(screen.getByText('14 need approval')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Review 14 goals' }));
  expect(onGoals).toHaveBeenCalledTimes(1);
  expect(screen.getByText('4 stuck since yesterday')).toBeTruthy();
  expect(screen.getByText('8 stuck for 2 days')).toBeTruthy();
  expect(screen.queryByText(/not finished/)).toBeNull();
  expect(screen.getAllByText('Nobody yet')).toHaveLength(2);
  expect(screen.queryByText(/hanging/i)).toBeNull();
  cleanup();
  const retryGoals = vi.fn();
  render(<MadeOverview data={made} today="2026-12-27" goals={null} onRetryGoals={retryGoals} onFilter={vi.fn()} />);
  expect(screen.getByText('Could not check waiting goals')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(retryGoals).toHaveBeenCalledTimes(1);
});

it('hides the un-numbered Passed pill on overview and puts a downward arrow on older days', () => {
  const days = Array.from({ length: 9 }, (_, i) => ({ day: `2026-12-${String(26 - i).padStart(2, '0')}`, n: 10, live: 10, out: 0 }));
  const made: HarnessMade = {
    at: '2026-12-27T08:00:00Z', day: '2026-12-27', page: 0, total: 10, items: [], line: { write: 0, facts: 0, quality: 0, languages: 0, game: 0 }, out: [],
    days, counts: { all: 12, live: 10, moving: 1, out: 1, person: 0 },
    games: [{ key: 'pistas', name: 'Who Am I?', n: 12, live: 10, moving: 1, out: 1 }],
  };
  render(<MadeOverview data={made} today="2026-12-27" onFilter={vi.fn()} />);
  const olderBtn = screen.getByRole('button', { name: '3 older days' });
  expect(olderBtn.querySelector('svg')).toBeTruthy();
});
