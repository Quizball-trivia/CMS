// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Everything of the page but the calls to the server.
const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/services', async (real) => ({ ...(await real<object>()), apiClient: client }));
vi.mock('sonner', () => ({ toast }));
vi.mock('next/navigation', () => ({ usePathname: () => '/agents/review', useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/(dashboard)/agents/translation-progress', () => ({ TranslationProgressStrip: () => null }));
vi.mock('@/components/questions/translate-backfill-dialog', () => ({ TranslateBackfillDialog: () => null }));
const { default: ReviewPage } = await import('../../agents/review/page');

const seen = (at: string) => ({ questionAt: `2027-03-01 10:00:0${at}.123456+00`, payloadAt: null });
const queue = (title: string, version?: string) => ({ count: 1, groups: [{ source: 'daily', topic: null, count: 1, items: [{ id: 'q-1', type: 'mcq_single', difficulty: 'easy', categoryId: 'c', prompt: { en: title, ka: '' }, payload: { type: 'mcq_single', options: [] }, verdicts: null, warnings: null, source: 'daily', jobType: 'daily_challenge', topic: null, feedsChallenges: [], createdAt: '2027-03-01T10:00:00Z', ...(version && { seen: seen(version) }) }] }] });
let now = queue('Which moon club won?', '1');
const show = () => {
  client.get.mockImplementation(async (url: string) => (/\/review$/.test(url) ? now : /count$/.test(url) ? { count: 1 } : { items: [] }));
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ReviewPage /></QueryClientProvider>);
};
const approve = async () => { const b = await screen.findByRole('button', { name: /^Approve$/ }) as HTMLButtonElement; await waitFor(() => expect(b.disabled).toBe(false)); fireEvent.click(b); return b; };
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('approving a question of the agents', { timeout: 15_000 }, () => {
  it('sends what was on the screen, and asks to load it again when somebody changed it', async () => {
    now = queue('Which moon club won?', '1');
    show();
    client.post.mockRejectedValueOnce(Object.assign(new Error('changed'), { status: 409 }));
    const button = await approve();
    expect((await screen.findByRole('alert')).textContent).toContain('Somebody changed this question. Load it again.');
    expect(client.post).toHaveBeenCalledWith(expect.stringMatching(/\/review\/q-1\/approve$/), { seen: seen('1') });
    expect([button.disabled, toast.error.mock.calls.length]).toEqual([true, 0]);
    // The list loads itself anew: the new text comes, the word about it stays, and it cannot be approved yet.
    now = queue('Which moon club lost?', '2');
    await waitFor(() => expect(screen.getAllByText('Which moon club lost?').length).toBeGreaterThan(0), { timeout: 5000 });
    expect([screen.queryByRole('alert') !== null, button.disabled]).toEqual([true, true]);
    fireEvent.click(screen.getByRole('button', { name: 'Load it again' }));
    await waitFor(() => expect(screen.queryByText(/Somebody changed this question/)).toBeNull());
    client.post.mockResolvedValue(undefined);
    await approve();
    await waitFor(() => expect(client.post).toHaveBeenLastCalledWith(expect.stringMatching(/approve$/), { seen: seen('2') }));
  });

  it('works with an older server that does not say what was seen, and still says when something else fails', async () => {
    now = queue('Which moon club won?');
    show();
    client.post.mockRejectedValueOnce(Object.assign(new Error('down'), { status: 500 }));
    await approve();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Failed to approve'));
    expect(client.post.mock.calls[0]).toEqual([expect.stringMatching(/\/review\/q-1\/approve$/)]);
    expect(screen.queryByText(/Somebody changed this question/)).toBeNull();
  });
});
