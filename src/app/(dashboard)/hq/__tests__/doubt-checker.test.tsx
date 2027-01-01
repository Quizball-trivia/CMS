import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HarnessDoubtCheck, HarnessDoubtChecker, HarnessDoubtRow } from '@/types';

const h = vi.hoisted(() => ({ doubtChecker: vi.fn(), decideDoubt: vi.fn(), setPolicy: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
const toast = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const { DoubtCheck, DoubtCheckerPage, standing } = await import('../content/doubt-checker');
const { doubtLine, ItemQuality } = await import('../content/quality');

const AT = '2030-01-02T06:00:00Z';
const link = { url: 'https://www.moon.example/rovers', says: 'the list' };
const check = (over: Partial<HarnessDoubtCheck> = {}): HarnessDoubtCheck => ({
  id: 'c1', state: 'person', round: 2, doubt: 'Moon Rovers wear blue', note: 'Asked twice, one AI calls it wrong and the other fine.', by: null, canOut: true, canUndo: false, at: AT,
  opinions: [
    { round: 1, model: 'claude-opus-5-6', verdict: 'unsure', why: 'No page says it.', right: '', links: [] },
    { round: 2, model: 'claude-opus-5-6', verdict: 'fine', why: 'They wear blue at home.', right: '', links: [link] },
    { round: 2, model: 'gpt-6.3-astra', verdict: 'wrong', why: 'They wear green.', right: 'Green', links: [link] },
  ], ...over,
});
const row = (over: Partial<HarnessDoubtRow> = {}): HarnessDoubtRow => ({ ...check(), game: 'a', name: 'Moon Quiz', shelf: 'days', item: '2030-02-03:0', title: 'What do Moon Rovers wear?', ...over });
const data = (over: Partial<HarnessDoubtChecker> = {}): HarnessDoubtChecker => ({ on: true, perDay: 35, agents: 2, counts: { waiting: 7, checking: 2, person: 1, maker: 0, fine: 30, fixed: 1, late: 0 }, person: [row()], maker: [], done: [row({ id: 'c2', state: 'fixed', note: 'Taken out of the game.', canOut: false, canUndo: true, title: 'Name a crater' })], ...over });
const wrap = (node: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })}>{node}</QueryClientProvider>);

beforeEach(() => {
  h.doubtChecker.mockReset().mockResolvedValue(data());
  h.decideDoubt.mockReset().mockResolvedValue({ state: 'fine', note: 'Tova says it is fine.' });
  h.setPolicy.mockReset().mockResolvedValue({});
  Object.values(toast).forEach((t) => t.mockReset());
});
afterEach(cleanup);

describe('who settles what looks untrue', () => {
  it('says it in the words that are true now', () => {
    const line = (doubts: number, checking?: number, person?: number, maker?: number) => doubtLine({ doubts, checking, person, maker });
    expect(line(14, 12, 2)).toBe('14 have something that looks untrue. Two AIs look 12 up, some every day. 2 are left for a person.');
    expect(line(1, 1, 0)).toBe('One has something that looks untrue. Two AIs look it up, some every day.');
    expect(line(1, 0, 1)).toBe('One has something that looks untrue. Only a person can decide about it.');
    expect(line(8, 0, 1, 7)).toBe('8 have something that looks untrue. The Darts maker corrects 7. 1 is left for a person.');
    expect(line(3, 0, 0)).toBe('3 have something that looks untrue. The Doubt Checker is switched off, so nobody checks them.');
    expect(line(3, 0, 1)).toBe('3 have something that looks untrue. 1 is left for a person. The Doubt Checker is switched off, so nobody checks the other 2.');
    // A server from before the Doubt Checker.
    expect(line(3)).toBe('3 have something that looks untrue.');
  });
  it('tells where one doubt stands', () => {
    expect(standing(check({ state: 'checking', round: 1 }))).toBe('Two AIs are looking it up.');
    expect(standing(check({ state: 'checking' }))).toMatch(/did not settle it/);
    expect(standing(check({ state: 'wrong', note: 'The day is being made again.' }))).toBe('The day is being made again.');
    expect(standing(check({ state: 'fine', by: 'Tova', note: 'Tova says it is fine.' }))).toBe('Tova says it is fine.');
    expect(standing(check({ state: 'fine', note: '' }))).toMatch(/found nothing wrong/);
  });
});

