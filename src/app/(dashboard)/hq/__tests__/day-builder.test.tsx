import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { HarnessDayGame, HarnessDayRound } from '@/types';

const h = vi.hoisted(() => ({ days: undefined as unknown, daysError: null as unknown, roundsError: null as unknown, rounds: [] as unknown, roundsAsked: [] as Array<[string, boolean]>, build: vi.fn(), policy: vi.fn(), release: vi.fn(), restore: vi.fn() }));
vi.mock('@/hooks', () => ({
  useHarnessDays: () => ({ data: h.days, error: h.daysError }),
  useHarnessDayRounds: (game: string, enabled: boolean) => {
    h.roundsAsked.push([game, enabled]);
    return { data: h.rounds, error: h.roundsError, isLoading: false };
  },
  useBuildDays: () => ({ mutate: h.build, isPending: false }),
  useSetHarnessPolicy: () => ({ mutate: h.policy, isPending: false }),
  useReleaseDayRound: () => ({ mutate: h.release, isPending: false }),
  useRestoreDayRound: () => ({ mutate: h.restore, isPending: false }),
  useHqClock: () => new Date('2026-11-28T10:00:00Z'),
  useSetSeatEmail: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const { DayBuilder, daysReady } = await import('../content/day-builder');

const game = (over: Partial<HarnessDayGame> = {}): HarnessDayGame => ({
  game: 'pistas', label: 'Football Clues', unit: 'footballer', ahead: 21, daysLeft: 11, storedThrough: '2026-12-09', storing: false,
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
  h.daysError = null;
  h.roundsError = null;
  h.rounds = [];
  h.roundsAsked = [];
  h.build.mockClear();
  h.policy.mockClear();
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

it('shows where a game stands and says plainly that nothing reaches players while storing is off', () => {
  h.days = { games: [game()] };
  render(<DayBuilder />);
  const card = screen.getByRole('article', { name: 'Football Clues days' });
  expect(within(card).getByText(/11 days stored after today; the builder keeps 21\. 10 days are missing\./)).toBeTruthy();
  expect(within(card).getByText('enough for 2 days')).toBeTruthy();
  expect(within(card).getByText('Storing days is off.')).toBeTruthy();
  expect(within(card).getByText(/Nothing reaches players/)).toBeTruthy();
  expect(within(card).getByText('Working')).toBeTruthy();
  // Five steps, each with its count.
  expect(['Named', 'Written', 'Checked', 'Translated', 'Ready'].map((label) => within(card).getByText(label).nextElementSibling?.textContent)).toEqual(['4', '3', '2', '1', '23']);
  fireEvent.click(within(card).getByRole('button', { name: 'Turn storing on' }));
  expect(h.policy).toHaveBeenCalledWith({ key: 'days.pistas.store', value: true }, expect.anything());
});

it('offers to turn storing off again, and reports what was built and dropped', () => {
  h.days = { games: [game({ storing: true, daysLeft: 21, rounds: { planned: 0, written: 0, checked: 0, localized: 0, ready: 0 }, readyByDifficulty: { easy: 0, medium: 0, hard: 0 }, builtLately: [{ day: '2026-12-10', at: '2026-11-28T09:30:00Z' }], droppedLately: { count: 2, examples: [{ number: 7, note: 'only 5 of 9 facts could be confirmed', at: '2026-11-28T09:00:00Z' }] } })] };
  render(<DayBuilder />);
  expect(screen.getByText(/Nothing is missing/)).toBeTruthy();
  expect(screen.getByText('Idle')).toBeTruthy();
  expect(screen.getByText(/Built lately: 2026-12-10 \(30m ago\)/)).toBeTruthy();
  expect(screen.getByText('2 rounds were dropped in the last 7 days')).toBeTruthy();
  expect(screen.getByText(/Round 7: only 5 of 9 facts could be confirmed/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Turn storing off' }));
  expect(h.policy).toHaveBeenCalledWith({ key: 'days.pistas.store', value: false }, expect.anything());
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

it('runs the builder now, unless it is paused, and shows nothing when no game is built this way', () => {
  h.days = { games: [game({ agent: 'paused' })] };
  const view = render(<DayBuilder />);
  expect(screen.getByText('Paused')).toBeTruthy();
  expect((screen.getByRole('button', { name: /Run it now/ }) as HTMLButtonElement).disabled).toBe(true);
  h.days = { games: [game({ planning: true })] };
  view.rerender(<DayBuilder />);
  expect(screen.getByText('Choosing footballers')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Run it now/ }));
  expect(h.build).toHaveBeenCalledWith('pistas', expect.anything());
  h.days = { games: [] };
  view.rerender(<DayBuilder />);
  expect(screen.queryByRole('heading', { name: 'Day Builder' })).toBeNull();
});

it('shows the pause for all agents, whatever the builder\'s own switch says', () => {
  h.days = { games: [game({ planning: true })] };
  render(<DayBuilder allPaused />);
  expect(screen.getByText('All agents are paused')).toBeTruthy();
  expect(screen.queryByText('Choosing footballers')).toBeNull();
});

it('says when what it shows could not be refreshed', () => {
  h.days = { games: [game()] };
  h.daysError = new Error('offline');
  h.rounds = [round()];
  h.roundsError = new Error('offline');
  render(<DayBuilder />);
  expect(screen.getAllByText(/Couldn.t refresh/)).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: /Read the rounds/ }));
  expect(screen.getAllByText(/Couldn.t refresh/)).toHaveLength(2);
  // An empty answer that could not be refreshed says so too: for the rounds, and for the section itself.
  h.rounds = [];
  cleanup();
  render(<DayBuilder />);
  fireEvent.click(screen.getByRole('button', { name: /Read the rounds/ }));
  expect(screen.getByText(/No rounds yet/)).toBeTruthy();
  expect(screen.getAllByText(/Couldn.t refresh/)).toHaveLength(2);
  cleanup();
  h.days = { games: [] };
  render(<DayBuilder />);
  expect(screen.getAllByText(/Couldn.t refresh/)).toHaveLength(1);
  // Nothing loaded at all is an error, not an empty section.
  cleanup();
  h.days = undefined;
  render(<DayBuilder />);
  expect(screen.getByRole('alert').textContent).toContain('offline');
});

it('speaks of each game in its own terms', () => {
  h.days = { games: [game({ planning: true }), game({ game: 'ultimo', label: 'Último', unit: 'list', planning: true, perDay: { easy: 2, medium: 2, hard: 1 }, readyByDifficulty: { easy: 4, medium: 5, hard: 1 } })] };
  render(<DayBuilder />);
  expect(within(screen.getByRole('article', { name: 'Football Clues days' })).getByText('Choosing footballers')).toBeTruthy();
  const ultimo = screen.getByRole('article', { name: 'Último days' });
  expect(within(ultimo).getByText('Choosing lists')).toBeTruthy();
  // Two easy, two medium and one hard a day: the one hard list decides.
  expect(within(ultimo).getByText('enough for 1 day')).toBeTruthy();
  expect(screen.getByText(/Built this way so far: Football Clues, Último\./)).toBeTruthy();
  fireEvent.click(within(ultimo).getByRole('button', { name: 'Turn storing on' }));
  expect(h.policy).toHaveBeenCalledWith({ key: 'days.ultimo.store', value: true }, expect.anything());
  // Each step is explained in the game's own terms.
  expect(within(ultimo).getByText('Named').parentElement?.getAttribute('title')).toBe('A list was chosen; nothing is written yet');
  expect(within(screen.getByRole('article', { name: 'Football Clues days' })).getByText('Named').parentElement?.getAttribute('title')).toBe('A footballer was chosen; nothing is written yet');
  // And a day is as many rounds as that game takes.
  cleanup();
  h.days = { games: [game({ storing: true }), game({ game: 'ultimo', label: 'Último', unit: 'list', storing: true, perDay: { easy: 2, medium: 2, hard: 1 } })] };
  render(<DayBuilder />);
  expect(within(screen.getByRole('article', { name: 'Football Clues days' })).getByText(/Whenever 10 rounds of the right mix are ready/)).toBeTruthy();
  expect(within(screen.getByRole('article', { name: 'Último days' })).getByText(/Whenever 5 rounds of the right mix are ready/)).toBeTruthy();
});

it('shows Minuto\'s candidates, and a goal round with its minute and the official record', () => {
  const minuto = game({
    game: 'minuto', label: 'Minuto', unit: 'goal', perDay: { easy: 4, medium: 4, hard: 2 }, readyByDifficulty: { easy: 9, medium: 8, hard: 3 },
    candidatesLeft: { easy: 40, medium: 120, hard: 130 },
  });
  h.days = { games: [minuto] };
  // Invented goals only.
  h.rounds = [
    round({
      id: 'g1', number: 31, difficulty: 'easy', subject: 'Darro Vesk: Club Kavo v Club Lerin, 2019-03-12', note: 'the official record has the same minute', profile: null, facts: [], names: null, georgian: [],
      sources: ['https://en.wikipedia.org/wiki/Kavo_Lerin', 'https://www.uefa.com/match/1/'],
      goal: { line: null, date: '2019-03-12', match: 'Club Kavo 3–2 Club Lerin', competition: 'CL 2019 semi', scorer: 'Darro Vesk', scoreAfter: '1–1', penalty: true, minute: "90+3'", official: { minute: "90+3'", source: 'https://www.uefa.com/match/1/', scorer: 'D. Vesk' } },
    }),
    round({ id: 'g2', number: 32, status: 'dropped', difficulty: 'hard', subject: 'Teo Marn: Club Bex v Club Sor, 2019-05-01', note: "the official minute is not ours (official 66, ours 67: https://www.uefa.com/match/2/)", profile: null, facts: [], names: null, georgian: [], sources: [],
      goal: { line: null, date: '2019-05-01', match: 'Club Bex 1–0 Club Sor', competition: 'CL 2019 final', scorer: 'Teo Marn', scoreAfter: '1–0', penalty: false, minute: "67'", official: null } }),
  ];
  render(<DayBuilder />);
  const card = screen.getByRole('article', { name: 'Minuto days' });
  // Four easy, four medium, two hard: the hard goals decide.
  expect(within(card).getByText('enough for 1 day')).toBeTruthy();
  expect(within(card).getByText(/A day takes 4 easy, 4 medium and 2 hard rounds/)).toBeTruthy();
  expect(within(card).getByText('Written').parentElement?.getAttribute('title')).toBe('Taken from the checked candidates, waiting for the official-record check');
  expect(within(card).queryByLabelText('Minuto duel pool')).toBeNull();
  // 40 easy + 120 medium make 20 days of easy and medium places; the easy ones run out after 10, then medium fills in.
  expect(within(card).getByText(/Goals left to choose from: 40 easy, 120 medium, 130 hard, enough for about 20 more days \(medium goals take the easy places once easy runs out\)\./)).toBeTruthy();
  expect(within(card).getByText(/new candidates are needed soon/)).toBeTruthy();

  fireEvent.click(within(card).getByRole('button', { name: /Read the rounds/ }));
  expect(h.roundsAsked.at(-1)).toEqual(['minuto', true]);
  const ready = screen.getByRole('listitem', { name: 'Round 31' });
  expect(within(ready).getByText(/Club Kavo 3–2 Club Lerin · 2019-03-12 · CL 2019 semi/)).toBeTruthy();
  expect(within(ready).getByText(/Darro Vesk \(penalty\), made it 1–1/)).toBeTruthy();
  expect(within(ready).getByText("90+3'")).toBeTruthy();
  expect(within(ready).getByText(/official record: 90\+3' \(D\. Vesk\)/)).toBeTruthy();
  // The official record's page stands beside its minute (once), then the other pages.
  expect(within(ready).getAllByRole('link').map((a) => (a as HTMLAnchorElement).href)).toEqual(['https://www.uefa.com/match/1/', 'https://en.wikipedia.org/wiki/Kavo_Lerin']);
  expect(within(ready).getByText(/official record: 90\+3'/).querySelector('a')?.getAttribute('href')).toBe('https://www.uefa.com/match/1/');
  // A goal round has no clues and no Georgian to switch to.
  expect(within(ready).queryByRole('button', { name: 'Show the Georgian' })).toBeNull();
  const dropped = screen.getByRole('listitem', { name: 'Round 32' });
  expect(within(dropped).getByText(/Why: the official minute is not ours/)).toBeTruthy();
  // A dropped round does not claim to be waiting for the check it may have failed.
  expect(within(dropped).getByText('no official record attached')).toBeTruthy();
  expect(within(dropped).queryByText('not checked against the official record yet')).toBeNull();
});

it('counts ready medium goals for the easy places once easy has run out', () => {
  const minuto = game({
    game: 'minuto', label: 'Minuto', unit: 'goal', perDay: { easy: 4, medium: 4, hard: 2 }, readyByDifficulty: { easy: 0, medium: 8, hard: 2 },
    candidatesLeft: { easy: 0, medium: 40, hard: 30 }, substitute: true,
  });
  h.days = { games: [minuto] };
  render(<DayBuilder />);
  const card = screen.getByRole('article', { name: 'Minuto days' });
  expect(within(card).getByText('Storing days is off.')).toBeTruthy();
  expect(within(card).getByText(/Nothing reaches players/)).toBeTruthy();
  expect(within(card).getByText('enough for 1 day')).toBeTruthy();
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
