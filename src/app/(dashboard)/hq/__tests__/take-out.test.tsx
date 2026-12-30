// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ questionByHand: vi.fn(), takeQuestionOut: vi.fn(), undoTakeQuestionOut: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: api }));
import { TakeOut, isQuestionId } from '../content/take-out';

const ID = '7c7c7c7c-7777-4777-8777-7777777c7c7c';
const inGames = { id: ID, status: 'published', can: true, why: null, taken: null };
const taken = { id: ID, status: 'archived', can: false, why: 'It is not in the games', taken: { by: 'Ada', at: '2030-01-02T10:00:00.123Z' } };
const show = () => render(<QueryClientProvider client={new QueryClient()}><TakeOut id={ID} /></QueryClientProvider>);

describe('taking a question out by hand', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); });
  it('takes it out, says who did, and puts back exactly that removal', async () => {
    api.questionByHand.mockResolvedValueOnce(inGames).mockResolvedValueOnce(taken).mockResolvedValue(inGames);
    api.takeQuestionOut.mockResolvedValue(taken); api.undoTakeQuestionOut.mockResolvedValue({ id: ID, left: null });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Take it out' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Put it back' }));
    expect(screen.getByText(/Taken out by Ada/)).toBeTruthy();
    await waitFor(() => expect(api.undoTakeQuestionOut).toHaveBeenCalledWith(ID, '2030-01-02T10:00:00.123Z'));
    expect(await screen.findByText('It is back in the games.')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Take it out' })).toBeTruthy();
  });
  it('says why it did not work and shows what is true now', async () => {
    api.questionByHand.mockResolvedValueOnce(inGames).mockResolvedValue(taken); api.takeQuestionOut.mockRejectedValue(new Error('It is not in the games'));
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Take it out' }));
    expect((await screen.findByRole('alert')).textContent).toBe('It is not in the games');
    expect(await screen.findByRole('button', { name: 'Put it back' })).toBeTruthy();
  });
  it('offers nothing while the server cannot do it, or for a question that is not in the games', async () => {
    api.questionByHand.mockRejectedValue(new Error('Not found'));
    const { container, unmount } = show(); await waitFor(() => expect(api.questionByHand).toHaveBeenCalled()); expect(container.textContent).toBe(''); unmount();
    api.questionByHand.mockResolvedValue({ ...inGames, status: 'draft', can: false, why: 'It is not in the games' });
    const again = show(); await waitFor(() => expect(api.questionByHand).toHaveBeenCalledTimes(2)); expect(again.container.textContent).toBe('');
    expect([isQuestionId(ID), isQuestionId('bank:1'), isQuestionId(null)]).toEqual([true, false, false]);
  });
});
