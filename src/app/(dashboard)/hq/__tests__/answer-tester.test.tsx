import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HarnessAnswerFind, HarnessAnswerHunt, HarnessAnswerTester, HarnessAnswerTesterAgent } from '@/types';
import { AnswerTesterView, byGame, canAdd, lastTurn, nowDoing, type FindsShown } from '../content/answer-tester';

afterEach(cleanup);

// Invented names.
const hunt = (over: Partial<HarnessAnswerHunt> = {}): HarnessAnswerHunt => ({ id: 'h1', number: 1, game: 'pebble-toss', step: 'done', questions: 3, result: { answers: 20, accepted: 18, refused: 2, right: 1, added: 1 }, error: null, at: '2030-01-02T06:00:00Z', ...over });
const find = (over: Partial<HarnessAnswerFind> = {}): HarnessAnswerFind => ({
  id: 'f1', game: 'pebble-toss', question: 'Who threw the pebble?', day: '2030-01-04', answer: 'Zed Vexor', forms: ['Vexxor'], cause: 'spelling', verdict: 'right', proved: true, source: 'https://pebbles.example/zed',
  quote: null, why: 'Fans write it so', state: 'waiting', note: '', at: '2030-01-02T06:10:00Z', by: null, ...over });
const agent = (over: Partial<HarnessAnswerTesterAgent> = {}): HarnessAnswerTesterAgent => ({
  slug: 'answer-tester', name: 'Answer Tester', model: 'model-a', active: true, account: 'Seat 3', others: 5, fiveHour: 0.02, week: 0.12, workingOn: null, since: null, queued: 0, runsToday: 4, failedToday: 1, lastAt: '2030-01-02T06:00:00Z', ...over });
const data = (over: Partial<HarnessAnswerTester> = {}): HarnessAnswerTester => ({
  at: '2030-01-02T06:00:00Z', paused: false, hours: { from: 0, until: 17 }, atOnce: 2, agents: [agent(), agent({ slug: 'answer-tester-check', name: 'Checker', account: null, others: 0, fiveHour: null, week: null, runsToday: 0, failedToday: 0, lastAt: null })],
  today: { games: 1, failed: 0, answers: 20, accepted: 18, right: 1, added: 1 },
  on: true, adds: false, perDay: 60, games: [{ id: 'pebble-toss', name: 'Pebble Toss', adds: ['spelling'] }, { id: 'gravel-run', name: 'Gravel Run', adds: [] }],
  hunts: [hunt(), hunt({ id: 'h2', game: 'gravel-run', result: { answers: 10, accepted: 5, refused: 5, right: 4, added: 0 } })],
  counts: { waiting: 2, added: 1, closed: 1 }, ...over });
// Of all states, as the server holds them.
const all = [find(), find({ id: 'f2', game: 'gravel-run', answer: 'Dru Pell', forms: [], cause: 'no_data' }), find({ id: 'f3', answer: 'Moss Hale', state: 'added', by: 'Answer Tester' }), find({ id: 'f4', answer: 'Ollo Brindle', state: 'closed', verdict: 'wrong' })];
const show = (over: Partial<HarnessAnswerTester> = {}) => {
  const on = { onPolicy: vi.fn(), onDecide: vi.fn() };
  const Page = () => {
    const [shows, setShows] = useState<FindsShown>({ state: 'waiting', game: '', limit: 1 });
    const mine = all.filter((f) => f.state === shows.state && (!shows.game || f.game === shows.game));
    return <AnswerTesterView data={data(over)} shows={shows} found={{ total: mine.length, finds: mine.slice(0, shows.limit) }} onShow={setShows} busy={null} {...on} />;
  };
  render(<Page />);
  return on;
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const confirm = (name: string) => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));

