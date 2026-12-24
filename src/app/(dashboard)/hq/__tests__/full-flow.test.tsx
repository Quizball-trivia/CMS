import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { HarnessFlow, HarnessMaker } from '@/types';
import { runsByStep } from '../content/day-line';
import { ringOf, wireRuns } from '../content/flow-loop';
import { FLOW_STEPS, GAME_PLAN, REPAIRS } from '../content/full-flow-plan';
import { allFaults, FullFlowView, loopNumbers, madeToday, needsYou, pathOfGame } from '../content/full-flow';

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
const nothing = { onMakers: vi.fn(), onCheck: vi.fn(), onFaults: vi.fn() };

describe('overview', () => {
  it('says who makes a game, and that a script needs a person', () => {
    expect(madeToday(flow, flow.games[0])).toEqual({ text: 'Scripts a person runs', byHand: true, known: true });
    expect(madeToday(flow, flow.games[1])).toEqual({ text: 'HQ daily draw', byHand: false, known: true });
    expect(madeToday(flow, flow.games[2])).toEqual({ text: 'Not known', byHand: false, known: false });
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

  it('leaves out a number that has not come instead of showing zero', () => {
    expect(loopNumbers(flow, null, null).map((x) => x.label)).toEqual(['Steps that run', 'Games that fill themselves']);
    const all = loopNumbers(flow, checks, football);
    expect(all.map((x) => x.value).slice(1)).toEqual(['1 of 3', '4.5%', '75%']);
  });

  it('gathers the faults of both sources, worst first, without the ones we live with', () => {
    expect(allFaults(checks, football).map((f) => [f.title, f.state, f.detail])).toEqual([
      ['Nine readers', 'fixing', 'One reader'], ['twice', 'open', '40 now, 90 before'], ['gone', 'live', '0 now'], ['small', 'open', '3 now'],
    ]);
  });

  it('draws the path of one game and says what is not known', () => {
    const path = pathOfGame(flow, flow.games[0], (checks as { games: never[] }).games);
    expect(path.map((b) => b.title)).toEqual(['Facts come from', 'Read as', 'Made by', 'Kept in', 'Answers judged']);
    expect(path[0].lines).toEqual(['Not known']);
    expect(path[2].lines).toEqual(['Scripts a person runs']);
    expect(path[3].lines).toEqual(['calendar', '5 days left']);
    expect(path[4].lines).toHaveLength(2);
  });

  it('opens a step with its jobs, follows a case, and leads to makers, checks and faults', () => {
    const go = { onMakers: vi.fn(), onCheck: vi.fn(), onFaults: vi.fn() };
    render(<FullFlowView flow={flow} makers={[alarm]} checks={checks} football={football} now={NOW} {...go} />);
    const loop = within(screen.getByRole('region', { name: 'The loop' }));
    fireEvent.click(loop.getByRole('button', { name: /^Publish and keep stock/ }));
    fireEvent.click(loop.getByRole('button', { name: /Low content alarm: Failed/ }));
    expect(go.onMakers).toHaveBeenCalled();
    fireEvent.click(loop.getByRole('button', { name: 'A right answer was refused' }));
    expect(loop.getByText('The answer is kept with its question')).toBeTruthy();
    fireEvent.click(loop.getByRole('button', { name: 'Close' }));
    expect(loop.getByText('Steps that run')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^twice/ }));
    expect(go.onFaults).toHaveBeenCalledWith('football');
    fireEvent.click(screen.getByRole('button', { name: /Pebble Ten: how its answers/ }));
    expect(go.onCheck).toHaveBeenCalledWith('ten-daily');
    expect(screen.getByText(/^1 of 3 games still wait/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pebble Ten' }));
    expect(screen.getByText('Known faults')).toBeTruthy();
  });

  it('lists what only a person can settle: low content, failed jobs, the new database, jobs that wait', () => {
    const waiting = { ...alarm, id: 'pebble-gate', name: 'Pebble gate', state: 'silent', connected: false, waits: true } as HarnessMaker;
    const check = (passed: boolean, small: number) => ({ ...(football as object), check: { at: '', passed, tests: [{ id: 't', title: 'Pebbles stay round', ok: passed, detail: '' }], watch: [], counts: { small } } }) as never;
    expect(needsYou(flow, [], null).map((n) => n.text)).toEqual(['Pebble Ten runs out of content']);
    expect(needsYou(flow, [alarm, waiting], check(true, 1)).map((n) => n.text)).toEqual([
      'Pebble Ten runs out of content', '1 job failed or brought nothing', 'A better football database waits for your yes', '1 built job waits for your yes',
    ]);
    // Nothing gets better: there is nothing to say yes to. A failed test names itself.
    expect(needsYou(flow, [], check(true, 3))).toHaveLength(1);
    expect(needsYou(flow, [], check(false, 1))[1]).toMatchObject({ detail: 'Pebbles stay round', to: 'football' });
  });

  it('does not hide a game that has no recipe', () => {
    render(<FullFlowView flow={flow} makers={[]} checks={null} football={null} now={NOW} {...nothing} />);
    expect(GAME_PLAN['pebble-new']).toBeUndefined();
    expect(within(screen.getByRole('table')).getByText('Pebble New')).toBeTruthy();
    expect(screen.getByText('No recipe yet')).toBeTruthy();
  });
});

describe('the last 24 hours', () => {
  it('shows each run at its step, oldest first, and nothing older than a day', () => {
    const run = (hours: number, result: string) => ({ at: new Date(NOW - hours * 3_600_000).toISOString(), result, says: '' });
    const job = (id: string, runs: unknown[]) => ({ ...alarm, id, name: id, runs }) as unknown as HarnessMaker;
    const lanes = runsByStep([job('stock-alarm', [run(2, 'failed'), run(12, 'ok'), run(30, 'ok')]), job('career-store', [run(6, 'ok')]), job('not-in-the-loop', [run(1, 'ok')])], NOW);
    expect(lanes.map((l) => [l.key, l.runs.map((r) => r.result)])).toEqual([['database', ['ok']], ['publish', ['ok', 'failed']]]);
  });
});
