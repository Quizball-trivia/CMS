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
const button = async (name: string | RegExp) => await screen.findByRole('button', { name }) as HTMLButtonElement;
const openIt = async () => { fireEvent.click(await button('Open the answers')); };
const approve = async () => { const b = await button(/^Approve$/); await waitFor(() => expect(b.disabled).toBe(false)); fireEvent.click(b); return b; };
const texts = (s: string) => screen.queryAllByText(s).length;
const WORD = /Somebody changed this question\. Load it again\./;
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe('approving a question of the agents', { timeout: 20_000 }, () => {
  it('approves only with the answers open, and sends the version they were opened with', async () => {
    now = queue('Which moon club won?', '1');
    show();
    expect((await button(/^Approve$/)).disabled).toBe(true);
    await openIt();
    client.post.mockResolvedValue(undefined);
    await approve();
    await waitFor(() => expect(client.post).toHaveBeenCalledWith(expect.stringMatching(/\/review\/q-1\/approve$/), { seen: seen('1') }));
  });

  it('keeps an open row as it was when a newer version comes, and shuts Approve until it is loaded again', async () => {
    now = queue('Which moon club won?', '1');
    show();
    await openIt();
    // The list loads itself anew every three seconds.
    now = queue('Which moon club lost?', '2');
    expect((await screen.findByText(WORD, undefined, { timeout: 6000 }))).toBeTruthy();
    expect([texts('Which moon club won?') > 0, texts('Which moon club lost?'), (await button(/^Approve$/)).disabled, (await button(/^Reject$/)).disabled]).toEqual([true, 0, true, true]);
    fireEvent.click(await button('Load it again'));
    await waitFor(() => expect(texts('Which moon club lost?')).toBeGreaterThan(0));
    expect(screen.queryByText(WORD)).toBeNull();
    client.post.mockResolvedValue(undefined);
    await approve();
    await waitFor(() => expect(client.post).toHaveBeenLastCalledWith(expect.stringMatching(/approve$/), { seen: seen('2') }));
  });

  it('does not let a late answer replace a row that was closed and opened anew', async () => {
    now = queue('Which moon club won?', '1');
    show();
    await openIt();
    now = queue('Which moon club lost?', '2');
    await screen.findByText(WORD, undefined, { timeout: 6000 });
    // The reload hangs, and answers with what was there when it was asked.
    let answer!: (v: unknown) => void;
    client.get.mockImplementation((url: string) => (/\/review$/.test(url) ? new Promise((r) => { answer = r; }) : Promise.resolve(/count$/.test(url) ? { count: 1 } : { items: [] })));
    fireEvent.click(await button('Load it again'));
    await waitFor(() => expect(answer).toBeTruthy());
    fireEvent.click(await button('Close the answers'));
    await openIt();
    expect(texts('Which moon club lost?')).toBeGreaterThan(0);
    answer(queue('Which moon club drew?', '3'));
    expect(await screen.findByText(WORD)).toBeTruthy();
    expect([texts('Which moon club lost?') > 0, texts('Which moon club drew?'), (await button(/^Approve$/)).disabled]).toEqual([true, 0, true]);
  });

  it('says the same when the server knows of a change before the page does', async () => {
    now = queue('Which moon club won?', '1');
    show();
    await openIt();
    client.post.mockRejectedValueOnce(Object.assign(new Error('changed'), { status: 409 }));
    await approve();
    expect(await screen.findByText(WORD)).toBeTruthy();
    expect([(await button(/^Approve$/)).disabled, toast.error.mock.calls.length]).toEqual([true, 0]);
  });

  it('shows what was saved here as the version that is approved, without a word about it', async () => {
    now = queue('Which moon club won?', '1');
    show();
    let said = false;
    const watch = new MutationObserver(() => { said ||= WORD.test(document.body.textContent ?? ''); });
    watch.observe(document.body, { childList: true, subtree: true });
    fireEvent.click(await button(/^Edit$/));
    // The list has the new text before the save has its answer.
    client.patch.mockImplementation(async () => { now = queue('Which moon club lost?', '2'); await new Promise((r) => setTimeout(r, 3500)); });
    fireEvent.click(await button(/^Save$/));
    await waitFor(() => expect(texts('Which moon club lost?')).toBeGreaterThan(0), { timeout: 8000 });
    client.post.mockResolvedValue(undefined);
    await approve();
    await waitFor(() => expect(client.post).toHaveBeenLastCalledWith(expect.stringMatching(/approve$/), { seen: seen('2') }));
    watch.disconnect();
    expect(said).toBe(false);
  });

  it('works with an older server that does not say what was seen, and still says when something else fails', async () => {
    now = queue('Which moon club won?');
    show();
    await openIt();
    client.post.mockRejectedValueOnce(Object.assign(new Error('down'), { status: 500 }));
    await approve();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Failed to approve'));
    expect(client.post.mock.calls[0]).toEqual([expect.stringMatching(/\/review\/q-1\/approve$/)]);
    // It tells a change by the text then.
    now = queue('Which moon club lost?');
    expect((await screen.findByText(WORD, undefined, { timeout: 6000 }))).toBeTruthy();
  });
});