describe('Answer Tester', () => {
  it('puts the game that refuses most right answers first, and shows a game without a turn', () => {
    const rows = byGame([...data().games, { id: 'x', name: 'Sand Hop', adds: [] }], [...data().hunts, hunt({ id: 'h3', step: 'failed', result: null })]);
    expect(rows.map((r) => [r.id, r.questions, r.right])).toEqual([['gravel-run', 3, 4], ['pebble-toss', 3, 1], ['x', 0, 0]]);
    expect(rows[2].last).toBeNull();
  });

  it('says how the last turn went', () => {
    expect([null, hunt({ step: 'hunt' }), hunt({ step: 'check' })].map((h) => lastTurn(h).text)).toEqual(['No turn yet', 'Answering now', 'Being checked now']);
    expect(lastTurn(hunt({ questions: 0 })).text).toMatch(/^Nothing new to ask/);
    expect(lastTurn(hunt({ step: 'failed', error: 'no agent answered in time' }))).toEqual({ text: 'Came to nothing: no agent answered in time', bad: true });
  });

  it('says in one line what it does now', () => {
    const at = (over: Partial<HarnessAnswerTester>) => nowDoing(data(over)).text;
    expect(at({ agents: [agent({ workingOn: 'Gravel Run' }), agent()], on: false })).toBe('Working now: Gravel Run');
    expect(at({ on: false })).toBe('Off');
    expect(at({ paused: true })).toMatch(/all agents are paused/);
    expect(at({ agents: [agent(), agent({ name: 'Checker', active: false })] })).toMatch(/Checker is paused/);
    expect(at({ agents: [agent({ queued: 1 }), agent()] })).toMatch(/free account/);
    expect(at({ today: { ...data().today, games: 2 } })).toBe('Done for today');
    expect(at({})).toMatch(/within half an hour/);
    // 18:00 in Tbilisi.
    expect(at({ at: '2030-01-02T14:00:00Z' })).toBe('On, starts again at 00:00');
  });

  it('shows each agent with its account, limits and runs', () => {
    show();
    const row = (name: string) => screen.getByText(name).closest('tr')!.textContent;
    expect(row('Checker')).toMatch(/Resting.*None yet.*Not known now.*0Never/);
    expect(row('Answer Tester')).toMatch(/Seat 3 or 5 others.*2% of 5 hours, 12% of the week.*4, 1 failed/);
    expect(screen.getByText('1 of 60')).toBeTruthy();
  });

  it('knows what a game lets a program add', () => {
    const { games } = data();
    expect([find(), find({ forms: [] }), find({ game: 'gravel-run' }), find({ game: 'gone' })].map((f) => canAdd(f, games))).toEqual([true, false, false, false]);
    // A name that is missing in a full list is for a person, also where names may be added.
    expect(canAdd(find({ forms: [], cause: 'not_on_list' }), [{ id: 'pebble-toss', name: 'Pebble Toss', adds: ['spelling', 'answer'] }])).toBe(false);
  });

  it('asks before it adds an answer or takes one out, and offers no adding where facts decide', () => {
    const on = show();
    fireEvent.click(button('Show more (1 left)'));
    expect(screen.getByText('Dru Pell')).toBeTruthy();
    expect(screen.getByText(/reads the football database/)).toBeTruthy();
    fireEvent.click(button('Add'));
    expect(on.onDecide).not.toHaveBeenCalled();
    confirm('Add');
    expect(on.onDecide).toHaveBeenCalledWith('f1', 'add');
    fireEvent.click(screen.getAllByRole('button', { name: 'Keep out' })[1]);
    expect(on.onDecide).toHaveBeenCalledWith('f2', 'hold');
    fireEvent.click(button(/^Added/));
    fireEvent.click(button('Take out'));
    confirm('Take out');
    expect(on.onDecide).toHaveBeenCalledWith('f3', 'undo');
    fireEvent.click(button(/Wrong or not proven/));
    expect(screen.getByText('Ollo Brindle')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
  });

  it('shows one game when asked', () => {
    show();
    fireEvent.change(screen.getByLabelText('Game'), { target: { value: 'gravel-run' } });
    expect(screen.queryByText('Zed Vexor')).toBeNull();
    expect(screen.getByText('Dru Pell')).toBeTruthy();
  });

  it('asks before it adds by itself and before it is switched off', () => {
    const on = show();
    fireEvent.click(button('Let it add'));
    expect(on.onPolicy).not.toHaveBeenCalled();
    confirm('Let it add');
    expect(on.onPolicy).toHaveBeenCalledWith('add', true);
    fireEvent.click(button('Switch off'));
    confirm('Switch off');
    expect(on.onPolicy).toHaveBeenLastCalledWith('on', false);
    cleanup();
    const off = show({ on: false, adds: true });
    fireEvent.click(button('Switch on'));
    fireEvent.click(button('Stop adding'));
    expect(off.onPolicy.mock.calls).toEqual([['on', true], ['add', false]]);
  });
});
