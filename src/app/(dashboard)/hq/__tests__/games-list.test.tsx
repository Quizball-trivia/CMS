import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AskCategory, AskedContent, ContentDesk, ContentOffer, HarnessGameLine, HarnessLineMaker } from '@/types';

const h = vi.hoisted(() => ({ desk: vi.fn(), askCategories: vi.fn(), askForContent: vi.fn(), cancelAsked: vi.fn(), buildDays: vi.fn() }));
const sky = vi.hoisted(() => ({ askBuilder: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/lib/sky-shot-api', () => ({ skyShotApi: sky }));
vi.mock('@/services', () => ({ apiClient: {} }));
vi.mock('sonner', () => ({ toast }));
const { daysState, fillsWith, GameListView, GamesDesk, gameTable } = await import('../content/games-list');
const { GameNeeds, needRows } = await import('../content/game-needs');
const { askedTitle, askGroups, categoriesFor, marketsOf, statusOf } = await import('../content/ask-content');

// Invented games, countries and categories.
const AT = '2026-12-24T08:00:00.000Z';
const maker = (over: Partial<HarnessLineMaker> = {}): HarnessLineMaker => ({ key: 'line', name: 'Line', what: 'Makes it.', run: 'agents', state: 'quiet', steps: [], running: 0, done24h: 0, failed24h: 0, lastAt: null, doing: null, reads: [], ...over });
const game = (key: string, over: Partial<HarnessGameLine> = {}, tone: HarnessGameLine['status']['tone'] = 'ok'): HarnessGameLine => ({
  key, name: `Game ${key}`, group: 'daily', state: 'on', content: 'A list', how: '', status: { tone, label: tone, says: `Says ${key}` }, makers: [maker()], unit: ['day', 'days'],
  made: Array.from({ length: 14 }, (_, i) => ({ day: `2026-12-${String(11 + i)}`, n: i === 13 ? 2 : 0 })), byAgents: null, stock: 5, groups: 1, groupWord: ['day', 'days'], lastMadeAt: AT, daysLeft: null, storedThrough: null, sameAs: null, ...over,
});
const offer = (over: Partial<ContentOffer> = {}): ContentOffer => ({ kind: 'questions', order: 'kick-off', unit: ['question', 'questions'], amounts: [10, 20, 40], words: true, markets: null, says: 'Agents write them.', ...over });
const DAYS = offer({ kind: 'days', order: null, unit: ['day', 'days'], amounts: [1, 3, 5], words: false, markets: [{ market: 'aa', left: 3 }], says: 'The list is about its league.' });
const asked = (over: Partial<AskedContent> = {}): AskedContent => ({ id: 'w1', kind: 'questions', game: 'zone-match', market: 'aa', about: 'Moon keepers', category: 'Moon League', unit: ['question', 'questions'], wanted: 20, made: 12, ready: 9, out: 2, days: [], held: 0, plain: 0, status: 'writing', by: 'Tester', at: AT, ...over });
const desk = (over: Partial<ContentDesk> = {}): ContentDesk => ({
  games: {
    'zone-match': { name: 'Kick Off', keeps: null, offer: offer() },
    ten: { name: 'Ten', keeps: 30, offer: DAYS },
    spin: { name: 'Spin', keeps: null, offer: offer({ kind: null, order: null, amounts: [], words: false, markets: [], says: 'Its prizes are balanced.' }) },
  },
  markets: [{ code: 'aa', name: 'Moonland' }, { code: 'bb', name: 'Starland' }], asked: [], ...over,
});
const category = (id: string, over: Partial<AskCategory> = {}): AskCategory => ({ id, name: `${id} league`, home: null, only: false, questions: 5, ...over });
const wrap = (what: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{what}</QueryClientProvider>);

beforeEach(() => {
  for (const f of [...Object.values(h), ...Object.values(sky), ...Object.values(toast)]) f.mockReset();
  h.desk.mockResolvedValue(desk());
  h.askCategories.mockResolvedValue({ categories: [category('sun'), category('moon', { home: 'aa' }), category('star', { home: 'bb', only: true })] });
});
afterEach(cleanup);

describe('the table of games', () => {
  it('puts what needs a look first, then every kind of game with the one that runs out first on top', () => {
    const table = gameTable([game('a', { daysLeft: 40 }), game('b', { daysLeft: 9 }), game('c', {}, 'stuck'), game('d', { group: 'solo' }), game('e', { sameAs: 'a' })]);
    expect(table.map((g) => [g.title, g.games.map((x) => x.key)])).toEqual([['Needs a look', ['c']], ['Daily games', ['b', 'a']], ['Friends and solo', ['d']]]);
    expect(table[1]!.games[1]!.also.map((x) => x.key)).toEqual(['e']);
  });

  it('says how the days stand against those HQ keeps ready', () => {
    expect(daysState({ daysLeft: null }, 30)).toBeNull();
    expect(daysState({ daysLeft: 30 }, 30)).toEqual({ low: false, tone: 'green' });
    expect(daysState({ daysLeft: 20 }, 30)).toEqual({ low: true, tone: 'green' });
    expect(daysState({ daysLeft: 12 }, 30)).toEqual({ low: true, tone: 'amber' });
    expect(daysState({ daysLeft: 3 }, 30)).toEqual({ low: true, tone: 'red' });
    expect(daysState({ daysLeft: 10 }, null)).toEqual({ low: false, tone: 'amber' });
  });

  it('says who fills a game', () => {
    expect(fillsWith(game('a', { daysLeft: 3 }), 30)).toEqual({ alone: true, says: 'Keeps 30 days ready' });
    expect(fillsWith(game('a', { daysLeft: 3 }), null)).toEqual({ alone: false, says: 'Added by hand' });
    expect(fillsWith(game('a'), null)).toEqual({ alone: true, says: 'Added automatically' });
    expect(fillsWith(game('a', { makers: [maker({ run: 'person' }), maker({ state: 'off' })] }), null)).toEqual({ alone: false, says: 'Paused' });
    expect(fillsWith(game('a', { makers: [maker({ key: 'hand', run: 'person' }), maker({ state: 'off' })] }), null)).toEqual({ alone: false, says: 'Added by hand' });
    // Not read yet is not the same as nobody.
    expect(fillsWith(game('a', { daysLeft: 3 }), undefined)).toBeNull();
    expect(fillsWith(game('a', { daysLeft: 3, makers: [maker({ state: 'off' })] }), null)).toEqual({ alone: false, says: 'Paused' });
    expect(fillsWith(game('a', { daysLeft: 3, makers: [maker({ run: 'person' })] }), 30)).toEqual({ alone: true, says: 'Keeps 30 days ready' });
    expect(fillsWith(game('a', { makers: [maker({ onlyAnswers: true })] }), null)).toEqual({ alone: false, says: 'Right answers added automatically' });
    expect(fillsWith(game('a', { makers: [maker({ key: 'show' })] }), null)).toEqual({ alone: true, says: 'Made automatically, needs approval' });
  });

  it('opens a game, and one named under another, and warms it up when it is pointed at', () => {
    const [open, point] = [vi.fn(), vi.fn()];
    wrap(<GameListView data={{ at: AT, paused: false, games: [game('a'), game('e', { sameAs: 'a' })] }} onOpen={open} onPoint={point} />);
    expect(screen.getByText('2 today')).toBeTruthy();
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'Game a' }).closest('li')!);
    expect(point).toHaveBeenCalledWith('a');
    fireEvent.click(screen.getByRole('button', { name: 'Game e' }));
    fireEvent.click(screen.getByRole('button', { name: 'Game a' }));
    expect(open.mock.calls).toEqual([['e'], ['a']]);
  });

  it('fills a game that is short with one click, and offers it for no other', async () => {
    h.buildDays.mockResolvedValue({ built: ['2027-01-01', '2027-01-02'], ordered: false });
    wrap(<GamesDesk now={Date.parse(AT)} onOpen={vi.fn()} data={{ at: AT, paused: false, games: [game('ten', { daysLeft: 20 }), game('zone-match', { group: 'match' })] }} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Fill Game ten now' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Game ten: 2 new days are in the game.'));
    expect(h.buildDays).toHaveBeenCalledWith('ten');
  });

  it('says what the filling did, also when the button is gone by then', async () => {
    let done = (_: unknown) => {};
    h.buildDays.mockReturnValue(new Promise((ok) => { done = ok; }));
    const one = (daysLeft: number) => <GameListView data={{ at: AT, paused: false, games: [game('ten', { daysLeft })] }} desk={desk()} onOpen={vi.fn()} />;
    const client = new QueryClient();
    const page = render(<QueryClientProvider client={client}>{one(20)}</QueryClientProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Fill Game ten now' }));
    page.rerender(<QueryClientProvider client={client}>{one(40)}</QueryClientProvider>);
    expect(screen.queryByRole('button', { name: 'Fill Game ten now' })).toBeNull();
    done({ built: [], ordered: false });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Game ten: no day could be added now')));
  });

  it('keeps the table when who fills it could not be read, says so and tries again', async () => {
    h.desk.mockRejectedValue(new Error('No connection'));
    wrap(<GamesDesk now={Date.parse(AT)} onOpen={vi.fn()} data={{ at: AT, paused: false, games: [game('ten', { daysLeft: 3 })] }} />);
    await screen.findByRole('alert', {}, { timeout: 4000 });
    expect(screen.getByRole('button', { name: 'Game ten' })).toBeTruthy();
    expect(screen.queryByText('Added by hand')).toBeNull();
    h.desk.mockResolvedValue(desk());
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Keeps 30 days ready')).toBeTruthy();
  });
});

