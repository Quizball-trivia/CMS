import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { HarnessFlow, HarnessMaker } from '@/types';
import { runsByStep } from '../content/day-line';
import { FlowLoop, ringOf, wireOf, wireRuns } from '../content/flow-loop';
import { PROGRAM_PLAN } from '../content/agents-plan';
import { FLOW_STEPS, REPAIRS } from '../content/full-flow-plan';
import { loopNumbers, madeToday, Steps } from '../content/full-flow';

afterEach(cleanup);

const NOW = Date.parse('2030-01-02T12:00:00Z');
const flowMaker = (key: string, name: string, run: string) => ({ key, name, run, what: '', state: 'today', steps: [], running: 0, done24h: 0, failed24h: 0, lastAt: null, stores: [], doing: null });
const game = (key: string, name: string, routes: string[], daysLeft: number | null) => ({ key, name, state: 'on', content: '', store: 'calendar', routes: routes.map((maker) => ({ maker, reads: [] })), daysLeft, storedThrough: null, lastStoredAt: null, lastChangedAt: null, working: false });
const flow = {
  at: new Date(NOW).toISOString(), paused: false, sources: [], inputs: [], stores: [], now: [], recent: [],
  makers: [flowMaker('hand', 'Scripts a person runs', 'person'), flowMaker('draw', 'HQ daily draw', 'code')],
  games: [game('tenable', 'Pebble Ten', ['hand'], 5), game('draft', 'Pebble Draft', ['draw'], 90), game('pebble-new', 'Pebble New', [], null)],
} as unknown as HarnessFlow;
const alarm = { id: 'stock-alarm', name: 'Low content alarm', host: 'facts', state: 'failed', isOn: true, connected: true, startedAt: null, finishedAt: new Date(NOW - 3_600_000).toISOString(), seenAt: null, runs: [] } as unknown as HarnessMaker;

const check = (id: string, boxes: string[], health: string, refused: { judged: number; wrong: number } | null = null) =>
  ({ id, name: id, boxes, health, kind: 'typed', how: [], numbers: refused && { refused, accepted: null, unclear: 0 }, keys: null, note: '', causes: [{ what: 'Short names fail', fix: 'One reader', state: 'staging' }], examples: [], checkedAt: '' });
const checks = { games: [check('ten-room', ['tenable'], 'good'), check('ten-daily', ['tenable'], 'weak', { judged: 200, wrong: 9 })], causes: [{ title: 'Nine readers', where: '', fix: 'One reader', state: 'fixing' }] } as never;
const fault = (id: string, count: number, status: string, priority = 1, countBefore: number | null = null) => ({ id, title: id, priority, count, countBefore, cause: '', hurts: '', fix: '', examples: [], status, checkedAt: '' });
const football = { totals: { people: 200, known: 150 }, faults: [fault('small', 3, 'open', 2), fault('twice', 40, 'open', 1, 90), fault('gone', 0, 'fixed'), fault('known', 7, 'accepted')] } as never;

