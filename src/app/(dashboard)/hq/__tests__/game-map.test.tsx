import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { HarnessContentDay, HarnessContentGame, HarnessContentMap, HarnessDayState } from '@/types';

const h = vi.hoisted(() => ({ map: undefined as unknown, mapError: null as unknown, day: undefined as unknown, asked: [] as Array<[string | null, string | null]>, spans: [] as number[], states: [] as Array<string | null>, build: vi.fn(), create: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/hooks', () => ({
  useHarnessContentMap: (days: number) => {
    h.spans.push(days);
    return { data: h.map, error: h.mapError };
  },
  useBuildDays: () => ({ mutate: h.build, isPending: false }),
  useCreateHarnessIdea: () => ({ mutate: h.create, isPending: false }),
  useHarnessContentDay: (game: string | null, day: string | null, state: string | null) => {
    h.asked.push([game, day]);
    h.states.push(state);
    return { data: game ? h.day : undefined, error: null, isLoading: false };
  },
}));

const { GameMap, fromToday, leftOf, requestFor, runningShort } = await import('../content/game-map');

// Invented games and days.
const DAYS = ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'];
const cells = (states: HarnessDayState[]) => DAYS.map((day, i) => ({ day, state: states[i]! }));
const game = (over: Partial<HarnessContentGame>): HarnessContentGame => ({
  key: 'g', name: 'G', group: 'daily', state: 'on', ranked: false, what: '', content: 'A list a day', madeIn: 'hand', how: 'Loaded by a person', shares: [], calendar: null, pool: null, questionBank: false, canBuildDays: false, ...over,
});
const map = (): HarnessContentMap => ({
  today: '2026-12-03',
  days: DAYS,
  madeInHq: 3,
  games: [
    game({ key: 'ranked', name: 'Kickoff', group: 'match', ranked: true, madeIn: 'hq', questionBank: true, what: 'The 1v1 quiz match.', content: 'Questions by category', pool: 'Drawn from the question bank' }),
    game({ key: 'zone', name: 'Kickoff 2.0', group: 'match', state: 'beta', ranked: true, pool: 'No calendar' }),
    game({ key: 'lists', name: 'Top Lists', shares: ['Top Lists rooms'], calendar: { cells: cells(['live', 'ready', 'ready', 'none', 'none']), daysLeft: 2, storedThrough: '2026-12-05', limitedBy: 'content' } }),
    game({ key: 'pistas', name: 'Clues', madeIn: 'hq', canBuildDays: true, how: 'Day Builder', calendar: { cells: cells(['live', 'ready', 'ready', 'ready', 'making']), daysLeft: 40, storedThrough: '2027-01-12', limitedBy: 'content' } }),
    game({ key: 'show', name: 'Monday show', group: 'live', madeIn: 'hq', calendar: { cells: [...cells(['off', 'off', 'off', 'off', 'waiting']), { day: '2026-12-14', state: 'none' as const }], daysLeft: 4, storedThrough: null, limitedBy: null } }),
  ],
});
const stored: HarnessContentDay = { game: 'lists', name: 'Top Lists', day: '2026-12-04', stored: true, number: 57, sections: [{ title: 'An invented list', lines: ['First line', 'Second line'] }, { title: 'Its rule', lines: ['One entry each.'] }], languages: ['en', 'ka'], storedAt: '2026-12-01T10:00:00Z' };

beforeEach(() => {
  h.map = map();
  h.mapError = null;
  h.day = stored;
  h.asked = [];
  h.spans = [];
});
afterEach(cleanup);

it('lists every game with what it runs on, who makes it and how much is left', () => {
  render(<GameMap onOpenTab={vi.fn()} />);
  const table = screen.getByRole('table');
  const row = (name: string) => within(table).getAllByRole('rowheader').find((r) => r.querySelector('button')!.textContent === name)!.closest('tr')!;
  expect(row('Kickoff').textContent).toMatch(/Kickoff\s*Ranked.*Questions by category.*In HQ.*Drawn from the question bank.*pool/);
  expect(row('Kickoff 2.0').textContent).toMatch(/Beta.*Coming to HQ/);
  expect(row('Top Lists').textContent).toMatch(/Coming to HQ.*2 days$/);
  expect(row('Clues').textContent).toMatch(/In HQ.*40 days$/);
  expect(row('Monday show').textContent).toMatch(/Next: waits for you$/);
  // The goal the page tracks, and what is about to run out.
  expect(screen.getByText('3 of 5')).toBeTruthy();
  expect(screen.getByText('2 still loaded by hand')).toBeTruthy();
  expect(screen.getByText('Top Lists (2)')).toBeTruthy();
});

