// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ questionByHand: vi.fn(), takeQuestionOut: vi.fn(), undoTakeQuestionOut: vi.fn() }));
const bank = vi.hoisted(() => ({ getById: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: api }));
vi.mock('@/services/questions.service', () => ({ questionsService: bank }));
import { TakeOut, isKickOffCopy, isQuestionId, readIn, readsSame } from '../content/take-out';

const ID = '7c7c7c7c-7777-4777-8777-7777777c7c7c';
const inGames = { id: ID, status: 'published', can: true, why: null, taken: null, version: '7/8' };
const taken = { id: ID, status: 'archived', can: false, why: 'It is not in the games', taken: { by: 'Ada', at: '2030-01-02T10:00:00.123Z' } };
const reads = (title: string, right: string) => ({ prompt: { en: title }, payload: { options: [{ text: { en: 'Orbit Town' } }, { text: { en: right }, is_correct: true }] } });
const shown = { title: 'Which moon club won?', options: [{ text: 'Orbit Town', right: false }, { text: 'Rover FC', right: true }] };
const page = (client: QueryClient) => <QueryClientProvider client={client}><TakeOut id={ID} shown={shown} lang="en" /></QueryClientProvider>;
const show = (client = new QueryClient()) => ({ client, ...render(page(client)) });
const press = async (name: string) => { const b = await screen.findByRole('button', { name }); await waitFor(() => expect((b as HTMLButtonElement).disabled).toBe(false)); b.focus(); fireEvent.click(b); return b; };

