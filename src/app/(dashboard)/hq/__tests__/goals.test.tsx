import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DrawnGoal, GoalBoards, GoalCard } from '@/types';

const h = vi.hoisted(() => ({ goalBoards: vi.fn(), decideGoal: vi.fn(), undoGoal: vi.fn(), overview: vi.fn() }));
const said = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {}, ApiClientError: class extends Error {} }));
vi.mock('sonner', () => ({ toast: said }));
const { GoalsPage, stockLine } = await import('../content/goals');

// Invented football only.
const board: DrawnGoal = {
  start: 2, goal: 5, pace: 1.6, players: [{ id: 'quill', team: 'attack', at: [30, 78] }, { id: 'gk', team: 'keeper', at: [34, 103] }],
  steps: [{ kind: 'carry', player: 'quill', to: [32, 92], duration: 3 }, { kind: 'shot', player: 'quill', to: [36, 105], duration: 1.8 }],
};
const card = (id: string, over: Partial<GoalCard> = {}): GoalCard => ({
  id, goalId: `g-${id}`, state: 'waiting', busy: false, title: `Zed ${id} — Vexor vs Morn, 2041`, scorer: `Zed ${id}`, match: 'Vexor vs Morn', year: 2041, difficulty: 'easy', clip: 'https://media.example.org/moon.mp4', board,
  close: { drawn: 8, checked: 9 }, notes: ['The keeper is out of the picture at first'], options: [{ text: `Zed ${id}`, right: true }, { text: 'Somebody else', right: false }], funFact: 'He played in moon boots.', bonus: '', leftOut: [], sources: ['https://www.example.org/moon'], rounds: 1, reason: '', by: '', at: '2026-12-25T10:00:00.000Z', ...over,
});
const boards = (...cards: GoalCard[]): GoalBoards => ({ cards, stock: { live: 5, fromClips: 1, next: 39, notReady: 2, noClip: 77 } });
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><GoalsPage /></QueryClientProvider>);
beforeEach(() => {
  h.overview.mockResolvedValue({ policies: [] });
  // jsdom plays nothing.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue(undefined);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

it('says how the game stands in one line', () => {
  expect(stockLine(boards(card('A'), card('B', { state: 'draw' })))).toBe('5 goals are in the game, 1 of them drawn from the clip. 1 waits for you. 39 can be drawn next, 77 need a clip that shows the goal. 2 are not complete yet: a language or a detail is missing.');
});

describe('a goal that waits', () => {
  it('is shown next to its clip, on one clock, with what to look at', async () => {
    h.goalBoards.mockResolvedValue(boards(card('Quill')));
    show();
    const goal = await screen.findByRole('article', { name: /Zed Quill/ });
    const clip = within(goal).getByLabelText('The clip') as HTMLVideoElement;
    expect(clip.getAttribute('src')).toBe('https://media.example.org/moon.mp4#t=2.00');
    expect(within(goal).getByRole('img', { name: 'The goal as players see it' })).toBeTruthy();
    expect(goal.textContent).toContain('8 by the agent that drew it, 9 by the checker');
    expect(goal.textContent).toContain('out of the picture at first');
    fireEvent.change(within(goal).getByRole('slider'), { target: { value: '3.2' } });
    expect(clip.currentTime).toBeCloseTo(4);
  });

  it('goes into the game with one click, and the next one comes up', async () => {
    h.goalBoards.mockResolvedValueOnce(boards(card('Quill'), card('Morn'))).mockResolvedValue(boards(card('Morn'), card('Quill', { state: 'live', by: 'Ada' })));
    h.decideGoal.mockResolvedValue({ state: 'live' });
    show();
    const put = await screen.findByRole('button', { name: 'Put in the game' }) as HTMLButtonElement;
    // Not before its clip is there to look at.
    expect(put.disabled).toBe(true);
    fireEvent.loadedMetadata(screen.getByLabelText('The clip'));
    expect(put.disabled).toBe(true);
    fireEvent.loadedData(screen.getByLabelText('The clip'));
    fireEvent.click(put);
    await waitFor(() => expect(h.decideGoal).toHaveBeenCalledWith('Quill', { action: 'publish', at: '2026-12-25T10:00:00.000Z' }));
    expect(await screen.findByRole('article', { name: /Zed Morn/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Zed Quill/ }));
    h.undoGoal.mockRejectedValue(new Error('Only a founder can take goals out of the game.'));
    fireEvent.click(await screen.findByRole('button', { name: 'Take out of the game' }));
    await waitFor(() => expect(said.error).toHaveBeenCalledWith('Only a founder can take goals out of the game.'));
  });

  it('that changed since the page was opened is loaded again, and has to be looked at again', async () => {
    h.goalBoards.mockResolvedValueOnce(boards(card('Quill'))).mockResolvedValue(boards(card('Quill', { at: '2026-12-25T11:00:00.000Z', rounds: 2 })));
    h.decideGoal.mockRejectedValue(new Error('Something changed on this goal since you opened it. Look at it once more.'));
    show();
    const put = await screen.findByRole('button', { name: 'Put in the game' });
    fireEvent.loadedData(screen.getByLabelText('The clip'));
    fireEvent.click(put);
    expect((await screen.findByRole('article', { name: /Zed Quill/ })).textContent).not.toContain('drawn 2 times');
    await waitFor(() => expect(screen.getByRole('article').textContent).toContain('drawn 2 times'));
    expect((screen.getByRole('button', { name: 'Put in the game' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('cannot go into the game once its clip broke off', async () => {
    h.goalBoards.mockResolvedValue(boards(card('Quill')));
    show();
    const put = await screen.findByRole('button', { name: 'Put in the game' }) as HTMLButtonElement;
    fireEvent.loadedData(screen.getByLabelText('The clip'));
    expect(put.disabled).toBe(false);
    fireEvent.error(screen.getByLabelText('The clip'));
    expect(put.disabled).toBe(true);
  });

  it('is sent back only with a word on what is wrong, or turned down', async () => {
    h.goalBoards.mockResolvedValue(boards(card('Quill')));
    h.decideGoal.mockResolvedValue({ state: 'draw' });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Not right' }));
    const back = screen.getByRole('button', { name: 'Send back to be drawn again' }) as HTMLButtonElement;
    expect(back.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('What is not right'), { target: { value: ' The cross came from the left ' } });
    fireEvent.click(back);
    await waitFor(() => expect(h.decideGoal).toHaveBeenCalledWith('Quill', { action: 'again', at: '2026-12-25T10:00:00.000Z', note: 'The cross came from the left' }));
  });
});

it('one without its goal in the clip says why, and a line nobody could prove is marked as left out', async () => {
  h.goalBoards.mockResolvedValue(boards(card('Quill', { state: 'no_clip', board: null, reason: 'Only the celebration is in the clip.', leftOut: [{ about: 'fun_fact', why: 'no page says so' }] })));
  show();
  const goal = await screen.findByRole('article', { name: /Zed Quill/ });
  expect(goal.textContent).toContain('Only the celebration is in the clip.');
  expect(goal.textContent).toContain('Left out: no page says so.');
  expect(within(goal).queryByRole('button', { name: 'Put in the game' })).toBeNull();
  expect(within(goal).getByRole('button', { name: 'Draw it again' })).toBeTruthy();
});

it('says so while there is nothing, and when it cannot load', async () => {
  h.goalBoards.mockResolvedValue(boards());
  show();
  expect(await screen.findByText('No goal has been drawn from its clip yet.')).toBeTruthy();
  cleanup();
  h.goalBoards.mockRejectedValue(new Error('The server is away'));
  show();
  expect(await screen.findByText(/The server is away/, undefined, { timeout: 5000 })).toBeTruthy();
});
