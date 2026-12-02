import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { HarnessComedian, HarnessComedianSet } from '@/types';

const h = vi.hoisted(() => ({ data: undefined as unknown, react: vi.fn(), ask: vi.fn() }));
vi.mock('@/hooks', () => ({
  useHarnessComedian: () => ({ data: h.data, error: null }),
  useAskComedian: () => ({ mutate: h.ask, isPending: false, error: null }),
  useReactToComedian: () => ({ mutate: h.react, isPending: false, error: null }),
}));

const { Comedian, atTime, beatsOf, georgianDay, timing } = await import('../comedian');

const set = (over: Partial<HarnessComedianSet> = {}): HarnessComedianSet => ({
  id: 's1', day: '2026-12-01', teaser: 'ხვალაც მოვალ. თქვენი იუზერებისგან განსხვავებით.',
  lines: ['გამარჯობა, ქვიზბოლ.', 'ბურთი მრგვალია, მოედანი მწვანე. გოლი!', 'ხვალაც მოვალ. თქვენი იუზერებისგან განსხვავებით.'],
  facts: ['ბურთი მართლა მრგვალია.'], laughed: 3, crickets: 1, laughedBy: ['Nika', 'Tazi', 'Tato'], cricketsBy: ['Gio'], mine: null, ...over,
});
const comedian = (over: Partial<HarnessComedian> = {}): HarnessComedian => ({ name: 'ავთო', status: 'on', writing: false, failed: null, sets: [set()], ...over });

/** Lets the show run: each sentence, stare and laugh sets the clock for the next, so time moves in small steps. */
function run(ms: number) {
  for (let t = 0; t < ms; t += 250) act(() => vi.advanceTimersByTime(250));
}

/** Presses play and lets him say the whole roast. */
function hear() {
  fireEvent.click(screen.getByRole('button', { name: 'მოუსმინე' }));
  run(60000);
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  h.react.mockReset();
  h.ask.mockReset();
});

it('names the roast by its day and keeps it off the page until play is pressed', () => {
  h.data = comedian();
  render(<Comedian />);
  expect(georgianDay('2026-12-01')).toBe('1 დეკემბერი');
  expect(georgianDay('not a day')).toBe('not a day');
  expect(screen.getByRole('heading', { name: 'როასტი, 1 დეკემბერი' })).toBeTruthy();
  expect(screen.getByText('ავთო')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'მოუსმინე' })).toBeTruthy();
  expect(screen.queryByText('გამარჯობა, ქვიზბოლ.')).toBeNull();
  // It can be marked without being played again: whoever heard it earlier, or on another machine, can still say so.
  expect(screen.getByRole('button', { name: /გამეცინა/ })).toBeTruthy();
  expect(screen.getByText('Nika, Tazi, Tato')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /ჭრიჭინები/ }));
  expect(h.react).toHaveBeenLastCalledWith({ id: 's1', reaction: 'crickets' });
  // What is behind it still waits until it has been heard.
  expect(screen.queryByText('სამწუხაროდ, სიმართლეა (1)')).toBeNull();
});

it('cuts a roast into the sentences he says, and holds the last one of each bit', () => {
  const beats = beatsOf(['ბურთი მრგვალია, მოედანი მწვანე. გოლი!', '„მოვიგებთო?" ვნახოთ. აბა რა.']);
  expect(beats.map((b) => b.text)).toEqual(['ბურთი მრგვალია, მოედანი მწვანე.', 'გოლი!', '„მოვიგებთო?"', 'ვნახოთ.', 'აბა რა.']);
  expect(beats.map((b) => b.punch)).toEqual([false, true, false, false, true]);
  expect(beats.map((b) => b.bit)).toEqual([0, 0, 1, 1, 1]);
  // A punchline sits longer than a sentence on the way to it; a long sentence takes longer to say, up to a limit.
  // After a sentence on the way he only breathes; after a punchline he stares, then laughs.
  expect(timing(beats[0]!)).toMatchObject({ hold: 0, laugh: 0 });
  expect(timing(beats[0]!).rest).toBeGreaterThan(0);
  expect(timing(beats[1]!).rest).toBe(0);
  expect(timing(beats[1]!).hold).toBeGreaterThan(0);
  expect(timing(beats[1]!).laugh).toBeGreaterThan(timing(beats[1]!).hold);
  // A long sentence takes longer to say, up to a limit.
  expect(timing({ bit: 0, text: 'ა'.repeat(40), punch: false }).say).toBeGreaterThan(timing(beats[1]!).say);
  expect(timing({ bit: 0, text: 'ა'.repeat(400), punch: false }).say).toBe(5200);
});

it('follows a recording: the sentence it has reached, and the laugh after a punchline', () => {
  const marks = [{ at: 0 }, { at: 2.5 }, { at: 4, laughAt: 6.5 }, { at: 8 }];
  expect(atTime(marks, 0)).toEqual({ shown: 1, part: 0 });
  expect(atTime(marks, 2.4)).toEqual({ shown: 1, part: 0 });
  expect(atTime(marks, 2.5)).toEqual({ shown: 2, part: 0 });
  expect(atTime(marks, 6)).toEqual({ shown: 3, part: 0 });
  expect(atTime(marks, 7)).toEqual({ shown: 3, part: 2 });
  expect(atTime(marks, 8.2)).toEqual({ shown: 4, part: 0 });
  expect(atTime([{ at: 1 }], 0.5)).toEqual({ shown: 0, part: 0 });
});

