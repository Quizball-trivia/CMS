import type { ContentDesk, HarnessFootball, HarnessGameLineDetail, HarnessGameLine, HarnessMade, HarnessRefusedDay, QuestionChecker } from '@/types';
import { everybody, type Team, type Worker } from './agents-team';
import { isWaiting } from './makers';
import { daysOf, daysSay, inGame, kickOffWaiting, n, newLately, newToday, shortDay, some, takenIn, writtenEarlier, writtenOf } from './numbers';
import { isShown, listed } from './play';
import { BEHIND, isBroken, jobsOf, sourcesBehind } from './trouble';

// The way of a question from its source to the player, in six steps. The same six stand on Today, on the page of every
// game and over the list of agents. Pure; way.tsx draws it.

export const WAY = [
  { key: 'source', title: '1. Football data', note: 'Programs save who played where, who won and who scored. Questions and answers are made from this.' },
  { key: 'make', title: '2. Writing', note: 'Agents and programs write new questions, puzzles and lists of right answers.' },
  { key: 'check', title: '3. Checked', note: 'Other agents check the facts and the quality of each question. Nothing new goes into a game before this.' },
  { key: 'translate', title: '4. Translated', note: 'Each question is written in English, then in 11 more languages, and every translation is read again.' },
  { key: 'game', title: '5. In the games', note: 'What players get now and on the next days.' },
  { key: 'again', title: '6. Checked again', note: 'Agents read again what players already get. A wrong question is removed, repaired and checked again. What they cannot repair comes to you.' },
] as const;
export type WayKey = (typeof WAY)[number]['key'];

/** The step of a program where its group does not say it. */
const STEP: Readonly<Record<string, WayKey>> = {
  'hand-translate': 'translate',
  'transfer-scout': 'source', 'transfer-watcher': 'source', 'quality-reader': 'again', 'day-judge': 'check', 'refusal-reader-claude': 'again', 'refusal-reader-codex': 'again', 'words-reader-claude': 'again', 'words-reader-codex': 'again', 'goal-reader': 'check', 'goal-looker': 'check',
  'ttt-difficulty': 'check', 'match-proof': 'check', 'footballer-matching': 'check', 'sky-shot-live': 'check', 'report-reader': 'again', 'ttt-labels': 'again', 'kickoff-labels': 'again', 'refused-answers': 'again',
  'typed-answer-check': 'again', 'judge-test': 'again', 'live-answer-check': 'again', 'sky-shot-learner': 'again', 'goal-video-check': 'again',
};
const OF_GROUP: Readonly<Record<string, WayKey>> = { plans: 'make', writes: 'make', checks: 'check', translates: 'translate', reads: 'again', repairs: 'again', others: 'make', facts: 'source', answers: 'make', days: 'make', sky: 'make', other: 'make', hand: 'make' };
export const stepOf = (w: Pick<Worker, 'id' | 'group'>): WayKey => STEP[w.id] ?? OF_GROUP[w.group] ?? 'make';

/** working: at this minute. fine: does its work. needs: a person has to look. off: switched off, or nothing here works by itself. */
export type Light = 'working' | 'fine' | 'needs' | 'off';
/** Pure: green runs, red needs a person, grey is off. A run that found nothing new is no fault. */
export function lightOf(w: Pick<Worker, 'state' | 'agent' | 'failing' | 'heals'>): Light {
  if (w.state === 'working') return 'working';
  if (isBroken(w)) return 'needs';
  return w.state === 'off' || w.state === 'hand' || w.state === 'unknown' ? 'off' : 'fine';
}
const RANK: Record<Light, number> = { needs: 0, working: 1, fine: 2, off: 3 };
const size = (w: Worker) => w.made.reduce((t, m) => t + m.n, 0);
/** Pure: who needs a person first, then who is at work; agents before programs, the busiest first. */
export const inOrder = (list: readonly Worker[]): Worker[] =>
  [...list].sort((a, b) => RANK[lightOf(a)] - RANK[lightOf(b)] || Number(Boolean(b.agent)) - Number(Boolean(a.agent)) || size(b) - size(a) || (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));

