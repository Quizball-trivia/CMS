import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HarnessPlayerReports, HarnessReportedItem } from '@/types';

const hooks = vi.hoisted(() => ({ mutate: vi.fn(), refetch: vi.fn(), at: vi.fn(), refused: { data: undefined as unknown } }));
vi.mock('@/hooks', () => ({
  useHarnessRefused: () => ({ ...hooks.refused, refetch: hooks.refetch }),
  useHarnessAnswerChecks: () => ({ data: { games: [{ id: 'game-a', name: 'Game A' }] } }),
  useSetHarnessMark: (game: string, shelf: string) => { hooks.at(game, shelf); return { mutate: hooks.mutate, isPending: false }; },
}));
const { PlayerReports } = await import('../content/player-reports');

const item = (over: Partial<HarnessReportedItem> = {}): HarnessReportedItem => ({
  game: 'game-a', shelf: 'room', itemId: 'q1', kinds: ['question_wrong', 'other'], players: 3, state: 'person', title: 'Who wore the Marrow Bay shirt?', said: 'One checker calls it wrong', lastAt: '2026-12-26T08:00:00Z', comments: ['the shirt is violet'], ...over,
});
const show = (over: Partial<HarnessPlayerReports> = {}) => {
  hooks.refused = { data: { reports: { on: true, week: 1, players: 1, answersWaiting: 0, oldTaken: 0, states: { person: 1 }, spentCents: 0, dayCents: 500, items: [item()], loose: [], ...over } } };
  return render(<PlayerReports />);
};

describe('what players reported', () => {
  beforeEach(() => { hooks.mutate.mockReset(); hooks.refetch.mockReset(); hooks.at.mockReset(); });
  afterEach(cleanup);

  it('shows nothing on a server without reports', () => {
    for (const data of [undefined, {}, { reports: null }]) {
      hooks.refused = { data };
      expect(render(<PlayerReports />).container.textContent).toBe('');
    }
  });

  it('shows the question, the game, what players said, how many, and what the checkers said', () => {
    show();
    const row = within(screen.getByRole('listitem'));
    expect(row.getByText('Who wore the Marrow Bay shirt?')).toBeTruthy();
    expect(row.getByText('Game A. Players said: The question or answer is wrong, Something else')).toBeTruthy();
    expect(row.getByText('“the shirt is violet”')).toBeTruthy();
    expect(row.getByText('One checker calls it wrong')).toBeTruthy();
    expect(row.getByText(/^3 players, last /)).toBeTruthy();
  });

  it('settles it with a mark on the right list, and reads the page again', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'It is wrong' }));
    expect(hooks.at).toHaveBeenCalledWith('game-a', 'room');
    expect(hooks.mutate.mock.calls[0][0]).toEqual({ itemId: 'q1', mark: 'bad', reasons: ['wrong'], title: 'Who wore the Marrow Bay shirt?' });
    fireEvent.click(screen.getByRole('button', { name: 'It is fine' }));
    expect(hooks.mutate.mock.calls[1][0]).toMatchObject({ mark: 'good', reasons: [] });
    expect(hooks.refetch).not.toHaveBeenCalled();
    hooks.mutate.mock.calls[1][1].onSuccess();
    expect(hooks.refetch).toHaveBeenCalledOnce();
  });

  it('offers only the other word on a settled one, and none where the text is not known', () => {
    show({ items: [item({ state: 'out' })] });
    expect(screen.queryByRole('button', { name: 'It is wrong' })).toBeNull();
    expect(screen.getByRole('button', { name: 'It is fine' })).toBeTruthy();
    cleanup();
    show({ items: [item({ state: 'waiting', title: '', itemId: 'q2' })] });
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('keeps reports about a whole game behind a button, and says when nobody reads', () => {
    show({ on: false, items: [], loose: [{ game: 'game-b', place: 'room', context: 'm1', round: null, kind: 'other', typed: null, comment: 'it froze', at: '2026-12-26T08:00:00Z' }] });
    expect(screen.getByText(/switched off/)).toBeTruthy();
    expect(screen.queryByText(/it froze/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /without a question \(1\)/ }));
    expect(screen.getByText(/it froze/)).toBeTruthy();
    expect(screen.getByText('Game b')).toBeTruthy();
  });
});
