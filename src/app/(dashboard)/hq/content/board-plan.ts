import type { HarnessFlow, HarnessMade, HarnessMadeStepKey } from '@/types';
import { everybody, IDLE, type Team, type Worker } from './agents-team';

// The counting part of the board on HQ → Content → Now: who stands at which step, what is there, and whether the line
// between two steps moves. Pure; now-board.tsx draws it.

export type StageKey = 'write' | 'check' | 'translate' | 'again' | 'repair';
const STAGE_OF: Readonly<Record<string, StageKey>> = { plans: 'write', writes: 'write', others: 'write', checks: 'check', translates: 'translate', reads: 'again', repairs: 'repair' };
/** They check new Kick Off questions by day, and the whole question bank by night. */
const BLIND = /^answer-checker-/;

const RANK: Record<Worker['state'], number> = { working: 0, failed: 1, look: 2, waiting: 3, unknown: 4, hand: 5, off: 6 };
/** Its place in a list. `held`: where it stood before its switch was moved, so that it does not run away under the pointer. */
export const placeOf = (w: Worker, held?: ReadonlyMap<string, number>): number => (w.state === 'waiting' || w.state === 'off' ? held?.get(w.id) ?? RANK[w.state] : RANK[w.state]);
/** Pure: the agents at each step, the ones at work first, the ones switched off last. */
export function stagesOf(team: Team, held?: ReadonlyMap<string, number>): Record<StageKey, Worker[]> {
  const out: Record<StageKey, Worker[]> = { write: [], check: [], translate: [], again: [], repair: [] };
  for (const g of team.agents) for (const w of g.workers) out[BLIND.test(w.id) ? 'again' : STAGE_OF[g.key] ?? 'write'].push(w);
  const size = (w: Worker) => w.made.reduce((t, m) => t + m.n, 0);
  for (const list of Object.values(out)) list.sort((a, b) => placeOf(a, held) - placeOf(b, held) || size(b) - size(a));
  return out;
}
/** Pure: the programs that fill the football database, the ones to look at first. */
export const factsOf = (team: Team, held?: ReadonlyMap<string, number>): Worker[] => [...(team.programs.find((g) => g.key === 'facts')?.workers ?? [])].sort((a, b) => placeOf(a, held) - placeOf(b, held) || (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));

const DAY_MS = 86_400_000;
/** Pure: on, but with nothing to do for more than a day: not worth a line of the board. */
export const isResting = (w: Worker, now: number): boolean => w.state === 'waiting' && w.made.length === 0 && (w.lastAt === null || now - Date.parse(w.lastAt) > DAY_MS);
/** Pure: did any of them do something in the last day? */
export const ranToday = (list: readonly Worker[], now: number): boolean => list.some((w) => w.made.length > 0 || (w.lastAt !== null && now - Date.parse(w.lastAt) <= DAY_MS));
/** Pure: programs at work that have no place on the board. */
export const elsewhere = (team: Team): Worker[] => everybody(team.programs.filter((g) => g.key !== 'facts')).filter((w) => w.state === 'working');

export type Current = 'working' | 'today' | 'still';
/** Pure: a line moves fast while somebody works at its end, slowly when something went along it today. */
export const current = (working: boolean, today: boolean): Current => (working ? 'working' : today ? 'today' : 'still');
export const anyWorking = (list: readonly Worker[]): boolean => list.some((w) => w.state === 'working');

/** How many questions one square stands for, so the longest row of squares fits its box. */
export const perSquare = (most: number, room = 40): number => [1, 2, 5, 10, 20, 50, 100].find((p) => most / p <= room) ?? 200;

/** Pure: how many wait at each box of the board. Facts and quality are one box. */
export function hereNow(line: HarnessMade['line']): Record<'write' | 'check' | 'translate', number> {
  const n = (...keys: HarnessMadeStepKey[]) => keys.reduce((t, k) => t + (line[k] ?? 0), 0);
  return { write: n('write'), check: n('facts', 'quality'), translate: n('languages', 'game') };
}

/** Pure: the games that run out first. */
export const lowest = (games: HarnessFlow['games'], count = 3) => games.filter((g) => g.daysLeft !== null).sort((a, b) => a.daysLeft! - b.daysLeft!).slice(0, count);

/** Pure: one line for an agent that is not at work. */
export function restLine(w: Worker, ago: (iso: string) => string): string {
  if (w.state === 'off') return w.detail || 'Off';
  if (w.state === 'failed') return w.failing ?? w.detail;
  if (w.state === 'unknown') return 'No news now';
  const top = w.made[0];
  const did = top?.word.replace(/^(live )?(questions|puzzles)( and puzzles)? /, '');
  const when = w.lastAt ? ago(w.lastAt) : 'never worked yet';
  if (top) return `${top.n.toLocaleString('en-US')} ${did}, ${when}`;
  if (w.program?.says) return `${w.program.says.split(/(?<=\.)\s/)[0]!.replace(/\.$/, '')}, ${when}`;
  if (w.detail && !w.detail.startsWith(IDLE)) return w.detail;
  return `Idle, ${when}`;
}
export const working = (team: Team): Worker[] => [...everybody(team.agents), ...everybody(team.programs)].filter((w) => w.state === 'working');
