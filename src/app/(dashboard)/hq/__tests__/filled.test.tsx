import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HarnessGameLine, HarnessGameLineDetail, HarnessMade } from '@/types';
import { filledBy, otherGames } from '../content/filled';
import { MadeFilters, MadeList } from '../content/made';

// HQ → Content → Questions: the games no agent wrote for that day. Invented games and questions.

const NOW = Date.parse('2027-03-04T10:00:00Z');
const line = (key: string, name: string, today: number, over: Partial<HarnessGameLine> = {}): HarnessGameLine => ({
  key, name, made: [{ day: '2027-03-03', n: 9 }, { day: '2027-03-04', n: today }], unit: ['spin', 'spins'], sameAs: null, lastMadeAt: '2027-03-04T08:00:00Z', daysLeft: null,
  makers: [{ key: 'm', name: 'Nightly spin maker', run: 'outside', state: 'today', steps: [], reads: [] }], ...over,
}) as unknown as HarnessGameLine;

const h = vi.hoisted(() => ({ made: undefined as unknown, lines: undefined as unknown, game: undefined as unknown, failed: null as unknown }));
vi.mock('../content/take-out', async (load) => ({ ...(await load<object>()), TakeOut: () => null, useQuestionByHand: () => ({ data: undefined }) }));
vi.mock('../content/marks', async (load) => ({ ...(await load<object>()), MarkItem: () => null }));
vi.mock('@/hooks', async (load) => ({
  ...(await load<object>()),
  useHarnessMade: () => ({ data: h.made, error: null, hasNextPage: false, refetch: vi.fn() }), useHarnessMadeTexts: () => ({ data: undefined }),
  useHarnessGameLines: () => ({ data: h.lines, error: h.failed, refetch: vi.fn() }), useHarnessGameLine: () => ({ data: h.game, error: null, isPlaceholderData: false }),
}));
afterEach(cleanup);

const wrote: HarnessMade['games'] = [{ key: 'moon-quiz', name: 'Moon Quiz', n: 4, live: 1 }];
const games = [line('moon-quiz', 'Moon Quiz', 4), line('star-spin', 'Star Spin', 12), line('comet', 'Comet Chain', 0), line('ranked', 'Old Moon', 4), line('party', 'Moon Party', 4, { sameAs: 'ranked' })];

describe('the games no agent wrote for', () => {
  it('has every other game once, what a program filled that day apart from the quiet ones', () => {
    const { filled, quiet } = otherGames(wrote, games, '2027-03-04');
    expect([filled.map((g) => [g.key, g.n]), quiet.map((g) => g.key)]).toEqual([[['star-spin', 12]], ['comet']]);
    expect(otherGames(wrote, games, '2027-03-03').filled.map((g) => g.key)).toEqual(['comet', 'star-spin']);
    // Older than what is counted: not known, never "nothing new".
    expect(otherGames(wrote, games, '2027-01-01').quiet.map((g) => g.n)).toEqual([null, null]);
  });
  it('says who fills a game, and who only adds answers', () => {
    const makers = [...games[1]!.makers, { ...games[1]!.makers[0]!, name: 'Answer finder', onlyAnswers: true as const }];
    expect(filledBy({ makers, lastMadeAt: null, daysLeft: 1 }, NOW)).toBe('Made by: Nightly spin maker. New right answers are added by: Answer finder. 1 day ready.');
    expect(filledBy({ makers: makers.slice(1), lastMadeAt: null, daysLeft: null }, NOW)).toBe('New right answers are added by: Answer finder.');
    expect(filledBy({ makers: [{ ...makers[0]!, state: 'off' }], lastMadeAt: null, daysLeft: null }, NOW)).toBe('Its maker is switched off.');
    expect(filledBy({ makers: [{ ...games[1]!.makers[0]!, lastAt: '2027-03-04T09:00:00Z' }], lastMadeAt: null, daysLeft: null }, NOW)).toBe('Made by: Nightly spin maker (last ran 1h ago).');
    expect(filledBy({ makers: [], lastMadeAt: null, daysLeft: null }, NOW)).toBe('A person loads it.');
  });
});

