import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HarnessFlow, HarnessMaker, HarnessOverview } from '@/types';
import { workerStand } from '../content/agent-panel';
import { alarmNeeds } from '../content/alarm';
import { teamOf, type Team, type Worker } from '../content/agents-team';
import { healSays, healsNow } from '../content/heal';
import { stateOf } from '../content/makers';
import { brokenIn, Needs, needsList, todoSays } from '../content/needs';
import { settled } from '../content/trouble';
import { lineOf, WorkerRow } from '../content/way';
import { lightOf } from '../content/way-plan';
import { whoFixes } from '../content/who-fixes';

// A job that broke and is started again by itself: orange with the hour, red only when nobody starts it again. Invented jobs.

vi.mock('next/navigation', () => import('./address'));
afterEach(cleanup);

const NOW = Date.parse('2027-01-02T11:32:00Z');
const AT = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const SAYS = 'Tries again by itself at 15:40 (2 of 3). The last try: it ended with error 1.';
const GAVE_UP = 'Gave up after 3 more tries, a person is needed. The last try: it ended with error 1.';
const maker = (id: string, over: Partial<HarnessMaker> = {}) => ({ id, name: `Job ${id}`, what: 'Counts pebbles.', writes: 'Pebbles', when: 'Every day', on: 'facts', host: 'facts', live: true, control: 'switch', canRun: true, every: 1440, isOn: true, connected: true, state: 'failed', says: SAYS, seenAt: AT(5), startedAt: AT(61), finishedAt: AT(60), lastOkAt: null, runs: [], ...over }) as unknown as HarnessMaker;
const overview = { settings: { paused: false }, today: { failed: 0 }, runway: [], stages: [], accounts: [], asks: [], ideas: [], agents: [], needsYou: [], policies: [], show: null } as unknown as HarnessOverview;
const flow = { games: [], makers: [] } as unknown as HarnessFlow;
const teamWith = (...makers: HarnessMaker[]): Team => settled(teamOf({ overview, flow, makers, now: NOW } as never), undefined);
const needsOf = (team: Team) => needsList({ data: overview, team, games: [], checker: null, now: NOW });
const one = (team: Team): Worker => team.programs.flatMap((g) => g.workers)[0]!;

describe('a job that is started again by itself', () => {
  it('reads when, in every way the data server says it', () => {
    expect([
      SAYS, 'Its script was mended. Tries again by itself at 15:42 (1 of 3).', 'Tries again by itself after 01:00 on 3 Jan (1 of 3): heavy jobs rest in the evening.', 'Tries again by itself as soon as there is room (1 of 3): a heavy job is at work (pebble-count).',
      'Runs again by itself at its usual time, 02:00 on 3 Jan. Not earlier: the site must not be asked twice.', 'Should run every day. It failed at 2 Jan 08:10 (exit-code, code 1). Tries again by itself at 15:40 (2 of 3). The last try: no answer.',
      GAVE_UP, 'A person is needed: the site refused us.', 'Stopped: exit-code, code 1', '',
    ].map(healSays)).toEqual(['at 15:40 (2 of 3)', 'at 15:42 (1 of 3)', 'after 01:00 on 3 Jan (1 of 3)', 'as soon as there is room (1 of 3)', 'at its usual time, 02:00 on 3 Jan', 'at 15:40 (2 of 3)', null, null, null, null]);
  });
  it('believes only what was said lately', () => {
    expect([healsNow({ says: SAYS, seenAt: AT(10) }, NOW), healsNow({ says: SAYS, seenAt: AT(46) }, NOW), healsNow({ says: SAYS, seenAt: null }, NOW)]).toEqual(['at 15:40 (2 of 3)', null, null]);
  });
  it('is orange with the hour on Today, and nothing to do', () => {
    const needs = needsOf(teamWith(maker('a'), maker('b'), maker('c')));
    expect(needs.map((x) => [x.kind, x.text])).toEqual([['again', '3 agents failed']]);
    expect([brokenIn(needs), todoSays(needs)]).toEqual([0, null]);
    const single = needsOf(teamWith(maker('a')));
    render(<Needs needs={single} known now={NOW} onPage={() => undefined} />);
    expect([screen.getByText('Job a failed'), screen.getByText('Tries again by itself'), screen.getByText('at 15:40 (2 of 3)')]).toHaveLength(3);
    expect(screen.queryByText('Nobody yet')).toBeNull();
  });
  it('is red again when it gave up, or when nobody has said anything for a while', () => {
    for (const m of [maker('a', { says: GAVE_UP }), maker('a', { seenAt: AT(60) })]) {
      const needs = needsOf(teamWith(m));
      expect([needs.map((x) => x.kind), brokenIn(needs), lightOf(one(teamWith(m)))]).toEqual([['broken'], 1, 'needs']);
    }
    expect(whoFixes(GAVE_UP, NOW)).toEqual({ owner: 'nobody', label: 'Nobody yet', note: '' });
  });
  it('counts only the red ones beside it', () => {
    const needs = needsOf(teamWith(maker('a'), maker('b', { says: GAVE_UP })));
    expect(needs.map((x) => [x.kind, x.n])).toEqual([['broken', 1], ['again', 1]]);
  });
  it('is not told a second time in red by the alarm of the server', () => {
    const needs = needsOf(teamWith(maker('a')));
    expect(alarmNeeds([{ key: 'maker:a', level: 'red', text: 'Job a failed.' } as never], needs, new Set()).length).toBe(0);
    expect(alarmNeeds([{ key: 'maker:z', level: 'red', text: 'Job z failed.' } as never], needs, new Set()).length).toBe(1);
  });
  it('takes the word of the daily look for a job without a line of its own', () => {
    const check = (detail: string) => settled(teamOf({ overview, flow, makers: [], now: NOW } as never), { at: AT(5), passed: true, tests: [], watch: [{ id: 'pebble-proofs', title: 'The pebble proofs', ok: false, detail }] } as never);
    expect(needsOf(check(`It failed at 2 Jan 08:10 (exit-code, code 1). ${SAYS}`)).map((x) => x.kind)).toEqual(['again']);
    expect(needsOf(check('It failed at 2 Jan 08:10 (exit-code, code 1).')).map((x) => x.kind)).toEqual(['broken']);
  });
  it('says so in the list of agents, in its window and in the old list', () => {
    const w = one(teamWith(maker('a')));
    expect([lightOf(w), lineOf(w, [], () => '1h ago'), workerStand(w).tone]).toEqual(['fine', 'Failed. Tries again by itself at 15:40 (2 of 3)', 'soon']);
    render(<ul><WorkerRow w={w} games={[]} ago={() => '1h ago'} now={NOW} onOpen={() => undefined} /></ul>);
    expect(screen.getByLabelText('Failed, tries again')).toBeTruthy();
    expect([stateOf(maker('a'), NOW).tone, stateOf(maker('a', { says: GAVE_UP }), NOW).tone]).toEqual(['warn', 'bad']);
  });
});
