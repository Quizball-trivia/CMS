import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HarnessPlayerReports, HarnessReportedItem, HarnessReportedPage } from '@/types';

const hooks = vi.hoisted(() => ({ mutate: vi.fn(), fine: vi.fn(), message: vi.fn(), refetch: vi.fn(), reread: vi.fn(), at: vi.fn(), refused: { data: undefined as unknown }, list: vi.fn(), isError: false }));
vi.mock('@/hooks', () => ({
  useHarnessRefused: () => ({ ...hooks.refused, refetch: hooks.refetch }),
  useHarnessAnswerChecks: () => ({ data: { games: [{ id: 'game-a', name: 'Game A' }] } }),
  useSetHarnessMark: (game: string, shelf: string) => { hooks.at(game, shelf); return { mutate: hooks.mutate, isPending: false }; },
  usePlayerReportFine: () => ({ mutate: hooks.fine, isPending: false }),
  useHarnessPlayerReports: (page: number, on: boolean) => ({ data: on && !hooks.isError ? hooks.list(page) : undefined, isPlaceholderData: false, isError: hooks.isError, refetch: hooks.reread }),
}));
vi.mock('sonner', () => ({ toast: { message: hooks.message, error: vi.fn() } }));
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
  beforeEach(() => { hooks.isError = false; for (const mock of [hooks.mutate, hooks.fine, hooks.message, hooks.refetch, hooks.reread, hooks.at, hooks.list]) mock.mockReset(); });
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

  const outstanding = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, kind: 'other', comment: `words ${i}`, at: '2026-12-26T08:00:00Z', complaints: i === 0 ? [{ class: 'translation', english: 'The player says one thing.', name: null, language: 'ka', why: null }, { class: 'app_fault', english: 'The player says another.', name: null, language: 'ka', why: null }] : [] }));

  it('shows every report that is open, read or not, and closes the ones on the screen by their names', () => {
    show([item({ comments: ['words 0'], outstanding: outstanding(3), complaints: [{ class: 'fact_or_question_wrong', english: 'The player says a third.', name: null, language: 'ka', open: false }] })], { words: { on: true, notAbout: 0, spentCents: 0, dayCents: 100, unread: 2, reports: 1, dayReports: 10, since: '2027-01-04T06:00:00Z' } });
    const text = screen.getByRole('list', { name: 'Not answered yet' }).textContent!;
    for (const words of ['“words 0”', 'Bad translation: The player says one thing.', 'The app did not work: The player says another.', '“words 2”', 'Not read by the AI yet']) expect(text).toContain(words);
    expect(screen.getAllByText('“words 0”')).toHaveLength(1);
    expect(document.body.textContent).toContain('Something in the question is wrong: The player says a third. (answered)');
    fireEvent.click(screen.getByRole('button', { name: 'It is wrong' }));
    expect(hooks.mutate.mock.calls[0][0]).toMatchObject({ mark: 'bad', reports: ['r0', 'r1', 'r2'] });
    fireEvent.click(screen.getByRole('button', { name: 'It is fine' }));
    expect(hooks.fine.mock.calls[0][0]).toMatchObject({ reports: ['r0', 'r1', 'r2'] });
  });

  it('does the same while no AI reads the words, and names even an empty list', () => {
    show([item({ comments: ['words 2', 'words 1'], outstanding: outstanding(3) })], { words: { on: false, notAbout: 0, spentCents: 0, dayCents: 100, unread: 0, reports: 0, dayReports: 10, since: null } });
    const list = screen.getByRole('list', { name: 'Not answered yet' });
    expect(list.textContent).toContain('“words 2”');
    expect(list.textContent).not.toContain('Not read by the AI yet');
    fireEvent.click(screen.getByRole('button', { name: 'It is fine' }));
    expect(hooks.fine.mock.calls[0][0]).toEqual({ game: 'game-a', shelf: 'room', itemId: 'q1', reports: ['r0', 'r1', 'r2'] });
    cleanup();
    show([item({ comments: [], outstanding: [] })]);
    fireEvent.click(screen.getByRole('button', { name: 'It is fine' }));
    expect(hooks.fine.mock.calls[1][0].reports).toEqual([]);
  });

  it('can answer a new report of a question that is fine already', () => {
    show([item({ state: 'fine', comments: [], outstanding: outstanding(1) })]);
    fireEvent.click(screen.getByRole('button', { name: 'It is fine' }));
    expect(hooks.fine.mock.calls[0][0].reports).toEqual(['r0']);
  });

  it('shows an answer nobody proved to be refused with what was typed and why a person has it', () => {
    show([item({ comments: [], outstanding: [{ id: 'r', kind: 'answer_right', comment: 'Teo Varga', at: '2026-12-31T09:00:00Z', complaints: [{ class: 'answer_refused', english: null, name: 'Teo Varga', language: null, why: 'nobody asked the game' }] }] })]);
    expect(screen.getByRole('list', { name: 'Not answered yet' }).textContent).toBe('“Teo Varga”A right answer was refused: nobody asked the game');
  });

  it('closes nothing that is not on the screen, and says what is still open', () => {
    show([item({ comments: [], outstanding: outstanding(8) })]);
    fireEvent.click(screen.getByRole('button', { name: 'It is fine' }));
    expect(hooks.fine.mock.calls[0][0].reports).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
    hooks.fine.mock.calls[0][1].onSuccess({ state: 'person', said: '', left: 3 });
    expect(hooks.message).toHaveBeenCalledWith('3 reports are still open: you had not seen them.');
    fireEvent.click(screen.getByRole('button', { name: /^Show all 8/ }));
    expect(screen.getByText('“words 7”')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'It is fine' }));
    expect(hooks.fine.mock.calls[1][0].reports).toHaveLength(8);
  });

  it('never brings a question back that is out already: the button says so', () => {
    show([item({ out: true, said: 'Codex: wrong. Still open: A player says that something in the app does not work' })]);
    expect(screen.queryAllByRole('button').map((b) => b.textContent)).toEqual(['Done, keep it out']);
    fireEvent.click(screen.getByRole('button', { name: 'Done, keep it out' }));
    expect(hooks.fine).toHaveBeenCalledOnce();
  });

  it('counts what was closed because it was not about a question, and shows the money of the readers on a line of its own', () => {
    const words = { on: true, notAbout: 12, spentCents: 34, dayCents: 100, unread: 2, reports: 3, dayReports: 10, since: '2027-01-04T06:00:00Z' };
    show([item()], { words, spentCents: 120 });
    expect(screen.getByText(/^12 reports in 30 days were about luck.*they were closed\.$/)).toBeTruthy();
    expect(screen.getByText(/^Reading what players write: only what was written since .+\. Today 3 of at most 10 reports, for an estimated \$0\.34; at an estimated \$1\.00 no new reading starts\. The two checkers have their own money: \$1\.20 of \$5\.00\. 2 comments wait to be read\.$/)).toBeTruthy();
    cleanup();
    show([item()], { words: { ...words, since: null } });
    expect(screen.getByText(/no start time is set, so nothing is read/)).toBeTruthy();
    cleanup();
    for (const none of [undefined, { ...words, on: false }]) { show([item()], { words: none }); expect(screen.queryByText(/about luck|Reading what players/)).toBeNull(); cleanup(); }
    show([item()], { words: { ...words, notAbout: 0, unread: 0 } });
    expect(screen.queryByText(/about luck|to be read/)).toBeNull();
  });

  it('marks it bad on the right list, or closes it, and reads the page again', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'It is wrong' }));
    expect(hooks.at).toHaveBeenCalledWith('game-a', 'room');
    expect(hooks.mutate.mock.calls[0][0]).toEqual({ itemId: 'q1', mark: 'bad', reasons: ['wrong'], title: 'Who wore the Marrow Bay shirt?' });
    fireEvent.click(screen.getByRole('button', { name: 'It is fine' }));
    expect(hooks.fine.mock.calls[0][0]).toEqual({ game: 'game-a', shelf: 'room', itemId: 'q1' });
    expect(hooks.reread).not.toHaveBeenCalled();
    hooks.fine.mock.calls[0][1].onSuccess({ state: 'fine', said: '' });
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
