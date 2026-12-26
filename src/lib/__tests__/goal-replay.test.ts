import { describe, expect, it } from 'vitest';
import type { DrawnGoal } from '@/types';
import { boardSecond, clipSecond, replayOf, sceneAt } from '../goal-replay';

// Invented football only.
const board: DrawnGoal = {
  start: 10, goal: 13, pace: 2,
  players: [{ id: 'morn', team: 'attack', at: [20, 60] }, { id: 'quill', team: 'attack', at: [30, 78] }, { id: 'gk', team: 'keeper', at: [34, 103] }],
  steps: [
    { kind: 'pass', player: 'morn', to: [30, 80], loft: 0.5, duration: 2 }, { kind: 'run', player: 'quill', to: [30, 80], withPrev: true, duration: 2 },
    { kind: 'carry', player: 'quill', to: [32, 92], duration: 3 },
    { kind: 'shot', player: 'quill', to: [36, 105], duration: 1 }, { kind: 'run', player: 'gk', to: [37, 104], withPrev: true, duration: 0.8 },
  ],
};

describe('a goal as the game plays it', () => {
  const replay = replayOf(board);
  it('runs go with the ball step they stand after, also the keeper’s with the shot', () => {
    expect(replay.steps.map((s) => [s.start, s.end])).toEqual([[0, 2], [0, 2], [2, 5], [5, 6], [5, 5.8]]);
    expect(replay.duration).toBe(6);
  });
  it('shows everybody at any second', () => {
    expect(sceneAt(board, replay, 0)).toMatchObject({ players: { morn: [20, 60], quill: [30, 78] }, ball: [20, 60] });
    const half = sceneAt(board, replay, 1);
    expect(half).toMatchObject({ players: { quill: [30, 79] }, ball: [25, 70] });
    expect(half.height).toBeCloseTo(0.5);
    expect(sceneAt(board, replay, 6)).toMatchObject({ players: { quill: [32, 92], gk: [37, 104] }, ball: [36, 105] });
  });
  it('the clip and the board share one clock', () => {
    expect(clipSecond(board, 6)).toBe(13);
    expect(boardSecond(board, 13)).toBe(6);
    expect(boardSecond(board, 9)).toBe(0);
  });
});
