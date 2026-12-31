// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KickOffCopies as Board, KickOffCopy, KickOffCopyPair } from '@/types';

const h = vi.hoisted(() => ({ kickOffCopies: vi.fn(), setPolicy: vi.fn(), kickOffCopy: vi.fn(), keepKickOffCopy: vi.fn() }));
const k = vi.hoisted(() => ({ setEnabled: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/lib/kick-off-api', () => ({ kickOffApi: k }));
vi.mock('@/services', () => ({ apiClient: {}, ApiClientError: class extends Error {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { KickOffCopies, modeWords, protectionWords, shortWords, tally, versionIn, whyWords } = await import('../content/kick-off-copies');

const count = (found: string, n: number, kept = false) => ({ found, kept, n });
const board = (over: Partial<Board> = {}): Board => ({
  counting: false, says: 'All 1450 copies looked at', mode: 'dry', most: 25, markedAt: '2027-03-01T01:00:00Z', walk: { night: '2027-03-01', after: '', done: true }, stopped: null, off24: 0,
  counts: [count('same', 1400), count('answer', 2), count('answer', 1, true), count('off', 4), count('texts', 40), count('wording', 3)], copies: [], next: null, can: { decide: true, switch: true }, ...over,
});
const row = (over: Partial<KickOffCopy> = {}): KickOffCopy => ({ id: 'zq-0000000000000001', questionId: 'q-1', found: 'answer', says: 'Another option is right: the bank says “Orbit Town”, Kick Off “Dust United”', languages: ['en'], kept: false, foundAt: null, question: 'Which moon club won?', ...over });
const OPTIONS = ['Crater City', 'Dust United', 'Orbit Town'];
const options = (right: number) => OPTIONS.map((en, i) => ({ text: { en }, right: i === right }));
const pair = (over: Partial<KickOffCopyPair> = {}): KickOffCopyPair => ({ id: 'zq-0000000000000001', enabled: true, hash: 'h1', revision: '7', kept: false, bank: { status: 'published', prompt: { en: 'Which moon club won?', es: '¿Quién ganó?' }, options: options(2) }, copy: { prompt: { en: 'Which moon club won?' }, options: options(1), value: null, unit: {} }, ...over });
const refuse = (message: string) => Object.assign(new Error(message), { status: 409 });
/** The board, and a list for each kind that is asked for. */
const serve = (b: Board, lists: Record<string, KickOffCopy[]> = {}) => h.kickOffCopies.mockImplementation(async ({ found }: { found?: string } = {}) => ({ ...b, copies: found ? lists[found] ?? [] : [] }));
const show = () => render(<QueryClientProvider client={new QueryClient()}><KickOffCopies /></QueryClientProvider>);
const TITLE = /^Copies in Kick Off that no longer fit their question/;
const open = async () => { fireEvent.click(await screen.findByRole('button', { name: TITLE })); };
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const openRow = async (name: RegExp) => { fireEvent.click(await button(name)); return within((await screen.findByRole('heading', { name: 'Its copy in Kick Off' })).closest('li')!); };

beforeEach(() => { h.kickOffCopy.mockResolvedValue(pair()); });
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
    expect(versionIn({ prompt: { en: 'How many?' }, options: [], value: 11, unit: { en: 'cups' } }, 'es').options).toEqual([{ text: '11 cups', right: true }]);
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
    k.setEnabled.mockResolvedValueOnce({ revision: '8', changed: true }).mockResolvedValueOnce({ revision: '9', changed: true });
    fireEvent.click(at.getByRole('button', { name: 'Take it out' }));
    await waitFor(() => expect(at.getByRole('status').textContent).toBe('It is out of Kick Off. New matches do not ask it.'));
    expect(k.setEnabled).toHaveBeenCalledWith('zq-0000000000000001', false, 'h1', '7');
    expect(at.queryByRole('button', { name: 'Keep it' })).toBeNull();
    fireEvent.click(at.getByRole('button', { name: 'Put it back' }));
    await waitFor(() => expect(at.getByRole('status').textContent).toContain('It is back in Kick Off as you see it here.'));
    // The version from the screen, and the change that took it out. Nothing is read again in between.
    expect(k.setEnabled).toHaveBeenLastCalledWith('zq-0000000000000001', true, 'h1', '8');
    expect(h.kickOffCopy).toHaveBeenCalledTimes(1);
  });

  it('does not put back a copy that was rewritten since: it says so, and shows the new one first', async () => {
    serve(board({ counts: [count('answer', 1)] }), { answer: [row()] });
    show();
    await open();
    let at = await openRow(/^Which moon club won\?/);
    k.setEnabled.mockResolvedValueOnce({ revision: '8', changed: true }).mockRejectedValueOnce(refuse('This question changed since you opened it. Reload it and look again.'));
    fireEvent.click(at.getByRole('button', { name: 'Take it out' }));
    fireEvent.click(await at.findByRole('button', { name: 'Put it back' }));
    await waitFor(() => expect(at.getByRole('status').textContent).toContain('changed since you opened it'));
    expect((at.getByRole('button', { name: 'Put it back' }) as HTMLButtonElement).disabled).toBe(true);
    h.kickOffCopy.mockResolvedValue(pair({ enabled: false, hash: 'h2', revision: '9', copy: { prompt: { en: 'Which moon club lost?' }, options: options(0), value: null, unit: {} } }));
    fireEvent.click(at.getByRole('button', { name: 'Load it again' }));
    expect(await screen.findByText('Which moon club lost?')).toBeTruthy();
    at = within(screen.getByText('Which moon club lost?').closest('li')!);
    expect([at.getByRole('status').textContent, at.queryByRole('button', { name: 'Put it back' })]).toEqual(['It is out of Kick Off already.', null]);
  });

  it('gives no way back when an older server does not say what taking it out changed', async () => {
    serve(board({ counts: [count('answer', 1)] }), { answer: [row()] });
    show();
    await open();
    const at = await openRow(/^Which moon club won\?/);
    k.setEnabled.mockResolvedValue({ revision: '8' });
    fireEvent.click(at.getByRole('button', { name: 'Take it out' }));
    await waitFor(() => expect(at.getByRole('status').textContent).toContain('It is out of Kick Off.'));
    expect(at.queryByRole('button', { name: 'Put it back' })).toBeNull();
  });

  it('gives no way back to who took out what was out already', async () => {
    serve(board({ counts: [count('answer', 1)] }), { answer: [row()] });
    show();
    await open();
    const at = await openRow(/^Which moon club won\?/);
    k.setEnabled.mockResolvedValue({ revision: '8', changed: false });
    fireEvent.click(at.getByRole('button', { name: 'Take it out' }));
    await waitFor(() => expect(at.getByRole('status').textContent).toBe('Somebody took it out already.'));
    expect([at.queryByRole('button', { name: 'Put it back' }), at.queryByRole('button', { name: 'Take it out' })]).toEqual([null, null]);
  });

  it('opens with the server of the version before, and shuts what that one does not allow', async () => {
    const { can: _can, ...before } = board({ counts: [count('answer', 1)] });
    serve(before as Board, { answer: [row()] });
    h.kickOffCopy.mockRejectedValue(Object.assign(new Error('no'), { status: 404 }));
    const old = show();
    await open();
    fireEvent.click(await button(/^Which moon club won\?/));
    expect((await screen.findByRole('alert')).textContent).toContain('no longer in Kick Off’s list');
    expect(['Off', 'Only make a list', 'On'].map((name) => (screen.getByRole('button', { name }) as HTMLButtonElement).disabled)).toEqual([true, true, true]);
    old.unmount();
    // One that has the pair, but not yet what protects it.
    h.kickOffCopy.mockResolvedValue(pair());
    show();
    await open();
    const at = await openRow(/^Which moon club won\?/);
    expect(['Keep it', 'Take it out'].map((name) => (at.getByRole('button', { name }) as HTMLButtonElement).disabled)).toEqual([true, true]);
  });

  it('says what really protects a copy, also after Do not keep it', async () => {
    expect(protectionWords({ how: 'person', by: 'Cy' })).toBe('Cy decided before that it stays. If it is rewritten, it is looked at anew.');
    serve(board({ counts: [count('answer', 1)] }), { answer: [row()] });
    h.kickOffCopy.mockResolvedValue(pair({ kept: true, protection: { how: 'kept', by: 'Ada' } }));
    show();
    await open();
    const at = await openRow(/^Which moon club won\?/);
    expect(at.getByRole('status').textContent).toContain('Ada kept it.');
    h.keepKickOffCopy.mockResolvedValueOnce({ kept: false, protection: { how: 'good', by: 'Bo' } });
    fireEvent.click(at.getByRole('button', { name: 'Do not keep it' }));
    await waitFor(() => expect(at.getByRole('status').textContent).toContain('Bo marked it Good.'));
  });

  it('counts a copy with a doubtful Good mark for the daily check, not as one that goes out', async () => {
    const b = board({ counts: [count('answer', 2), { ...count('answer', 1), ask: true }] });
    const t = tally(b);
    expect([t.out, t.kept, t.check, t.kinds.map((x) => x.n)]).toEqual([2, 0, 1, [3]]);
    serve(b, { answer: [row({ ask: true })] });
    show();
    await open();
    expect((await button(/^Which moon club won\?/)).textContent).toContain('the daily check reads it first');
  });

  it('keeps the version on the screen and no other, and only once it is loaded', async () => {
    serve(board({ counts: [count('answer', 1)] }), { answer: [row()] });
    h.kickOffCopy.mockRejectedValueOnce(new Error('down'));
    show();
    await open();
    fireEvent.click(await button(/^Which moon club won\?/));
    expect((await screen.findByRole('alert')).textContent).toContain('The two could not be loaded.');
    expect([screen.queryByRole('button', { name: 'Keep it' }), screen.queryByRole('button', { name: 'Take it out' })]).toEqual([null, null]);
    fireEvent.click(await button('Try again'));
    h.keepKickOffCopy.mockResolvedValueOnce({}).mockResolvedValueOnce({}).mockRejectedValueOnce(refuse('This copy changed since you opened it. Load it again.'));
    fireEvent.click(await button('Keep it'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('It is kept as you see it here. If it is rewritten, it is looked at anew.'));
    expect(h.keepKickOffCopy).toHaveBeenCalledWith('zq-0000000000000001', 'h1', true);
    fireEvent.click(await button('Do not keep it'));
    await waitFor(() => expect(h.keepKickOffCopy).toHaveBeenLastCalledWith('zq-0000000000000001', 'h1', false));
    fireEvent.click(await button('Keep it'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('This copy changed since you opened it. Load it again.'));
    expect((screen.getByRole('button', { name: 'Take it out' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Load it again' })).toBeTruthy();
  });

  it('shows a copy whose question was deleted whole, in every language, and can take it out', async () => {
    serve(board({ counts: [count('gone', 1)] }), { gone: [row({ questionId: null, found: 'gone', says: 'Its question was deleted', languages: [] })] });
    h.kickOffCopy.mockResolvedValue(pair({ bank: null }));
    show();
    await open();
    const at = await openRow(/^Which moon club won\?/);
    expect(at.getByText('It was deleted.')).toBeTruthy();
    expect(at.getByText('Dust United')).toBeTruthy();
    expect((at.getByRole('button', { name: 'Take it out' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('offers no Keep for one that does not go out by itself, and shows a missing language as missing', async () => {
    serve(board({ counts: [count('texts', 1)] }), { texts: [row({ found: 'texts', says: 'It reads differently: es', languages: ['es'] })] });
    show();
    await open();
    const at = await openRow(/^Which moon club won\?/);
    expect(at.getByText('¿Quién ganó?')).toBeTruthy();
    expect(at.getAllByText('(not written)').length).toBeGreaterThan(0);
    expect([at.queryByRole('button', { name: 'Keep it' }), at.queryByRole('button', { name: 'Take it out' }) !== null]).toEqual([null, true]);
  });

  it('shuts what the reader may not do', async () => {
    serve(board({ counts: [count('answer', 1)], can: { decide: false, switch: false } }), { answer: [row()] });
    show();
    await open();
    const at = await openRow(/^Which moon club won\?/);
    const shut = (name: string) => (screen.getByRole('button', { name }) as HTMLButtonElement).disabled;
    expect(['Keep it', 'Take it out', 'Off', 'On'].map(shut)).toEqual([true, true, true, true]);
    expect(at.getByRole('status').textContent).toBe('Only the HQ team can decide here.');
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