describe('the loop', () => {
  it('says who makes a game, and that a script needs a person', () => {
    expect(madeToday(flow, flow.games[0])).toEqual({ text: 'Scripts a person runs', byHand: true, known: true });
    expect(madeToday(flow, flow.games[1])).toEqual({ text: 'HQ daily draw', byHand: false, known: true });
    expect(madeToday(flow, flow.games[2])).toEqual({ text: 'Not known', byHand: false, known: false });
    // Answers that come in by themselves make no new day; a game that lives on them alone fills itself.
    const fill = { ...flowMaker('fill', 'Answer update', 'outside'), onlyAnswers: true };
    const both = { ...flow, makers: [...flow.makers, fill] } as unknown as HarnessFlow;
    expect(madeToday(both, game('a', 'Pebble Ten', ['hand', 'fill'], 5) as never).byHand).toBe(true);
    expect(madeToday(both, game('b', 'Pebble Grid', ['fill'], null) as never).byHand).toBe(false);
  });

  it('puts ten boxes in a circle that never overlap, and breaks the wire at a step that does not run', () => {
    for (const width of [900, 1120, 1600]) {
      const ring = ringOf(width);
      expect(ring).toHaveLength(FLOW_STEPS.length);
      ring.forEach((a, i) => ring.slice(i + 1).forEach((b) => expect(Math.abs(a.x - b.x) >= 176 || Math.abs(a.y - b.y) >= 76).toBe(true)));
    }
    expect(wireRuns('works', 'partly')).toBe(true);
    expect(wireRuns('works', 'building')).toBe(false);
  });

  it('every case follows steps that exist', () => {
    const keys = new Set(FLOW_STEPS.map((s) => s.key));
    for (const r of REPAIRS) for (const s of r.steps) expect(keys.has(s.at)).toBe(true);
  });

  it('has a step for every program with a plan', () => {
    const inLoop = FLOW_STEPS.flatMap((s) => s.makers);
    // Quiz pages are for search engines; the other two are HQ's own and report as agents do.
    const elsewhere = ['quiz-pages', 'draw', 'share'];
    expect(Object.keys(PROGRAM_PLAN).filter((id) => !elsewhere.includes(id) && !inLoop.includes(id))).toEqual([]);
    expect(new Set(inLoop).size).toBe(inLoop.length);
  });

  it('leaves out a number that has not come instead of showing zero', () => {
    expect(loopNumbers(flow, null, null).map((x) => x.label)).toEqual(['Steps that run', 'Games that fill themselves']);
    const all = loopNumbers(flow, checks, football);
    expect(all.map((x) => x.value).slice(1)).toEqual(['1 of 3', '4.5%', '75%']);
  });

  it('opens a step with its jobs, follows a case, and leads to the switches', () => {
    const onMakers = vi.fn();
    render(<FlowLoop makers={[alarm]} now={NOW} numbers={loopNumbers(flow, checks, football)} onMakers={onMakers} />);
    const loop = within(screen.getByRole('region', { name: 'The loop' }));
    fireEvent.click(loop.getByRole('button', { name: /^Publish and keep stock/ }));
    fireEvent.click(loop.getByRole('button', { name: /Low content alarm: Failed/ }));
    expect(onMakers).toHaveBeenCalled();
    fireEvent.click(loop.getByRole('button', { name: 'A right answer was refused' }));
    expect(loop.getByText('The answer is kept with its question')).toBeTruthy();
    fireEvent.click(loop.getByRole('button', { name: 'Close' }));
    expect(loop.getByText('Steps that run')).toBeTruthy();
  });

  it('draws a wire from the edge of one box to the edge of the next', () => {
    expect(wireOf({ x: 100, y: 50 }, { x: 500, y: 50 })).toMatchObject({ x: 500 - 92, y: 50, angle: 0 });
    expect(wireOf({ x: 100, y: 400 }, { x: 100, y: 50 })).toMatchObject({ x: 100, y: 92, angle: -90 });
  });

  it('says every step in words, with its jobs', () => {
    render(<Steps makers={[alarm]} now={NOW} onMakers={vi.fn()} />);
    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(FLOW_STEPS.length);
    expect(screen.getByRole('button', { name: /Low content alarm/ })).toBeTruthy();
  });

});

describe('the last 24 hours', () => {
  it('shows each run at its step, oldest first, and nothing older than a day', () => {
    const run = (hours: number, result: string) => ({ at: new Date(NOW - hours * 3_600_000).toISOString(), result, says: '' });
    const job = (id: string, runs: unknown[]) => ({ ...alarm, id, name: id, runs }) as unknown as HarnessMaker;
    const lanes = runsByStep([job('stock-alarm', [run(2, 'failed'), run(12, 'ok'), run(30, 'ok')]), job('career-store', [run(6, 'ok')]), job('not-in-the-loop', [run(1, 'ok')]), job('pebble-staging', [run(1, 'failed')])], NOW);
    // A job nobody gave a step is still shown; a copy for tests is not.
    expect(lanes.map((l) => [l.key, l.runs.map((r) => r.result)])).toEqual([['database', ['ok']], ['publish', ['ok', 'failed']], ['other', ['ok']]]);
  });
});