describe('the list with every game', () => {
  const page = { day: '2027-03-04', items: [], total: 0, page: 0, counts: { all: 4, moving: 3, live: 1, out: 0, person: 0 }, games: wrote, line: {}, out: [], days: [] };
  const show = (game?: string) => { const [onFilter, onGame] = [vi.fn(), vi.fn()]; h.made = { pages: [page] }; h.lines = { games }; render(<MadeList filter={{ game }} onFilter={onFilter} onGame={onGame} now={NOW} />); return { onFilter, onGame }; };
  it('offers all of them in the filter, and those a program filled under the list', () => {
    const { onFilter } = show();
    const select = within(screen.getByRole('combobox', { name: 'Game' }));
    expect(select.getAllByRole('option').map((o) => o.textContent)).toEqual(['Every game', 'Moon Quiz (4)', 'Star Spin (12 spins)', 'Comet Chain', 'Moon Party: same as Kick Off']);
    fireEvent.change(screen.getByRole('combobox', { name: 'Game' }), { target: { value: 'party' } });
    expect(onFilter).toHaveBeenCalledWith({ game: 'ranked', state: undefined });
    fireEvent.click(screen.getByRole('button', { name: 'Star Spin 12 spins' }));
    expect(onFilter).toHaveBeenCalledWith({ game: 'star-spin' });
  });
  it('says that it is loading or could not load, not that there is none', () => {
    h.made = { pages: [page] }; h.lines = undefined;
    const list = () => <MadeList filter={{ game: 'star-spin' }} onFilter={vi.fn()} onGame={vi.fn()} now={NOW} />;
    const shown = render(list());
    expect([screen.getByText('Loading…') !== null, screen.queryByText('None like this on that day.')]).toEqual([true, null]);
    h.failed = new Error('no'); shown.rerender(list());
    expect(screen.queryByText('None like this on that day.')).toBeNull();
    expect(screen.getByRole('button', { name: /again|retry/i })).toBeTruthy();
    h.failed = null;
  });
  it('has no steps to filter by for a game without them, and drops that filter when one is picked', () => {
    h.lines = { games };
    const onFilter = vi.fn();
    const shown = render(<MadeFilters data={page as unknown as HarnessMade} filter={{ state: 'out' }} onFilter={onFilter} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Game' }), { target: { value: 'star-spin' } });
    expect(onFilter).toHaveBeenCalledWith({ game: 'star-spin', state: undefined });
    shown.rerender(<MadeFilters data={page as unknown as HarnessMade} filter={{ game: 'star-spin' }} onFilter={onFilter} />);
    expect(screen.queryByRole('group', { name: 'Which questions' })).toBeNull();
  });
  it('shows what a program-filled game asks, who fills it, and the way to all of it', () => {
    h.game = { ...games[1], at: '', problems: [], recipe: null, shelves: [{ key: 'spins', title: 'Spins', groups: [{ key: 'gold', name: 'Gold' }] }], first: { shelf: 'spins', group: 'gold', page: { total: 1, items: [{ id: 's1', title: 'Ollo Rovers and Brindle Town', lines: [{ text: 'Zed Quill', mark: 'right' }], tags: [], sources: [], missing: [], note: '', madeBy: '', madeAt: null, live: true }] } } } as unknown as HarnessGameLineDetail;
    const { onGame } = show('star-spin');
    expect(screen.getByText('Star Spin: 12 spins added today')).toBeTruthy();
    expect([screen.getByText('Ollo Rovers and Brindle Town'), screen.getByText('Zed Quill'), screen.getByText('What it asks now: Spins, Gold')]).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Everything in Star Spin' }));
    expect(onGame).toHaveBeenCalledWith('star-spin');
  });
});