it('says the roast a sentence at a time and then leaves it whole with its truth and its marks', () => {
  vi.useFakeTimers();
  h.data = comedian();
  render(<Comedian />);
  fireEvent.click(screen.getByRole('button', { name: 'მოუსმინე' }));
  // While he talks the play button is gone; what is there is the small set of controls.
  expect(screen.queryByRole('button', { name: 'მოუსმინე' })).toBeNull();
  expect(screen.queryByText('გამარჯობა, ქვიზბოლ.')).toBeNull();
  // The lights come up, then the first bit. It is one sentence, so it is its own punchline: he stares, then laughs.
  run(1250);
  expect(screen.getByText('გამარჯობა, ქვიზბოლ.')).toBeTruthy();
  expect(screen.queryByText(/ბურთი მრგვალია/)).toBeNull();
  expect(document.querySelector('.hq-crowd-laugh')).toBeNull();
  run(2500);
  expect(document.querySelector('.hq-crowd-laugh')).toBeTruthy();
  // The second bit comes a sentence at a time: its punchline is not there with its first sentence.
  run(2250);
  expect(screen.getByText('ბურთი მრგვალია, მოედანი მწვანე.')).toBeTruthy();
  expect(screen.queryByText('გამარჯობა, ქვიზბოლ.')).toBeNull();
  expect(screen.queryByText('გოლი!')).toBeNull();
  expect(document.querySelector('.hq-crowd-laugh')).toBeNull();
  run(3250);
  expect(screen.getByText('გოლი!')).toBeTruthy();
  run(60000);
  expect(screen.getByText('ბურთი მრგვალია, მოედანი მწვანე. გოლი!')).toBeTruthy();
  expect(screen.getByText('ხვალაც მოვალ. თქვენი იუზერებისგან განსხვავებით.')).toBeTruthy();
  expect(screen.getByText('სამწუხაროდ, სიმართლეა (1)')).toBeTruthy();
  expect(screen.getByText('ბურთი მართლა მრგვალია.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'კიდევ ერთხელ' })).toBeTruthy();
  // He was heard, so the words are folded away for whoever wants to read them again.
  expect(screen.getByText('ხვალაც მოვალ. თქვენი იუზერებისგან განსხვავებით.').closest('details')?.open).toBe(false);
});

it('lets the listener stop him, send him on, and step back or forward', () => {
  vi.useFakeTimers();
  h.data = comedian();
  render(<Comedian />);
  fireEvent.click(screen.getByRole('button', { name: 'მოუსმინე' }));
  run(1250);
  expect(screen.getByText('გამარჯობა, ქვიზბოლ.')).toBeTruthy();
  // Stopped, he stays on the sentence he was on, however long the listener is away.
  fireEvent.click(screen.getByRole('button', { name: 'პაუზა' }));
  run(60000);
  expect(screen.getByText('გამარჯობა, ქვიზბოლ.')).toBeTruthy();
  expect(screen.queryByText('ბურთი მრგვალია, მოედანი მწვანე.')).toBeNull();
  // A step forward and a step back move him a sentence at a time, also while he waits.
  fireEvent.click(screen.getByRole('button', { name: 'შემდეგი წინადადება' }));
  expect(screen.getByText('ბურთი მრგვალია, მოედანი მწვანე.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'შემდეგი წინადადება' }));
  expect(screen.getByText('გოლი!')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'წინა წინადადება' }));
  expect(screen.queryByText('გოლი!')).toBeNull();
  // He cannot be stepped back off the start.
  for (let i = 0; i < 5; i++) fireEvent.click(screen.getByRole('button', { name: 'წინა წინადადება' }));
  expect(screen.getByText('გამარჯობა, ქვიზბოლ.')).toBeTruthy();
  // Sent on again, he carries on from there to the end.
  fireEvent.click(screen.getByRole('button', { name: 'გაგრძელება' }));
  run(60000);
  expect(screen.getByRole('button', { name: 'კიდევ ერთხელ' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'პაუზა' })).toBeNull();
});

it('shows who laughed and who did not, and a second press on your own mark takes it back', () => {
  vi.useFakeTimers();
  h.data = comedian();
  const { rerender } = render(<Comedian />);
  hear();
  expect(within(screen.getByRole('button', { name: /გამეცინა/ })).getByText('3')).toBeTruthy();
  expect(within(screen.getByRole('button', { name: /ჭრიჭინები/ })).getByText('1')).toBeTruthy();
  expect(screen.getByText('Nika, Tazi, Tato')).toBeTruthy();
  expect(screen.getByText('Gio')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /გამეცინა/ }));
  expect(h.react).toHaveBeenLastCalledWith({ id: 's1', reaction: 'laughed' });
  h.data = comedian({ sets: [set({ mine: 'laughed', laughed: 4, laughedBy: ['Nika', 'Tazi', 'Tato', 'Me'] })] });
  rerender(<Comedian />);
  expect(screen.getByText('Nika, Tazi, Tato, Me')).toBeTruthy();
  expect(screen.getByRole('button', { name: /გამეცინა/ }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: /გამეცინა/ }));
  expect(h.react).toHaveBeenLastCalledWith({ id: 's1', reaction: null });
});

