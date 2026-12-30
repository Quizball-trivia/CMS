import type { HarnessMadeItem } from '@/types';
import { agentName } from './each-game';

// What Good and Bad do to one thing in a game, as the server does it (backend, src/modules/harness: harness.goal-boards.ts,
// harness.daily-types.ts, harness.past-days.ts, harness.closest-wins.ts, harness.days.judge.ts, harness.days.top10.ts). Most
// of the time a mark is only a word to learn from; in a few games Bad also takes the thing out. Pure.

/** Its next days are made by a program that leaves out what was called bad. */
const NOT_AGAIN: ReadonlySet<string> = new Set(['shared-player', 'dato-falso', 'conexiones', 'buscaminas', 'tenable']);
export const BY_PROGRAM = /^code\b|\bscripts?\b|\bprogram\b/i;

export interface Marked { game: string; shelf: string; /** "question", "board" */ word: string; madeBy: string; /** A number is the answer, and no option is wrong. */ number?: boolean; /** It has passed and is not in the game yet. */ waits?: boolean }
/** Pure: what a Bad mark does to it. */
export function badDoes({ game, shelf, word, number }: Marked): string {
  if (game === 'guess-the-goal') return 'Bad takes a goal out of the game by itself when an agent drew it from its clip. An older goal stays in.';
  if ((game === 'daily-challenges' || game === 'partner-games') && ['types', 'partner', 'stopped'].includes(shelf)) return 'Bad takes a question out of the game by itself when our agents put it in. An older question stays in.';
  if (shelf === 'duel' || (game === 'darts501' && shelf === 'room')) return `Bad takes a ${word} out of the game by itself when it came from a past day. One that a person loaded stays in.`;
  if (game === 'aproximado') return 'Bad takes a question out of Closest Wins by itself when it came from Kick Off. Any other stays in.';
  if (game === 'tenable' && shelf === 'waiting') return 'Bad keeps this list out of every coming day.';
  if (game === 'zone-match' && number) return 'Bad does not take it out of Kick Off, only out of Closest Wins if it is there too.';
  if (shelf === 'days' && NOT_AGAIN.has(game)) return `Bad does not take this ${word} out of its day. The program does not use it again in a new day.`;
  return `Bad does not take this ${word} out of the game.`;
}
/** Pure: a mark changes nothing in the game: it is a note for the agents. */
export const onlyNote = (m: Marked): boolean => !BY_PROGRAM.test(m.madeBy) && /^Bad does not take this .* out of the game\.$/.test(badDoes(m));
/** Pure: who learns from the mark. */
export const markTeaches = ({ word, madeBy }: Pick<Marked, 'word' | 'madeBy'>): string =>
  (BY_PROGRAM.test(madeBy) ? `A program made this ${word}: your reasons tell the team which rule to change.` : 'The agents learn from it.');

/** Pure: what each of the two buttons does, one line each. */
export function marksDo(m: Marked): { good: string; bad: string } {
  const learns = !BY_PROGRAM.test(m.madeBy);
  const does = badDoes(m);
  const stays = does.startsWith('Bad does not take this') && does.endsWith('out of the game.');
  return {
    good: `${learns ? 'A note to the team and the agents: more like this.' : 'The team sees that you like it.'}`,
    bad: stays && learns ? (m.waits ? `A note to the team and the agents. It does not stop this ${m.word}: it can still go into the game.` : `A note to the team and the agents. It does not stop this ${m.word}: it stays in the game.`) : `${stays ? `This ${m.word} stays in the game.` : does.replace(/^Bad (.)/, (_, c: string) => `It ${c}`)} ${markTeaches(m)}`,
  };
}
/** Pure: who wrote it and who checked it, in words; also when HQ does not know. */
export function whoMade({ writer, checkers, madeBy }: { writer?: string; checkers?: readonly string[]; madeBy: string }): { wrote: string; checked: string } {
  return {
    wrote: writer ? `${writer}, an AI agent` : madeBy === 'Question bank' ? 'HQ does not know. It came from our own stock of questions.' : BY_PROGRAM.test(madeBy) || madeBy === 'Code, from our records' ? 'A program, from our football records' : madeBy || 'HQ does not know.',
    checked: checkers?.length ? checkers.join(', ') : 'Not written down',
  };
}
/** Pure: the same, out of the steps a question went through. */
export function whoOf(steps: HarnessMadeItem['steps']): { writer?: string; checkers: string[] } {
  const who = (keys: readonly string[]) => [...new Set(steps.filter((s) => keys.includes(s.key) && s.who).map((s) => agentName(s.who!)))];
  return { writer: who(['write'])[0], checkers: who(['quality', 'facts', 'languages']).filter((x) => x !== 'Translator') };
}
/** Pure: the server's short words, said whole. */
export const verdictWord = (verdict: string): string => (({ 'One site so far': 'Waits for a second site', Drawn: 'Goal picture made' } as Record<string, string>)[verdict] ?? verdict);
