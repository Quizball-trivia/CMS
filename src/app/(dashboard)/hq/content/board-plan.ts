import type { HarnessFlow, HarnessMade, HarnessMadeStepKey } from '@/types';
import { everybody, IDLE, type Team, type Worker } from './agents-team';

// The counting part of the board on HQ → Content → Now: who stands at which step, what is there, and whether the line
// between two steps moves. Pure; now-board.tsx draws it.

export type StageKey = 'write' | 'check' | 'translate' | 'again' | 'repair';
const STAGE_OF: Readonly<Record<string, StageKey>> = { plans: 'write', writes: 'write', others: 'write', checks: 'check', translates: 'translate', reads: 'again', repairs: 'repair' };
/** They check new Kick Off questions by day, and the whole question bank by night. */
const BLIND = /^answer-checker-/;

const RANK: Record<Worker['state'], number> = { working: 0, failed: 1, look: 2, waiting: 3, unknown: 4, hand: 5, off: 6 };
/** Pure: the agents at each step, the ones at work first, the ones switched off last. */
export function stagesOf(team: Team): Record<StageKey, Worker[]> {
  const out: Record<StageKey, Worker[]> = { write: [], check: [], translate: [], again: [], repair: [] };
  for (const g of team.agents) for (const w of g.workers) out[BLIND.test(w.id) ? 'again' : STAGE_OF[g.key] ?? 'write'].push(w);
  const size = (w: Worker) => w.made.reduce((t, m) => t + m.n, 0);
  for (const list of Object.values(out)) list.sort((a, b) => RANK[a.state] - RANK[b.state] || size(b) - size(a));
  return out;
}
/** Pure: the programs that fill the football database, the ones to look at first. */
export const factsOf = (team: Team): Worker[] => [...(team.programs.find((g) => g.key === 'facts')?.workers ?? [])].sort((a, b) => RANK[a.state] - RANK[b.state] || (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));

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
