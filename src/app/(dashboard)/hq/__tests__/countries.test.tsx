import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CountryGame, CountryRow, CountryView } from '@/types';

const h = vi.hoisted(() => ({ countries: vi.fn(), country: vi.fn(), countryGame: vi.fn(), setCountryLevels: vi.fn(), orderForCountry: vi.fn(), cancelCountryOrder: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {} }));
vi.mock('sonner', () => ({ toast }));
const { Countries } = await import('../content/countries');
const { against, inOrder, likingOf, ofHundred, usualChance, withLevel } = await import('../content/countries-plan');

// Invented countries and categories.
const AT = '2026-12-25T10:00:00Z';
const none = { offered: 0, picked: 0, banned: 0, answered: 0, correct: 0, plays: 0 };
const row = (key: string, name: string, over: Partial<CountryRow> = {}): CountryRow => ({
  key, name, home: null, questions: 40, level: 'normal', by: null, setAt: null, chance: 0.36, people: 50, worldCup: null,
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
const list = { at: AT, days: 28, counted: 28, countries: [{ code: 'aa', name: 'Moonland', people: 300, share: 0.75, changed: 1, orders: 0 }, { code: 'bb', name: 'Starland', people: 100, share: 0.25, changed: 0, orders: 0 }] };

const onOpen = vi.fn();
const show = (props: { code?: string; game?: string } = {}) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Countries code={props.code ?? null} game={props.game ?? null} onOpen={onOpen} /></QueryClientProvider>);
const line = (name: string) => screen.getByText(name).closest('li')!;
const pressed = (name: string, level: string) => within(line(name)).getByRole('button', { name: level }).getAttribute('aria-pressed');

beforeEach(() => {
  for (const f of [...Object.values(h), onOpen, toast.success, toast.error]) f.mockReset();
  h.countries.mockResolvedValue(list);
  h.country.mockImplementation((code: string) => Promise.resolve(view(code, code === 'aa' ? 'Moonland' : 'Starland')));
  h.countryGame.mockImplementation((code: string) => Promise.resolve(kickOff({ code })));
});
afterEach(cleanup);

describe('what a country plays', () => {
  it('opens on the biggest country and its biggest game that can be steered', async () => {
    show();
    expect(await screen.findByRole('heading', { name: 'Moonland' })).toBeTruthy();
    expect(screen.getByText(/people in 28 days, 30 of 100 players/)).toBeTruthy();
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
    expect(screen.queryByText(/0 people|0%/)).toBeNull();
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

describe('questions made for a country', () => {
  it('sends the order with the category of the line it was opened from', async () => {
    h.orderForCountry.mockResolvedValue({});
    show();
    await screen.findByText('Moon League');
    fireEvent.click(screen.getByRole('button', { name: 'Make more questions: Moon League' }));
    const dialog = await screen.findByRole('dialog', { name: 'Make questions for Moonland' });
    expect((within(dialog).getByRole('button', { name: 'Make 20 questions' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('What should they be about?'), { target: { value: '  The oldest derby of the moon ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '10' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make 10 questions' }));
    await waitFor(() => expect(h.orderForCountry).toHaveBeenCalledWith('aa', { about: 'The oldest derby of the moon', game: 'kick-off', difficulty: 'mixed', count: 10, categoryId: 'moon' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(toast.success).toHaveBeenCalled();
  });

  it('keeps the words when the order was not sent', async () => {
    h.orderForCountry.mockRejectedValue(new Error('No connection'));
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Make questions' }));
    const about = await screen.findByLabelText('What should they be about?');
    fireEvent.change(about, { target: { value: 'Moon keepers' } });
    fireEvent.click(screen.getByRole('button', { name: 'Make 20 questions' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect((screen.getByLabelText('What should they be about?') as HTMLTextAreaElement).value).toBe('Moon keepers');
  });

  it('shows how far an order is, and cancels one that still runs', async () => {
    const order = { id: 'o1', about: 'Moon keepers', category: 'Moon League', game: 'kick-off', wanted: 20, made: 12, live: 9, out: 2, status: 'writing' as const, by: 'Tester', at: AT };
    h.country.mockResolvedValue(view('aa', 'Moonland', { orders: [{ ...order, id: 'o2', about: 'Old one', status: 'done' }, order] }));
    h.cancelCountryOrder.mockResolvedValue({});
    show();
    const running = (await screen.findByText('Moon keepers')).closest('li')!;
    expect(running.textContent).toContain('9 of 20 in the game, 2 out');
    expect(running.textContent).toContain('Being made');
    // The server sends the key of the game.
    expect(running.textContent).toContain('Kick Off · Moon League');
    expect(within(line('Old one')).queryByRole('button', { name: 'Cancel' })).toBeNull();
    fireEvent.click(within(running).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(h.cancelCountryOrder).toHaveBeenCalledWith('aa', 'o1'));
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
