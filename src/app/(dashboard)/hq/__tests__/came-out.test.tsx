import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HarnessOutput, HarnessOutputBoard } from '@/types';

const h = vi.hoisted(() => ({ output: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {}, ApiClientError: class extends Error {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { CameOut, inOrder, listWords, restWords, stockOf } = await import('../content/came-out');
const { StandsStill } = await import('../content/stands-still');

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const line = (key: string, over: Partial<HarnessOutput> = {}): HarnessOutput => ({
  key, name: key, unit: ['day', 'days'], state: 'ok', lastAt: ago(5), have: 23, want: 30, waiting: 0, waitingSince: null, since: null, why: '', ...over,
});
const board = (over: Partial<HarnessOutputBoard> = {}): HarnessOutputBoard => ({
  at: ago(0), countedAt: ago(1), paused: false, seats: [], lists: { games: [], unfinished: null },
  outputs: [line('Moon Quiz'), line('Crater Cup', { state: 'stopped', lastAt: ago(80), why: 'AI account Moon is empty until 13 Mar 02:02' }), line('Tide Test', { state: 'off', lastAt: null })],
  alarms: [{ key: 'output:crater', name: 'Crater Cup', level: 'red', text: 'Crater Cup: nothing new since 6 Mar 13:00.' }], ...over,
});
const show = (what: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{what}</QueryClientProvider>);
afterEach(cleanup);

describe('what came out', () => {
  it('puts the game that stands still first and says why', async () => {
    h.output.mockResolvedValue(board());
    show(<CameOut />);
    expect(await screen.findByText('AI account Moon is empty until 13 Mar 02:02')).toBeTruthy();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent?.slice(0, 9))).toEqual(['Crater Cu', 'Moon Quiz', 'Tide Test']);
    expect(screen.getAllByText('23 of 30 days')).toHaveLength(3);
    expect(screen.getByText('never')).toBeTruthy();
  });
  it('shows alarms only when there are any, and nothing on a server that has no such page', async () => {
    h.output.mockResolvedValue(board());
    show(<StandsStill />);
    expect(await screen.findByText(/nothing new since 6 Mar/)).toBeTruthy();
    cleanup();
    h.output.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }));
    h.output.mockClear();
    const { container } = show(<><StandsStill /><CameOut /></>);
    await vi.waitFor(() => expect(h.output).toHaveBeenCalledTimes(1));
    expect(container.textContent).toBe('');
    cleanup();
    h.output.mockRejectedValue(Object.assign(new Error('Down'), { status: 503 }));
    show(<StandsStill />);
    expect((await screen.findByRole('alert')).textContent).toContain('could not be read');
  });
  it('takes away what it showed when the server goes back to one without the page', async () => {
    const client = new QueryClient();
    h.output.mockResolvedValue(board());
    const { container } = render(<QueryClientProvider client={client}><StandsStill /><CameOut /></QueryClientProvider>);
    expect(await screen.findByText('Last new one')).toBeTruthy();
    h.output.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }));
    await client.refetchQueries();
    await vi.waitFor(() => expect(container.textContent).toBe(''));
  });
  it('says in grey that an account is empty while nothing waits for it', () => {
    const seat = { id: 'a', name: 'Moon', provider: 'claude', state: 'empty' as const, since: null, backAt: null, waiting: 0 };
    expect(restWords([seat, { ...seat, name: 'Sun', waiting: 3 }, { ...seat, name: 'Tide', state: 'ok' as const }])).toBe('AI account Moon is empty. Nothing waits for it.');
  });
  it('counts a stock, or what is on its way', () => {
    expect(stockOf(line('a', { have: null, want: null, waiting: 4 }))).toBe('4 on the way');
    expect(stockOf(line('a', { have: null, want: null }))).toBe('');
    expect(inOrder([line('a', { lastAt: ago(1) }), line('b', { lastAt: ago(9) })]).map((o) => o.key)).toEqual(['b', 'a']);
  });
  it('says in one line which list of names the new days use', () => {
    const game = { key: 'moon', name: 'Moon Quiz', kind: 'player', newest: 'moon-2', days: 0, rooms: 9, wrong: false, byHand: false };
    expect(listWords({ games: [game], unfinished: null })).toBe('New days use the newest list of names in every game.');
    // Never "the newest in every game" while one has none, or the newest is not in use.
    expect(listWords({ games: [game], unfinished: null, lacks: { list: null, games: ['Tide Test'] } })).toBe('No list of names is complete for Tide Test. They get no new days.');
    expect(listWords({ games: [game], unfinished: null, lacks: { list: 'moon-1', games: ['Tide Test', 'Moon Quiz'] } })).toBe('No list of names is complete for Tide Test, Moon Quiz. Their new days stay on the one before.');
    expect(listWords({ games: [game], unfinished: { id: 'moon-3', at: ago(2) } })).toBe('A newer list of names is loaded but not in use yet. New days stay on the one before.');
    expect(listWords({ games: [], unfinished: null })).toBe('Which list of names the games use is not known.');
    expect(listWords({ games: [{ ...game, days: 3 }], unfinished: null })).toBe('New days use the newest list of names in every game. 3 stored days keep their older one.');
    expect(listWords({ games: [game, { ...game, name: 'Tide Test', byHand: true }], unfinished: null })).toBe('A newer list of names is ready for Tide Test. A person has to move it.');
    expect(listWords({ games: [game, { ...game, key: 'tide', name: 'Tide Test', wrong: true }], unfinished: null })).toBe('New days are still made with an old list of names: Tide Test.');
  });
});
