import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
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
afterEach(cleanup);

describe('what was read', () => {
  it('never rounds to all or to nothing', () => {
    expect([share(1, 5000), share(4999, 5000), share(0, 5), share(5, 5), share(0, 0), share(null, 5), share(null, null)]).toEqual(['1%', '99%', '0%', '100%', '100%', '', '']);
  });
  it('says when the oldest has its turn, or what keeps it from being read', () => {
    expect(nextWords(row('a'), NOW)).toBe('Oldest waits since 1 Nov, its turn in 6h, all by 24 Jan');
    expect(nextWords(row('a', { unit: 'day', oldest: '2027-01-12T00:00:00Z', turn: null, doneBy: null }), NOW)).toBe('First unread day: 12 Jan, nothing read this week');
    expect(nextWords(row('a', { turn: '2027-01-10T07:50:00Z' }), NOW)).toContain('its turn now');
    expect(nextWords(row('a', { english: 200 }), NOW)).toBe('All read');
    expect(nextWords(row('a', { why: 'The Quality Reader cannot open it' }), NOW)).toBe('The Quality Reader cannot open it');
  });
  it('puts what is wrong first, then what has the most left', () => {
    expect(worstFirst([row('done', { english: 200 }), row('half'), row('little', { english: 10 }), row('bad', { live: null, english: null, bad: true })]).map((r) => r.name)).toEqual(['bad', 'little', 'half', 'done']);
  });
  it('shows a list that could not be counted as not known, not as zero', async () => {
    h.reads.mockResolvedValue({ at: '2027-01-10T08:00:00Z', on: true, rows: [row('Moon Quiz', { live: null, english: null, turn: null, why: 'Could not be counted', bad: true }), row('Tide Test', { languages: 50 }), row('Crater Cup')] });
    show();
    const lines = (await screen.findAllByRole('row')).slice(1).map((r) => [...r.children].map((c) => c.textContent));
    expect(lines[0]).toEqual(['Moon Quiz', 'not known', 'not known', 'not known', 'Could not be counted']);
    expect(lines.find((l) => l[0] === 'Tide Test')!.slice(1, 4)).toEqual(['200 questions', '50%', '25%']);
    expect(lines.find((l) => l[0] === 'Crater Cup')![3]).toBe('nobody');
  });
  it('is not there on an older server, and says so when it cannot be read', async () => {
    h.reads.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }));
    const { container } = show();
    await vi.waitFor(() => expect(h.reads).toHaveBeenCalled());
    expect(container.textContent).toBe('');
    cleanup();
    h.reads.mockRejectedValue(Object.assign(new Error('Down'), { status: 503 }));
    show();
    expect((await screen.findByRole('alert')).textContent).toContain('could not be counted');
  });
});