describe('asking for content', () => {
  const page = () => wrap(<GamesDesk now={Date.parse(AT)} onOpen={vi.fn()} data={{ at: AT, paused: false, games: [game('zone-match', { group: 'match' }), game('ten', { daysLeft: 40 }), game('spin', { group: 'solo' })] }} />);

  it('asks for questions for one country, in its own category', async () => {
    h.askForContent.mockResolvedValue(asked());
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Ask for content in Game zone-match' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Ask for content' }));
    fireEvent.change(dialog.getByLabelText('Which players get it'), { target: { value: 'aa' } });
    fireEvent.change(dialog.getByLabelText('What it is about'), { target: { value: '  Moon keepers ' } });
    expect(await dialog.findByRole('option', { name: 'moon league' })).toBeTruthy();
    expect(dialog.queryByRole('option', { name: 'star league' })).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: '40' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Hard' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Make 40 questions' }));
    await waitFor(() => expect(h.askForContent).toHaveBeenCalledWith({ game: 'zone-match', market: 'aa', amount: 40, about: 'Moon keepers', difficulty: 'hard' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('for the solo games of one country there is no category to choose: only its players get them', async () => {
    h.askForContent.mockResolvedValue(asked());
    const d = desk();
    h.desk.mockResolvedValue({ ...d, games: { ...d.games, 'zone-match': { ...d.games['zone-match']!, offer: { ...d.games['zone-match']!.offer, alone: true } } } });
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Ask for content in Game zone-match' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Ask for content' }));
    fireEvent.change(dialog.getByLabelText('What it is about'), { target: { value: 'Moon keepers' } });
    expect(dialog.getByLabelText('Category')).toBeTruthy();
    fireEvent.change(dialog.getByLabelText('Which players get it'), { target: { value: 'aa' } });
    fireEvent.change(dialog.getByLabelText('What it is about'), { target: { value: 'Moon keepers' } });
    expect(dialog.queryByLabelText(/Category/)).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: 'Make 20 questions' }));
    await waitFor(() => expect(h.askForContent).toHaveBeenCalledWith({ game: 'zone-match', market: 'aa', amount: 20, about: 'Moon keepers', difficulty: 'mixed' }));
  });

  it('needs a category when the questions are for everybody', async () => {
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Ask for content in Game zone-match' }));
    fireEvent.change(await screen.findByLabelText('What it is about'), { target: { value: 'Moon keepers' } });
    const send = () => screen.getByRole('button', { name: 'Make 20 questions' }) as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    expect(screen.getByText('Choose a category.')).toBeTruthy();
    await screen.findByRole('option', { name: 'sun league' });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'sun' } });
    expect(send().disabled).toBe(false);
  });

  it('asks for days about a country, never more than are left, and keeps the window open when it was not sent', async () => {
    h.askForContent.mockRejectedValue(new Error('No connection'));
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Ask for content in Game ten' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.queryByLabelText('What it is about')).toBeNull();
    fireEvent.change(dialog.getByLabelText('About which country'), { target: { value: 'aa' } });
    expect(dialog.getByRole('option', { name: 'Moonland (3 days possible)' })).toBeTruthy();
    expect(dialog.queryByRole('option', { name: /Starland/ })).toBeNull();
    expect(within(dialog.getByRole('group', { name: 'How many days' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['1', '3']);
    fireEvent.click(dialog.getByRole('button', { name: 'Make 3 days' }));
    await waitFor(() => expect(h.askForContent).toHaveBeenCalledWith({ game: 'ten', market: 'aa', amount: 3 }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('says why a game has nothing to ask for', async () => {
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Ask for content' }));
    fireEvent.change(await screen.findByLabelText('Game'), { target: { value: 'spin' } });
    expect(screen.getByText(/Its prizes are balanced/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Make/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ask for content in Game spin' })).toBeNull();
  });

  it('shows what was asked for, and cancels what still runs', async () => {
    h.desk.mockResolvedValue(desk({ asked: [asked({ id: 'w2', kind: 'days', game: 'ten', about: '', category: null, unit: ['day', 'days'], wanted: 3, made: 3, ready: 3, out: 0, days: ['2027-01-04', '2027-01-06', '2027-01-08'], plain: 1, status: 'done' }), asked()] }));
    h.cancelAsked.mockResolvedValue(asked({ status: 'cancelled' }));
    page();
    const running = (await screen.findByText('Moon keepers')).closest('li')!;
    expect(running.textContent).toContain('Kick Off · for Moonland · Moon League · asked by Tester');
    expect(running.textContent).toContain('9 of 20 in the game, 1 being checked, 2 removed');
    const done = screen.getByText('3 days about Moonland').closest('li')!;
    expect(done.textContent).toContain('4 Jan, 6 Jan, 8 Jan. 1 of them ordinary: nothing about Moonland was left');
    expect(within(done).queryByRole('button', { name: /^Cancel/ })).toBeNull();
    fireEvent.click(within(running).getByRole('button', { name: 'Cancel: Moon keepers' }));
    await waitFor(() => expect(h.cancelAsked).toHaveBeenCalledWith('w1'));
  });
});

describe('what the window offers', () => {
  it('sorts the games by what can be asked for, and the categories by whose they are', () => {
    expect(askGroups(desk()).map((g) => [g.title, g.games.map((x) => x.key)])).toEqual([['New questions', ['zone-match']], ['Days about a country', ['ten']], ['Nothing to ask for', ['spin']]]);
    expect(marketsOf(DAYS, desk().markets)).toEqual([{ code: 'aa', name: 'Moonland', left: 3 }]);
    expect(marketsOf(offer(), desk().markets).map((m) => m.left)).toEqual([null, null]);
    const all = [category('sun'), category('moon', { home: 'aa' }), category('star', { home: 'bb', only: true })];
    const ids = (market: string | null) => { const c = categoriesFor(all, market); return [c.own.map((x) => x.id), c.others.map((x) => x.id)]; };
    expect(ids('aa')).toEqual([['moon'], ['sun']]);
    expect(ids('bb')).toEqual([['star'], ['sun', 'moon']]);
    expect(ids(null)).toEqual([[], ['sun', 'moon']]);
  });

  it('does not call it finished when no more was found', () => {
    expect(statusOf({ kind: 'people', status: 'done', ready: 4, wanted: 10 })).toBe('No more found: 4 of 10');
    expect(statusOf({ kind: 'questions', status: 'done', ready: 4, wanted: 10 })).toBe('Finished: 4 of 10');
    expect(statusOf({ kind: 'days', status: 'done', ready: 10, wanted: 10 })).toBe('Finished');
    expect(askedTitle(asked({ kind: 'days', wanted: 1, unit: ['day', 'days'] }), 'Moonland')).toBe('1 day about Moonland');
  });
});

describe('what every game needs', () => {
  const need = (key: 'made' | 'checked' | 'answers' | 'reports', state: 'ok' | 'missing' | 'none', says = `${key} ${state}`) => ({ key, state, says });
  const whole = [need('made', 'ok'), need('checked', 'ok'), need('answers', 'none'), need('reports', 'ok')];

  it('lists each open game once, the one that lacks most first, and counts the gaps', () => {
    const games = [
      game('full', { needs: whole }), game('bare', { needs: [need('made', 'ok'), need('checked', 'missing'), need('answers', 'none'), need('reports', 'missing', 'No button')] }),
      game('copy', { needs: whole, sameAs: 'full' }), game('gone', { needs: whole, state: 'retired' }), game('unknown'),
    ];
    expect(needRows(games).map((g) => g.key)).toEqual(['bare', 'full']);
    const onOpen = vi.fn();
    render(<GameNeeds games={games} onOpen={onOpen} />);
    expect(screen.getByText('1 of 2 have everything. Missing: a checker in 1, a report button in 1. A new game appears here by itself.')).toBeTruthy();
    expect(within(screen.getAllByRole('row')[1]!).getByText('No button')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Game bare' }));
    expect(onOpen).toHaveBeenCalledWith('bare');
  });

  it('stays away while the server does not know', () => {
    const { container } = render(<GameNeeds games={[game('unknown')]} onOpen={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });
});