/** Pure: built, and does not start without a person's yes. */
export const waitsForYes = (w: Pick<Worker, 'program'>): boolean => Boolean(w.program && isWaiting(w.program));
/** self: runs by itself. yes: waits for a person's yes. off: switched off. hand: a person starts it. silent: it does not report to HQ. */
export type Place = 'self' | 'yes' | 'off' | 'hand' | 'silent';
/** Pure: everybody stands in exactly one place, so the places add up to all. */
export function placeOf(w: Pick<Worker, 'state' | 'program'>): Place {
  if (waitsForYes(w)) return 'yes';
  return w.state === 'off' ? 'off' : w.state === 'hand' ? 'hand' : w.state === 'unknown' ? 'silent' : 'self';
}
/** Pure: how many work in a step; the names come after a press. */
export function whoSay(workers: ReadonlyArray<Pick<Worker, 'agent'>>): string {
  const agents = workers.filter((w) => w.agent).length;
  return listed([agents > 0 && some(agents, 'agent'), workers.length > agents && some(workers.length - agents, 'program')].filter((x): x is string => Boolean(x)));
}
/** Pure: does it work for a game that players can open? One that names no game works for the whole. */
export const forPlayers = (w: Pick<Worker, 'games'>): boolean => w.games.size === 0 || [...w.games].some(isShown);

export interface WayStep {
  key: WayKey;
  title: string;
  light: Light;
  /** The one number of the step, and what it counts. Null: nothing to count, or not known. */
  number: string | null;
  words: string;
  /** The rest of the story, under the number: "44 thrown out, 92 on the way". */
  more?: string;
  /** The state in words: "2 at work now". */
  says: string;
  workers: Worker[];
  /** What a person should know before the list. */
  note?: string;
  /** Its sources are not all up to date; `note` says how many. */
  behind?: true;
  /** This game has no such step; `says` tells why. */
  skipped?: true;
}

export interface WayInput {
  team: Team;
  /** One game, or null for all of them. */
  game: (HarnessGameLine & { shelves?: HarnessGameLineDetail['shelves'] }) | null;
  desk?: Pick<ContentDesk, 'games'>;
  /** Every game players can open: with all games together, how many got something new. */
  lines?: ReadonlyArray<Pick<HarnessGameLine, 'made' | 'unit' | 'sameAs'>>;
  /** The day's questions, of the game when one is chosen. Null: not known now. */
  made: (Pick<HarnessMade, 'counts'> & Partial<Pick<HarnessMade, 'games'>>) | null;
  football: Pick<HarnessFootball, 'totals' | 'check'> | null;
  refused: readonly HarnessRefusedDay[] | null;
  checker: (Pick<QuestionChecker, 'on' | 'nights'> & Partial<Pick<QuestionChecker, 'state' | 'why'>>) | null;
  ago: (iso: string) => string;
}

/** Games whose content is names, numbers and pictures: nobody translates it day by day. */
const NO_WORDS: ReadonlySet<string> = new Set(['football-grid', 'grid-daily', 'darts501', 'auction', 'shared-player', 'name-chain', 'draft']);
/** The Question Checker reads the questions of these. */
const RECHECKED: ReadonlySet<string> = new Set(['zone-match', 'friendly', 'party-quiz', 'daily-challenges']);
/** HQ's names for a game in the list of refused answers. */
const REFUSED_AS: Readonly<Record<string, string>> = { 'football-grid': 'tic-tac-toe', 'grid-daily': 'daily-tic-tac-toe', darts501: 'darts', 'shared-player': 'played-for-both' };

/** Pure: what the last whole day of refused answers says about one game, or all. */
export function refusedLately(days: readonly HarnessRefusedDay[], game: string | null): { day: string; judged: number; right: number } | null {
  const mine = days.filter((d) => d.judged > 0 && (game === null || d.game === (REFUSED_AS[game] ?? game)));
  const last = mine.reduce((t, d) => (d.day > t ? d.day : t), '');
  const rows = mine.filter((d) => d.day === last);
  return rows.length ? rows.reduce((t, d) => ({ ...t, judged: t.judged + d.judged, right: t.right + d.right }), { day: last, judged: 0, right: 0 }) : null;
}

/** The questions of the bank come under the key of its old game and are written for Kick Off. */
const forThis = (job: Worker['now'][number], game: string): boolean => job.game === null || (job.game === 'ranked' ? 'zone-match' : job.game) === game;
/** Pure: how somebody does in one game. Who is at work on another game does not work on this one now. */
const lightIn = (w: Worker, game: string | null): Light => (game !== null && w.state === 'working' && w.now.length > 0 && !w.now.some((j) => forThis(j, game)) ? 'fine' : lightOf(w));

