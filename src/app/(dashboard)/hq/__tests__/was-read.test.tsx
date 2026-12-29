import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HarnessReadRow } from '@/types';

const h = vi.hoisted(() => ({ reads: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {}, ApiClientError: class extends Error {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { nextWords, share, WasRead, worstFirst } = await import('../content/was-read');

const NOW = Date.parse('2027-01-10T08:00:00Z');
const row = (name: string, over: Partial<HarnessReadRow> = {}): HarnessReadRow => ({
  key: name, game: name, name, unit: 'question', live: 200, english: 100, languages: null, oldest: '2026-11-01T08:00:00Z', turn: '2027-01-10T14:00:00Z', doneBy: '2027-01-24T08:00:00Z', why: '', bad: false, ...over,
});
const show = () => render(<QueryClientProvider client={new QueryClient()}><WasRead /></QueryClientProvider>);
const open = async () => fireEvent.click(await screen.findByRole('button', { name: /What was read/ }));
afterEach(cleanup);

describe('what was read', () => {
  it('never rounds to all or to nothing', () => {
    expect([share(1, 5000), share(4999, 5000), share(0, 5), share(5, 5), share(0, 0), share(null, 5), share(null, null)]).toEqual(['1%', '99%', '0%', '100%', '100%', '', '']);
  });
  it('says when the oldest has its turn, or what keeps it from being read', () => {
    expect(nextWords(row('a'), NOW)).toBe('Oldest waits since 1 Nov, next reading roughly in 6h, all in English by 24 Jan');
    expect(nextWords(row('a', { unit: 'day', oldest: '2027-01-12T00:00:00Z', turn: null, doneBy: null }), NOW)).toBe('First unread day: 12 Jan, too little read to say when all is');
    expect(nextWords(row('a', { turn: '2027-01-10T07:50:00Z' }), NOW)).toContain('next reading soon');
    expect(nextWords(row('a', { english: 200, languages: 200 }), NOW)).toBe('All read');
    expect(nextWords(row('a', { english: 200, languages: 50 }), NOW)).toBe('All read in English');
    expect(nextWords(row('a', { english: 200 }), NOW)).toBe('All read in English');
    expect(nextWords(row('a', { why: 'The Quality Reader cannot open it' }), NOW)).toBe('The Quality Reader cannot open it');
  });
  it('puts what is wrong first, then what has the most left', () => {
    expect(worstFirst([row('done', { english: 200 }), row('half'), row('little', { english: 10 }), row('bad', { live: null, english: null, bad: true })]).map((r) => r.name)).toEqual(['bad', 'little', 'half', 'done']);
  });
  it('shows a list that could not be counted as not known, not as zero', async () => {
    h.reads.mockResolvedValue({ at: '2027-01-10T08:00:00Z', on: true, rows: [row('Moon Quiz', { live: null, english: null, turn: null, why: 'Could not be counted', bad: true }), row('Tide Test', { languages: 50 }), row('Crater Cup')] });
    show();
    await open();
    const lines = (await screen.findAllByRole('row')).slice(1).map((r) => [...r.children].map((c) => c.textContent));
    expect(lines[0]).toEqual(['Moon Quiz', 'not known', 'not known', 'not known', 'Could not be counted']);
    expect(lines.find((l) => l[0] === 'Tide Test')!.slice(1, 4)).toEqual(['200 questions', '50%', '25%']);
    expect(lines.find((l) => l[0] === 'Crater Cup')![3]).toBe('nobody');
  });
  it('says when the last count failed, whichever of the two noticed', async () => {
    h.reads.mockResolvedValue({ at: '2027-01-10T08:00:00Z', on: true, old: true, rows: [row('Moon Quiz')] });
    show();
    await open();
    expect((await screen.findByRole('alert')).textContent).toContain('The last count failed');
    cleanup();
    h.reads.mockResolvedValueOnce({ at: '2027-01-10T08:00:00Z', on: true, old: false, rows: [row('Moon Quiz')] }).mockRejectedValue(new Error('Down'));
    const client = new QueryClient();
    render(<QueryClientProvider client={client}><WasRead /></QueryClientProvider>);
    await open();
    await screen.findAllByText('Moon Quiz');
    expect(screen.queryByRole('alert')).toBeNull();
    await client.refetchQueries();
    expect((await screen.findByRole('alert')).textContent).toContain('could not be loaded again');
    expect(screen.getAllByText('Moon Quiz')).toHaveLength(2);
  });
  it('is not there on an older server, and says so when it cannot be read', async () => {
    h.reads.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }));
    const { container } = show();
    await vi.waitFor(() => expect(h.reads).toHaveBeenCalled());
    expect(container.textContent).toBe('');
    cleanup();
    h.reads.mockRejectedValue(Object.assign(new Error('Down'), { status: 503 }));
    show();
    await open();
    expect((await screen.findByRole('alert')).textContent).toContain('could not be counted');
  });
});
