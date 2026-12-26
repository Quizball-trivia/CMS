// The Goal maker in HQ: famous goals drawn from their clips for Guess the Goal.

export type GoalPoint = [number, number];
export interface GoalStepDef {
  kind: 'pass' | 'carry' | 'run' | 'shot';
  player: string;
  to: GoalPoint;
  via?: GoalPoint;
  loft?: number;
  withPrev?: boolean;
  duration: number;
}
/** The board at the pace of the game. `start` and `goal`: seconds of the clip. `pace`: how much slower than life it plays. */
export interface DrawnGoal {
  players: Array<{ id: string; team: 'attack' | 'defense' | 'keeper'; at: GoalPoint }>;
  steps: GoalStepDef[];
  start: number;
  goal: number;
  pace: number;
}
export type GoalState = 'draw' | 'check' | 'facts' | 'waiting' | 'live' | 'refused' | 'no_clip' | 'dropped' | 'undone';
export interface GoalCard {
  id: string;
  goalId: string;
  state: GoalState;
  busy: boolean;
  title: string;
  scorer: string;
  match: string;
  year: number;
  difficulty: string;
  clip: string;
  board: DrawnGoal | null;
  close: { drawn: number | null; checked: number | null };
  notes: string[];
  options: Array<{ text: string; right: boolean }>;
  funFact: string;
  bonus: string;
  leftOut: Array<{ about: string; why: string }>;
  sources: string[];
  rounds: number;
  reason: string;
  by: string;
  at: string;
}
export interface GoalBoards {
  cards: GoalCard[];
  /** `fromClips`: of those in the game, drawn from their clip. `next`: ready to be drawn. `notReady`: a language or a detail is missing. `noClip`: no clip, or one that does not show the goal. */
  stock: { live: number; fromClips: number; next: number; notReady: number; noClip: number };
}
/** `at`: that of the card the person looked at; the server refuses when the goal changed since. */
export interface GoalDecision { action: 'publish' | 'again' | 'refuse'; at: string; note?: string }
