import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { LocalDesk } from '../local/local-desk';
import { ORDERS_COPY } from '../local/local-desk-orders.copy';
import type { DeskCampaign, DeskTopic, DeskTopicIdea, DeskCampaignIdea, DeskIdea, LocalDeskData, LocalDeskOrder } from '../local/local-desk.types';

// The browser's memory, which this test environment may lack.
const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); }, key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; } });
afterEach(() => { cleanup(); store.clear(); });

const idea = (over: Partial<DeskIdea> = {}): DeskIdea => ({
  id: 'idea-1', day: '2026-12-30', country: 'ge', game: 'moneyDrop', count: 3, difficulty: 'easy', topic: 'Cup finals of Tarnwick', title: { en: 'Tarnwick cup finals', ka: 'ტარნვიკის ფინალები' }, why: { en: 'The cup starts on Friday.', ka: 'თასი პარასკევს იწყება.' },
  examples: [{ en: 'Who won the first final?', ka: 'ვინ მოიგო პირველი ფინალი?' }, { en: 'Who lost it?', ka: 'ვინ წააგო?' }], ...over,
});
const order = (over: Partial<LocalDeskOrder> = {}): LocalDeskOrder => ({
  id: 'o1', game: 'moneyDrop', market: 'ge', wanted: 5, difficulty: 'easy', topic: 'Tarnwick', note: '', stage: 'waiting', ready: 0, refused: {}, endedBy: null, waitsFor: null, canCancel: true, by: 'Tarn Editor', createdAt: '2026-12-30T10:00:00Z', ...over,
});
const data = (over: Partial<LocalDeskData> = {}): LocalDeskData => ({
  takenAt: '2026-12-30T10:00:00Z', targetDays: 30, alarmDays: 10, editorId: 'tarn', canOrder: true, makers: ['moneyDrop'], ideas: [idea()], selectedCountry: 'ge', pageSize: 20, reviewTotal: 0, hasMore: false, reviewCountsByCountry: { ge: 0 }, reviewedToday: 0,
  agent: { name: '', seatConnected: false, seatLabel: '', isOn: false, status: 'unconnected', weeklyUsed: null, weeklyLimit: null, resetsAt: null },
  countries: [
    { code: 'ge', name: 'Georgia', nameKa: 'საქართველო', flag: '🇬🇪', ownerLive: false, shortGames: 1, firstWave: true, reviewCount: 0 },
    { code: 'tr', name: 'Turkey', nameKa: 'თურქეთი', flag: '🇹🇷', ownerLive: false, shortGames: 1, firstWave: true, reviewCount: 0 },
  ],
  needs: [], reviewQueue: [], orders: [], nightlyCap: { nightDay: '2026-12-30', maxTotal: 20, usedTotal: 2, remainingTotal: 18, maxPerGameCountry: 5, usedByGameCountry: { 'moneyDrop:ge': 2 } },
  madeSummary: { liveDays: 0, builtSwitchedOffDays: 0, openQuestions: 0, failedQuestions: 0 }, madeBatches: [], ...over,
});
const handlers = () => ({
  onSelectCountry: vi.fn(), onReview: vi.fn(), onUndoDecision: vi.fn(), onRefresh: vi.fn(),
  onCreateOrder: vi.fn().mockResolvedValue({}), onCancelOrder: vi.fn().mockResolvedValue({}), onAskPress: vi.fn().mockResolvedValue({ order: null, givenUp: false }), onGiveUpPress: vi.fn().mockResolvedValue({ order: null, givenUp: true }), onConfirmIdea: vi.fn().mockResolvedValue({}), onDeclineIdea: vi.fn().mockResolvedValue({}),
});
const show = (over: Partial<LocalDeskData> = {}, h = handlers()) => {
  render(<LocalDesk data={data(over)} {...h} />);
  fireEvent.click(screen.getByRole('tab', { name: /ideas and orders/i }));
  return h;
};
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;