it('opens a day beside the table and says what players get', () => {
  const onOpenTab = vi.fn();
  render(<GameMap onOpenTab={onOpenTab} />);
  const panel = () => screen.getByRole('region', { name: 'The game you picked' });
  expect(panel().textContent).toMatch(/Pick a game to make content for it, or a day in the table/);
  fireEvent.click(screen.getByRole('button', { name: 'Top Lists, Friday 4 December: Ready' }));
  expect(h.asked.at(-1)).toEqual(['lists', '2026-12-04']);
  // The day is read again when the map says it changed (a day being made turns ready).
  expect(h.states.at(-1)).toBe('ready');
  expect(panel().textContent).toMatch(/Friday 4 December · tomorrow/);
  expect(panel().textContent).toMatch(/What players get · day 57An invented listFirst lineSecond lineIts ruleOne entry each\./);
  expect(panel().textContent).toMatch(/Written in 2 languages: en, ka\./);
  expect(panel().textContent).toMatch(/Runs on: A list a day\..*Made by: Loaded by a person\..*Shares with: Top Lists rooms\./);

  // A day nothing is stored for.
  h.day = { ...stored, stored: false, sections: [], number: null, languages: [] };
  fireEvent.click(screen.getByRole('button', { name: 'Top Lists, Sunday 6 December: Nothing yet' }));
  expect(panel().textContent).toMatch(/Nothing is stored for this day yet/);

  // A game made in HQ leads to where its days are built; the show to its own tab, without reading a day.
  fireEvent.click(screen.getByRole('button', { name: 'Clues, Monday 7 December: Agents are making it' }));
  expect(panel().textContent).toMatch(/Agents are writing and checking this day now/);
  fireEvent.click(within(panel()).getByRole('button', { name: 'Open the Day Builder' }));
  expect(onOpenTab).toHaveBeenLastCalledWith('runway');
  fireEvent.click(screen.getByRole('button', { name: 'Monday show, Monday 7 December: Waits for you' }));
  expect(h.asked.at(-1)).toEqual([null, null]);
  expect(panel().textContent).toMatch(/used only after someone approves it/);
  fireEvent.click(within(panel()).getByRole('button', { name: 'Open the Monday show' }));
  expect(onOpenTab).toHaveBeenLastCalledWith('show');
  // A later show is not opened as if it were the next one.
  fireEvent.click(screen.getByRole('button', { name: 'Monday show, Monday 14 December: Nothing yet' }));
  expect(within(panel()).queryByRole('button', { name: 'Open the Monday show' })).toBeNull();
  expect(panel().textContent).toMatch(/once the show before it is over/);
  fireEvent.click(screen.getByRole('button', { name: 'Monday show, Thursday 3 December: Not that day' }));
  expect(panel().textContent).toMatch(/The show is on Mondays\./);
});

it('narrows to one kind of game and widens to 30 days', () => {
  render(<GameMap onOpenTab={vi.fn()} />);
  const kinds = screen.getByRole('group', { name: 'Kind of game' });
  expect(within(kinds).getAllByRole('button').map((b) => b.textContent)).toEqual(['All games', 'Matches', 'Daily', 'Live']);
  fireEvent.click(within(kinds).getByRole('button', { name: 'Daily' }));
  expect(screen.getAllByRole('rowheader').map((r) => r.textContent!.replace(/A list a day$/, ''))).toEqual(['Top Lists', 'Clues']);
  fireEvent.click(screen.getByRole('button', { name: '30 days' }));
  expect(h.spans.at(-1)).toBe(30);
});