describe('taking a question out by hand', () => {
  beforeEach(() => { bank.getById.mockResolvedValue(reads(shown.title, 'Rover FC')); });
  afterEach(() => { cleanup(); vi.resetAllMocks(); });

  it('takes it out, says who did, puts back exactly that removal, and says both aloud', async () => {
    api.questionByHand.mockResolvedValueOnce(inGames).mockResolvedValueOnce(taken).mockResolvedValue(inGames);
    api.takeQuestionOut.mockResolvedValue(taken); api.undoTakeQuestionOut.mockResolvedValue({ id: ID, left: null });
    show();
    await press('Take it out of the games');
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('It is out of the games.'));
    expect(api.takeQuestionOut).toHaveBeenCalledWith(ID, '7/8');
    expect(screen.getByText(/Taken out by Ada/)).toBeTruthy();
    // The keyboard goes on from the button that took its place.
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Put it back'));
    await press('Put it back');
    await waitFor(() => expect(api.undoTakeQuestionOut).toHaveBeenCalledWith(ID, '2030-01-02T10:00:00.123Z'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('It is back in the games.'));
    expect(await screen.findByRole('button', { name: 'Take it out of the games' })).toBeTruthy();
  });

  it('says why it did not work and shows what is true now', async () => {
    api.questionByHand.mockResolvedValueOnce(inGames).mockResolvedValue(taken); api.takeQuestionOut.mockRejectedValue(new Error('It is not in the games'));
    show();
    await press('Take it out of the games');
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('It is not in the games'));
    expect(await screen.findByRole('button', { name: 'Put it back' })).toBeTruthy();
  });

  it('offers no button from an old answer when reading it again fails', async () => {
    api.questionByHand.mockResolvedValueOnce(inGames).mockRejectedValueOnce(new Error('no connection')).mockResolvedValue(taken); api.takeQuestionOut.mockResolvedValue(taken);
    show();
    await press('Take it out of the games');
    expect(await screen.findByText(/could not be loaded/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Take it out of the games' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Put it back' })).toBeTruthy();
  });

  it('shows the words of today when the question was corrected since, and no button before they are known', async () => {
    api.questionByHand.mockResolvedValue(inGames);
    let come: (q: unknown) => void = () => {};
    bank.getById.mockReturnValue(new Promise((r) => { come = r; }));
    show();
    await waitFor(() => expect(bank.getById).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Take it out of the games' })).toBeNull();
    come(reads('Which moon club won in 2041?', 'Dust United'));
    expect(await screen.findByText(/It was corrected since/)).toBeTruthy();
    expect(screen.getByText(/Dust United \(right\)/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Take it out of the games' })).toBeTruthy();
  });

  it('sees a corrected wrong option and a corrected translation, and English where a language is missing', () => {
    const q = { prompt: { en: 'Who won?', ka: 'KA who won?' }, options: [{ text: { en: 'A', ka: 'KA A' }, is_correct: true }, { text: { en: 'B' } }] };
    expect(readIn(q, 'ka')).toEqual({ title: 'KA who won?', options: [{ text: 'KA A', right: true }, { text: 'B', right: false }] });
    const en = readIn(q, 'en');
    expect(readsSame(en, { ...en, options: [...en.options].reverse() })).toBe(true);
    expect(readsSame(en, { ...en, options: [en.options[0]!, { text: 'C', right: false }] })).toBe(false);
    expect(readsSame(readIn(q, 'ka'), { title: 'KA who wins?', options: readIn(q, 'ka').options })).toBe(false);
  });

  it('drops its message when somebody else turned it round, and never offers an old answer while it reads again', async () => {
    api.questionByHand.mockResolvedValueOnce(inGames).mockResolvedValueOnce(taken).mockResolvedValue(inGames); api.takeQuestionOut.mockResolvedValue(taken);
    const { client } = show();
    await press('Take it out of the games');
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('It is out of the games.'));
    bank.getById.mockReturnValue(new Promise(() => {}));
    void client.refetchQueries({ predicate: (q) => q.queryKey.includes('question-by-hand') || q.queryKey.includes('question-reads-now') });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(''));
    expect((screen.getByRole('button', { name: 'Take it out of the games' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('stays shut while a call for the question runs, also after walking away and back', async () => {
    api.questionByHand.mockResolvedValue(inGames); api.takeQuestionOut.mockReturnValue(new Promise(() => {}));
    const { client, unmount } = show();
    await press('Take it out of the games'); unmount(); show(client);
    const again = await screen.findByRole('button', { name: 'Take it out of the games' });
    expect((again as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(again);
    expect(api.takeQuestionOut).toHaveBeenCalledTimes(1);
  });

  it('takes out the question behind a copy of Kick Off\'s list, and offers only the way back for one that is off there', async () => {
    api.questionByHand.mockResolvedValue({ ...inGames, reads: shown, copyOn: true }); api.takeQuestionOut.mockResolvedValue(taken);
    const copy = 'zq-0123456789abcdef';
    const at = (live: boolean) => <QueryClientProvider client={new QueryClient()}><TakeOut id={copy} live={live} shown={shown} lang="en" /></QueryClientProvider>;
    const { unmount } = render(at(true));
    await press('Take it out of the games');
    await waitFor(() => expect(api.takeQuestionOut).toHaveBeenCalledWith(ID, '7/8'));
    expect(api.questionByHand).toHaveBeenCalledWith(copy);
    unmount();
    const { container } = render(at(false));
    await waitFor(() => expect(api.questionByHand).toHaveBeenCalledTimes(3)); expect(container.textContent).toBe('');
    cleanup();
    // The list was loaded before the copy was corrected: what players read now is said before anybody presses.
    api.questionByHand.mockResolvedValue({ ...inGames, reads: { ...shown, title: 'Which moon club won twice?' }, copyOn: true });
    render(at(true));
    expect(await screen.findByText(/Players read now: Which moon club won twice\?/)).toBeTruthy();
    cleanup();
    // The bank was corrected and Kick Off's copy was not: one press takes out both, so both are read first.
    api.questionByHand.mockResolvedValue({ ...inGames, reads: shown, copyOn: true }); bank.getById.mockResolvedValue(reads(shown.title, 'Dust United'));
    render(at(true));
    expect(await screen.findByRole('button', { name: 'Take both out' })).toBeTruthy();
    expect(screen.getByText(/The other games ask it differently/)).toBeTruthy();
    expect([isKickOffCopy(copy), isKickOffCopy(ID)]).toEqual([true, false]);
  });

  it('offers nothing while the server cannot do it, or for a question that is not in the games', async () => {
    api.questionByHand.mockRejectedValue(new Error('Not found'));
    const { container, unmount } = show(); await waitFor(() => expect(api.questionByHand).toHaveBeenCalled()); expect(container.textContent).toBe(''); unmount();
    api.questionByHand.mockResolvedValue({ ...inGames, status: 'draft', can: false, why: 'It is not in the games' });
    const again = show(); await waitFor(() => expect(api.questionByHand).toHaveBeenCalledTimes(2)); expect(again.container.textContent).toBe('');
    // A server that knows no versions yet: it could take out a question somebody corrected meanwhile.
    api.questionByHand.mockResolvedValue({ ...inGames, version: undefined });
    const old = show(); await waitFor(() => expect(api.questionByHand).toHaveBeenCalledTimes(3)); expect(old.container.textContent).toBe('');
    expect([isQuestionId(ID), isQuestionId('bank:1'), isQuestionId(null)]).toEqual([true, false, false]);
  });
});
