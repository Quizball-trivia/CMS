import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AskedContent, ContentDesk, CountryCategory, CountryGame, CountryLocal, CountryRow, CountryView } from '@/types';

const h = vi.hoisted(() => ({ countries: vi.fn(), country: vi.fn(), countryGame: vi.fn(), setCountryLevels: vi.fn(), desk: vi.fn(), countryAsked: vi.fn(), askCategories: vi.fn(), askForContent: vi.fn(), cancelAsked: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/lib/sky-shot-api', () => ({ skyShotApi: {} }));
vi.mock('@/services', () => ({ apiClient: {} }));
vi.mock('sonner', () => ({ toast }));
const { Countries } = await import('../content/countries');
const { aboutRows, footballOf, hasLocal, ideasFor, inSentence, isNation, likedMore, whyClosed } = await import('../content/countries-local');
const { against, inOrder, likingOf, ofHundred, usualChance, withLevel } = await import('../content/countries-plan');

// Invented countries and categories.
const AT = '2026-12-25T10:00:00Z';
const none = { offered: 0, picked: 0, banned: 0, answered: 0, correct: 0, plays: 0 };
const row = (key: string, name: string, over: Partial<CountryRow> = {}): CountryRow => ({
  key, name, home: null, questions: 40, level: 'normal', by: null, setAt: null, chance: 0.36, people: 50, worldCup: null, orderable: true,
  ...none, offered: 200, picked: 50, answered: 100, correct: 60, everyone: { ...none, offered: 1000, picked: 250, answered: 900, correct: 500 }, ...over,
});
const kickOff = (over: Partial<CountryGame> = {}): CountryGame => ({
  at: AT, code: 'aa', key: 'zone-match', name: 'Kick Off', days: 28, counted: 28, steer: 'category', offered: 14,
  rows: [
    row('cup', 'Galaxy Cup', { worldCup: 'card', chance: 1 }),
    row('part', 'Galaxy Cup of 3020', { worldCup: 'part', home: 'aa', chance: 0.1 }),
    row('moon', 'Moon League', { home: 'aa', picked: 90 }),
    row('star', 'Star League', { home: 'bb', level: 'never', by: 'Tester', chance: 0 }),
    row('sun', 'Sun League', { picked: 20 }),
  ],
  ...over,
});
const game = (key: string, name: string, share: number, over: Partial<CountryView['games'][number]> = {}): CountryView['games'][number] => ({ key, name, people: 20, plays: 100, share, everyone: 0.2, steer: null, why: 'Everybody gets the same puzzle.', changed: 0, ...over });
const view = (code: string, name: string, over: Partial<CountryView> = {}): CountryView => ({
  at: AT, code, name, days: 28, counted: 28, people: 300, share: 0.3,
  games: [game('zone-match', 'Kick Off', 0.6, { steer: 'category', changed: 1 }), game('chain', 'Name Chain', 0.4)], orders: [], own: [], ...over,
});
const list = { at: AT, days: 28, counted: 28, countries: [{ code: 'aa', name: 'Moonland', countries: ['AA'], people: 300, share: 0.75, changed: 1, orders: 0 }, { code: 'bb', name: 'Starland', countries: ['BB', 'BC'], people: 100, share: 0.25, changed: 0, orders: 0 }] };

const questions = { kind: 'questions', order: 'kick-off', unit: ['question', 'questions'], amounts: [10, 20, 40], words: true, markets: null, says: 'Agents write them.' };
const desk = (asked: object[] = []) => ({ games: { 'zone-match': { name: 'Kick Off', keeps: null, offer: questions } }, markets: [{ code: 'aa', name: 'Moonland' }, { code: 'bb', name: 'Starland' }], asked });

const onOpen = vi.fn();
const show = (props: { code?: string; game?: string } = {}) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Countries code={props.code ?? null} game={props.game ?? null} onOpen={onOpen} /></QueryClientProvider>);
const line = (name: string) => screen.getByText(name).closest('li')!;
const pressed = (name: string, level: string) => within(line(name)).getByRole('button', { name: level }).getAttribute('aria-pressed');

beforeEach(() => {
  for (const f of [...Object.values(h), onOpen, toast.success, toast.error]) f.mockReset();
  h.countries.mockResolvedValue(list);
  h.desk.mockResolvedValue(desk());
  h.countryAsked.mockResolvedValue({ asked: [], peopleLately: false });
  h.askCategories.mockResolvedValue({ categories: [{ id: 'moon', name: 'Moon League', home: 'aa', only: false }] });
  h.country.mockImplementation((code: string) => Promise.resolve(view(code, code === 'aa' ? 'Moonland' : 'Starland')));
  h.countryGame.mockImplementation((code: string) => Promise.resolve(kickOff({ code })));
});
afterEach(cleanup);

// Only one part of a country is on screen; most of these tests read the others.
configure({ defaultHidden: true });

describe('what a country plays', () => {
  it('opens on the biggest country and its biggest game that can be steered', async () => {
    show();
    expect(await screen.findByRole('heading', { name: 'Moonland' })).toBeTruthy();
    expect(await screen.findByText(/people in 28 days, 30 of every 100 players\. This number includes guests\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Kick Off/ }).getAttribute('aria-pressed')).toBe('true');
    expect(await screen.findByText('About Moonland')).toBeTruthy();
    expect(h.countryGame).toHaveBeenCalledWith('aa', 'zone-match', 28);
    // Once for all of them, not on every line.
    expect(screen.getByText(/each one comes up in 36 of 100 matches/)).toBeTruthy();
    expect(within(line('Moon League')).queryByText(/of 100 matches/)).toBeNull();
  });

  it('puts the country and the game in the address', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: /^Name Chain/ }));
    expect(onOpen).toHaveBeenCalledWith('aa', 'chain');
    fireEvent.click(screen.getByRole('button', { name: /^Starland/ }));
    expect(onOpen).toHaveBeenCalledWith('bb', null);
  });

  it('lists every country at once, and keeps the choice in place while the next one is read', async () => {
    const many = Array.from({ length: 19 }, (_, i) => ({ code: `c${i}`, name: `Land ${i}`, countries: ['AA', 'BB'], people: 100 - i, share: 0.05, changed: 0, orders: 0 }));
    h.countries.mockResolvedValue({ ...list, countries: many });
    h.country.mockImplementation((code: string) => (code === 'c18' ? new Promise(() => undefined) : Promise.resolve(view(code, 'Land 0'))));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const page = (code: string) => <QueryClientProvider client={client}><Countries code={code} game={null} onOpen={onOpen} /></QueryClientProvider>;
    const { rerender } = render(page('c0'));
    const all = within(await screen.findByRole('navigation', { name: 'Countries' })).getAllByRole('button');
    expect(all).toHaveLength(19);
    const choice = screen.getByRole('combobox', { name: 'Country' });
    fireEvent.click(all[18]!);
    expect(onOpen).toHaveBeenCalledWith('c18', null);
    rerender(page('c18'));
    expect(await screen.findByRole('heading', { name: 'Land 18' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Country' })).toBe(choice);
    expect(screen.queryByText(/people in 28 days/)).toBeNull();
  });

  it('says why a game cannot be steered instead of showing buttons that do nothing', async () => {
    h.countryGame.mockResolvedValue(kickOff({ key: 'chain', name: 'Name Chain', steer: null, offered: null, rows: [] }));
    show({ code: 'aa', game: 'chain' });
    expect(await screen.findByText('Everybody gets the same puzzle.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: /How often/ })).toBeNull();
  });

  it('says that a country could not be loaded', async () => {
    h.country.mockRejectedValue(new Error('No connection'));
    show();
    expect(await screen.findByRole('button', { name: /again|retry/i })).toBeTruthy();
  });
});

describe('showing a country more or less of a category', () => {
  it('changes one at once on screen, then with the new chances', async () => {
    let answer: (g: CountryGame) => void = () => undefined;
    h.setCountryLevels.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    show();
    await screen.findByText('Moon League');
    fireEvent.click(within(line('Moon League')).getByRole('button', { name: 'Much more' }));
    await waitFor(() => expect(pressed('Moon League', 'Much more')).toBe('true'));
    await waitFor(() => expect(h.setCountryLevels).toHaveBeenCalledWith('aa', 'zone-match', { keys: ['moon'], level: 'most' }, 28));
    const after = withLevel(kickOff(), ['moon'], 'most');
    answer({ ...after, rows: after.rows.map((r) => (r.key === 'moon' ? { ...r, chance: 0.9, by: 'Tester' } : r)) });
    expect(await within(line('Moon League')).findByText('In 90 of 100 matches, set by Tester')).toBeTruthy();
  });

  it('puts a change that was not saved back, says so, and keeps a later click', async () => {
    let refuse: (e: Error) => void = () => undefined;
    let answer: (g: CountryGame) => void = () => undefined;
    h.setCountryLevels.mockReturnValueOnce(new Promise((_ok, no) => { refuse = no; })).mockReturnValueOnce(new Promise((ok) => { answer = ok; }));
    show();
    await screen.findByText('Moon League');
    h.countryGame.mockRejectedValue(new Error('No connection'));
    fireEvent.click(within(line('Moon League')).getByRole('button', { name: 'Less' }));
    await waitFor(() => expect(pressed('Moon League', 'Less')).toBe('true'));
    fireEvent.click(within(line('Sun League')).getByRole('button', { name: 'More' }));
    await waitFor(() => expect(pressed('Sun League', 'More')).toBe('true'));
    refuse(new Error('No connection'));
    await waitFor(() => expect(pressed('Moon League', 'Normal')).toBe('true'));
    expect(toast.error).toHaveBeenCalled();
    expect(pressed('Sun League', 'More')).toBe('true');
    await waitFor(() => expect(h.setCountryLevels).toHaveBeenCalledTimes(2));
    answer(withLevel(kickOff(), ['sun'], 'more'));
    await waitFor(() => expect(h.country.mock.calls.length).toBeGreaterThan(1));
    expect([pressed('Sun League', 'More'), pressed('Moon League', 'Normal')]).toEqual(['true', 'true']);
  });

  it('turns up everything of its own that nobody has set, and puts all back to normal', async () => {
    h.setCountryLevels.mockResolvedValue(kickOff());
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Show more about Moonland (2)' }));
    await waitFor(() => expect(h.setCountryLevels).toHaveBeenCalledWith('aa', 'zone-match', { keys: ['part', 'moon'], level: 'more' }, 28));
    fireEvent.click(await screen.findByRole('button', { name: 'All back to normal' }));
    // It asks first, with what will change.
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Back to normal for Moonland?' })).getByRole('button', { name: 'Back to normal' }));
    await waitFor(() => expect(h.setCountryLevels).toHaveBeenLastCalledWith('aa', 'zone-match', expect.objectContaining({ keys: expect.arrayContaining(['star']), level: 'normal' }), 28));
  });

  it('keeps the numbers of each span apart when the days change before the answer comes', async () => {
    let answer: (g: CountryGame) => void = () => undefined;
    h.setCountryLevels.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    h.countryGame.mockImplementation((code: string, _g: string, days: number) => Promise.resolve(kickOff({ code, days, rows: kickOff().rows.map((r) => ({ ...r, questions: days })) })));
    show();
    await screen.findByText('Moon League');
    fireEvent.click(within(line('Moon League')).getByRole('button', { name: 'More' }));
    await waitFor(() => expect(h.setCountryLevels).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: '7 days' }));
    await waitFor(() => expect(line('Moon League').textContent).toContain('7 questions'));
    h.countryGame.mockImplementation((code: string, _g: string, days: number) => Promise.resolve(withLevel(kickOff({ code, days, rows: kickOff().rows.map((r) => ({ ...r, questions: days })) }), ['moon'], 'more')));
    answer(withLevel(kickOff({ days: 28, rows: kickOff().rows.map((r) => ({ ...r, questions: 28 })) }), ['moon'], 'more'));
    await waitFor(() => expect(pressed('Moon League', 'More')).toBe('true'));
    expect(line('Moon League').textContent).toContain('7 questions');
  });

  it('shows no zeros before the first day is counted', async () => {
    h.countries.mockResolvedValue({ ...list, counted: 0 });
    h.country.mockResolvedValue(view('aa', 'Moonland', { counted: 0, people: 0, share: 0, games: [game('zone-match', 'Kick Off', 0, { steer: 'category', everyone: 0 })] }));
    show();
    expect(await screen.findByText(/The first numbers come tonight/)).toBeTruthy();
    expect(screen.queryByText(/\b0 people|\b0%/)).toBeNull();
    expect(await screen.findByRole('button', { name: /^Kick Off/ })).toBeTruthy();
  });

  it('does not offer more of the World Cup card: it is in every match', async () => {
    show();
    await screen.findByText('Galaxy Cup');
    expect(within(within(line('Galaxy Cup')).getByRole('group')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Never', 'Less', 'Always']);
  });

  it('finds a category by name', async () => {
    show();
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Find a category' }), { target: { value: 'sun' } });
    expect(screen.getByText('Sun League')).toBeTruthy();
    expect(screen.queryByText('Moon League')).toBeNull();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find a category' }), { target: { value: 'zzz' } });
    expect(screen.getByText('No category has that name.')).toBeTruthy();
  });
});

describe('content asked for a country', () => {
  it('opens the window with the country and the category of the line it was opened from', async () => {
    h.askForContent.mockResolvedValue({});
    show();
    await screen.findByText('Moon League');
    fireEvent.click(await screen.findByRole('button', { name: 'Make more questions: Moon League' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Ask for content' }));
    expect((dialog.getByLabelText('Which players get it') as HTMLSelectElement).value).toBe('aa');
    fireEvent.change(dialog.getByLabelText('What it is about'), { target: { value: 'The oldest derby of the moon' } });
    fireEvent.click(dialog.getByRole('button', { name: '10' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Make 10 questions' }));
    await waitFor(() => expect(h.askForContent).toHaveBeenCalledWith({ game: 'zone-match', market: 'aa', about: 'The oldest derby of the moon', difficulty: 'mixed', amount: 10, categoryId: 'moon' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('offers more questions only where an order from here is taken', async () => {
    h.countryGame.mockResolvedValue(kickOff({ rows: [row('moon', 'Moon League'), row('sun', 'Sun League', { orderable: false }), row('dust', 'Dust Derby', { orderable: null })] }));
    show();
    expect(await screen.findByRole('button', { name: 'Make more questions: Moon League' })).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: /^Make more questions/ })).toHaveLength(1);
  });

  it('shows only what was asked for this country', async () => {
    const one = { id: 'o1', kind: 'questions', game: 'zone-match', market: 'aa', about: 'Moon keepers', category: 'Moon League', unit: ['question', 'questions'], wanted: 20, made: 12, ready: 9, out: 2, days: [], held: 0, plain: 0, status: 'writing', by: 'Tester', at: AT };
    h.desk.mockResolvedValue(desk([{ ...one, id: 'o2', market: 'bb', about: 'Star keepers' }]));
    h.countryAsked.mockImplementation((market: string) => Promise.resolve({ asked: market === 'aa' ? [one] : [], peopleLately: false }));
    show();
    expect((await screen.findByText('Moon keepers')).closest('li')!.textContent).toContain('Kick Off · Moon League');
    expect(screen.queryByText('Star keepers')).toBeNull();
  });
});

describe('the counting', () => {
  it('counts choices where players choose, else the share of the plays, and says nothing on too few', () => {
    const rows = kickOff().rows;
    expect(likingOf(rows[2], { rows })).toEqual({ here: 0.45, everyone: 0.25, of: 'offers' });
    const played = [row('a', 'A', { offered: 0, picked: 0, plays: 30, everyone: { ...none, plays: 10 } }), row('b', 'B', { offered: 0, picked: 0, plays: 10, everyone: { ...none, plays: 90 } })];
    expect(likingOf(played[0], { rows: played })).toEqual({ here: 0.75, everyone: 0.1, of: 'plays' });
    const few = [row('a', 'A', { offered: 5, picked: 4 })];
    expect(likingOf(few[0], { rows: few }).here).toBeNull();
  });

  it('orders by liking, wrong answers or stock, with the unknown last', () => {
    const rows = [row('a', 'A', { offered: 3 }), row('b', 'B', { picked: 10, questions: 5, correct: 90 }), row('c', 'C', { picked: 100, questions: 90, correct: 10 })];
    expect(inOrder({ rows }, 'liked').map((r) => r.key)).toEqual(['c', 'b', 'a']);
    expect(inOrder({ rows }, 'wrong').map((r) => r.key)).toEqual(['c', 'a', 'b']);
    expect(inOrder({ rows }, 'questions').map((r) => r.key)).toEqual(['b', 'a', 'c']);
  });

  it('calls only a clear difference more or less', () => {
    expect([against(0.3, 0.2), against(0.21, 0.2), against(0.1, 0.2), against(null, 0.2), against(0.02, 0.01)]).toEqual(['more', 'same', 'less', 'same', 'same']);
    expect([ofHundred(0.341), ofHundred(0.001), ofHundred(0)]).toEqual(['34', 'under 1', '0']);
    expect(usualChance(kickOff())).toBe(0.36);
    expect(usualChance({ rows: [row('a', 'A', { chance: null })] })).toBeNull();
  });
});

// What each game has about Moonland, invented like the rest.
const needs = { checked: true, questions: 0, numbers: 0, picture: false, names: false };
const takes = { 'kick-off': true, quiz: true };
const closed = (name: string, over: Partial<CountryCategory> = {}): CountryCategory => ({ id: name, name, state: 'off', questions: 0, bank: 0, needs, takes: { 'kick-off': false, quiz: false }, ...over });
const local = (over: Partial<CountryLocal> = {}): CountryLocal => ({
  at: AT, old: false, days: 30, countries: 1, teams: 1, boards: 12, packs: [{ name: 'Moon walkers', footballers: 120, languages: false }], ahead: { 'grid-daily': 0, tenable: 4, 'football-race': 1, 'shared-player': 0 },
  categories: [
    { id: 'moon', name: 'Moon League', state: 'open', questions: 40, bank: 60, needs, takes },
    closed('Crater Rovers', { bank: 23, needs: { ...needs, checked: false, picture: true, names: true } }),
  ],
  quiz: { 'free-kicks': [{ id: 'moon', name: 'Moon League', questions: 60 }, { id: 'rovers', name: 'Crater Rovers', questions: 23 }], 'party-quiz': [{ id: 'moon', name: 'Moon League', questions: 60 }], 'daily-challenges': [] },
  ...over,
});
const days = (markets: Array<{ market: string; left: number | null }>) => ({ kind: 'days', order: null, unit: ['day', 'days'], amounts: [1, 3], words: false, markets, says: 'A daily puzzle about a country.' });
const fullDesk = () => ({
  ...desk(),
  games: {
    'zone-match': { name: 'Kick Off', keeps: null, offer: questions }, 'party-quiz': { name: 'Party Quiz', keeps: null, offer: { ...questions, order: 'quiz' } },
    pistas: { name: 'Who Am I?', keeps: null, offer: { ...questions, kind: 'people', order: null, unit: ['footballer', 'footballers'], amounts: [5, 10] } },
    'grid-daily': { name: 'Tic Tac Toe', keeps: null, offer: days([{ market: 'aa', left: 7 }]) }, tenable: { name: 'Top 10', keeps: null, offer: days([]) },
    'football-race': { name: 'Horserace', keeps: null, offer: days([{ market: 'aa', left: null }]) }, 'shared-player': { name: 'Played for Both', keeps: null, offer: days([{ market: 'bb', left: null }]) },
  },
}) as unknown as ContentDesk;
const moon = (over: Partial<CountryLocal> = {}, name = 'Moonland') => view('aa', name, { local: local(over), own: [{ id: 'moon', name: 'Moon League', questions: 60, inKickOff: true }] });
const nobody = { asked: [], peopleLately: false };
const wished = (over: Partial<AskedContent> = {}) => ({ id: 'o', kind: 'questions', game: 'zone-match', market: 'aa', about: null, category: 'Sun League', unit: ['question', 'questions'], days: [], held: 0, plain: 0, made: 0, out: 0, by: 'Tester', status: 'writing', at: AT, wanted: 20, ready: 0, ...over }) as unknown as AskedContent;

describe('what each game has about the country', () => {
  const table = (v: CountryView, game: CountryGame = kickOff(), asked: AskedContent[] | null | undefined = []) => new Map(aboutRows(v, fullDesk(), game, asked).map((r) => [r.key, r]));
  const rows = (over: Partial<CountryLocal> = {}, name?: string) => table(moon(over, name));

  it('says good, a little or nothing, and asks only for what can be made', () => {
    const r = rows();
    expect(Object.fromEntries([...r].map(([k, x]) => [k, x.much]))).toEqual({ 'zone-match': 'little', 'football-grid': 'little', auction: 'good', tenable: 'good', 'football-race': 'little', 'shared-player': 'nothing', pistas: 'unknown', 'party-quiz': 'little', 'daily-challenges': 'nothing' });
    expect(r.get('zone-match')!.says).toBe('1 category about Moonland, 40 questions.');
    expect(r.get('zone-match')!.also).toEqual(['Crater Rovers (23 questions): not open yet. It needs a picture and a name in every language. Its questions still have to pass the checks of Kick Off.']);
    expect(r.get('football-grid')!.also).toEqual(['Daily puzzle: none in the next 30 days, 7 boards can be used.']);
    expect(r.get('football-race')!.ask).toEqual({ game: 'football-race', amount: 1 });
    // Nothing is left for these two, so there is no button that ends in a refusal.
    expect([r.get('tenable')!.ask, r.get('shared-player')!.ask, r.get('auction')!.ask]).toEqual([null, null, null]);
    expect(r.get('auction')!.link?.href).toBe('/auction/packs');
  });

  it('shows the planned days of the daily puzzle when no ordinary board is left', () => {
    const grid = (daily: number) => rows({ boards: 0, ahead: { ...local().ahead, 'grid-daily': daily } }).get('football-grid')!;
    expect(grid(4)).toMatchObject({ much: 'little', says: 'No board about Moonland can be played now.', also: ['Daily puzzle: on 4 of the next 30 days, 7 boards can be used.'] });
    expect(grid(0)).toMatchObject({ much: 'nothing', also: [] });
  });

  it('says that no list is left only when that is known, and says when HQ stores no days', () => {
    const empty = moon({ ahead: { 'grid-daily': 0, tenable: 0, 'football-race': 0, 'shared-player': 0 } });
    const full = fullDesk();
    const stopped = 'HQ does not store days for this game now.';
    const off = { ...days([]), kind: null, says: stopped };
    const of = (d: Parameters<typeof aboutRows>[1], key = 'tenable') => aboutRows(empty, d, kickOff(), []).find((r) => r.key === key)!;
    expect(of(full)).toMatchObject({ says: 'Nothing in the next 30 days. No list about Moonland is left to use.', also: [], ask: null });
    const halted = { games: { ...full.games, tenable: { ...full.games.tenable!, offer: off }, 'grid-daily': { ...full.games['grid-daily']!, offer: off } } } as unknown as ContentDesk;
    expect(of(halted)).toMatchObject({ says: 'Nothing in the next 30 days.', also: [stopped], ask: null });
    expect(of(halted, 'football-grid').also).toEqual([`Daily puzzle: none in the next 30 days. ${stopped}`]);
    // Not read again since, or not at all: what is left is not known.
    for (const d of [{ ...full, old: true }, null]) expect(of(d)).toMatchObject({ says: 'Nothing in the next 30 days.', also: [] });
    expect(of({ ...full, old: true }, 'football-grid').also).toEqual(['Daily puzzle: none in the next 30 days.']);
  });

  it('puts questions into a category its people like when none of its own takes them', () => {
    const liked = kickOff({ rows: [row('spain', 'Spain', { home: 'bb', picked: 120 }), row('full', 'Comet Cup', { picked: 110, orderable: false }), row('mars', 'Mars Legends', { home: 'bb', picked: 105 }), row('part', 'Galaxy Cup of 3020', { worldCup: 'part', picked: 100 }), row('sun', 'Sun League', { picked: 90 })] });
    const first = table(moon({ categories: [closed('Crater Rovers')] }), liked).get('zone-match')!;
    // Footballers from Moonland do not belong in what is about another country or the World Cup, and Comet Cup takes no orders from here.
    expect([first.much, first.ask]).toEqual(['nothing', { game: 'zone-match', about: 'Sun League: footballers and clubs from Moonland, their big matches and records', category: { id: 'sun', name: 'Sun League' } }]);
    // With nothing known to be taken, the person chooses in the window.
    const none = table(moon({ categories: [] }), kickOff({ rows: [row('sun', 'Sun League', { picked: 90, orderable: null })] })).get('zone-match')!;
    expect(none.ask).toEqual({ game: 'zone-match', about: 'Footballers and clubs from Moonland, their big matches and records' });
    expect(isNation('Spain') && isNation('England') && !isNation('Sun League')).toBe(true);
  });

  it('counts for each quiz game only what that game can deal', () => {
    const r = rows();
    expect([r.get('party-quiz')!.says, r.get('daily-challenges')!.says]).toEqual(['60 questions about Moonland.', 'Nothing about Moonland yet.']);
    expect(r.get('party-quiz')!.has.map((x) => x.name)).toEqual(['Moon League']);
    // One order fills both, so only one of them has the button.
    expect([r.get('party-quiz')!.ask?.game, r.get('daily-challenges')!.ask, r.get('daily-challenges')!.also]).toEqual(['party-quiz', null, ['Uses Party quiz questions.']]);
    const none = rows({ quiz: { 'free-kicks': [], 'party-quiz': [], 'daily-challenges': [] } });
    expect([none.get('party-quiz')!.name, none.get('party-quiz')!.games, none.get('daily-challenges')!.name, none.get('daily-challenges')!.games]).toEqual(['Party quiz', 1, 'Daily challenges', 1]);
    const lot = [{ id: 'moon', name: 'Moon League', questions: 150 }];
    expect(rows({ quiz: { 'free-kicks': lot, 'party-quiz': lot, 'daily-challenges': lot } }).get('daily-challenges')!.much).toBe('good');
  });

  it('never calls something nothing that could not be read', () => {
    const r = rows({ categories: null, quiz: { 'free-kicks': null, 'party-quiz': null, 'daily-challenges': null } });
    expect([r.get('zone-match')!.much, r.get('party-quiz')!.much, r.get('zone-match')!.ask, r.get('party-quiz')!.ask]).toEqual(['unread', 'unread', null, null]);
    expect(r.get('party-quiz')!.says).toBe('This could not be read just now.');
    // One of them is known to be empty, the other is not known, or a server leaves it out, or all.
    for (const quiz of [{ 'party-quiz': [], 'daily-challenges': null }, { 'free-kicks': [], 'party-quiz': [] }]) {
      const q = rows({ quiz });
      expect([q.get('party-quiz')!.much, q.get('daily-challenges')!.much]).toEqual(['nothing', 'unread']);
    }
    expect(rows({ quiz: undefined }).get('party-quiz')!).toMatchObject({ much: 'unread', says: 'This could not be read just now.', has: [] });
    expect(table(moon(), kickOff(), null).get('pistas')!.also).toEqual(['What was asked for could not be read just now.']);
    expect(table(moon(), kickOff(), [wished({ game: 'pistas', category: null, wanted: 5, ready: 2 })]).get('pistas')!.also).toEqual(['Asked for Moonland in the last 90 days: 5 footballers, 2 ready.']);
    const noDesk = aboutRows(moon(), null, kickOff(), []);
    expect(noDesk).toHaveLength(9);
    expect(noDesk.every((x) => x.ask === null)).toBe(true);
  });

  it('says what the count of footballers covers once the list is full', () => {
    const people = (count: number, orders = 0) => table(moon(), kickOff(), [...Array.from({ length: orders }, (_, i) => wished({ id: `q${i}` })), ...Array.from({ length: count }, (_, i) => wished({ id: `p${i}`, kind: 'people', game: 'pistas', wanted: 5, ready: 1 }))]).get('pistas')!.also;
    // Orders for questions come on top and do not fill it.
    expect(people(199, 50)).toEqual(['Asked for Moonland in the last 90 days: 995 footballers, 199 ready.']);
    expect(people(200)).toEqual(['Asked for Moonland in the last 90 days (newest 200 requests): 1,000 footballers, 200 ready.']);
  });

  it('puts a line for several games where the most played of them stands', () => {
    const order = (games: CountryView['games']) => aboutRows({ ...moon(), games }, fullDesk(), kickOff(), []).map((r) => r.key).slice(0, 3);
    const share = (key: string, v: number) => game(key, key, v);
    expect(order([share('auction', 0.3), share('tenable', 0.2), share('quiz', 0.1), share('free-kicks', 0.05), share('daily-challenges', 0.05)])).toEqual(['auction', 'tenable', 'party-quiz']);
    expect(order([share('auction', 0.3), share('tenable', 0.2), share('quiz', 0.1), share('daily-challenges', 0.25)])).toEqual(['auction', 'daily-challenges', 'tenable']);
    expect(order([share('auction', 0.3), share('tenable', 0.2), share('football-grid', 0.1), share('grid-daily', 0.4)])).toEqual(['football-grid', 'auction', 'tenable']);
  });

  it('knows for each game whether something is about the country, and when it does not know', () => {
    expect([hasLocal(local(), 'football-grid'), hasLocal(local(), 'grid-daily'), hasLocal(local(), 'chain')]).toEqual([true, false, undefined]);
    expect([hasLocal(null, 'football-grid'), hasLocal(undefined, 'football-grid')]).toEqual([null, undefined]);
    // An old read still says what there is, not that there is nothing.
    expect([hasLocal(local({ old: true }), 'football-grid'), hasLocal(local({ old: true }), 'grid-daily')]).toEqual([true, null]);
  });

  it('says of an Auction pack when it can come up, and to whom', () => {
    expect(rows().get('auction')!.says).toBe('“Moon walkers”, 120 footballers. One of the packs that can come up when everybody at the table is from Moonland.');
    const nordic = { countries: 5, teams: 5, packs: [{ name: 'North', footballers: 30, languages: true }] };
    expect(rows(nordic, 'Nordic countries').get('auction')!).toMatchObject({ much: 'little', says: '“North”, 30 footballers. One of the packs that can come up when everybody at the table is from the Nordic countries or plays in their language.' });
  });

  it('writes a group of countries in plural', () => {
    expect([inSentence('Turkey'), inSentence('Arab countries'), inSentence('Rest of Latin America')]).toEqual(['Turkey', 'the Arab countries', 'the rest of Latin America']);
    expect(footballOf('Moonland', { countries: 1, teams: 1 })).toBe('Football in Moonland: its clubs, its league and its national team');
    expect(footballOf('the Isles', { countries: 1, teams: 4 })).toBe('Football in the Isles: its clubs, its league and its national teams');
    expect(rows({ countries: 5, teams: 5 }, 'Nordic countries').get('zone-match')!.ask!.about).toBe('Football in the Nordic countries: their clubs, leagues and national teams');
    expect(rows({ countries: 5, teams: 5 }).get('football-race')!.says).toBe('One of their national teams runs on 1 of the next 30 days.');
    expect(rows().get('football-race')!.says).toBe('Its national team runs on 1 of the next 30 days.');
  });

  it('says everything a closed category waits for, those that lack the same together', () => {
    expect(whyClosed([closed('Dust Derby', { state: 'filling', questions: 12, bank: 40, needs: { checked: true, questions: 18, numbers: 5, picture: true, names: false } })]))
      .toEqual(['Dust Derby (12 questions): not open yet. It needs 18 more questions, 5 questions with a number as the answer and a picture.']);
    // Nothing in Kick Off yet: how many of its questions pass the checks is not known, so it never says that none are missing.
    const unchecked = { ...needs, checked: false };
    expect(whyClosed([closed('A', { bank: 40, needs: unchecked }), closed('B', { bank: 1, needs: { ...unchecked, questions: 29 } }), closed('C', { state: 'bank', bank: 31, needs: unchecked })])).toEqual([
      'A (40 questions) and C (31 questions): not open yet. Their questions still have to pass the checks of Kick Off.',
      'B (1 question): not open yet. It needs at least 29 more questions. Its questions still have to pass the checks of Kick Off.',
    ]);
  });

  it('says each game in a few words, and never more than was read', () => {
    const short = (over: Partial<CountryLocal> = {}, asked: AskedContent[] = []) => Object.fromEntries([...table(moon(over), kickOff(), asked)].map(([k, r]) => [k, r.short]));
    expect(short()).toEqual({
      'zone-match': '1 category, 40 questions', 'football-grid': '12 boards ready. No daily puzzle about it', auction: '120 footballers', tenable: 'Appears on 4 of the next 30 days', 'football-race': 'Appears on 1 of the next 30 days',
      'shared-player': 'Not in the next 30 days', pistas: 'Countries are not counted for this game yet', 'party-quiz': '60 questions', 'daily-challenges': 'Nothing yet',
    });
    const quiz = { 'free-kicks': [], 'party-quiz': [], 'daily-challenges': [] };
    expect(short({ boards: 0, packs: [], categories: [closed('Crater Rovers')], quiz }, [wished({ game: 'pistas', category: null, wanted: 5, ready: 2 })])).toMatchObject({ 'zone-match': 'Nothing yet', 'football-grid': 'Nothing yet', auction: 'Nothing yet', pistas: '5 asked for, 2 ready', 'party-quiz': 'Nothing yet' });
    const written = { ...closed('Crater Rovers'), bank: 90 };
    expect([short({ categories: [written] })['zone-match'], table(moon({ categories: [written] }), kickOff(), []).get('zone-match')!.much]).toEqual(['90 questions written', 'making']);
    expect(short({ boards: 0, ahead: { ...local().ahead, 'grid-daily': 1 }, packs: [{ name: 'A', footballers: 1, languages: false }, { name: 'B', footballers: 30, languages: false }], categories: [] })).toMatchObject({ 'zone-match': 'Nothing yet', 'football-grid': '0 boards ready. 1 daily puzzle about it', auction: '31 footballers in 2 packs' });
    expect(short({ categories: null, quiz: { ...quiz, 'party-quiz': null } })).toMatchObject({ 'zone-match': 'This could not be read just now.', 'party-quiz': 'This could not be read just now.', 'daily-challenges': 'Nothing yet' });
    expect(short({ quiz: undefined })['party-quiz']).toBe('This could not be read just now.');
  });

  it('is left out for an older server and for everywhere else', () => {
    expect(aboutRows(view('aa', 'Moonland'), fullDesk(), kickOff(), [])).toEqual([]);
    expect(ideasFor(view('aa', 'Moonland', { local: null }), fullDesk(), kickOff(), nobody, 0)).toEqual([]);
  });
});

describe('ideas', () => {
  const NOW = Date.parse(AT);
  const game = kickOff({ rows: [
    row('sun', 'Sun League', { picked: 90 }), row('dust', 'Dust Derby', { questions: 12 }), row('ice', 'Ice Cup', { correct: 20 }), row('a', 'A'), row('b', 'B'), row('c', 'C', { questions: 12, level: 'never' }),
  ] });
  const keysOf = (g: CountryGame, asked: AskedContent[] = [], now = NOW, v = moon(), peopleLately = false) => ideasFor(v, fullDesk(), g, { asked, peopleLately }, now).map((i) => i.key);

  it('takes one of each kind first, each with its window filled in', () => {
    const ideas = ideasFor(moon(), fullDesk(), game, nobody, NOW);
    expect(ideas.map((i) => i.key)).toEqual(['liked-sun', 'day-football-grid', 'few-dust', 'hard-ice', 'people']);
    expect(ideas[0]).toMatchObject({ why: 'People here pick Sun League 45 of 100 times. Everywhere it is 25.', ask: { game: 'zone-match', amount: 20, category: { id: 'sun', name: 'Sun League' } } });
    expect(ideas[3]).toMatchObject({ why: 'People in Moonland get 80 of 100 wrong. Everywhere it is 44.', ask: { difficulty: 'easy' } });
  });

  it('never offers a category that takes no order from here', () => {
    for (const orderable of [false, null, undefined]) expect(keysOf({ ...game, rows: game.rows.map((r) => ({ ...r, orderable })) })).toEqual(['day-football-grid', 'people']);
  });

  it('asks for footballers from here only in a category that is about no country', () => {
    const few = (over: Partial<CountryRow>) => ideasFor(moon(), fullDesk(), kickOff({ rows: [row('x', 'Dust Derby', { questions: 12, ...over }), row('a', 'A'), row('b', 'B')] }), nobody, NOW).find((i) => i.key === 'few-x')?.title;
    expect([few({}), few({ home: 'aa' }), few({ home: 'bb' }), few({ worldCup: 'part' })]).toEqual(['Dust Derby, with footballers from Moonland', 'More for Dust Derby', undefined, undefined]);
  });

  it('says of a small category its count and what half of them have, and of footballers only that nobody asked', () => {
    const ideas = ideasFor(moon(), fullDesk(), kickOff({ rows: [row('cup', 'Galaxy Cup', { worldCup: 'card', questions: 900 }), row('x', 'Dust Derby', { questions: 12 }), row('a', 'A'), row('b', 'B')] }), nobody, NOW);
    expect(ideas.find((i) => i.key === 'few-x')!.why).toBe('Dust Derby has only 12 questions. A usual category has 40.');
    expect(ideas.find((i) => i.key === 'people')!.why).toBe('Nobody asked for footballers from Moonland in the last two weeks.');
  });

  it('takes nothing from fewer than 100 offers or answers here', () => {
    const at = (offered: number) => likedMore({ rows: [row('sun', 'Sun League', { offered, picked: offered / 2 })] }).length;
    expect([at(99), at(100)]).toEqual([0, 1]);
    const hard = (answered: number) => keysOf(kickOff({ rows: [row('ice', 'Ice Cup', { answered, correct: 10 })] })).includes('hard-ice');
    expect([hard(99), hard(100)]).toEqual([false, true]);
  });

  it('says nothing is missing from an old read, and nothing about Kick Off when it could not be read', () => {
    expect(keysOf(game, [], NOW, moon({ categories: null }))).toEqual(['day-football-grid', 'people']);
    expect(keysOf(game, [], NOW, moon({ old: true }))).toEqual(['liked-sun', 'few-dust', 'hard-ice', 'people']);
  });

  it('leaves out what was asked for in the last two weeks, and never has more than six', () => {
    expect(keysOf(game, [wished(), wished({ game: 'grid-daily', category: null })])).toEqual(['few-dust', 'hard-ice', 'people']);
    // The list may stop before a wish for footballers; the server says it apart.
    expect(keysOf(game, [], NOW, moon(), true)).not.toContain('people');
    expect(keysOf(game, [wished()], NOW + 15 * 86_400_000)).toContain('liked-sun');
    expect(keysOf(game, [wished({ status: 'cancelled' })])).toContain('liked-sun');
    expect(keysOf(kickOff({ rows: Array.from({ length: 20 }, (_, i) => row(`r${i}`, `League ${i}`, { picked: 100 })) }))).toHaveLength(6);
  });
});

describe('the page about a country', () => {
  beforeEach(() => {
    h.desk.mockResolvedValue(fullDesk());
    h.country.mockResolvedValue(moon());
    h.countryGame.mockResolvedValue(kickOff({ rows: [row('ice', 'Ice Cup', { correct: 20 })] }));
  });
  const about = () => screen.findByRole('heading', { name: 'Ready' });
  type Window = ReturnType<typeof within>;
  /** The window, opened from the idea of easier questions in the Ice Cup. */
  const easy = async (): Promise<Window> => {
    fireEvent.click(await screen.findByRole('button', { name: 'Ask for 20 easy ones: Easier questions in the category “Ice Cup”' }));
    return within(await screen.findByRole('dialog', { name: 'Ask for content' }));
  };
  const make = (dialog: Window) => dialog.getByRole('button', { name: 'Make 20 questions' }) as HTMLButtonElement;
  const topic = (dialog: Window) => dialog.getByLabelText('What it is about') as HTMLTextAreaElement;

  it('has one line for each game, and the rest once it is opened', async () => {
    show();
    const line = await screen.findByRole('button', { name: /Tic Tac Toe.*12 boards/ });
    const more = document.getElementById(line.getAttribute('aria-controls')!)!;
    expect([line.getAttribute('aria-expanded'), more.hidden]).toEqual(['false', true]);
    fireEvent.click(line);
    expect([line.getAttribute('aria-expanded'), more.hidden, more.textContent]).toEqual(['true', false, expect.stringContaining('12 boards about Moonland can be played now.')]);
    fireEvent.click(line);
    expect(more.hidden).toBe(true);
  });

  it('has what is missing first, each with a button to ask, and what people play one press away', async () => {
    h.country.mockResolvedValue(moon({ ahead: { 'grid-daily': 0, tenable: 4, 'football-race': 0, 'shared-player': 0 } }));
    show();
    const missing = (await screen.findByRole('heading', { name: 'Needs content' })).closest('section')!;
    expect(within(missing).getAllByRole('button', { name: /^Ask for / }).map((b) => b.getAttribute('aria-label'))).toEqual(['Ask for days: Horserace']);
    const open = () => ['country-has', 'country-plays', 'country-likes'].filter((id) => !document.getElementById(id)!.hidden);
    expect(open()).toEqual(['country-has']);
    fireEvent.click(within(document.getElementById('country-has')!).getByRole('button', { name: 'What people in Moonland play' }));
    expect(open()).toEqual(['country-plays']);
    fireEvent.click(within(document.getElementById('country-plays')!).getByRole('button', { name: 'What our games have about Moonland' }));
    expect(open()).toEqual(['country-has']);
    // From a game straight to what its players see, and back.
    fireEvent.click(screen.getByRole('button', { name: 'Choose what Moonland sees more of in Kick Off' }));
    expect([open(), onOpen.mock.calls.at(-1)]).toEqual([['country-likes'], ['aa', 'zone-match']]);
    fireEvent.click(within(document.getElementById('country-likes')!).getByRole('button', { name: 'What our games have about Moonland' }));
    expect(open()).toEqual(['country-has']);
  });

  it('opens the window filled in, and sends nothing before the person does', async () => {
    h.askForContent.mockResolvedValue({});
    h.askCategories.mockResolvedValue({ categories: [{ id: 'ice', name: 'Ice Cup', home: 'aa', only: true }] });
    show();
    expect(await about()).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Ask for 20 easy ones: Easier questions in the category “Ice Cup”' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Ask for content' }));
    expect(h.askForContent).not.toHaveBeenCalled();
    expect(dialog.getByRole('button', { name: 'Easy' }).getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(make(dialog).disabled).toBe(false));
    fireEvent.click(dialog.getByRole('button', { name: 'Make 20 questions' }));
    await waitFor(() => expect(h.askForContent).toHaveBeenCalledWith({ game: 'zone-match', market: 'aa', about: 'Ice Cup: famous players and big matches everybody knows', difficulty: 'easy', amount: 20, categoryId: 'ice' }));
  });

  it('gives no ideas when what was asked for could not be read, and says so', async () => {
    h.countryAsked.mockRejectedValue(new Error(''));
    show();
    expect(await screen.findByText(/What was asked for Moonland could not be read just now, so there are no ideas/, {}, { timeout: 4000 })).toBeTruthy();
    expect(await about()).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Ideas' })).toBeNull();
    expect(screen.queryByText(/None were added or are on the way/)).toBeNull();
  });

  it('says nothing about that list on an older server, which has none', async () => {
    h.countryAsked.mockRejectedValue(new Error('Not found'));
    h.country.mockResolvedValue(view('aa', 'Moonland'));
    show();
    expect(await screen.findByText(/people in 28 days/)).toBeTruthy();
    await waitFor(() => expect(h.countryAsked.mock.calls.length).toBeGreaterThan(1), { timeout: 4000 });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText(/could not be read just now/)).toBeNull();
  });

  it('can read again what people pick, whichever game is open and with or without ideas', async () => {
    h.country.mockResolvedValue(moon());
    h.countryGame.mockImplementation((code: string, key: string) => (key === 'zone-match' ? Promise.reject(new Error('')) : Promise.resolve(kickOff({ code }))));
    show({ game: 'chain' });
    const said = await screen.findByText('What people here pick could not be read just now, so ideas from that may be missing.', {}, { timeout: 4000 });
    h.countryGame.mockImplementation((code: string) => Promise.resolve(kickOff({ code })));
    fireEvent.click(within(said.closest('[role=alert]') as HTMLElement).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByText(/What people here pick could not be read/)).toBeNull());
  });

  it('says in the list itself that it may be old, where its link leads', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    h.countryAsked.mockResolvedValue({ asked: [wished()], peopleLately: false });
    render(<QueryClientProvider client={client}><Countries code="aa" game={null} onOpen={onOpen} /></QueryClientProvider>);
    expect(await screen.findByRole('heading', { name: 'Asked for Moonland' })).toBeTruthy();
    h.countryAsked.mockRejectedValue(new Error(''));
    void client.invalidateQueries();
    const said = await screen.findByText('This list could not be read just now and may be old, so there are no ideas.', {}, { timeout: 4000 });
    expect(document.getElementById('country-has')!.contains(said)).toBe(true);
  });

  it('does not bring a window back that another country closed', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const page = (code: string) => <QueryClientProvider client={client}><Countries code={code} game={null} onOpen={onOpen} /></QueryClientProvider>;
    const { rerender } = render(page('aa'));
    fireEvent.click(await screen.findByRole('button', { name: 'Ask for content' }));
    expect(await screen.findByRole('dialog', { name: 'Ask for content' })).toBeTruthy();
    rerender(page('bb'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    rerender(page('aa'));
    expect(await screen.findByRole('heading', { name: 'Moonland' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('still shows what each game has when the list of what can be asked for is down', async () => {
    h.desk.mockRejectedValue(new Error('No connection'));
    show();
    await waitFor(async () => expect(await about()).toBeTruthy(), { timeout: 4000 });
    expect(screen.queryByRole('button', { name: /^Ask for/ })).toBeNull();
  });

  it('takes the ideas away and turns every button that asks off when the choices could not be read again', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><Countries code="aa" game={null} onOpen={onOpen} /></QueryClientProvider>);
    expect((await screen.findAllByRole('list', { name: 'Ideas' })).length).toBeGreaterThan(0);
    h.desk.mockRejectedValue(new Error('No connection'));
    void client.invalidateQueries();
    expect(await screen.findByText('What can be asked for could not be read just now, so nothing can be asked for here.', {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Ideas' })).toBeNull();
    const asks = () => screen.getAllByRole('button', { name: /^(Ask for|Make more)/ }) as HTMLButtonElement[];
    expect(asks().length).toBeGreaterThan(3);
    expect(asks().every((b) => b.disabled)).toBe(true);
    h.desk.mockResolvedValue(fullDesk());
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(asks().some((b) => b.disabled)).toBe(false));
  });

  it('sends nothing from an open window while the choices could not be read again', async () => {
    h.askCategories.mockResolvedValue({ categories: [{ id: 'ice', name: 'Ice Cup', home: 'aa', only: true }] });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><Countries code="aa" game={null} onOpen={onOpen} /></QueryClientProvider>);
    const dialog = await easy();
    await waitFor(() => expect(make(dialog).disabled).toBe(false));
    h.desk.mockRejectedValue(new Error('No connection'));
    void client.invalidateQueries();
    expect((await dialog.findByRole('alert', {}, { timeout: 4000 })).textContent).toBe('What can be asked for could not be read just now. Retry');
    expect(make(dialog).disabled).toBe(true);
    h.desk.mockResolvedValue(fullDesk());
    fireEvent.click(dialog.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(make(dialog).disabled).toBe(false));
  });

  it('sends nothing while the categories could not be read', async () => {
    h.askCategories.mockRejectedValue(new Error('No connection'));
    show();
    const dialog = await easy();
    expect((await dialog.findByRole('alert')).textContent).toBe('The categories could not be read just now. Retry');
    expect(make(dialog).disabled).toBe(true);
    let answer: (list: unknown) => void = () => undefined;
    h.askCategories.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    fireEvent.click(dialog.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(dialog.queryByRole('alert')).toBeNull());
    expect(make(dialog).disabled).toBe(true);
    answer({ categories: [{ id: 'ice', name: 'Ice Cup', home: 'aa', only: true }] });
    await dialog.findByRole('option', { name: 'Ice Cup' });
    await waitFor(() => expect(make(dialog).disabled).toBe(false));
    expect(dialog.queryByRole('alert')).toBeNull();
  });

  it('takes a category that is not for the country chosen next away, and waits for another one', async () => {
    h.askCategories.mockResolvedValue({ categories: [{ id: 'ice', name: 'Ice Cup', home: 'aa', only: true }, { id: 'star', name: 'Star League', home: 'bb', only: false }] });
    h.askForContent.mockRejectedValue(new Error('Star League is not in Kick Off.'));
    show();
    const dialog = await easy();
    await dialog.findByRole('option', { name: 'Star League' });
    expect(make(dialog).disabled).toBe(false);
    fireEvent.change(dialog.getByLabelText('Which players get it'), { target: { value: 'bb' } });
    expect(dialog.getByText('The category you had is not for Starland. Choose another one.')).toBeTruthy();
    expect([make(dialog).disabled, dialog.queryByRole('option', { name: 'Ice Cup' })]).toEqual([true, null]);
    fireEvent.change(dialog.getByLabelText(/^Category/), { target: { value: 'star' } });
    // What was written about the Ice Cup went with it.
    expect([topic(dialog).value, make(dialog).disabled]).toEqual(['', true]);
    fireEvent.change(topic(dialog), { target: { value: 'Star keepers' } });
    fireEvent.click(make(dialog));
    await waitFor(() => expect(h.askForContent).toHaveBeenCalledWith({ game: 'zone-match', market: 'bb', about: 'Star keepers', difficulty: 'easy', amount: 20, categoryId: 'star' }));
    // Refused all the same: the window says why.
    expect((await dialog.findByRole('alert')).textContent).toBe('Star League is not in Kick Off.');
  });

  it('keeps the words of the person when the country and the category change', async () => {
    h.askCategories.mockResolvedValue({ categories: [{ id: 'ice', name: 'Ice Cup', home: 'aa', only: false }, { id: 'star', name: 'Star League', home: 'bb', only: false }] });
    h.askForContent.mockResolvedValue({});
    show();
    const dialog = await easy();
    await dialog.findByRole('option', { name: 'Star League' });
    fireEvent.change(topic(dialog), { target: { value: 'Late goals' } });
    fireEvent.change(dialog.getByLabelText('Which players get it'), { target: { value: 'bb' } });
    fireEvent.change(dialog.getByLabelText(/^Category/), { target: { value: 'star' } });
    fireEvent.click(make(dialog));
    await waitFor(() => expect(h.askForContent).toHaveBeenCalledWith({ game: 'zone-match', market: 'bb', about: 'Late goals', difficulty: 'easy', amount: 20, categoryId: 'star' }));
  });

  it('takes the topic away with its category alone, and keeps one that named no category', async () => {
    h.askCategories.mockResolvedValue({ categories: [{ id: 'ice', name: 'Ice Cup', home: 'aa', only: false }, { id: 'moon', name: 'Moon League', home: 'aa', only: false }] });
    show();
    const first = await easy();
    await first.findByRole('option', { name: 'Moon League' });
    fireEvent.change(first.getByLabelText(/^Category/), { target: { value: 'moon' } });
    expect([topic(first).value, make(first).disabled]).toEqual(['', true]);
    fireEvent.click(first.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ask for questions: Kick Off' }));
    const next = within(await screen.findByRole('dialog', { name: 'Ask for content' }));
    const brought = topic(next).value;
    expect(brought).toContain('Moonland');
    fireEvent.change(next.getByLabelText(/^Category/), { target: { value: 'moon' } });
    expect(topic(next).value).toBe(brought);
    fireEvent.change(next.getByLabelText('Which players get it'), { target: { value: 'bb' } });
    expect(topic(next).value).toBe('');
  });

  it('follows what is on its way every minute until it is ready, and reads again when somebody comes back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const reads = () => h.countryAsked.mock.calls.length;
      h.countryAsked.mockResolvedValue({ asked: [wished()], peopleLately: false });
      show();
      expect(await screen.findByText('Being made')).toBeTruthy();
      await vi.advanceTimersByTimeAsync(50_000);
      expect(reads()).toBe(1);
      h.countryAsked.mockResolvedValue({ asked: [wished({ status: 'done', ready: 20 })], peopleLately: false });
      await vi.advanceTimersByTimeAsync(15_000);
      expect(await screen.findByText('Finished')).toBeTruthy();
      expect(screen.queryByRole('button', { name: /^Cancel/ })).toBeNull();
      await vi.advanceTimersByTimeAsync(180_000);
      expect([reads(), h.desk.mock.calls.length]).toEqual([2, 1]);
      act(() => focusManager.setFocused(false));
      act(() => focusManager.setFocused(true));
      await waitFor(() => expect(reads()).toBe(3));
    } finally { focusManager.setFocused(undefined); vi.useRealTimers(); }
  });

  it('shows a new order also when the list was still being read before it', async () => {
    let late: (a: object) => void = () => undefined;
    h.askCategories.mockResolvedValue({ categories: [{ id: 'ice', name: 'Ice Cup', home: 'aa', only: true }] });
    h.countryAsked.mockReturnValueOnce(new Promise((resolve) => { late = resolve; })).mockResolvedValue({ asked: [wished()], peopleLately: false });
    h.askForContent.mockResolvedValue({ kind: 'questions' });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Ask for content' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Ask for content' }));
    await dialog.findByRole('option', { name: 'Ice Cup' });
    fireEvent.change(topic(dialog), { target: { value: 'Late goals' } });
    fireEvent.change(dialog.getByLabelText(/^Category/), { target: { value: 'ice' } });
    await waitFor(() => expect(make(dialog).disabled).toBe(false));
    fireEvent.click(make(dialog));
    await waitFor(() => expect(h.askForContent).toHaveBeenCalled());
    late({ asked: [], peopleLately: false });
    expect(await screen.findByText('Being made')).toBeTruthy();
  });

  describe('an order on its way', () => {
    const reopened = async () => {
      let answer: (a: object) => void = () => undefined;
      let refuse: (e: Error) => void = () => undefined;
      h.askCategories.mockResolvedValue({ categories: [{ id: 'ice', name: 'Ice Cup', home: 'aa', only: true }] });
      h.askForContent.mockReturnValueOnce(new Promise((resolve, reject) => { answer = resolve; refuse = reject; })).mockResolvedValue({});
      show();
      const first = await easy();
      await waitFor(() => expect(make(first).disabled).toBe(false));
      // Two clicks before the page is drawn again.
      act(() => { make(first).click(); make(first).click(); });
      await waitFor(() => expect(h.askForContent).toHaveBeenCalledTimes(1));
      fireEvent.click(first.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      const again = await easy();
      await again.findByRole('option', { name: 'Ice Cup' });
      expect(again.getByText('This is being sent now.')).toBeTruthy();
      expect(make(again).disabled).toBe(true);
      return { again, answer, refuse };
    };

    it('cannot be sent twice from a window opened again, which closes when it has arrived', async () => {
      const { again, answer } = await reopened();
      fireEvent.click(make(again));
      answer(wished());
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(h.askForContent).toHaveBeenCalledTimes(1);
      // What has arrived does not close the next window, and does not stop an order for more.
      const next = await easy();
      await waitFor(() => expect(make(next).disabled).toBe(false));
    });

    it('can be sent again once it has failed', async () => {
      const { again, refuse } = await reopened();
      refuse(new Error('No connection'));
      await waitFor(() => expect(make(again).disabled).toBe(false));
      fireEvent.click(make(again));
      await waitFor(() => expect(h.askForContent).toHaveBeenCalledTimes(2));
    });

    it('leaves the window open when another choice was sent and arrived before', async () => {
      h.askCategories.mockResolvedValue({ categories: [{ id: 'ice', name: 'Ice Cup', home: 'aa', only: true }] });
      h.askForContent.mockResolvedValueOnce({}).mockReturnValue(new Promise(() => undefined));
      show();
      const first = await easy();
      await waitFor(() => expect(make(first).disabled).toBe(false));
      fireEvent.click(make(first));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      const second = await easy();
      await second.findByRole('option', { name: 'Ice Cup' });
      fireEvent.click(second.getByRole('button', { name: '10' }));
      fireEvent.click(second.getByRole('button', { name: 'Make 10 questions' }));
      await waitFor(() => expect(h.askForContent).toHaveBeenCalledTimes(2));
      fireEvent.click(second.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      const again = await easy();
      await again.findByRole('option', { name: 'Ice Cup' });
      fireEvent.click(again.getByRole('button', { name: '10' }));
      expect(await again.findByText('This is being sent now.')).toBeTruthy();
      fireEvent.click(again.getByRole('button', { name: '20' }));
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(screen.queryByRole('dialog')).toBeTruthy();
    });

    it('leaves the window open when the choice was changed before it arrived', async () => {
      const { again, answer } = await reopened();
      fireEvent.click(again.getByRole('button', { name: '10' }));
      answer(wished());
      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect((again.getByRole('button', { name: 'Make 10 questions' }) as HTMLButtonElement).disabled).toBe(false);
    });

    it('leaves the window it was sent from open when the choice was changed before it arrived', async () => {
      let answer: (a: object) => void = () => undefined;
      h.askCategories.mockResolvedValue({ categories: [{ id: 'ice', name: 'Ice Cup', home: 'aa', only: true }] });
      h.askForContent.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
      show();
      const dialog = await easy();
      await waitFor(() => expect(make(dialog).disabled).toBe(false));
      fireEvent.click(make(dialog));
      await waitFor(() => expect(h.askForContent).toHaveBeenCalledTimes(1));
      fireEvent.click(dialog.getByRole('button', { name: '10' }));
      answer(wished());
      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect(await dialog.findByRole('button', { name: 'Make 10 questions' })).toBeTruthy();
    });

    it('does not stop a different one', async () => {
      const { again } = await reopened();
      fireEvent.click(again.getByRole('button', { name: '10' }));
      const ten = again.getByRole('button', { name: 'Make 10 questions' }) as HTMLButtonElement;
      expect(ten.disabled).toBe(false);
    });
  });

  it('says so when what the games have could not be read, or not again', async () => {
    const games = [game('football-grid', 'Tic Tac Toe', 0.6), game('chain', 'Name Chain', 0.4)];
    h.country.mockResolvedValue(view('aa', 'Moonland', { local: null, games }));
    show();
    expect(await screen.findByText(/What each game has about Moonland could not be read/)).toBeTruthy();
    const played = () => screen.getByRole('button', { name: /^Tic Tac Toe.*of plays/ });
    expect(played().textContent).toContain('Could not be read');
    expect(screen.getByRole('button', { name: /^Name Chain/ }).textContent).toContain('Same for everyone');
    h.country.mockResolvedValue({ ...moon({ old: true }), games });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/It could not be read again since/)).toBeTruthy();
    expect(played().textContent).toContain('Partly about them');
  });

  it('reads the country again when only a part of it could not be read', async () => {
    const quiz = local().quiz;
    for (const over of [{ categories: null }, { quiz: { ...quiz, 'party-quiz': null } }]) {
      h.country.mockResolvedValue(moon(over));
      show();
      expect(await screen.findByText('Some of what the games have about Moonland could not be read just now.')).toBeTruthy();
      h.country.mockResolvedValue(moon());
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      await waitFor(() => expect(screen.queryByText(/Some of what the games have/)).toBeNull());
      cleanup();
    }
  });

  it('shows Waiting to go live on Kick Off when being made, and shows no warning sign on a normal Countries page', async () => {
    const written = { ...closed('Crater Rovers'), bank: 24 };
    h.country.mockResolvedValue(moon({ categories: [written] }));
    h.desk.mockResolvedValue(fullDesk());
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Countries code="aa" game={null} onOpen={onOpen} askAbove /></QueryClientProvider>);
    expect(await screen.findByRole('heading', { name: 'New questions waiting to go live' })).toBeTruthy();
    expect(screen.queryByRole('img', { name: 'Good to know' })).toBeNull();
    expect(screen.queryByRole('img', { name: 'Neither good nor bad' })).toBeNull();
    // Country rail and phone chooser both show the missing count for the loaded country.
    expect(within(screen.getByRole('navigation', { name: 'Countries' })).getByText(/2 games need content/)).toBeTruthy();
    expect(within(screen.getByRole('combobox', { name: 'Country' })).getByRole('option', { name: /Moonland · 2 games need content/ })).toBeTruthy();
  });
});
