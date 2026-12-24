import { describe, expect, it } from 'vitest';
import type { AppStep, ProblemGroup, SessionProblem } from './types';
import { clock, duration, problemSummary, problemTitle, screenLabel, sessionPlayer, sessionTimeline, stepWords, trailEnd } from './words';

const group: ProblemGroup = {
  fingerprint: 'ab12', state: 'open', stateAt: null, kind: 'js_error', fatal: true, name: 'TypeError', message: 'zorb is not a function\nmore', count: 5, players: 3,
  firstSeen: '2026-12-20T10:00:00Z', lastSeen: '2026-12-21T10:00:00Z', versions: [{ name: '1.1.0', count: 5 }],
  platforms: [{ name: 'android', count: 1 }], phones: ['A', 'B', 'C', 'D'].map((name) => ({ name, count: 1 })), screens: [{ name: '/match/:id', count: 4 }, { name: '/', count: 1 }],
};

describe('app health in plain words', () => {
  it('says what happened, to how many, and where', () => {
    expect(problemSummary(group)).toEqual([
      'Something in the app broke and the app closed. It happened to 3 players, 5 times in total.',
      'Screens: Match and Start.', 'Phones: A, B and C and others.', 'App version: 1.1.0.',
    ]);
    expect(problemSummary({ ...group, kind: 'native_crash', players: 1, count: 1, screens: [], phones: [], versions: [] })).toEqual(['The app crashed. It happened to 1 player.']);
  });

  it('titles a problem that came without a message', () => {
    expect(problemTitle(group)).toBe('zorb is not a function');
    expect(problemTitle({ kind: 'memory', name: 'LowMemory', message: '' })).toBe('Phone ran out of memory');
  });

  it.each<[AppStep, string]>([
    [[0, 's', '/road-to-goal/:id'], 'Opened Road to goal'],
    [[0, 's', '/match/8213'], 'Opened Match'],
    [[0, 't', 'Play', '0.5,0.8'], 'Tapped “Play”'],
    [[0, 'd', 'Buy (off)'], 'Tapped “Buy”, which was switched off'],
    [[0, 'd', '(nothing)'], 'Tapped a spot with nothing on it; nothing happened'],
    [[0, 'r', 'Next'], 'Kept tapping “Next” quickly'],
    [[0, 'a', 'background'], 'Left the app'],
    [[0, 'n', 'GET /x', '503'], 'The server refused a request (503): GET /x'],
    [[0, 'n', 'GET /x', '6100ms'], 'The server took 6.1 s to answer: GET /x'],
    [[0, 'n', 'GET /x'], 'The server did not answer: GET /x'],
    [[0, 'l', 'js', '2600'], 'The app stood still for 2.6 s'],
    [[0, 'p', 'gone'], 'A problem was reported'],
  ])('tells step %j', (step, text) => {
    expect(stepWords(step).text).toBe(text);
  });

  it('adds a crash that only the next start told, in its place', () => {
    const crash: SessionProblem = { id: 'p2', fingerprint: 'cd34', kind: 'native_crash', fatal: true, name: '', message: '', screen: '/match', test: false, at: '2026-12-21T10:00:05Z' };
    const steps: AppStep[] = [[1000, 's', '/play'], [2000, 'p', 'P1'], [9000, 't', 'Play']];
    const told = { ...crash, id: 'p1' };
    expect(sessionTimeline(steps, [told, crash], '2026-12-21T10:00:00Z').map((s) => s[0])).toEqual([1000, 2000, 5000, 9000]);
    expect(sessionTimeline(steps, [told], '2026-12-21T10:00:00Z')).toBe(steps);
  });

  it('counts back from the problem, or from the last step when the clocks disagree', () => {
    const trail: AppStep[] = [[1000, 's', '/play'], [4000, 't', 'Play']];
    expect(trailEnd(trail, '2026-12-21T10:00:05Z', '2026-12-21T10:00:00Z')).toBe(5000);
    expect(trailEnd(trail, '2026-12-23T10:00:05Z', '2026-12-21T10:00:00Z')).toBe(4000);
    expect(trailEnd(trail, '2026-12-21T10:00:05Z', null)).toBe(4000);
  });

  it('writes times, screens and players', () => {
    expect([duration(59), duration(60), duration(134), duration(3600)]).toEqual(['59 s', '1 min', '2 min 14 s', '1 h']);
    expect([clock(65_000), clock(3_725_000)]).toEqual(['1:05', '1:02:05']);
    expect([screenLabel('/'), screenLabel(''), screenLabel('/store/packs')]).toEqual(['Start', 'Unknown screen', 'Store › Packs']);
    expect(sessionPlayer({ nickname: null, userId: null, install: '12345678-0000' })).toBe('Guest phone 12345678');
  });
});
