import type { HarnessGameLine } from '@/types';
import { AI_NAME, type LimitSays } from './limit';
import { inGame, some } from './numbers';
import type { PageKey } from './pages';
import { listed, ownGames, shownGames } from './play';
import type { Tone, TitlePart } from './top';
import { BEHIND, missingSince, sourcesBehind, type Job } from './trouble';

// Is everything all right? The answer of Today: one title, and under it a line for each thing that can go wrong, good or
// bad, each with the number it rests on. Pure.

export interface StandInput {
  lines: readonly HarnessGameLine[] | null;
  broken: number;
  /** Their names, for one line. */
  brokenNames?: readonly string[];
  decide: number;
  /** False: something this is told from could not be loaded. */
  known: boolean;
  paused: boolean;
  /** Set when the agents did not answer: since when. */
  silent: string | null;
  jobs: ReadonlyArray<Pick<Job, 'state'> & Partial<Pick<Job, 'id' | 'detail'>>>;
  /** Tasks of agents that failed in 24 hours, and whose they were. */
  failed: number;
  failedNames?: readonly string[];
  /** Agents whose AI account is used up for now. */
  limited: number;
  /** How many agents and programs there are. */
  staff?: number;
  /** This week of each AI that tells how much of it is used. */
  limits?: readonly LimitSays[];
}
export interface StandRow { key: string; tone: Tone; name: string; text: string; /** Said after it, quieter: what happens then, or that nothing has to be done. */ then?: string; to?: PageKey; more?: Record<string, string>; act?: string; /** For the lines over all rows, when it is not good, and what is said after it there. */ head?: string; line?: string }
export interface Stand { tone: Tone; title: TitlePart[]; rows: StandRow[] }

/** Pure: the games a player finds empty today. */
export const emptyGames = (lines: readonly HarnessGameLine[]): string[] => shownGames(lines).filter((g) => (g.daysLeft !== null && g.daysLeft < 0) || inGame(g).live === 0).map((g) => g.name);
/** Pure: the games whose playable stock is not known today. */
export const unknownGames = (lines: readonly HarnessGameLine[]): string[] => ownGames(shownGames(lines)).filter(({ game: g }) => g.daysLeft === null && inGame(g).live == null).map(({ game: g }) => g.name);

