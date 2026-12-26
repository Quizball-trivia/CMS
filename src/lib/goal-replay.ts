import type { DrawnGoal, GoalPoint, GoalStepDef } from '@/types';

// What Guess the Goal shows at a given second: the same arithmetic as the game's own player (web,
// src/features/mini-games/lib/tacticsEngine.ts), so a person in HQ judges what players will see.

interface Played extends GoalStepDef { from: GoalPoint; start: number; end: number }
export interface Replay { steps: Played[]; duration: number }
export interface GoalScene { players: Record<string, GoalPoint>; ball: GoalPoint; height: number; trails: Array<{ kind: GoalStepDef['kind']; points: GoalPoint[] }> }

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
function along(from: GoalPoint, to: GoalPoint, via: GoalPoint | undefined, p: number): GoalPoint {
  if (!via) return [lerp(from[0], to[0], p), lerp(from[1], to[1], p)];
  const q = 1 - p;
  return [q * q * from[0] + 2 * q * p * via[0] + p * p * to[0], q * q * from[1] + 2 * q * p * via[1] + p * p * to[1]];
}

/** Pure: when each step starts and ends, in seconds of the board. */
export function replayOf(board: Pick<DrawnGoal, 'players' | 'steps'>): Replay {
  const at = new Map(board.players.map((p) => [p.id, p.at]));
  const first = board.steps.find((s) => s.kind !== 'run');
  let ball: GoalPoint = (first && at.get(first.player)) ?? [34, 50];
  let [cursor, lastMain] = [0, 0];
  const steps = board.steps.map((s): Played => {
    const from = s.kind === 'run' ? at.get(s.player) ?? s.to : ball;
    const start = s.withPrev ? lastMain : cursor;
    const end = start + s.duration;
    if (!s.withPrev) lastMain = start;
    cursor = Math.max(cursor, end);
    if (s.kind === 'run' || s.kind === 'carry') at.set(s.player, s.to);
    if (s.kind !== 'run') ball = s.to;
    return { ...s, from, start, end };
  });
  return { steps, duration: cursor };
}

/** Pure: where everybody and the ball are at second `t` of the board. */
export function sceneAt(board: Pick<DrawnGoal, 'players'>, replay: Replay, t: number): GoalScene {
  const players: Record<string, GoalPoint> = Object.fromEntries(board.players.map((p) => [p.id, p.at]));
  let ball: GoalPoint | null = null;
  let height = 0;
  const trails: GoalScene['trails'] = [];
  for (const s of replay.steps) {
    if (t < s.start) continue;
    const p = ease(Math.min(1, (t - s.start) / (s.end - s.start)));
    const spot = along(s.from, s.to, s.via, p);
    if (s.kind === 'run' || s.kind === 'carry') players[s.player] = spot;
    if (s.kind !== 'run') { ball = spot; height = s.loft ? s.loft * 4 * p * (1 - p) : 0; }
    trails.push({ kind: s.kind, points: Array.from({ length: 17 }, (_, i) => along(s.from, s.to, s.via, (p * i) / 16)) });
  }
  return { players, ball: ball ?? replay.steps.find((s) => s.kind !== 'run')?.from ?? [34, 50], height, trails };
}

/** Pure: the second of the clip that belongs to second `t` of the board, and back. */
export const clipSecond = (board: Pick<DrawnGoal, 'start' | 'pace'>, t: number) => board.start + t / board.pace;
export const boardSecond = (board: Pick<DrawnGoal, 'start' | 'pace'>, clip: number) => Math.max(0, (clip - board.start) * board.pace);