it('says so while loading and when the games cannot be loaded', () => {
  h.map = undefined;
  const { unmount } = render(<GameMap onOpenTab={vi.fn()} />);
  expect(screen.getByText('Loading the games and their days…')).toBeTruthy();
  unmount();
  h.mapError = new Error('The server did not answer');
  const failed = render(<GameMap onOpenTab={vi.fn()} />);
  expect(screen.getByText('The server did not answer')).toBeTruthy();
  failed.unmount();
  // A refresh that fails keeps the games on screen and warns that they may be old.
  h.map = map();
  render(<GameMap onOpenTab={vi.fn()} />);
  expect(screen.getByRole('table')).toBeTruthy();
  expect(screen.getByRole('status').textContent).toMatch(/last loaded version/);
});

it('works out the small things in plain words', () => {
  expect(fromToday('2026-12-03', '2026-12-03')).toBe('today');
  expect(fromToday('2026-12-03', '2026-12-04')).toBe('tomorrow');
  expect(fromToday('2026-12-03', '2026-12-10')).toBe('in 7 days');
  const m = map();
  expect(runningShort(m).map((g) => g.key)).toEqual(['lists']);
  expect(leftOf(m.games[0]!)).toEqual({ text: 'pool', tone: 'quiet' });
  expect(leftOf(game({ calendar: { cells: [], daysLeft: 1, storedThrough: null, limitedBy: null } }))).toEqual({ text: '1 day', tone: 'bad' });
  expect(leftOf(game({ calendar: { cells: [], daysLeft: 20, storedThrough: null, limitedBy: null } })).tone).toBe('warn');
});

it('lets a person make content for any game: more days, a category or questions, or a request in words', async () => {
  const onOpenTab = vi.fn();
  render(<GameMap onOpenTab={onOpenTab} />);
  const panel = () => screen.getByRole('region', { name: 'The game you picked' });

  // A question game: its categories and questions are made in the Library and In progress.
  fireEvent.click(screen.getByRole('button', { name: 'Kickoff' }));
  expect(panel().textContent).toMatch(/The gameKickoffIn HQThe 1v1 quiz match\./);
  expect(within(panel()).queryByRole('button', { name: 'Make more days now' })).toBeNull();
  fireEvent.click(within(panel()).getByRole('button', { name: 'New category or questions' }));
  expect(onOpenTab).toHaveBeenLastCalledWith('plans');
  fireEvent.click(within(panel()).getByRole('button', { name: 'See its categories' }));
  expect(onOpenTab).toHaveBeenLastCalledWith('library');

  // A game HQ builds days for: one press.
  fireEvent.click(screen.getByRole('button', { name: 'Clues' }));
  fireEvent.click(within(panel()).getByRole('button', { name: 'Make more days now' }));
  expect(h.build.mock.calls.at(-1)![0]).toBe('pistas');
  // The answer is told as it is, also after another game was picked: nothing started is not "all there".
  const { toast } = await import('sonner');
  const answer = h.build.mock.calls.at(-1)![1] as { onSuccess: (r: { built: string[]; ordered: number }) => void };
  answer.onSuccess({ built: [], ordered: 0 });
  expect(vi.mocked(toast.success).mock.calls.at(-1)![0]).toBe('Nothing new was started for Clues: its days are all there or already on their way.');
  answer.onSuccess({ built: ['2026-12-20', '2026-12-21'], ordered: 0 });
  expect(vi.mocked(toast.success).mock.calls.at(-1)![0]).toBe('2 days stored for Clues.');

  // Any game, in words: the request names the game, and too short a one cannot be sent.
  fireEvent.click(screen.getByRole('button', { name: 'Top Lists' }));
  expect(panel().textContent).toMatch(/still loaded by hand/);
  const send = within(panel()).getByRole('button', { name: 'Send to HQ' }) as HTMLButtonElement;
  expect(send.disabled).toBe(true);
  fireEvent.click(within(panel()).getByRole('button', { name: 'A new category' }));
  fireEvent.change(within(panel()).getByRole('textbox'), { target: { value: '  Lists about African football  ' } });
  expect(send.disabled).toBe(false);
  fireEvent.click(send);
  expect(h.create.mock.calls.at(-1)![0]).toEqual({ text: 'For Top Lists: Lists about African football', market: 'all', kind: 'category' });
  fireEvent.click(within(panel()).getByRole('button', { name: 'See what was asked before' }));
  expect(onOpenTab).toHaveBeenLastCalledWith('ideas');
  expect(requestFor('Kickoff', ' more ')).toBe('For Kickoff: more');
});
