import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { HarnessOverview, HarnessSecondReader } from '@/types';

const act = vi.fn();
const done = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { success: done, error: vi.fn() } }));
vi.mock('@/hooks', () => ({ useHarnessItemAction: () => ({ mutate: act, isPending: false }) }));
const { SecondReader } = await import('../content/second-reader');
const { NeedsYou } = await import('../content/questions');
const { readerAlarm } = await import('../content/plain');
const { needsYou } = await import('../home');
afterEach(() => { cleanup(); act.mockClear(); });

const all = (text: string) => ({ en: text, ka: `${text} (ka)`, tr: `${text} (tr)` });
const reader = (over: Partial<HarnessSecondReader> = {}): HarnessSecondReader => ({
  on: true, waiting: 0, since: null, red: false, late: false, short: [], setAsideTotal: 0, setAside: [], ...over,
});
const refused = {
  id: 'i5', version: 9, category: 'Moon Cup', difficulty: 'easy' as const, updatedAt: '2026-12-26T10:00:00Z', languages: ['ka', 'tr'], issues: ['ka, refused by the second reader: another year', 'clumsy'],
  question: { prompt: all('Who won the Moon Cup?'), explanation: {}, options: [{ text: all('Blip Rovers'), correct: true }, { text: all('Krill Town'), correct: false }] },
};

it('shows nothing when nothing waits, and on an older server', () => {
  const { container, rerender } = render(<SecondReader reader={reader()} />);
  expect(container.textContent).toBe('');
  rerender(<SecondReader reader={undefined} />);
  expect(container.textContent).toBe('');
});

it('says how many wait and since when, and is an alarm only when that is bad', () => {
  const since = new Date(Date.now() - 5 * 3_600_000).toISOString();
  const { rerender } = render(<SecondReader reader={reader({ waiting: 2, since })} />);
  expect(screen.getByText(/2 questions wait for the second reader\. The oldest came 5h ago/)).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  rerender(<SecondReader reader={reader({ waiting: 1, since, red: true, late: true, short: ['Moon Cup'] })} />);
  expect(screen.getByRole('alert').textContent).toContain('1 question waits for the second reader: the oldest has waited more than two days, and Moon Cup has less than 30 days of questions.');
});

it('puts a red wait on the home page, and a calm one not', () => {
  const o = (r: HarnessSecondReader) => ({ accounts: [], stages: [], asks: [], runway: [], settings: { paused: false }, show: null, secondReader: r }) as unknown as HarnessOverview;
  expect(needsYou(o(reader({ waiting: 4 })), undefined)).toEqual([]);
  expect(needsYou(o(reader({ waiting: 4, red: true, late: true })), undefined).map((i) => i.key)).toEqual(['second-reader']);
  expect(readerAlarm(undefined)).toBeNull();
});

it('lists what was refused twice in the refused language, with "Use it"', () => {
  render(<SecondReader reader={reader({ setAsideTotal: 1, setAside: [refused] })} />);
  expect(screen.queryByText('Use it')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /1 question set aside/ }));
  // Every language somebody objected to: "Use it" publishes them all.
  expect(screen.getByText('Who won the Moon Cup? (ka)')).toBeTruthy();
  expect(screen.getByText('Who won the Moon Cup? (tr)')).toBeTruthy();
  expect(screen.getByText('English: Who won the Moon Cup?')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Use it' }));
  expect(act).toHaveBeenCalledWith({ itemId: 'i5', version: 9, action: 'use', note: '' }, expect.anything());
});

it('shows how many items were set aside after hitting the wait deadline and formats capped counts as 100+', () => {
  render(<SecondReader reader={reader({ timedOut: 3, setAsideTotal: 100, setAsideCapped: true, setAside: [refused] })} />);
  expect(screen.getByText(/3 items were set aside after waiting past the deadline/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /100\+ questions set aside/ }));
  expect(screen.getByText(/The newest 1 of 100\+/)).toBeTruthy();
});

it('says after "Approve" whether the question goes into the games or its translations are read first', () => {
  render(<NeedsYou items={[{ ...refused, tries: 3 }]} total={1} />);
  fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
  const { onSuccess } = act.mock.calls[0]![1];
  onSuccess({ id: 'i5', stage: 'localized' });
  onSuccess({ id: 'i5', stage: 'approved' });
  expect(done.mock.calls).toEqual([['Its translations are checked first, then it goes into the games'], ['Approved: it goes into the games']]);
});
