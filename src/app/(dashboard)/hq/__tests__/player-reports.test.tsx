import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HarnessPlayerReports, HarnessReportedItem, HarnessReportedPage } from '@/types';

const hooks = vi.hoisted(() => ({ mutate: vi.fn(), fine: vi.fn(), refetch: vi.fn(), reread: vi.fn(), at: vi.fn(), refused: { data: undefined as unknown }, list: vi.fn(), isError: false }));
vi.mock('@/hooks', () => ({
  useHarnessRefused: () => ({ ...hooks.refused, refetch: hooks.refetch }),
  useHarnessAnswerChecks: () => ({ data: { games: [{ id: 'game-a', name: 'Game A' }] } }),
  useSetHarnessMark: (game: string, shelf: string) => { hooks.at(game, shelf); return { mutate: hooks.mutate, isPending: false }; },
  usePlayerReportFine: () => ({ mutate: hooks.fine, isPending: false }),
  useHarnessPlayerReports: (page: number, on: boolean) => ({ data: on && !hooks.isError ? hooks.list(page) : undefined, isPlaceholderData: false, isError: hooks.isError, refetch: hooks.reread }),
}));
const { PlayerReports } = await import('../content/player-reports');

const item = (over: Partial<HarnessReportedItem> = {}): HarnessReportedItem => ({
  game: 'game-a', shelf: 'room', itemId: 'q1', kinds: ['question_wrong', 'other'], players: 3, state: 'person', title: 'Who wore the Marrow Bay shirt?', said: 'One checker calls it wrong', lastAt: '2026-12-26T08:00:00Z', comments: ['the shirt is violet'], canMark: true, ...over,
});
const show = (items: HarnessReportedItem[] = [item()], over: Partial<HarnessPlayerReports> = {}, total = items.length) => {
  hooks.refused = { data: { reports: { on: true, week: 1, players: 1, answersWaiting: 0, oldTaken: 0, states: { person: 1 }, spentCents: 0, dayCents: 500, ...over } } };
  hooks.list.mockImplementation((page: number): HarnessReportedPage => ({ total, page, pageSize: 25, items: page * 25 < total ? items : [] }));
  return render(<PlayerReports />);
};

describe('what players reported', () => {
  beforeEach(() => { hooks.isError = false; for (const mock of [hooks.mutate, hooks.fine, hooks.refetch, hooks.reread, hooks.at, hooks.list]) mock.mockReset(); });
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

  it('says when nobody reported it but the answers look wrong', () => {
    show([item({ kinds: ['strange'], players: 0, comments: [], picked: { right: 2, wrong: 25, all: 40 } })]);
    const row = within(screen.getByRole('listitem'));
    expect(row.getByText('Players answer it as if it were wrong: 2 of 40 chose our answer, 25 the same other one.')).toBeTruthy();
    expect(row.queryByText(/Players said/)).toBeNull();
    expect(row.getByText(/^last /)).toBeTruthy();
  });

  it('says in English what the words come to, beside the words themselves', () => {
    show([item({ comments: ['ეს გვარი არასწორია'], read: { class: 'picture_or_name', english: 'The player says that the surname is wrong.', answer: null, language: 'ka' } })]);
    const row = screen.getByRole('listitem');
    expect(row.textContent).toContain('Wrong picture or name: The player says that the surname is wrong.');
    expect(within(row).getByText('“ეს გვარი არასწორია”')).toBeTruthy();
    cleanup();
    // Forgotten after 90 days, not read, a class of a newer server, and an older server.
    show([item({ comments: [], read: { class: 'not_about_content', english: '', answer: null, language: null } })]);
    expect(screen.getByText('Not about the question')).toBeTruthy();
    cleanup();
    show([item({ read: { class: 'something_new' as never, english: 'The player says so.', answer: null, language: 'en' } })]);
    expect(screen.getByText('The player says so.')).toBeTruthy();
    for (const read of [null, undefined]) { cleanup(); show([item({ read })]); expect(screen.getByRole('listitem').textContent).not.toMatch(/The player says|Not about/); }
  });

  it('counts what was closed because it was not about a question', () => {
    show([item()], { words: { on: true, notAbout: 12 } });
    expect(screen.getByText(/^12 reports in 30 days were about luck/)).toBeTruthy();
    cleanup();
    for (const words of [undefined, { on: false, notAbout: 12 }, { on: true, notAbout: 0 }]) { show([item()], { words }); expect(screen.queryByText(/about luck/)).toBeNull(); cleanup(); }
  });

  it('marks it bad on the right list, or closes it, and reads the page again', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'It is wrong' }));
    expect(hooks.at).toHaveBeenCalledWith('game-a', 'room');
    expect(hooks.mutate.mock.calls[0][0]).toEqual({ itemId: 'q1', mark: 'bad', reasons: ['wrong'], title: 'Who wore the Marrow Bay shirt?' });
    fireEvent.click(screen.getByRole('button', { name: 'It is fine' }));
    expect(hooks.fine.mock.calls[0][0]).toEqual({ game: 'game-a', shelf: 'room', itemId: 'q1' });
    expect(hooks.reread).not.toHaveBeenCalled();
    hooks.fine.mock.calls[0][1].onSuccess();
    expect(hooks.refetch).toHaveBeenCalledOnce();
    expect(hooks.reread).toHaveBeenCalledOnce();
  });

  it('can close every line, and calls wrong only what a mark does something to', () => {
    const buttons = () => screen.queryAllByRole('button').map((b) => b.textContent);
    for (const [over, words] of [
      [{ state: 'out' }, ['It is fine']], [{ state: 'fine' }, ['It is wrong']], [{ state: 'waiting' }, ['It is fine', 'It is wrong']],
      [{ state: 'gone', canMark: false }, ['It is fine']], [{ shelf: 'none', title: 'A match, 1a2b3c4d, round 3', canMark: false }, ['It is fine']],
    ] as Array<[Partial<HarnessReportedItem>, string[]]>) {
      show([item(over)]);
      expect(buttons(), JSON.stringify(over)).toEqual(words);
      cleanup();
    }
  });

  it('reaches every page, and goes back when the last one empties', () => {
    const view = show([item()], {}, 51);
    expect(screen.getByText('51 reported, page 1 of 3')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Previous' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('51 reported, page 3 of 3')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(true);
    hooks.list.mockImplementation((page: number) => ({ total: 50, page, pageSize: 25, items: page < 2 ? [item()] : [] }));
    view.rerender(<PlayerReports />);
    expect(screen.getByText('50 reported, page 2 of 2')).toBeTruthy();
  });

  it('says when nobody reads, and when there is nothing', () => {
    show([], { on: false });
    expect(screen.getByText(/switched off/)).toBeTruthy();
    expect(screen.getByText('Nobody has reported anything yet.')).toBeTruthy();
  });

  it('shows a failure in words with Try again and keeps it visible in urgent mode', () => {
    hooks.isError = true;
    hooks.refused = { data: { reports: { on: true, week: 0, players: 0, answersWaiting: 0, oldTaken: 0, states: {}, spentCents: 0, dayCents: 500 } } };
    render(<PlayerReports mode="urgent" />);
    expect(screen.getByRole('alert').textContent).toContain('The reports could not be loaded.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(hooks.reread).toHaveBeenCalledTimes(1);
  });
});