describe('Kick Off topics', () => {
  const topic = (over: Partial<DeskTopicIdea> = {}): DeskTopicIdea => ({ id: 't1', kind: 'topic', day: '2026-12-30', country: 'ge', topicId: 'x1', back: true, title: { en: 'Tarnwick heroes', ka: 'გმირები' }, why: { en: 'Fans ask for it.', ka: 'ითხოვენ.' }, imageUrl: 'https://pictures.example/ge.webp', needs: { questions: 30, numbers: 12 }, ...over });
  const begun = (over: Partial<DeskTopic> = {}): DeskTopic => ({ id: 'x1', country: 'ge', title: { en: 'Tarnwick heroes', ka: 'გმირები' }, state: 'filling', by: 'Tarn Editor', needs: { questions: 30, numbers: 20 }, questions: 18, numbers: 5, canStop: true, ...over });

  it('an idea says what a yes does, and is taken also when the helper for orders is away', async () => {
    const h = show({ ideas: [topic()], makers: [] });
    expect(screen.getByText(/It was there before and was switched off/)).not.toBeNull();
    expect(screen.getByText(/30 questions with four options/)).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
    fireEvent.click(button('Accept'));
    await waitFor(() => expect(h.onConfirmIdea).toHaveBeenCalledWith('t1', {}));
    await waitFor(() => expect(screen.getByText('Begun. Below you see how far it is.')).not.toBeNull());
  });

  it('how far it is, that it opens by itself, and a stop that asks once more', async () => {
    const onStopTopic = vi.fn().mockResolvedValue({});
    show({ topics: [begun(), begun({ id: 'x2', title: { en: 'Orvel abroad', ka: 'უცხოეთში' }, state: 'open', questions: 31, numbers: 20, canStop: false })] }, { ...handlers(), onStopTopic } as never);
    expect(screen.getByText(/18 of 30 questions, 5 of 20 number questions/)).not.toBeNull();
    expect(screen.getByText(/opens by itself when it is full/)).not.toBeNull();
    expect(screen.getByText('Open for players')).not.toBeNull();
    fireEvent.click(button('Stop'));
    expect(onStopTopic).not.toHaveBeenCalled();
    fireEvent.click(button('Yes, stop it'));
    await waitFor(() => expect(onStopTopic).toHaveBeenCalledWith('x1'));
  });

  it('while orders are off a topic can still be stopped, and the page says what a stop does', async () => {
    const onStopTopic = vi.fn().mockResolvedValue({});
    show({ canOrder: false, ideas: [], topics: [begun()] }, { ...handlers(), onStopTopic } as never);
    fireEvent.click(button('Stop'));
    expect(screen.getByText(/What an AI is writing right now is still finished, but players never see it/)).not.toBeNull();
    fireEvent.click(button('Yes, stop it'));
    await waitFor(() => expect(onStopTopic).toHaveBeenCalledWith('x1'));
  });

  it('one without numbers enough says so; "de" is Germany and Austria; a kind from a newer server is passed by', () => {
    show({ ideas: [topic({ country: 'de' }), { id: 'z', kind: 'riddle', country: 'ge' } as never], topics: [begun({ state: 'short', canStop: false })] });
    expect(screen.getByText(/Not enough number questions passed/)).not.toBeNull();
    expect(screen.getByText(/Germany and Austria/)).not.toBeNull();
    expect(screen.getByRole('tab', { name: /ideas and orders \(1\)/i })).not.toBeNull();
    expect(screen.getAllByRole('button', { name: 'Accept' })).toHaveLength(1);
  });

  it('a server from before, which knows no topics', () => { show({}); expect(screen.queryByText('Kick Off topics')).toBeNull(); });
});

describe('campaigns', () => {
  const event = { what: 'Tarnwick plays Orvel', day: '2027-01-10', past: false, url: 'https://orvel.example/calendar', also: 'https://tarnwick.example/games' };
  const plan = (over: Partial<DeskCampaignIdea> = {}): DeskCampaignIdea => ({
    id: 'c1', kind: 'campaign', day: '2026-12-30', country: 'ge', event, starts: '2027-01-09', ends: '2027-01-10', title: { en: 'Derby week', ka: 'დერბის კვირა' }, why: { en: 'The derby is near.', ka: 'დერბი ახლოსაა.' }, examples: idea().examples,
    days: [{ day: '2027-01-09', game: 'moneyDrop', count: 2, difficulty: 'mixed', topic: 'Old derbies' }, { day: '2027-01-10', game: 'moneyDrop', count: 2, difficulty: 'mixed', topic: 'Derby heroes' }], ...over,
  });
  const running = (over: Partial<DeskCampaign> = {}): DeskCampaign => ({
    id: 'k1', country: 'ge', title: { en: 'Derby week', ka: 'დერბის კვირა' }, event, starts: '2027-01-09', ends: '2027-01-10', by: 'Tarn Editor', stopped: false, canStop: true,
    days: [{ day: '2027-01-09', game: 'moneyDrop', topic: 'Old derbies', wanted: 2, ready: 2, stage: 'done', waitsFor: null }, { day: '2027-01-10', game: 'moneyDrop', topic: 'Derby heroes', wanted: 2, ready: 0, stage: 'waiting', waitsFor: 'account' }], ...over,
  });

  it('an idea shows its days, the day it is about and the page that says it, and is taken as a whole', async () => {
    const h = show({ ideas: [plan({ starts: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10) })] });
    expect(screen.getByText(/A day runs from 04:00 to 04:00, Georgian time/)).not.toBeNull();
    expect(screen.getByText(/4 questions over 2 days/)).not.toBeNull();
    expect(screen.getByText(/Derby heroes/)).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Page that says it' }).getAttribute('href')).toBe('https://orvel.example/calendar');
    expect(screen.getByRole('link', { name: 'Second page' }).getAttribute('href')).toBe('https://tarnwick.example/games');
    expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(h.onConfirmIdea).toHaveBeenCalledWith('c1', {}));
  });

  it('only an address of a page is a link, and one that is missing leaves no empty word', () => {
    const its = plan({}).event;
    show({ ideas: [plan({ event: { ...its, url: 'javascript:alert(1)', also: undefined } })] });
    expect(screen.getByText(/Tarnwick plays Orvel/)).not.toBeNull();
    expect(screen.queryByText('Page that says it')).toBeNull();
    expect(screen.queryByText('Second page')).toBeNull();
    expect(screen.queryAllByRole('link').filter((l) => /^javascript/.test(l.getAttribute('href') ?? ''))).toEqual([]);
  });

  it('cannot be taken without room for all of it, or when it would begin today', () => {
    const at = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const shut = () => (screen.getByRole('button', { name: 'Accept' }) as HTMLButtonElement).disabled;
    show({ ideas: [plan({ starts: at(3) })], nightlyCap: { ...data().nightlyCap, remainingTotal: 3 } });
    expect(shut()).toBe(true);
    expect(screen.getByText('Not enough questions are left tonight for all of it.')).not.toBeNull();
    cleanup();
    show({ ideas: [plan({ id: 'c2', starts: at(0) })] });
    expect(shut()).toBe(true);
    expect(screen.getByText('It would begin too soon now.')).not.toBeNull();
  });

  it('shows how far it is and is stopped as one, after a second click', async () => {
    const onStopCampaign = vi.fn().mockResolvedValue({});
    render(<LocalDesk data={data({ campaigns: [running(), running({ id: 'k2', stopped: true, canStop: false })] })} {...handlers()} onStopCampaign={onStopCampaign} />);
    fireEvent.click(screen.getByRole('tab', { name: /ideas and orders/i }));
    expect(screen.getAllByText(/2 of 4 questions ready/)).toHaveLength(2);
    expect(screen.getAllByText('The AI accounts are used up or busy.')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Stop all of it' }));
    expect(onStopCampaign).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, stop it' }));
    await waitFor(() => expect(onStopCampaign).toHaveBeenCalledWith('k1'));
  });
});