export function standOf({ lines, broken, brokenNames = [], decide, known, paused, silent, jobs, failed, failedNames = [], limited, staff, limits = [] }: StandInput): Stand {
  const empty = lines ? emptyGames(lines) : [];
  const unknown = lines ? unknownGames(lines) : [];
  const all = lines ? ownGames(shownGames(lines)).length : 0;
  const knownCount = all - unknown.length;
  const old = jobs.filter((j) => j.state === 'known').length;
  const hollow = `${listed(empty)} ${empty.length === 1 ? 'has' : 'have'} nothing for players today.`;
  const unknownText = `We do not know about ${listed(unknown)}.`;
  const runLine = all === 0
    ? null
    : unknown.length > 0
      ? `${knownCount} of ${all} games run. ${unknownText}`
      : all === 1 ? 'The game runs.' : `All ${all} games run.`;
  const playersRow: StandRow = lines === null
    ? { key: 'players', tone: 'off', name: 'Players', text: 'The games could not be loaded.', to: 'games', act: 'See the games' }
    : all === 0
      ? { key: 'players', tone: 'off', name: 'Players', text: 'No games were returned.', to: 'games', act: 'See the games' }
      : empty.length > 0
        ? { key: 'players', tone: 'bad', name: 'Players', text: hollow, to: 'games', act: 'See the games' }
        : unknown.length > 0
          ? { key: 'players', tone: 'soon', name: 'Players', head: `We do not know how much is left in ${listed(unknown)}.`, line: `${knownCount} of ${all} games have questions for today.`, text: `${knownCount} of ${all} games have questions for today. ${unknownText}`, to: 'games', act: 'See the games' }
          : { key: 'players', tone: 'good', name: 'Players', text: `All ${all} games have questions for today.`, to: 'games', act: 'See the games' };
  const title: TitlePart[] = [
    ...(empty.length > 0 ? [{ text: hollow, bad: true }] : []),
    ...(silent !== null ? [{ text: `${silent}.`, bad: true }] : []),
    ...(broken > 0 ? [{ text: `${some(broken, 'thing is', 'things are')} broken.`, bad: true }] : paused ? [{ text: 'All agents are paused.' }] : lines && empty.length === 0 && silent === null && known && runLine ? [{ text: runLine }] : []),
    ...(decide === 0 && known && silent === null && unknown.length === 0 && (lines === null || all > 0) ? [{ text: 'Nothing waits for you.' }] : []),
  ];
  // What waits is counted in the card below, never beside a green tick. Alone it is better than no title.
  if (title.length === 0 && decide > 0) title.push({ text: `${some(decide, 'thing waits', 'things wait')} for you.` });
  const rows: StandRow[] = [
    playersRow,
    silent !== null ? { key: 'work', tone: 'bad', name: 'Agents', text: `${silent}. The games go on with what is in them.` }
      : { key: 'work', tone: broken > 0 ? 'bad' : paused || !known ? 'off' : 'good', name: 'Broken now', to: 'agents', act: 'See the agents', ...(broken > 0 && { more: { state: 'needs' } }),
          text: broken > 0 ? `${brokenNames.length > 0 ? listed(brokenNames) : some(broken, 'thing')}.` : paused ? 'Nothing. All agents are paused and start nothing new.' : !known ? 'Nothing that we know of: not everything could be loaded.' : staff ? `None of our ${staff} agents and programs.` : 'Nothing.' },
    ...limits.map((l): StandRow => ({ key: l.ai, tone: l.tone, name: `${AI_NAME[l.ai]}, one of our two AIs`, head: l.title.replace(/^(GPT|Claude) /, '$1, one of our two AIs, '), text: l.brief, then: l.after, to: 'engine', act: 'See the limits' })),
    ...(limited > 0 ? [{ key: 'limited', tone: 'soon' as const, name: 'AI accounts', head: `${some(limited, 'agent waits', 'agents wait')} for an AI account.`, text: `${some(limited, 'agent waits', 'agents wait')} because an AI account is used up. They go on by themselves when it has room again.`, to: 'engine' as const, act: 'See the limits' }] : []),
    ...(old > 0 ? [{ key: 'old', tone: 'soon' as const, name: 'Football facts', head: missingSince(jobs), line: BEHIND, text: `${sourcesBehind(jobs)}. ${BEHIND}`, to: 'football' as const, more: { view: 'programs' }, act: 'See which' }] : []),
    ...(failed > 0 ? [{ key: 'failed', tone: 'good' as const, name: 'Tried again', text: `${some(failed, 'time', 'times')} in the last 24 hours the work${failedNames.length > 0 ? ` of ${listed(failedNames)}` : ' of an agent'} failed. It is tried again by itself.` }] : []),
  ];
  return { tone: silent !== null || empty.length > 0 || (broken > 0 && !paused) ? 'bad' : paused || !known || (lines !== null && all === 0) ? 'off' : unknown.length > 0 ? 'soon' : 'good', title, rows };
}

/** Pure: all rows in one line, or a line for each one that is not good. What the title says already is not said again. */
export function standLine(rows: readonly StandRow[]): { tone: Tone; lines: Array<{ head: string; text: string }> } {
  const heads = rows.filter((r) => (r.tone === 'bad' || r.tone === 'soon') && r.head);
  const bad = rows.some((r) => r.tone === 'bad');
  // What is broken stands in the card above, so it does not make these red.
  if (heads.length > 0) return { tone: heads.some((r) => r.tone === 'bad') ? 'bad' : 'soon', lines: heads.map((r) => ({ head: r.head!, text: r.line ?? r.then ?? 'The games go on.' })) };
  return { tone: bad ? 'bad' : rows.length > 0 && rows.every((r) => r.tone === 'off') ? 'off' : 'good', lines: [{ head: '', text: bad ? 'The rest is all right.' : 'All the rest is all right.' }] };
}
