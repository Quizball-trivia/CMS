import type { GoalCard } from './goal-boards';
import type { HarnessDoubtRow, HarnessRefusedAnswer } from './harness';

// The two pages an editor who is no admin can have besides local questions (GET /admin/harness/local-desk/goals and /answers).

export type EditorGoalWord = 'yes' | 'no' | 'again';
export type EditorAnswerWord = 'yes' | 'no' | 'unsure';
/** Their own last decision on this page; null when there is none, or it was undone. */
export interface EditorLast { id: string; title: string; word: EditorGoalWord | EditorAnswerWord; at: string; /** Somebody worked on it since: it cannot be undone here. */ changed: boolean }
export interface EditorGoals { goals: Array<Omit<GoalCard, 'by'>>; last: EditorLast | null }
export type EditorRefused = Pick<HarnessRefusedAnswer, 'id' | 'game' | 'question' | 'answer' | 'verdict' | 'reason' | 'action' | 'state'>;
/** `total`: of both lists, which hold the first hundred each. */
export interface EditorAnswers { doubts: HarnessDoubtRow[]; refused: EditorRefused[]; total: number; last: EditorLast | null }
