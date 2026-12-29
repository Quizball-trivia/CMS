import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { HarnessDayGame, HarnessDayRound } from '@/types';

const h = vi.hoisted(() => ({ days: undefined as unknown, rounds: [] as unknown, roundsAsked: [] as Array<[string, boolean]>, release: vi.fn(), restore: vi.fn() }));
vi.mock('@/hooks', () => ({
  useHarnessDays: () => ({ data: h.days, error: null }),
  useHarnessDayRounds: (game: string, enabled: boolean) => {
    h.roundsAsked.push([game, enabled]);
    return { data: h.rounds, error: null, isLoading: false };
  },
  useBuildDays: () => ({ mutate: vi.fn(), isPending: false }),
  useSetHarnessPolicy: () => ({ mutate: vi.fn(), isPending: false }),
  useReleaseDayRound: () => ({ mutate: h.release, isPending: false }),
  useRestoreDayRound: () => ({ mutate: h.restore, isPending: false }),
  useHqClock: () => new Date('2026-11-28T10:00:00Z'),
  useSetSeatEmail: () => ({ mutate: vi.fn(), isPending: false }),
  useRefreshAccounts: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const { DayBuilder, daysReady } = await import('../content/day-builder');

const game = (over: Partial<HarnessDayGame> = {}): HarnessDayGame => ({
  game: 'pistas', label: 'Who Am I?', unit: 'footballer', ahead: 21, daysLeft: 11, storedThrough: '2026-12-09', storing: false,
  rounds: { planned: 4, written: 3, checked: 2, localized: 1, ready: 23 }, readyByDifficulty: { easy: 8, medium: 9, hard: 6 }, perDay: { easy: 3, medium: 4, hard: 3 },
  builtLately: [], droppedLately: { count: 0, examples: [] }, planning: false, agent: 'active', ...over,
});
const round = (over: Partial<HarnessDayRound> = {}): HarnessDayRound => ({
  id: 'r1', number: 12, status: 'ready', difficulty: 'hard', subject: 'Arlan Moss', note: 'the checker corrected 1 and removed 1 of 9 facts',
  profile: { confed: 'UEFA', position: 'FW', foot: 'left', born: 1976 }, facts: ['In 1994 I scored in a cup final.', 'I won the league twice.'],
  sources: ['https://en.wikipedia.org/wiki/Arlan', 'javascript:alert(1)'], names: { en: 'Arlan Moss', ka: 'არლან მოსი' }, georgian: ['1994 წელს გოლი გავიტანე.', 'ლიგა ორჯერ მოვიგე.'],
  updatedAt: '2026-11-28T09:00:00Z', ...over,
});

afterEach(() => {
  cleanup();
  h.days = undefined;
  h.rounds = [];
  h.roundsAsked = [];
  h.release.mockClear();
  h.restore.mockClear();
});

it('counts the days the ready rounds make by the difficulty that runs out first', () => {
  expect(daysReady(game())).toBe(2); // 8/3, 9/4, 6/3
  expect(daysReady(game({ readyByDifficulty: { easy: 30, medium: 3, hard: 30 } }))).toBe(0);
  expect(daysReady(game({ readyByDifficulty: { easy: 0, medium: 0, hard: 0 } }))).toBe(0);
  // Minuto once easy has run out: medium goals take the easy places, so 0 easy, 8 medium and 2 hard make a day.
  const minuto = { perDay: { easy: 4, medium: 4, hard: 2 }, readyByDifficulty: { easy: 0, medium: 8, hard: 2 } };
  expect(daysReady(game(minuto))).toBe(0);
  expect(daysReady(game({ ...minuto, substitute: true }))).toBe(1);
  expect(daysReady(game({ ...minuto, readyByDifficulty: { easy: 1, medium: 7, hard: 2 }, substitute: true }))).toBe(1);
  expect(daysReady(game({ ...minuto, readyByDifficulty: { easy: 0, medium: 7, hard: 2 }, substitute: true }))).toBe(0);
});

it('loads the rounds only when a person opens them, and shows the clues, the Georgian and the pages', () => {
  h.days = { games: [game()] };
  h.rounds = [round(), round({ id: 'r2', number: 9, status: 'dropped', subject: 'Teo Varga', note: 'the writer skipped it: two players', profile: null, facts: [], sources: [], names: null, georgian: [] })];
  render(<DayBuilder />);
  expect(h.roundsAsked).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: /Read the rounds/ }));
  expect(h.roundsAsked.at(-1)).toEqual(['pistas', true]);
  expect(screen.getByText(/Keep them inside the team/)).toBeTruthy();
  const ready = screen.getByRole('listitem', { name: 'Round 12' });
  expect(within(ready).getByText('Arlan Moss')).toBeTruthy();
  expect(within(ready).getByText('UEFA · FW · left-footed · born 1976')).toBeTruthy();
  expect(within(ready).getByText('In 1994 I scored in a cup final.')).toBeTruthy();
  expect(within(ready).getByText(/Note: the checker corrected 1/)).toBeTruthy();
  // Only a real https page becomes a link.
  expect(within(ready).getAllByRole('link').map((a) => (a as HTMLAnchorElement).href)).toEqual(['https://en.wikipedia.org/wiki/Arlan']);
  fireEvent.click(within(ready).getByRole('button', { name: 'Show the Georgian' }));
  expect(within(ready).getByText('1994 წელს გოლი გავიტანე.')).toBeTruthy();
  expect(within(ready).queryByText('In 1994 I scored in a cup final.')).toBeNull();
  const dropped = screen.getByRole('listitem', { name: 'Round 9' });
  expect(within(dropped).getByText('Why: the writer skipped it: two players')).toBeTruthy();
  expect(within(dropped).queryByRole('button', { name: 'Show the Georgian' })).toBeNull();
});

