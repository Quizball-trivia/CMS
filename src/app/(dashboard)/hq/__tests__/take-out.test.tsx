import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { HarnessMadeItem } from '@/types';

const { h, toast } = vi.hoisted(() => ({ h: { takeOutQuestion: vi.fn(), restoreQuestion: vi.fn(), madeTexts: vi.fn() }, toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {}, ApiClientError: class extends Error {} }));
vi.mock('sonner', () => ({ toast }));
vi.mock('../content/marks', async (load) => ({ ...(await load<object>()), MarkItem: () => null }));
const { MadeWindow, removalSays } = await import('../content/made');

const item = (over: Partial<HarnessMadeItem> = {}) => ({
  id: 'bank:work-1', at: '2031-01-02T08:00:00Z', game: 'moon', gameName: 'Moon Quiz', inKickOff: true, state: 'live', shelf: 'bank', steps: [],
  item: { id: 'work-1', title: 'Which moon club won?', lines: [{ text: 'Crater City', mark: 'right' }], tags: [], missing: [], madeBy: '', madeAt: null, live: true, sources: [], note: '' }, ...over,
}) as unknown as HarnessMadeItem;
const removal = { removedAt: '2031-01-02T09:00:00Z', removedBy: 'Milo', prevStatus: 'published' as const, removedFrom: ['the question bank', 'Kick Off'], mayRemainIn: ['games already in progress'], canUndo: true };
const show = (i: HarnessMadeItem) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MadeWindow item={i} now={0} place="1 of 1" lang="en" onLang={vi.fn()} onClose={vi.fn()} /></QueryClientProvider>);

beforeEach(() => { h.takeOutQuestion.mockReset().mockResolvedValue({ message: 'Taken out of the question bank.' }); h.restoreQuestion.mockReset().mockResolvedValue({ message: 'Put back.' }); toast.success.mockReset(); toast.error.mockReset(); });
afterEach(cleanup);

it('takes out the question itself, not the work on it, and says what the server says', async () => {
  show(item({ questionId: 'question-1', canTakeOut: true }));
  fireEvent.click(screen.getByRole('button', { name: 'Take it out of the game' }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Taken out of the question bank.'));
  expect(h.takeOutQuestion).toHaveBeenCalledExactlyOnceWith('question-1');
});

it('offers nothing where the server does not allow it, and says why', () => {
  show(item());
  expect(screen.queryByRole('button', { name: /Take it out/ })).toBeNull();
  cleanup();
  show(item({ questionId: 'question-1', canTakeOut: false, takeOutReason: 'On campaign quiz: moon-week' }));
  expect(screen.queryByRole('button', { name: /Take it out/ })).toBeNull();
  expect(screen.getByText('It cannot be taken out here. On campaign quiz: moon-week')).toBeTruthy();
});

it('says where it was taken out and offers Undo only while nobody changed it', async () => {
  show(item({ questionId: 'question-1', canTakeOut: false, removal }));
  expect(screen.getByText(removalSays(removal))).toBeTruthy();
  expect(removalSays(removal)).toBe('Milo took it out of the question bank and Kick Off. It may still be seen in games already in progress.');
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(h.restoreQuestion).toHaveBeenCalledExactlyOnceWith('question-1'));
  cleanup();
  show(item({ questionId: 'question-1', canTakeOut: false, removal: { ...removal, canUndo: false } }));
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  expect(screen.getByText(/It was changed since/)).toBeTruthy();
});

it('claims nothing when the server refuses', async () => {
  h.takeOutQuestion.mockRejectedValue(new Error('This question is already taken out.'));
  show(item({ questionId: 'question-1', canTakeOut: true }));
  fireEvent.click(screen.getByRole('button', { name: 'Take it out of the game' }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith('This question is already taken out.'));
  expect(toast.success).not.toHaveBeenCalled();
});