function state(workers: readonly Worker[], game: string | null, ago: WayInput['ago']): Pick<WayStep, 'light' | 'says'> {
  const by = (l: Light) => workers.filter((w) => lightIn(w, game) === l).length;
  if (by('needs')) return { light: 'needs', says: `${by('needs')} broken` };
  if (by('working')) return { light: 'working', says: `${by('working')} at work now` };
  const last = workers.reduce((t, w) => (w.lastAt && w.lastAt > t && lightIn(w, game) === 'fine' ? w.lastAt : t), '');
  if (by('fine')) return { light: 'fine', says: last ? `Worked ${ago(last)}` : 'Waits for something to do' };
  return { light: 'off', says: workers.some((w) => w.state === 'hand') && !workers.some((w) => w.state === 'off') ? 'A person starts it' : 'Switched off' };
}

/** Its builder writes, checks and translates by itself. */
const TRANSLATES_ITSELF: ReadonlySet<string> = new Set(['sky-shot']);
/** Pure: why "passed today" and "new in the game today" are two numbers. Kick Off keeps one number, and notes any passed questions still waiting. */
export function twoNumbers(game: HarnessGameLine, passed: number, taken: ReturnType<typeof takenIn>): string | undefined {
  const today = newToday(game);
  if (game.key === 'zone-match') {
    const { says } = kickOffWaiting(passed, taken);
    return says ? `${says}.` : undefined;
  }
  if (passed === 0 || (game.unit[0] === 'question' && today.n === passed)) return undefined;
  if (game.unit[0] === 'day') return `${some(passed, 'question')} passed today. One day of this game is made of many questions, so here HQ counts days: ${today.says} today.`;
  const earlier = writtenEarlier(today.n, taken);
  if (taken && earlier !== null) return `${some(passed, 'question')} passed today. ${n(taken.in)} of them came into the game today${taken.waits ? `, ${n(taken.waits)} wait until two AIs have answered them without seeing our answer` : ''}${taken.not ? `, and ${n(taken.not)} ${taken.not === 1 ? 'does' : 'do'} not go into this game` : ''}. ${n(today.n)} came in today: these ${n(taken.in)}, and ${n(earlier)} written on earlier days.`;
  return `${n(passed)} passed today, and ${today.says} came into the game.`;
}