it('keeps earlier roasts one press away: each is named by its day and plays the same way', () => {
  vi.useFakeTimers();
  h.data = comedian({ sets: [set(), set({ id: 's0', day: '2026-11-30', teaser: 'ძველი ხუმრობა.', lines: ['ძველი ხუმრობა.', 'კიდევ ერთი.'], laughed: 2, crickets: 0, laughedBy: ['Nika', 'Tazi'], cricketsBy: [] })] });
  render(<Comedian />);
  expect(screen.queryByRole('button', { name: /30 ნოემბერი/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'წინა როასტები (1)' }));
  fireEvent.click(screen.getByRole('button', { name: /30 ნოემბერი/ }));
  expect(screen.getByRole('heading', { name: 'როასტი, 30 ნოემბერი' })).toBeTruthy();
  expect(screen.queryByText('ძველი ხუმრობა.')).toBeNull();
  hear();
  expect(screen.getByText('ძველი ხუმრობა.')).toBeTruthy();
  expect(screen.getByText('კიდევ ერთი.')).toBeTruthy();
  expect(screen.getByText('Nika, Tazi')).toBeTruthy();
  // And back to today's.
  fireEvent.click(screen.getByRole('button', { name: /1 დეკემბერი/ }));
  expect(screen.getByRole('heading', { name: 'როასტი, 1 დეკემბერი' })).toBeTruthy();
});

it('keeps the roast he is saying on the stage when a newer one is written meanwhile', () => {
  vi.useFakeTimers();
  h.data = comedian();
  const { rerender } = render(<Comedian />);
  fireEvent.click(screen.getByRole('button', { name: 'მოუსმინე' }));
  run(1250);
  expect(screen.getByText('გამარჯობა, ქვიზბოლ.')).toBeTruthy();
  h.data = comedian({ sets: [set({ id: 's2', day: '2026-12-02', lines: ['ახალი დღე.'] }), set()] });
  rerender(<Comedian />);
  expect(screen.getByRole('heading', { name: 'როასტი, 1 დეკემბერი' })).toBeTruthy();
  expect(screen.getByText('გამარჯობა, ქვიზბოლ.')).toBeTruthy();
  // The new one is a press away, with the earlier ones.
  fireEvent.click(screen.getByRole('button', { name: 'წინა როასტები (1)' }));
  expect(screen.getByRole('button', { name: /2 დეკემბერი/ })).toBeTruthy();
});

it('gives someone who asked for no motion the roast at once', () => {
  const was = window.matchMedia;
  window.matchMedia = ((q: string) => ({ matches: q.includes('reduce') })) as unknown as typeof window.matchMedia;
  h.data = comedian();
  render(<Comedian />);
  fireEvent.click(screen.getByRole('button', { name: 'მოუსმინე' }));
  // Laid open to read, not folded away: there was no show to watch.
  expect(screen.getByText('ხვალაც მოვალ. თქვენი იუზერებისგან განსხვავებით.').closest('details')?.open).toBe(true);
  expect(screen.getByRole('button', { name: /გამეცინა/ })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'კიდევ ერთხელ' })).toBeNull();
  window.matchMedia = was;
});

it('has no name until the owners pick one, and can be sent on stage before his first roast', () => {
  h.data = comedian({ name: '', sets: [] });
  render(<Comedian />);
  expect(screen.getByRole('heading', { name: 'სტენდაპი' })).toBeTruthy();
  expect(screen.getByText('ჯერ სცენაზე არ გამოსულა')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'გამოვიდეს სცენაზე' }));
  expect(h.ask).toHaveBeenCalledTimes(1);
});

it('says when he is writing, when he is switched off and when his last try failed', () => {
  h.data = comedian({ writing: true });
  const { rerender } = render(<Comedian />);
  expect(screen.getByText('ავთო ახალ როასტს წერს…')).toBeTruthy();
  h.data = comedian({ status: 'paused', failed: 'every bit must be in Georgian' });
  rerender(<Comedian />);
  expect(screen.getByText('ავთო დასვენებაზეა (აგენტი გამორთულია)')).toBeTruthy();
  expect(screen.getByText(/ბოლო ცდა ჩაუვარდა: every bit must be in Georgian/)).toBeTruthy();
});

it('is left out where he is not set up or cannot be read: never a hole in the page', () => {
  h.data = undefined;
  const { container, rerender } = render(<Comedian />);
  expect(container.innerHTML).toBe('');
  h.data = comedian({ status: null });
  rerender(<Comedian />);
  expect(container.innerHTML).toBe('');
});