it('shows when clashes block Minuto, and lets the owner release a chosen goal (never by itself)', () => {
  const minuto = game({
    game: 'minuto', label: 'Minuto', unit: 'goal', perDay: { easy: 4, medium: 4, hard: 2 }, readyByDifficulty: { easy: 4, medium: 4, hard: 2 }, storing: true,
    candidatesLeft: { easy: 10, medium: 10, hard: 10 },
    blocked: [
      { id: 'b1', number: 41, difficulty: 'medium', subject: 'Darro Vesk: Club Kavo v Club Lerin, 2019-03-12', clashesWith: [44], version: 'a'.repeat(32) },
      { id: 'b4', number: 44, difficulty: 'hard', subject: 'Darro Vesk: Club Bex v Club Sor, 2019-05-01', clashesWith: [41], version: 'b'.repeat(32) },
    ],
    released: [{ id: 'r7', number: 37, difficulty: 'medium', subject: 'Teo Marn: Club Bex v Club Sor, 2019-05-01', note: 'released: by Owner, because…', version: 'c'.repeat(32) }],
  });
  h.days = { games: [minuto] };
  render(<DayBuilder />);
  const panel = screen.getByLabelText('Minuto blocked by clashes');
  expect(within(panel).getByText('Blocked by clashes.')).toBeTruthy();
  expect(within(panel).getByText('clashes with round 44')).toBeTruthy();
  expect(h.release).not.toHaveBeenCalled();
  fireEvent.click(within(panel).getByRole('button', { name: 'Release round 41' }));
  expect(h.release).toHaveBeenCalledWith({ game: 'minuto', id: 'b1', version: 'a'.repeat(32) });
  // A release can be undone, with the version the owner saw.
  const released = screen.getByLabelText('Minuto released goals');
  fireEvent.click(within(released).getByRole('button', { name: 'Undo release of round 37' }));
  expect(h.restore).toHaveBeenCalledWith({ game: 'minuto', id: 'r7', version: 'c'.repeat(32) });
  // Not blocked: no panel.
  cleanup();
  h.days = { games: [{ ...minuto, blocked: null, released: [] }] };
  render(<DayBuilder />);
  expect(screen.queryByLabelText('Minuto blocked by clashes')).toBeNull();
  expect(screen.queryByLabelText('Minuto released goals')).toBeNull();
  // Not decided by the status itself: said plainly, no release offered.
  cleanup();
  h.days = { games: [{ ...minuto, blocked: null, released: [], blockUndecided: true }] };
  render(<DayBuilder />);
  expect(screen.getByText(/worked out at the next build/)).toBeTruthy();
  expect(screen.queryByLabelText('Minuto blocked by clashes')).toBeNull();
});
