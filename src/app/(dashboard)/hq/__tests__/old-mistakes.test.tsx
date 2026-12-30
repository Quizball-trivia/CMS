import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HarnessHurtBoard, HarnessHurtDay } from '@/types';

const h = vi.hoisted(() => ({ hurtDays: vi.fn(), changeHurtDay: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {}, ApiClientError: class extends Error {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { allLooked, lookedWords, OldMistakes } = await import('../content/old-mistakes');

const day = (over: Partial<HarnessHurtDay> = {}): HarnessHurtDay => ({
  game: 'conexiones', label: 'Connections', day: '2027-03-04', version: '11', plan: null, what: ['Zor Quib is under “Played for Vlem FC”, which the career page rules out'], state: 'found', note: '', foundAt: '2027-03-01T01:00:00Z', canRemake: true, canUndo: false, ...over,
});
const game = (label: string, over = {}) => ({ game: label, label, remake: true, lookedAt: '2027-03-01T01:00:00Z' as string | null, days: 30, failed: false, ...over });
const board = (over: Partial<HarnessHurtBoard> = {}): HarnessHurtBoard => ({ auto: false, without: ['Football Race'], games: [game('Connections')], more: 0, days: [], ...over });
const show = () => render(<QueryClientProvider client={new QueryClient()}><OldMistakes /></QueryClientProvider>);
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('old mistakes in stored days', () => {
  it('says what was looked at, and never takes a failed look for nothing found', () => {
    expect(lookedWords(board())).toBe('30 days looked at, the oldest look 1 Mar, 05:00. No such check for Football Race.');
    expect(lookedWords(board({ without: [], games: [game('Connections'), game('Top 10', { failed: true, lookedAt: '2027-02-20T01:00:00Z' }), game('Minesweeper', { lookedAt: null })] }))).toBe('60 days looked at, the oldest look 20 Feb, 05:00. The last look failed: Top 10. Not looked at yet: Minesweeper.');
    expect(lookedWords(board({ without: [], games: [game('Connections', { lookedAt: null })] }))).toBe('No day looked at yet.');
    expect(lookedWords(board({ without: [], games: [game('Connections'), game('What Minute?', { unseen: 3 })] }))).toBe('60 days looked at, the oldest look 1 Mar, 05:00. What Minute?: 3 puzzles could not be compared in full.');
    const now = Date.parse('2027-03-01T10:00:00Z');
    const looked = (over: object[]) => allLooked({ games: over.map((o, i) => game(`g${i}`, o)) }, now);
    expect([looked([{}, {}]), looked([{}, { failed: true }]), looked([{}, { lookedAt: null }]), looked([{}, { lookedAt: '2027-02-26T01:00:00Z' }]), looked([{}, { unseen: 3 }]), looked([])]).toEqual([true, false, false, false, false, false]);
  });

  it('shows the days with why, disables Make again when hurt.auto is OFF, and sends the one that is clicked when ON', async () => {
    // train-5b blocker 2: when auto is OFF, Make again is disabled and explains why; clicking it sends nothing.
    h.hurtDays.mockResolvedValue(board({ auto: false, days: [day(), day({ day: '2027-03-06', version: '12', plan: 'p1', state: 'done', canRemake: false, canUndo: true })] }));
    const offView = show();
    const offFirst = within(await screen.findByRole('listitem', { name: 'Connections, 2027-03-04' }));
    const offBtn = offFirst.getByRole('button', { name: 'Make again' }) as HTMLButtonElement;
    expect(offBtn.disabled).toBe(true);
    expect(offFirst.getByText(/Remakes are switched off/)).toBeTruthy();
    fireEvent.click(offBtn);
    expect(h.changeHurtDay).not.toHaveBeenCalled();
    offView.unmount();

    // When auto is ON, Make again and Undo work as expected.
    h.hurtDays.mockResolvedValue(board({ auto: true, days: [day(), day({ day: '2027-03-06', version: '12', plan: 'p1', state: 'done', canRemake: false, canUndo: true }), day({ game: 'tenable', label: 'Top 10', day: '2027-03-07', what: ['Its list was taken out'], canRemake: false }), day({ day: '2027-03-09', state: 'person', note: 'Left alone: somebody played it' })] }));
    h.changeHurtDay.mockResolvedValue({ asked: true });
    show();
    const first = within(await screen.findByRole('listitem', { name: 'Connections, 2027-03-04' }));
    expect(first.getByText(/Zor Quib is under/)).toBeTruthy();
    fireEvent.click(first.getByRole('button', { name: 'Make again' }));
    await waitFor(() => expect(h.changeHurtDay).toHaveBeenCalledWith(expect.objectContaining({ game: 'conexiones', day: '2027-03-04', version: '11' }), 'remake'));
    fireEvent.click(within(screen.getByRole('listitem', { name: 'Connections, 2027-03-06' })).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(h.changeHurtDay).toHaveBeenCalledWith(expect.objectContaining({ version: '12', plan: 'p1' }), 'undo'));
    expect(within(screen.getByRole('listitem', { name: 'Top 10, 2027-03-07' })).queryByRole('button')).toBeNull();
    expect(screen.getByText('Left alone: somebody played it')).toBeTruthy();
  });

  it('says that nothing is wrong only when something was looked at, stays away on an older server and says when it cannot load', async () => {
    const lately = { lookedAt: new Date(Date.now() - 3_600_000).toISOString() };
    h.hurtDays.mockResolvedValueOnce(board({ games: [game('Connections', lately)] })).mockRejectedValue(new Error('down'));
    const client = new QueryClient();
    const { unmount } = render(<QueryClientProvider client={client}><OldMistakes /></QueryClientProvider>);
    expect(await screen.findByText(/^Nothing wrong found\. 30 days/)).toBeTruthy();
    // The list stays, and nothing is promised any more.
    await client.refetchQueries();
    expect((await screen.findByRole('alert')).textContent).toContain('could not be loaded again');
    expect(screen.queryByText(/Nothing wrong found/)).toBeNull();
    unmount();
    h.hurtDays.mockResolvedValue(board({ more: 4, games: [game('Connections', { ...lately, failed: true })] }));
    const half = show();
    expect((await screen.findByText(/^4 more are not shown\. 30 days/)).textContent).not.toContain('Nothing wrong');
    half.unmount();
    h.hurtDays.mockResolvedValue(board({ games: [game('Connections', { ...lately, unseen: 2 })] }));
    const part = show();
    expect((await screen.findByText(/2 puzzles could not be compared in full/)).textContent).not.toContain('Nothing wrong');
    part.unmount();
    h.hurtDays.mockRejectedValue(Object.assign(new Error('no'), { status: 404 }));
    const old = show();
    await waitFor(() => expect(h.hurtDays).toHaveBeenCalledTimes(5));
    expect(old.container.textContent).toBe('');
    old.unmount();
    h.hurtDays.mockRejectedValue(Object.assign(new Error('no'), { status: 500 }));
    show();
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
