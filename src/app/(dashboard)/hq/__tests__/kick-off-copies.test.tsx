// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KickOffCopies as Board, KickOffCopy } from '@/types';

const h = vi.hoisted(() => ({ kickOffCopies: vi.fn(), setPolicy: vi.fn(), setMark: vi.fn(), gameItems: vi.fn() }));
const k = vi.hoisted(() => ({ category: vi.fn(), setEnabled: vi.fn() }));
const bank = vi.hoisted(() => ({ getById: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/lib/kick-off-api', () => ({ kickOffApi: k }));
vi.mock('@/services/questions.service', () => ({ questionsService: bank }));
vi.mock('@/services', () => ({ apiClient: {}, ApiClientError: class extends Error {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { KickOffCopies, modeWords, shortWords, tally, versionIn, whyWords } = await import('../content/kick-off-copies');

const count = (found: string, n: number, kept = false) => ({ found, kept, n });
const board = (over: Partial<Board> = {}): Board => ({
  counting: false, says: 'All 1450 copies looked at', mode: 'dry', most: 25, markedAt: '2027-03-01T01:00:00Z', walk: { night: '2027-03-01', after: '', done: true }, stopped: null, off24: 0,
  counts: [count('same', 1400), count('answer', 2), count('answer', 1, true), count('off', 4), count('texts', 40), count('wording', 3)], copies: [], next: null, ...over,
});
const row = (over: Partial<KickOffCopy> = {}): KickOffCopy => ({ id: 'zq-0000000000000001', questionId: 'q-1', found: 'answer', says: 'Another option is right: the bank says “Orbit Town”, Kick Off “Dust United”', languages: ['en'], kept: false, foundAt: null, question: 'Which moon club won?', ...over });
const OPTIONS = ['Crater City', 'Dust United', 'Orbit Town'];
const question = { category_id: 'cat-1', prompt: { en: 'Which moon club won?', es: '¿Quién ganó?' }, payload: { options: OPTIONS.map((en, i) => ({ text: { en }, is_correct: i === 2 })) } };
const item = (over = {}) => ({ id: 'zq-0000000000000001', enabled: true, prompt: { en: 'Which moon club won?' }, options: OPTIONS.map((en) => ({ en })), correctIndex: 1, value: null, unit: {}, hash: 'h1', revision: '7', ...over });
/** The board, and a list for each kind that is asked for. */
const serve = (b: Board, lists: Record<string, KickOffCopy[]> = {}) => h.kickOffCopies.mockImplementation(async ({ found }: { found?: string } = {}) => ({ ...b, copies: found ? lists[found] ?? [] : [] }));
const show = () => render(<QueryClientProvider client={new QueryClient()}><KickOffCopies /></QueryClientProvider>);
const TITLE = /^Copies in Kick Off that no longer fit their question/;
const open = async () => { fireEvent.click(await screen.findByRole('button', { name: TITLE })); };
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const openRow = async (name: RegExp) => { fireEvent.click(await button(name)); return within((await screen.findByRole('heading', { name: 'Its copy in Kick Off' })).closest('li')!); };

beforeEach(() => { bank.getById.mockResolvedValue(question); k.category.mockResolvedValue({ id: 'cat-1', name: {}, items: [item()] }); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe('copies in Kick Off that no longer fit their question', () => {
  it('counts what goes out, what a person kept and what the daily check reads, each once', () => {
    const t = tally(board());
    expect([t.out, t.kept, t.check, t.kinds.map((x) => `${x.key} ${x.n}`)]).toEqual([6, 1, 43, ['off 4', 'answer 3', 'wording 3', 'texts 40']]);
    expect(shortWords(board())).toBe('6 should go out, 43 for the daily check');
    expect(shortWords(board({ mode: 'off' }))).toBe('6 should go out, 43 for the daily check. It is off now');
    expect(shortWords(board({ counting: true }))).toBe('Still counting. So far: 6 should go out, 43 for the daily check');
    expect([shortWords(board({ walk: null, mode: 'off' })), shortWords(board({ walk: null }))]).toEqual(['Off. Nothing was counted yet', 'Nothing counted yet']);
    expect(modeWords('on', 25)).toContain('at most 25 in 24 hours');
    expect(modeWords('dry', 25)).toContain('No copy goes out by itself');
    expect(whyWords(row({ found: 'texts', languages: ['es', 'ka'] }))).toBe('It reads differently in Spanish and Georgian.');
    expect(whyWords(row({ found: 'texts', languages: ['es', 'ka', 'tr', 'ru'] }))).toBe('It reads differently in 4 languages.');
    // A text that is missing is not shown in English: that is what differs.
    expect(versionIn({ prompt: { en: 'Who?' }, options: [] }, 'es').title).toBe('(not written)');
  });

  it('is not there with an older server, and says so when it cannot load', async () => {
    h.kickOffCopies.mockRejectedValue(Object.assign(new Error('no'), { status: 404 }));
    const old = show();
    await waitFor(() => expect(h.kickOffCopies).toHaveBeenCalled());
    expect(old.container.textContent).toBe('');
    old.unmount();
    h.kickOffCopies.mockRejectedValue(Object.assign(new Error('no'), { status: 500 }));
    show();
    await open();
    expect(screen.getByRole('alert').textContent).toBe('These copies could not be loaded.');
  });

  it('says how far the counting is, and when it stopped itself', async () => {
    serve(board({ counting: true, says: 'Still counting: 1200 of 1450 copies looked at' }));
    const counting = show();
    await open();
    expect(screen.getByText(/^Still counting: 1,200 of 1,450 copies looked at\./)).toBeTruthy();
    counting.unmount();
    serve(board({ mode: 'off', off24: 25, stopped: { at: 'x', off: 25, more: 6 } }));
    show();
    expect((await button(TITLE)).textContent).toContain('It stopped itself');
    await open();
    expect(screen.getByRole('alert').textContent).toContain('More than 25 copies should go out in 24 hours, so it stopped itself.');
  });

  it('shows both versions side by side, takes the copy out as it was shown, and puts it back', async () => {
    serve(board(), { off: [row({ id: 'zq-0000000000000009', found: 'off', says: 'Its question is archived', question: 'Another one?' })], answer: [row()] });
    show();
    await open();
    expect(await screen.findByText('Its question is archived.')).toBeTruthy();
    fireEvent.click(await button(/^Another answer is right/));
    const at = await openRow(/^Which moon club won\?/);
    const side = (name: string) => at.getByRole('heading', { name }).parentElement!.textContent;
    expect(side('The question')).toContain('Orbit Town (right answer)');
    expect(side('Its copy in Kick Off')).toContain('Dust United (right answer)');
    k.setEnabled.mockResolvedValue({});
    k.category.mockResolvedValue({ id: 'cat-1', name: {}, items: [item({ enabled: false, revision: '8' })] });
    fireEvent.click(at.getByRole('button', { name: 'Take it out' }));
    await waitFor(() => expect(at.getByRole('status').textContent).toBe('It is out of Kick Off. New matches do not ask it.'));
    expect(k.setEnabled).toHaveBeenCalledWith('zq-0000000000000001', false, 'h1', '7');
    expect(at.queryByRole('button', { name: 'Keep it' })).toBeNull();
    // Its version now, not the one from before it went out.
    fireEvent.click(at.getByRole('button', { name: 'Put it back' }));
    await waitFor(() => expect(k.setEnabled).toHaveBeenLastCalledWith('zq-0000000000000001', true, 'h1', '8'));
    await waitFor(() => expect(at.getByRole('status').textContent).toBe('It is back in Kick Off, and it stays there.'));
  });

  it('keeps one with a Good mark, takes that back, and shows what the server refuses', async () => {
    serve(board({ counts: [count('answer', 1)] }), { answer: [row()] });
    show();
    await open();
    const at = await openRow(/^Which moon club won\?/);
    h.setMark.mockResolvedValue({ itemId: row().id, marks: [] });
    fireEvent.click(at.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(at.getByRole('status').textContent).toBe('You kept it. It does not go out by itself.'));
    expect(h.setMark).toHaveBeenCalledWith('zone-match', 'kickoff', expect.objectContaining({ itemId: row().id, mark: 'good', title: 'Which moon club won?', lines: [{ text: 'Crater City', mark: 'wrong' }, { text: 'Dust United', mark: 'right' }, { text: 'Orbit Town', mark: 'wrong' }] }));
    fireEvent.click(at.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(h.setMark).toHaveBeenLastCalledWith('zone-match', 'kickoff', expect.objectContaining({ mark: null })));
    k.setEnabled.mockRejectedValue(new Error('This question changed since you opened it. Reload it and look again.'));
    fireEvent.click(await at.findByRole('button', { name: 'Take it out' }));
    await waitFor(() => expect(at.getByRole('status').textContent).toContain('This question changed since you opened it'));
    expect(at.getByRole('button', { name: 'Take it out' })).toBeTruthy();
  });

  it('offers only what works: no Keep for one that does not go out, no Take out for one it cannot find', async () => {
    serve(board({ counts: [count('texts', 1)] }), { texts: [row({ found: 'texts', says: 'It reads differently: es', languages: ['es'] })] });
    const words = show();
    await open();
    let at = await openRow(/^Which moon club won\?/);
    expect(at.getByText('¿Quién ganó?')).toBeTruthy();
    expect(at.getAllByText('(not written)').length).toBeGreaterThan(0);
    expect([at.queryByRole('button', { name: 'Keep it' }), at.queryByRole('button', { name: 'Take it out' }) !== null]).toEqual([null, true]);
    words.unmount();
    serve(board({ counts: [count('gone', 1)] }), { gone: [row({ questionId: null, found: 'gone', says: 'Its question was deleted' })] });
    h.gameItems.mockResolvedValue({ items: [{ id: row().id, title: 'Which moon club won?', lines: [{ text: 'Dust United', mark: 'right' }] }] });
    show();
    await open();
    at = await openRow(/^Which moon club won\?/);
    expect(at.getByText('It was deleted.')).toBeTruthy();
    expect(at.getByText('Dust United')).toBeTruthy();
    expect([at.queryByRole('button', { name: 'Keep it' }) !== null, at.queryByRole('button', { name: 'Take it out' })]).toEqual([true, null]);
    expect(at.getByRole('status').textContent).toBe('It goes out by itself when this is On.');
  });

  it('asks before it is switched on, and not before it is switched off', async () => {
    serve(board());
    h.setPolicy.mockResolvedValue({});
    show();
    await open();
    expect((await button('Only make a list')).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(await button('On'));
    expect(screen.getByRole('dialog').textContent).toContain('6 copies should go out now.');
    expect(h.setPolicy).not.toHaveBeenCalled();
    fireEvent.click(await button('Switch it on'));
    await waitFor(() => expect(h.setPolicy).toHaveBeenCalledWith('copies.mode', 'on'));
    await waitFor(() => expect((screen.getByRole('button', { name: 'Off' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(await button('Off'));
    await waitFor(() => expect(h.setPolicy).toHaveBeenLastCalledWith('copies.mode', 'off'));
  });
});