describe('ideas and orders', () => {
  it('while they are shut the page only checks: no tab, no word of them', () => {
    render(<LocalDesk data={data({ canOrder: false, makers: [], ideas: [] })} {...handlers()} />);
    expect(screen.queryByRole('tab', { name: /ideas and orders/i })).toBeNull();
    expect(screen.queryByText(/ideas for you/i)).toBeNull();
  });

  it('accepts an idea as it is, once, however often the button is pressed', async () => {
    const h = handlers();
    let answer: (v: unknown) => void = () => {};
    h.onConfirmIdea.mockReturnValue(new Promise((r) => { answer = r; }));
    show({}, h);
    expect(screen.getByText('Who won the first final?')).not.toBeNull();
    expect(screen.getByText(/not checked yet/)).not.toBeNull();
    fireEvent.click(button('Accept'));
    fireEvent.click(button('Accept'));
    expect(h.onConfirmIdea).toHaveBeenCalledTimes(1);
    expect(h.onConfirmIdea).toHaveBeenCalledWith('idea-1', {});
    answer({});
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Ordered.'));
  });

  it('an idea waits for a yes also where questions go live by themselves: the page opens with it, and says what the yes does', async () => {
    const countries = data().countries.map((c) => ({ ...c, gate: 'spot_check' as const }));
    const h = handlers();
    render(<LocalDesk data={data({ countries, gate: 'spot_check', live: { total: 0, seen: 0, out: 0, held: 0 }, openCountsByCountry: { ge: 0, tr: 0 } })} {...h} />);
    expect(screen.getByRole('tab', { name: 'Questions' }).getAttribute('aria-selected')).toBe('false');
    expect(screen.getByText('An idea waits for your yes: nothing is made before it.')).not.toBeNull();
    fireEvent.click(button('Accept'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Ordered. The questions go live by themselves when they have passed every check.'));
  });

  it('changes an idea before it is ordered', async () => {
    const h = show();
    fireEvent.click(button('Change'));
    const form = button('Order it like this').closest('form')!;
    fireEvent.change(within(form).getByLabelText('How many'), { target: { value: '2' } });
    fireEvent.change(within(form).getByLabelText('How hard'), { target: { value: 'medium' } });
    fireEvent.change(within(form).getByRole('textbox'), { target: { value: 'მხოლოდ ფინალები' } });
    fireEvent.click(button('Order it like this'));
    await waitFor(() => expect(h.onConfirmIdea).toHaveBeenCalledWith('idea-1', { count: 2, difficulty: 'medium', note: 'მხოლოდ ფინალები' }));
  });

  it('a changed idea is ordered with the number on the screen, also when the night has less left by then', async () => {
    const h = handlers();
    const { rerender } = render(<LocalDesk data={data()} {...h} />);
    fireEvent.click(screen.getByRole('tab', { name: /ideas and orders/i }));
    fireEvent.click(button('Change'));
    const many = () => within(button('Order it like this').closest('form')!).getByLabelText('How many') as HTMLSelectElement;
    expect(many().value).toBe('3');
    // Somebody else has ordered two more.
    rerender(<LocalDesk data={data({ nightlyCap: { ...data().nightlyCap, usedTotal: 4, remainingTotal: 16, usedByGameCountry: { 'moneyDrop:ge': 4 } } })} {...h} />);
    expect(many().value).toBe('1');
    fireEvent.click(button('Order it like this'));
    await waitFor(() => expect(h.onConfirmIdea).toHaveBeenCalledWith('idea-1', { count: 1, difficulty: 'easy' }));
  });

  it('a list that did not come is said on every tab, once, with the way to ask again', () => {
    const h = handlers();
    render(<LocalDesk data={data()} refreshFailed manage={<p>editors</p>} {...h} />);
    for (const tab of [/questions to check/i, /ideas and orders/i, /^manage$/i]) {
      fireEvent.click(screen.getByRole('tab', { name: tab }));
      expect(screen.getAllByText(/the newest list could not be loaded/i), String(tab)).toHaveLength(1);
      fireEvent.click(button('Try again'));
    }
    expect(h.onRefresh).toHaveBeenCalledTimes(3);
  });

  it('says of which morning an older idea is, and whose ideas did not come today and why', () => {
    render(<LocalDesk data={data({ ideas: [idea({ day: '2026-12-29' }), idea({ id: 'idea-2', title: { en: 'Orvel derbies', ka: 'დერბები' } })], ideasMissing: [{ country: 'tr', why: 'accounts' }] })} {...handlers()} />);
    fireEvent.click(screen.getByRole('tab', { name: /ideas and orders/i }));
    expect(screen.getAllByText(/From an earlier morning/)).toHaveLength(1);
    expect(screen.getByText(/From an earlier morning: 29.12.2026/)).not.toBeNull();
    expect(screen.getByText(/Turkey: the AI accounts are used up/)).not.toBeNull();
  });

  it('names the clubs of an idea, and takes "too much of one club" and "wrong date" as reasons', async () => {
    const h = handlers();
    render(<LocalDesk data={data({ ideas: [idea({ clubs: ['Tarnwick', 'Orvel'] })] })} {...h} />);
    fireEvent.click(screen.getByRole('tab', { name: /ideas and orders/i }));
    expect(screen.getByText(/About: Tarnwick, Orvel/)).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /decline/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Too much of one club' }));
    await waitFor(() => expect(h.onDeclineIdea).toHaveBeenLastCalledWith('idea-1', 'one_club'));
    expect(screen.queryByRole('button', { name: 'The date is wrong' })).toBeNull();
  });

  it('declines an idea, and takes the reason after it', async () => {
    const h = show();
    fireEvent.click(button('Decline'));
    await waitFor(() => expect(h.onDeclineIdea).toHaveBeenCalledWith('idea-1', undefined));
    fireEvent.click(await screen.findByRole('button', { name: 'Too much club history' }));
    await waitFor(() => expect(h.onDeclineIdea).toHaveBeenLastCalledWith('idea-1', 'club_history'));
    expect(h.onConfirmIdea).not.toHaveBeenCalled();
  });

  const press = async (h: ReturnType<typeof handlers>, n: number, name: string | RegExp = 'Order 3 questions') => { await waitFor(() => expect(button(name).disabled).toBe(false)); fireEvent.click(button(name)); await waitFor(() => expect(h.onCreateOrder).toHaveBeenCalledTimes(n)); };
  const sent = (h: ReturnType<typeof handlers>, n: number) => h.onCreateOrder.mock.calls[n - 1]![0];

  it('orders what was asked, and never more than the night has left', async () => {
    const h = show();
    const form = button(/^Order \d/).closest('form')!;
    expect(within(within(form).getByLabelText('How many')).getAllByRole('option')).toHaveLength(3);
    // Only a game that something makes.
    expect(within(within(form).getByLabelText('Game')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Money Drop']);
    fireEvent.change(within(form).getByLabelText('About what?'), { target: { value: 'Orvel in the 1990s' } });
    await press(h, 1);
    expect(sent(h, 1)).toMatchObject({ game: 'moneyDrop', market: 'ge', count: 3, difficulty: 'easy', topic: 'Orvel in the 1990s' });
    await press(h, 2);
    expect(sent(h, 2).requestKey).not.toBe(sent(h, 1).requestKey);
  });

  const stored = (editor = 'tarn') => [...store.keys()].filter((k) => k.startsWith(`quizball_desk_press:${editor}:`)).map((k) => k.split(':')[2]);

  it('an answer that got lost: the server is asked for that very press, and only its word ends it', async () => {
    const h = handlers();
    h.onCreateOrder.mockRejectedValueOnce(new Error('no connection'));
    h.onAskPress.mockRejectedValueOnce(new Error('no connection'));
    show({}, h);
    await press(h, 1);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('we do not know yet whether this was saved'));
    const key = sent(h, 1).requestKey;
    expect(h.onAskPress).toHaveBeenCalledWith(key);
    // Nothing else can be ordered, a list without it notwithstanding, and another button says nothing about it.
    expect(button('Order 3 questions').disabled).toBe(true);
    h.onDeclineIdea.mockRejectedValueOnce(Object.assign(new Error('gone'), { status: 409 }));
    fireEvent.click(button('Decline'));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('changed meanwhile'));
    expect(stored()).toEqual([key]);
    expect(button('Order 3 questions').disabled).toBe(true);

    // The server does not know it: that ends nothing, it may still arrive. Only a click gives it up.
    fireEvent.click(button('Look again'));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('may still be on its way'));
    expect([stored(), button('Order 3 questions').disabled]).toEqual([[key], true]);
    expect(h.onGiveUpPress).not.toHaveBeenCalled();
    fireEvent.click(button('Give this order up'));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('nothing will come of it any more'));
    expect(h.onGiveUpPress).toHaveBeenCalledWith(key);
    expect(stored()).toEqual([]);
    await press(h, 2);
    expect(sent(h, 2).requestKey).not.toBe(key);
  });

  it('it was saved: also after the page was closed, and for nobody else on this browser', async () => {
    const h = handlers();
    h.onCreateOrder.mockRejectedValueOnce(Object.assign(new Error('gateway'), { status: 502 }));
    h.onAskPress.mockRejectedValueOnce(new Error('no connection'));
    show({}, h);
    await press(h, 1);
    await waitFor(() => expect(h.onAskPress).toHaveBeenCalled());
    const key = sent(h, 1).requestKey;
    cleanup();

    const other = show({ editorId: 'orvel' });
    expect(other.onAskPress).not.toHaveBeenCalled();
    expect(button('Order 3 questions').disabled).toBe(false);
    cleanup();

    const again = handlers();
    let say: (v: unknown) => void = () => {};
    again.onAskPress.mockReturnValue(new Promise((r) => { say = r; }));
    show({}, again);
    expect(again.onAskPress).toHaveBeenCalledWith(key);
    expect(button('Order 3 questions').disabled).toBe(true);
    say({ order: order(), givenUp: false });
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('It was saved after all.'));
    expect([stored(), button('Order 3 questions').disabled]).toEqual([[], false]);
  });

  it('two tabs: neither loses the other\'s unanswered order, and opened again every one of them is asked for', async () => {
    const lost = () => { const h = handlers(); h.onCreateOrder.mockRejectedValue(new Error('no connection')); h.onAskPress.mockRejectedValue(new Error('no connection')); return h; };
    const tab = (h: ReturnType<typeof handlers>) => {
      const page = render(<LocalDesk data={data()} {...h} />);
      const at = within(page.container);
      fireEvent.click(at.getByRole('tab', { name: /ideas and orders/i }));
      return { ...page, order: () => at.getByRole('button', { name: 'Order 3 questions' }) as HTMLButtonElement, at };
    };
    // Both open before either has ordered.
    const [one, two] = [lost(), handlers()];
    const [a, b] = [tab(one), tab(two)];
    fireEvent.click(a.order());
    await waitFor(() => expect(one.onAskPress).toHaveBeenCalled());
    const first = sent(one, 1).requestKey;
    expect(stored()).toEqual([first]);

    // The second tab does not know of it, and finds it before it orders over it.
    fireEvent.click(b.order());
    await waitFor(() => expect(b.at.getByRole('alert').textContent).toContain('do not know yet'));
    expect(two.onCreateOrder).not.toHaveBeenCalled();
    expect(stored()).toEqual([first]);
    a.unmount(); b.unmount();

    // One more, from a tab that had sent its own at the same moment.
    store.set('quizball_desk_press:tarn:zz-other', '1');
    store.set('quizball_desk_press:orvel:not-mine', '1');
    const again = handlers();
    again.onAskPress.mockImplementation(async (key: string) => { if (key === first) throw new Error('no connection'); return { order: order(), givenUp: false }; });
    const c = tab(again);
    await waitFor(() => expect(again.onAskPress.mock.calls.map(([k]) => k).sort()).toEqual([first, 'zz-other'].sort()));
    // Only the answered one is gone, and nothing can be ordered over the other.
    await waitFor(() => expect(stored()).toEqual([first]));
    expect(stored('orvel')).toEqual(['not-mine']);
    expect(c.order().disabled).toBe(true);
    // Given up in yet another tab meanwhile.
    again.onAskPress.mockResolvedValue({ order: null, givenUp: true });
    fireEvent.click(await c.at.findByRole('button', { name: 'Look again' }));
    await waitFor(() => expect(c.order().disabled).toBe(false));
    expect(stored()).toEqual([]);
  });

  it('a tab opened while another is still sending: the order arrives, and is there once', async () => {
    // The server as it is: looking changes nothing, giving up shuts the key for good.
    const [made, shut] = [new Set<string>(), new Set<string>()];
    let arrive: () => void = () => {};
    const server = () => {
      const h = handlers();
      h.onCreateOrder.mockImplementation(({ requestKey }: { requestKey: string }) => new Promise((done, fail) => {
        arrive = () => { if (shut.has(requestKey)) fail(Object.assign(new Error('given up'), { status: 409 })); else { made.add(requestKey); done({}); } };
      }));
      h.onAskPress.mockImplementation(async (key: string) => ({ order: made.has(key) ? order() : null, givenUp: shut.has(key) }));
      h.onGiveUpPress.mockImplementation(async (key: string) => { if (!made.has(key)) shut.add(key); return { order: made.has(key) ? order() : null, givenUp: shut.has(key) }; });
      return h;
    };
    const [one, two] = [server(), server()];
    const tab = (h: ReturnType<typeof handlers>) => { const at = within(render(<LocalDesk data={data()} {...h} />).container); fireEvent.click(at.getByRole('tab', { name: /ideas and orders/i })); return at; };
    const a = tab(one);
    fireEvent.click(a.getByRole('button', { name: 'Order 3 questions' }));
    const b = tab(two);
    await waitFor(() => expect(b.getByRole('alert').textContent).toContain('may still be on its way'));
    expect([two.onGiveUpPress.mock.calls.length, stored().length]).toEqual([0, 1]);
    arrive();
    await waitFor(() => expect(a.getByRole('status').textContent).toContain('Ordered.'));
    expect([made.size, shut.size]).toEqual([1, 0]);
    // The other tab finds it when it looks again.
    fireEvent.click(b.getByRole('button', { name: 'Look again' }));
    await waitFor(() => expect(b.getByRole('status').textContent).toContain('It was saved after all.'));
  });

  it('two orders without an answer: each says what it was, and giving one up leaves the other alone', async () => {
    store.set('quizball_desk_press:tarn:a-first', JSON.stringify({ market: 'ge', count: 2, difficulty: 'easy', topic: 'Finals of Orvel' }));
    store.set('quizball_desk_press:tarn:b-second', JSON.stringify({ market: 'tr', count: 1, difficulty: 'hard', topic: '' }));
    // From before it was written down.
    store.set('quizball_desk_press:tarn:c-old', '1');
    const h = show();
    const list = await waitFor(() => within(screen.getByRole('alert')).getAllByRole('listitem'));
    expect(list.map((li) => li.querySelector('span')!.textContent)).toEqual(['🇬🇪 Georgia · 2 questions · Easy · Finals of Orvel', '🇹🇷 Turkey · 1 question · Hard · any topic', 'An order']);
    fireEvent.click(within(list[1]!).getByRole('button', { name: 'Give this order up' }));
    await waitFor(() => expect(stored()).toEqual(['a-first', 'c-old']));
    expect(h.onGiveUpPress.mock.calls).toEqual([['b-second']]);
    // The others are still open: nothing new is ordered over them, and they can be seen.
    expect(button('Order 3 questions').disabled).toBe(true);
    expect(within(screen.getByRole('alert')).getAllByRole('listitem')).toHaveLength(2);
  });

  it('one tab ends its order while another\'s is open: only its own key goes', async () => {
    const h = handlers();
    let answer: (v: unknown) => void = () => {};
    h.onCreateOrder.mockReturnValue(new Promise((r) => { answer = r; }));
    show({}, h);
    fireEvent.click(button('Order 3 questions'));
    store.set('quizball_desk_press:tarn:from-another-tab', '1');
    answer({});
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Ordered.'));
    expect(stored()).toEqual(['from-another-tab']);
  });

  it('says under each field where its words go: the subject to the web, the note to the AI beside it', async () => {
    const h = show();
    const form = button(/^Order \d/).closest('form')!;
    expect(form.textContent).toMatch(/About what\?[^]*The AI searches the web for these words\.[^]*Anything to add[^]*The AI reads this together with the subject\./);
    fireEvent.change(within(form).getByLabelText('About what?'), { target: { value: 'Finals of Orvel' } });
    fireEvent.change(within(form).getByLabelText('Anything to add, if you like'), { target: { value: 'nothing about penalties' } });
    await press(h, 1);
    expect(sent(h, 1)).toMatchObject({ topic: 'Finals of Orvel', note: 'nothing about penalties' });
    // Of an idea it is the agent who worded the subject: the editor sees it before accepting.
    expect(screen.getByText('The web will be searched for: Cup finals of Tarnwick')).not.toBeNull();
    fireEvent.click(button('Change'));
    expect(button('Order it like this').closest('form')!.textContent).toContain('The AI reads this together with the subject.');
  });

  it('a lost answer to any other button: the page is read again and says what to do', async () => {
    const h = handlers();
    h.onConfirmIdea.mockRejectedValueOnce(new Error('no connection'));
    show({}, h);
    fireEvent.click(button('Accept'));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Nothing is done twice'));
    expect(h.onRefresh).toHaveBeenCalled();
  });

  it('a refusal by the server is one: nothing is looked for', async () => {
    const h = handlers();
    h.onCreateOrder.mockRejectedValueOnce(Object.assign(new Error('limit'), { status: 400 }));
    show({}, h);
    await press(h, 1);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('This was not saved'));
    await press(h, 2);
    expect(sent(h, 2).requestKey).not.toBe(sent(h, 1).requestKey);
  });

  it('a fault of ours, a long wait and a login nobody can vouch for are told as what they are', () => {
    show({ orders: [
      order({ id: 'fault', stage: 'trouble', endedBy: 'fault', ready: 1, canCancel: false }), order({ id: 'late', stage: 'trouble', endedBy: 'waited', canCancel: false }), order({ id: 'part', stage: 'trouble', ready: 3, refused: { broken: 1, fact: 1 }, canCancel: false }),
      order({ id: 'login', waitsFor: 'login' }), order({ id: 'account', waitsFor: 'account' }), order({ id: 'drafts', waitsFor: 'drafts' }), order({ id: 'part-back', stage: 'done', ready: 3, takenBack: 2, canCancel: false }),
    ] });
    const row = (id: string) => screen.getByTestId(`order-${id}`).textContent;
    expect(row('fault')).toContain('Stopped. Ready: 1 of 5');
    expect(row('fault')).toContain('says nothing about the questions');
    expect(row('late')).toContain('Nobody was free to do it for two days.');
    expect(row('part')).toContain('Could not be finished: 1');
    expect(row('part')).toContain('Thrown away: 1 fact not confirmed');
    for (const id of ['fault', 'late', 'part']) expect(row(id)).not.toMatch(/passed the checks|did not pass/);
    expect(row('login')).toContain('could not be confirmed that the AI login is our subscription, so nothing was started');
    expect(row('account')).toContain('used up or busy');
    expect(row('drafts')).toContain('comes by itself when that ends');
    expect(row('part-back')).toContain('Cancelled: 2. The others were written already.');
    expect(row('part')).not.toContain('Cancelled');
  });

  it('says so when the limit is reached or nothing can make questions', () => {
    show({ nightlyCap: { ...data().nightlyCap, usedByGameCountry: { 'moneyDrop:ge': 5 } } });
    expect(button('Accept').disabled).toBe(true);
    expect(button(/^Order \d/).disabled).toBe(true);
    expect(screen.getAllByText(/limit for this country is reached/i).length).toBeGreaterThan(0);
    cleanup();
    show({ makers: [] });
    expect(screen.getByText(/the helper is not running/i)).not.toBeNull();
    expect(screen.queryByRole('button', { name: /^Order \d/ })).toBeNull();
    expect(button('Accept').disabled).toBe(true);
  });

  it('says of an order what is really there', () => {
    show({ orders: [
      order({ id: 'w', stage: 'waiting' }), order({ id: 'm', stage: 'making', ready: 2 }), order({ id: 'd', stage: 'done', ready: 5, canCancel: false }), order({ id: 's', stage: 'short', ready: 3, canCancel: false, refused: { fact: 2, repeat: 1 } }),
      order({ id: 'n', stage: 'nothing', canCancel: false }), order({ id: 'x', stage: 'cancelled', canCancel: false }), order({ id: 'other', stage: 'waiting', canCancel: false, by: 'Orvel Editor' }),
    ] });
    const row = (id: string) => screen.getByTestId(`order-${id}`);
    expect(row('w').textContent).toContain('Waiting for its turn');
    expect(row('w').textContent).not.toMatch(/Being made|Ready:/);
    expect(row('m').textContent).toContain('Being made · 2 of 5 ready');
    expect(row('d').textContent).toContain('Ready: 5 of 5');
    expect(row('s').textContent).toContain('Ready: 3 of 5. The others did not pass a check.');
    expect(row('s').textContent).toContain('2 fact not confirmed, 1 asked already');
    expect(row('n').textContent).toContain('None passed the checks');
    // Only one's own order, and only while there is something to stop.
    expect(['w', 'm', 'd', 's', 'n', 'x', 'other'].filter((id) => within(row(id)).queryByRole('button', { name: 'Cancel' }))).toEqual(['w', 'm']);
  });

  it('keeps what is typed, and its place, while the page reads itself again', () => {
    const h = handlers();
    const page = (refreshing: boolean) => <LocalDesk data={data()} refreshing={refreshing} {...h} />;
    const { rerender } = render(page(false));
    fireEvent.click(screen.getByRole('tab', { name: /ideas and orders/i }));
    const topic = screen.getByLabelText('About what?') as HTMLInputElement;
    fireEvent.change(topic, { target: { value: 'Orvel' } });
    rerender(page(true));
    expect([topic.value, topic.disabled, button(/^Order \d/).disabled]).toEqual(['Orvel', false, true]);
  });

  it('is all there in Georgian', () => {
    show({ orders: [order({ stage: 'short', ready: 3, refused: { page: 1 } })] });
    fireEvent.click(button(/ქართული/));
    for (const text of ['ტარნვიკის ფინალები', 'ვინ მოიგო პირველი ფინალი?', ORDERS_COPY.ka.ideasTitle, ORDERS_COPY.ka.orderTitle, ORDERS_COPY.ka.unseen]) expect(screen.getByText(text)).not.toBeNull();
    expect(screen.getByTestId('order-o1').textContent).toContain('მზადაა: 3 / 5');
    expect(Object.keys(ORDERS_COPY.ka)).toEqual(Object.keys(ORDERS_COPY.en));
  });

  it('the keys that decide on a question do nothing while the orders are open', async () => {
    const preview = { heading: 'Money Drop', prompt: 'Who won?', options: ['Tarnwick', 'Orvel'], expected: 'Tarnwick' };
    const own = { ...handlers(), onReview: vi.fn().mockResolvedValue({ decisionId: 'd', market: 'ge' }) };
    render(<LocalDesk {...own} data={data({ canOrder: true, reviewTotal: 1, reviewQueue: [{
      id: 'q', country: 'ge', game: 'moneyDrop', gameName: 'Money Drop', gameNameKa: 'ფულის წვეთი', level: 'easy', where: '', whereKa: '', madeBy: '', madeAt: '', madeAtKa: '',
      previewEn: preview, previewKa: preview, proof: { quote: 'Tarnwick won', sourceTitle: 'Finals', sourceUrl: 'https://orvel.example/final' }, checks: [],
    }] })} />);
    fireEvent.click(screen.getByRole('tab', { name: /ideas and orders/i }));
    for (const key of ['a', 'r', '1']) fireEvent.keyDown(window, { key });
    expect(own.onReview).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: /questions to check/i }));
    fireEvent.keyDown(window, { key: 'a' });
    await waitFor(() => expect(own.onReview).toHaveBeenCalledTimes(1));
  });

  it('a proof of several pages has a link to each', () => {
    const preview = { heading: 'Money Drop', prompt: 'Who won?', options: ['Tarnwick', 'Orvel'], expected: 'Tarnwick' };
    const pages = [{ url: 'https://orvel.example/final', title: 'Finals' }, { url: 'https://orvel.example/squads', title: 'Squads' }];
    render(<LocalDesk {...handlers()} data={data({ reviewTotal: 1, reviewQueue: [{
      id: 'q', country: 'ge', game: 'moneyDrop', gameName: 'Money Drop', gameNameKa: 'ფულის წვეთი', level: 'easy', where: '', whereKa: '', madeBy: '', madeAt: '', madeAtKa: '',
      previewEn: preview, previewKa: preview, proof: { quote: 'Finals\nTarnwick won', sourceTitle: 'Finals', sourceUrl: pages[0]!.url, pages }, checks: [],
    }] })} />);
    expect(screen.getAllByRole('link', { name: /^Open the source/ }).map((a) => a.getAttribute('href'))).toEqual(pages.map((p) => p.url));
  });

  it('the writer\'s own words are not shown as a sentence of the page', () => {
    const preview = { heading: 'Money Drop', prompt: 'Who won?', options: ['Tarnwick', 'Orvel'], expected: 'Tarnwick' };
    const card = (said: boolean) => ({
      id: 'q', country: 'ge', game: 'moneyDrop' as const, gameName: 'Money Drop', gameNameKa: 'ფულის წვეთი', level: 'easy' as const, where: '', whereKa: '', madeBy: '', madeAt: '', madeAtKa: '',
      previewEn: preview, previewKa: preview, proof: { quote: 'Tarnwick won the final', sourceTitle: 'orvel.example', sourceUrl: 'https://orvel.example/final', ...(said ? { said } : {}) }, checks: [],
    });
    const { unmount } = render(<LocalDesk {...handlers()} data={data({ reviewTotal: 1, reviewQueue: [card(true)] })} />);
    expect(screen.getByTestId('proof').textContent).toContain('The writer says, with this page: Tarnwick won the final');
    unmount();
    render(<LocalDesk {...handlers()} data={data({ reviewTotal: 1, reviewQueue: [card(false)] })} />);
    expect(screen.getByTestId('proof').textContent).not.toContain('The writer says');
  });

  it('a card says which order it came from', () => {
    const preview = { heading: 'Money Drop', prompt: 'Who won?', options: ['Tarnwick', 'Orvel'], expected: 'Tarnwick' };
    render(<LocalDesk {...handlers()} data={data({ reviewTotal: 1, reviewQueue: [{
      id: 'q', country: 'ge', game: 'moneyDrop', gameName: 'Money Drop', gameNameKa: 'ფულის წვეთი', level: 'easy', where: '', whereKa: '', madeBy: '', madeAt: '', madeAtKa: '', order: { by: 'Tarn Editor', topic: 'Cup finals' },
      previewEn: preview, previewKa: preview, proof: { quote: 'Tarnwick won the final of 1998', sourceTitle: 'Finals', sourceUrl: 'https://orvel.example' }, checks: [],
    }] })} />);
    expect(screen.getByText('From an order: Cup finals · by Tarn Editor')).not.toBeNull();
  });
});
