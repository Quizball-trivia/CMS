import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { MarketMix } from '@/types';

const h = vi.hoisted(() => ({ marketMix: vi.fn(), setMarketMix: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {} }));
vi.mock('sonner', () => ({ toast }));
const { Countries, withLevel } = await import('../content/countries');

// Invented categories.
const mix = (over: Partial<MarketMix> = {}): MarketMix => ({
  at: '2026-12-24T10:00:00Z', offered: 14,
  markets: [{ code: 'aa', name: 'Moonland', countries: ['AA'], players: 300 }, { code: 'bb', name: 'Starland', countries: ['BB'], players: 100 }, { code: 'other', name: 'Everywhere else', countries: [], players: 600 }],
  categories: [
    { id: 'cup', name: 'Galaxy Cup', home: null, questions: 60, worldCup: 'card' },
    { id: 'part', name: 'Galaxy Cup of 3020', home: 'aa', questions: 50, worldCup: 'part' },
    { id: 'moon', name: 'Moon League', home: 'aa', questions: 40, worldCup: null },
    { id: 'star', name: 'Star League', home: 'bb', questions: 45, worldCup: null },
  ],
  set: [{ market: 'bb', categoryId: 'moon', level: 'never', by: 'Tester', at: '2026-12-24T09:00:00Z' }],
  chance: { aa: { cup: 1, part: 0.1, moon: 0.36, star: 0.36 }, bb: { cup: 1, part: 0.1, moon: 0, star: 0.4 }, other: { cup: 1, part: 0.1, moon: 0.36, star: 0.36 } },
  ...over,
});
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Countries /></QueryClientProvider>);
const row = (name: string) => screen.getByText(name).closest('li')!;

beforeEach(() => {
  h.marketMix.mockReset().mockResolvedValue(mix());
  h.setMarketMix.mockReset().mockResolvedValue(mix());
  toast.error.mockReset();
});
afterEach(cleanup);

it('shows a country what is about it first, and how often each category comes up', async () => {
  show();
  expect(await screen.findByText(/300 people played Kick Off in the last 7 days, 30 in 100 of all players/)).toBeTruthy();
  expect(screen.getByText('About Moonland')).toBeTruthy();
  expect(within(row('Moon League')).getByText('In 36 of 100 matches')).toBeTruthy();
  expect(within(row('Moon League')).getByRole('button', { name: 'Normal' }).getAttribute('aria-pressed')).toBe('true');
});

it('changes one category, at once on screen, then with the new numbers', async () => {
  let answer: (m: MarketMix) => void = () => undefined;
  h.setMarketMix.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
  show();
  await screen.findByText('Moon League');
  fireEvent.click(within(row('Moon League')).getByRole('button', { name: 'Much more' }));
  await waitFor(() => expect(within(row('Moon League')).getByRole('button', { name: 'Much more' }).getAttribute('aria-pressed')).toBe('true'));
  await waitFor(() => expect(h.setMarketMix).toHaveBeenCalledWith({ market: 'aa', categoryIds: ['moon'], level: 'most' }));
  const after = withLevel(mix(), 'aa', ['moon'], 'most');
  answer({ ...after, chance: { ...after.chance, aa: { ...after.chance.aa, moon: 0.9 } } });
  expect(await screen.findByText('In 90 of 100 matches')).toBeTruthy();
});

it('puts a change that was not saved back, and says so', async () => {
  h.setMarketMix.mockRejectedValue(new Error('No connection'));
  show();
  await screen.findByText('Moon League');
  fireEvent.click(within(row('Moon League')).getByRole('button', { name: 'Less' }));
  await waitFor(() => expect(toast.error).toHaveBeenCalled());
  await waitFor(() => expect(within(row('Moon League')).getByRole('button', { name: 'Normal' }).getAttribute('aria-pressed')).toBe('true'));
});

it('puts it back even when the server cannot be asked again, and keeps a later click', async () => {
  let refuse: (e: Error) => void = () => undefined;
  let answer: (m: MarketMix) => void = () => undefined;
  h.setMarketMix
    .mockReturnValueOnce(new Promise((_ok, no) => { refuse = no; }))
    .mockReturnValueOnce(new Promise((ok) => { answer = ok; }));
  show();
  await screen.findByText('Moon League');
  h.marketMix.mockRejectedValue(new Error('No connection'));
  const pressed = (name: string, level: string) => within(row(name)).getByRole('button', { name: level }).getAttribute('aria-pressed');
  fireEvent.click(within(row('Moon League')).getByRole('button', { name: 'Less' }));
  await waitFor(() => expect(pressed('Moon League', 'Less')).toBe('true'));
  fireEvent.click(within(row('Star League')).getByRole('button', { name: 'More' }));
  await waitFor(() => expect(pressed('Star League', 'More')).toBe('true'));
  refuse(new Error('No connection'));
  await waitFor(() => expect(pressed('Moon League', 'Normal')).toBe('true'));
  expect(pressed('Star League', 'More')).toBe('true');
  await waitFor(() => expect(h.setMarketMix).toHaveBeenCalledTimes(2));
  answer(withLevel(mix(), 'aa', ['star'], 'more'));
  await waitFor(() => expect(within(row('Star League')).getByText(/questions/)).toBeTruthy());
  expect(pressed('Star League', 'More')).toBe('true');
  expect(pressed('Moon League', 'Normal')).toBe('true');
});

it('puts a refused level back when nothing else waits and the server cannot be asked again', async () => {
  h.setMarketMix.mockRejectedValueOnce(new Error('No connection'));
  show();
  await screen.findByText('Moon League');
  const asked = h.marketMix.mock.calls.length;
  h.marketMix.mockRejectedValue(new Error('No connection'));
  const pressed = (level: string) => within(row('Moon League')).getByRole('button', { name: level }).getAttribute('aria-pressed');
  fireEvent.click(within(row('Moon League')).getByRole('button', { name: 'Less' }));
  await waitFor(() => expect(h.marketMix.mock.calls.length).toBeGreaterThan(asked));
  await waitFor(() => expect(pressed('Normal')).toBe('true'));
  expect(pressed('Less')).toBe('false');
});

it('turns up everything of its own that nobody has set, and puts a country back to normal', async () => {
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Show more of its own (2)' }));
  await waitFor(() => expect(h.setMarketMix).toHaveBeenCalledWith({ market: 'aa', categoryIds: ['part', 'moon'], level: 'more' }));
  fireEvent.click(screen.getByRole('button', { name: /Starland/ }));
  expect(within(row('Moon League')).getByText('40 questions, set by Tester')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Back to normal' }));
  await waitFor(() => expect(h.setMarketMix).toHaveBeenLastCalledWith({ market: 'bb', categoryIds: ['moon'], level: 'normal' }));
});

it('does not offer more of the World Cup card: it is in every match', async () => {
  show();
  await screen.findByText('Galaxy Cup');
  expect(within(row('Galaxy Cup')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Never', 'Less', 'Always']);
});

it('finds a category by name', async () => {
  show();
  fireEvent.change(await screen.findByRole('searchbox', { name: 'Find a category' }), { target: { value: 'star' } });
  expect(screen.queryByText('Moon League')).toBeNull();
  expect(screen.getByText('Star League')).toBeTruthy();
});