describe('one doubt', () => {
  it('shows what each said last, with its pages, and nothing while they look', () => {
    const { rerender } = wrap(<DoubtCheck check={check()} />);
    expect(screen.getByText('They wear blue at home.', { exact: false })).toBeTruthy();
    expect(screen.getByText('Right: Green', { exact: false })).toBeTruthy();
    expect(screen.queryByText('No page says it.', { exact: false })).toBeNull();
    expect(screen.getAllByRole('link', { name: 'moon.example' })).toHaveLength(2);
    rerender(<QueryClientProvider client={new QueryClient()}><DoubtCheck check={check({ state: 'checking' })} /></QueryClientProvider>);
    expect(screen.queryByText('They wear green.', { exact: false })).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('closes it at once, and asks before the game changes', async () => {
    wrap(<DoubtCheck check={check()} />);
    fireEvent.click(screen.getByRole('button', { name: 'It is wrong' }));
    expect(h.decideDoubt).not.toHaveBeenCalled();
    h.decideDoubt.mockResolvedValueOnce({ state: 'person', note: 'Only 30 rounds are in the game.' });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'It is wrong' }));
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('Only 30 rounds are in the game.', expect.anything()));
    expect(h.decideDoubt).toHaveBeenCalledWith('c1', 'out');
    fireEvent.click(screen.getByRole('button', { name: 'It is fine' }));
    await waitFor(() => expect(h.decideDoubt).toHaveBeenLastCalledWith('c1', 'fine'));
  });
  it('offers no program where there is none', () => {
    wrap(<DoubtCheck check={check({ canOut: false })} />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['It is fine']);
  });
  it('stands at its question, also after the doubt was closed', () => {
    wrap(<ItemQuality quality={{ verdict: 'good', reasons: [], right: null, doubt: '', why: '', at: AT, check: check({ state: 'fine', note: '' }) }} />);
    expect(screen.queryByText('Looks untrue:')).toBeNull();
    expect(screen.getByText('An AI editor thought: Moon Rovers wear blue')).toBeTruthy();
  });
});

describe('its page', () => {
  it('shows what waits for a person and what it did, and undoes it', async () => {
    wrap(<DoubtCheckerPage />);
    expect(await screen.findByText('What do Moon Rovers wear?')).toBeTruthy();
    expect(screen.getAllByText(/Moon Quiz · 2030-02-03/)).toHaveLength(2);
    expect(screen.queryByText('With the Darts maker')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Put back' }));
    await waitFor(() => expect(h.decideDoubt).toHaveBeenCalledWith('c2', 'undo'));
  });
  it('is switched and slowed down by its policies', async () => {
    wrap(<DoubtCheckerPage />);
    fireEvent.click(await screen.findByRole('button', { name: /How it works/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch off' }));
    await waitFor(() => expect(h.setPolicy).toHaveBeenCalledWith('doubts.on', false));
    await waitFor(() => expect((screen.getByRole('combobox') as HTMLSelectElement).disabled).toBe(false));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '60' } });
    await waitFor(() => expect(h.setPolicy).toHaveBeenLastCalledWith('doubts.per_day', 60));
  });
  it('says so when it is off, or when one of its agents is', async () => {
    h.doubtChecker.mockResolvedValue(data({ on: false }));
    wrap(<DoubtCheckerPage />);
    expect(await screen.findByText('The Doubt Checker is switched off.')).toBeTruthy();
    cleanup();
    h.doubtChecker.mockResolvedValue(data({ leftOut: ['Moon Quiz', 'Crater Run'] }));
    wrap(<DoubtCheckerPage />);
    fireEvent.click(await screen.findByRole('button', { name: /How it works/ }));
    expect(await screen.findByText(/does not show them: Moon Quiz, Crater Run\./)).toBeTruthy();
    cleanup();
    h.doubtChecker.mockResolvedValue(data({ agents: 1 }));
    wrap(<DoubtCheckerPage />);
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