/** Pure: the six steps of one game, or of all games together. They read as one story: written, checked, translated, in the game, read again. */
export function wayOf({ team, game, desk, lines, made, football, refused, checker, ago }: WayInput): WayStep[] {
  const all = [...everybody(team.agents), ...everybody(team.programs)].filter((w) => (game ? w.games.has(game.key) : forPlayers(w)));
  const reads = game ? [...new Set(game.makers.filter((m) => m.state !== 'off' && m.run !== 'person').flatMap((m) => m.reads))] : [];
  const fromFacts = !game || reads.some((r) => /football database|answer lists/i.test(r));
  const here = (key: WayKey) => inOrder(all.filter((w) => stepOf(w) === key && (key !== 'source' || fromFacts || w.group !== 'facts')));
  const day = made && made.counts.all > 0 ? writtenOf(made.counts) : null;
  const today = game && newToday(game);
  const night = checker?.nights[0];
  // Switched on is not enough: it can wait for an account or fail. An older server says only whether it is on.
  const runs = Boolean(checker?.on) && (checker?.state === undefined || checker.state === 'running');
  const stopped = checker?.on ? 'The night check does not run now' : 'The night check is switched off';
  const typed = refused && refusedLately(refused, game?.key ?? null);
  return WAY.map(({ key, title }): WayStep => {
    const workers = here(key);
    const base: WayStep = { key, title, number: null, words: '', workers, ...state(workers, game?.key ?? null, ago) };
    switch (key) {
      case 'source': {
        const people = football?.totals.people;
        const watched = jobsOf(football?.check?.watch ?? [], team);
        if (!game && watched.some((j) => j.state === 'known')) { base.note = `${sourcesBehind(watched)}. ${BEHIND}`; base.behind = true; }
        // A job of the football database that broke off stops no game: it plays on with the last good copy.
        if (game && base.light === 'needs') Object.assign(base, { light: 'fine', says: 'Uses the facts we saved before' });
        // On the page of one game every number is about that game.
        if (game && fromFacts) return { ...base, number: null, words: 'Our football database', more: reads.some((r) => /web pages/i.test(r)) ? 'And web pages, read while writing' : undefined };
        if (fromFacts && people) return { ...base, number: null, words: 'Our football database and web pages', more: base.behind ? sourcesBehind(watched) : `${some(people, 'footballer')}` };
        return { ...base, number: null, words: reads.join(', ') || 'Web pages', ...(workers.length === 0 && { light: 'fine' as const, says: 'Read while writing' }) };
      }
      case 'make': {
        if (day && !game) return { ...base, number: n(day.all), words: 'items begun today', more: day.moving + day.person > 0 ? `${n(day.checked)} checked, ${n(day.moving + day.person)} not finished yet` : 'Questions, footballers and goals, for all games' };
        const own = game?.makers.filter((m) => m.state !== 'off') ?? [];
        if (own.length > 0 && own.every((m) => m.onlyAnswers)) return { ...base, number: null, words: `No new ${game!.unit[1]}, only new right answers` };
        const lately = game && newLately(game);
        // One number for the day of a game: what came in. How many were started is said in the opened step, with the reason why the two differ.
        if (game && day && game.key === 'zone-match') return { ...base, number: n(day.all), words: `${day.all === 1 ? 'question' : 'questions'} written today` };
        if (game) return { ...base, number: n(today!.n), words: `new ${game.unit[today!.n === 1 ? 0 : 1]} today`, more: lately ? `${n(lately)} in the last 14 days` : undefined };
        return { ...base, number: made ? '0' : null, words: 'started today' };
      }
      case 'check': {
        const own = workers.length === 0 && { light: 'fine' as const, says: 'Runs with each new one' };
        const way = day && day.moving + day.person > 0 && `${n(day.moving + day.person)} not finished yet`;
        if (day && !game) return { ...base, number: n(day.checked), words: 'of them checked', more: `${n(day.passed)} passed, ${n(day.out)} removed`, ...own };
        if (day && game?.key === 'zone-match') return { ...base, number: n(day.passed), words: 'of them passed the first checks', more: [day.out > 0 && `${n(day.out)} removed`, way].filter(Boolean).join('. ') || undefined };
        const more = day ? [day.out > 0 && `${n(day.out)} removed today`, way].filter(Boolean).join('. ') || undefined : undefined;
        return { ...base, words: workers.some((w) => w.agent) ? 'Each one is read before players see it' : 'Programs check the rules, no agent reads each one', more, ...own };
      }
      case 'translate':
        if (game && NO_WORDS.has(game.key)) return { ...base, workers: [], number: null, words: 'Not needed', says: 'Only names and numbers', light: 'off', skipped: true };
        if (game && TRANSLATES_ITSELF.has(game.key)) return { ...base, workers: [], number: '12', words: 'languages', light: 'fine', says: 'Its own writer does it' };
        return { ...base, number: null, words: 'Into 12 languages', more: 'Written in English, then in 11 more', ...(workers.length === 0 && { light: 'fine' as const, says: 'By our program' }) };
      case 'game': {
        if (!game) {
          const own = lines?.filter((g) => !g.sameAs);
          const got = own?.filter((g) => newToday(g).n > 0).length ?? 0;
          return { ...base, workers: [], number: null, words: own ? `${n(got)} of our ${own.length} games got something new today` : 'What players get', light: 'fine', says: 'Open to players' };
        }
        const days = daysOf(game, desk);
        const taken = takenIn(made?.games?.find((x) => x.key === game.key));
        const note = day ? twoNumbers(game, day.passed, taken) : undefined;
        if (days) return { ...base, workers: [], number: n(days.left), words: `${days.left === 1 ? 'day' : 'days'} ready${days.to ? `, to ${days.to}` : ''}`, light: days.urgent ? 'needs' : 'fine', says: daysSay(days), note };
        const { live, unused } = inGame(game);
        return { ...base, workers: [], number: live === null ? null : n(live), words: live === null ? `${game.unit[1].replace(/^./, (c) => c.toUpperCase())} are ready` : `${game.unit[live === 1 ? 0 : 1]} players can get`, light: 'fine', says: 'Does not run out', note: note ?? (unused ? `${n(unused)} more are stored. Players do not get them.` : undefined) };
      }
      case 'again': {
        const after = 'Wrong ones are fixed or sent to you.';
        if (night && !game) return { ...base, number: null, words: runs ? 'Older questions are checked at night' : stopped, more: `${n(night.asked)} on ${shortDay(night.day)}. ${after}` };
        if (night && RECHECKED.has(game!.key)) return { ...base, number: null, words: runs ? 'Checked at night, a few each time' : stopped, more: runs ? after : undefined };
        if (typed) return { ...base, number: n(typed.judged), words: `refused answers checked on ${shortDay(typed.day)}`, more: `${n(typed.right)} ${typed.right === 1 ? 'was' : 'were'} right after all` };
        return { ...base, number: null, words: workers.length ? 'Checks what players get' : 'Nobody rechecks this game yet', more: workers.length ? after : undefined };
      }
    }
  });
}

/** Pure: the step that opens by itself: only one that needs a person, so a quiet game shows its questions at once. */
export const firstStep = (steps: readonly WayStep[]): WayKey | null => steps.find((s) => s.light === 'needs')?.key ?? null;
