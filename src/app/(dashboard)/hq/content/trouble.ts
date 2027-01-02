import type { HarnessFootball, HarnessFootballTest } from '@/types';
import { asksForPerson, BEHIND, jobImpact, oldSources, plainTitle, SQUADS, type Job, type JobState } from './faults';
import { healSays } from './heal';
import { everybody, type Group, type Team, type Worker } from './agents-team';

// What is broken now and needs a hand, told apart from what a person has solved, what is switched off, and old sources
// that are known and that nobody can mend today. Today, the picture and the list of agents all count with `needHand`. Pure.

export { jobImpact, oldSources, type Job, type JobState };

/** The watchman's names for programs HQ has under another name: one job is one line. As in `units` of the makers on the data server. */
const WORKER: Readonly<Record<string, string>> = {
  'quizball-career-refresh': 'career-store',
  'world-refresh': 'world-careers',
  'kickoff-facts-nightly': 'kickoff-numbers',
  'quizball-career-legacy': 'old-careers',
  'quizball-global-leagues': 'world-leagues',
  'quizball-wiki-cycle': 'league-pages',
  'quizball-geo-teams': 'georgian-sheets',
  'quizball-regions': 'regional-archives',
  'quizball-german-goals': 'german-goals',
  'quizball-bulk-archives': 'match-archives',
  'quizball-answer-check': 'typed-answer-check',
  'quizball-synthetic-check': 'judge-test',
  'quizball-ttt-daily': 'ttt-morning',
  'quizball-ttt-daily-prod': 'ttt-morning-live',
  'quizball-ttt-ruled': 'ttt-refusals-staging',
  'quizball-ttt-ruled-prod': 'ttt-refusals',
  'quizball-ttt-sheets': 'ttt-pages-staging',
  'quizball-ttt-sheets-prod': 'ttt-pages',
  'content-watch': 'stock-alarm',
  'quizball-refused': 'refused-answers',
  'quizball-guard-gaps': 'facts-gaps',
  'quizball-guard-watch': 'facts-watch',
  'quizball-transfers': 'transfer-watcher',
  'quizball-football-copy': 'football-copy',
  'quizball-sky-shot-live': 'sky-shot-live',
  'quizball-shared-player-staging': 'shared-player-lists-staging',
  'quizball-shared-player-prod': 'shared-player-lists-prod',
  'quizball-squad-spin-lists-prod': 'squad-spin-lists-prod',
  'quizball-squad-spin-price-prod': 'squad-spin-price-prod',
  'quizball-pass-chain-prod': 'pass-chain-prod',
  'quizball-auction-keeper-prod': 'auction-keeper-prod',
  'quizball-darts-days': 'darts-days',
  'quizball-season-pages': 'season-pages',
};

/** Pure: each job the watchman looked at, and whether it still asks for a person. Until the server says it, his own words do. */
export function jobsOf(watch: readonly HarnessFootballTest[], team: Team): Job[] {
  const programs = new Map(everybody(team.programs).map((w) => [w.id, w]));
  return watch.map((t): Job => {
    const worker = [SQUADS.test(t.title) ? 'squad-reader' : WORKER[t.id], t.id].find((id) => id !== undefined && programs.has(id)) ?? null;
    const baseState: JobState = t.ok ? 'fine' : t.state
      ?? (worker && programs.get(worker)!.state === 'off' ? 'off'
        : /a person looked|new copy went in/i.test(t.detail) ? 'solved'
          : /^source-/.test(t.id) || /\brefuses\b/i.test(t.detail) ? 'known' : 'new');
    // A known failure that asks for a person (or fails in a new way) counts as broken work, never "nothing to do".
    const state: JobState = baseState === 'known' && asksForPerson(t) ? 'new' : baseState;
    return { ...t, title: plainTitle(t.title), state, worker };
  });
}

/** Pure: "6 of our 43 sources are out of date": too old, or nothing new comes from it. The one place that says it. */
export const sourcesBehind = (jobs: ReadonlyArray<Pick<Job, 'state'>>): string => { const v = jobs.filter((j) => j.state === 'known').length; return `${v} of our ${jobs.length} sources ${v === 1 ? 'is' : 'are'} out of date`; };
const FULL_MONTH: Readonly<Record<string, string>> = {
  Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June',
  Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December',
};
/** Pure: what is missing because of it, with the day when the source of the matches tells it. */
export function missingSince(jobs: ReadonlyArray<Pick<Job, 'state'> & Partial<Pick<Job, 'id' | 'detail'>>>): string {
  const m = jobs.find((j) => j.id === 'source-last_match' && j.state === 'known')?.detail?.match(/^Played on (\d{1,2}) ([A-Z][a-z]{2})\b/);
  return m ? `Line-ups and goals since ${m[1]} ${FULL_MONTH[m[2]!] ?? m[2]} are missing.` : 'Some new matches can be missing.';
}
/** What is late, for somebody who knows football and not our programs. Those that say nothing about a day are left out. */
const LATE: ReadonlyArray<readonly [(j: Pick<Job, 'id'>) => boolean, string, (day: string) => string]> = [
  [(j) => j.id === 'source-last_match', 'Line-ups and goals', (day) => `Missing since ${day}`],
  [(j) => j.id === 'source-match_records', 'Results', (day) => `Missing since ${day}`],
  [(j) => /^source-.*_seasons$/.test(j.id), 'Games and goals per season', (day) => `Missing since ${day}`],
];
/** Pure: what of the football is missing, and since when. Only includes `who` when a real worker is known for the job. */
export const lateFacts = (jobs: ReadonlyArray<Pick<Job, 'id' | 'state' | 'detail'> & Partial<Pick<Job, 'worker'>>>): Array<{ name: string; since: string; who?: string }> => LATE.flatMap(([is, name, says]) => {
  const job = jobs.find((j) => is(j) && j.state === 'known');
  const day = job?.detail.match(/\b(?:on|since) (\d{1,2} [A-Z][a-z]{2})\b/)?.[1];
  return day ? [{ name, since: says(day) }] : [];
});
/** What still comes in every day, by the job that brings it. */
const COMES_IN: ReadonlyArray<readonly [string, string]> = [['quizball-transfers', 'transfers'], ['world-refresh', 'careers']];
/** Pure: of these, what came in as it should, in words. */
export const stillIn = (jobs: ReadonlyArray<Pick<Job, 'state' | 'id'>>): string[] => COMES_IN.filter(([id]) => jobs.some((j) => j.id === id && j.state === 'fine')).map(([, what]) => what);
export { BEHIND };

/** What a few programs are called on these pages: by what they do, not by how they run. */
const NAMES: Readonly<Record<string, string>> = {
  'career-store': 'Football database builder', 'facts-fixer': 'Fills gaps in the football data', 'facts-gaps': 'Counts gaps in the football data', 'facts-gate': 'Safety check of the football data', 'facts-watch': 'Daily look at every program',
  'football-copy': 'Football numbers for HQ', 'squad-spin-lists-prod': 'Squad Spin answers', 'ttt-morning-live': 'Tic Tac Toe answers, every morning', 'ttt-refusals': 'Tic Tac Toe wrong answers, at once', 'ttt-pages': 'Career pages for Tic Tac Toe',
  'sky-shot-learner': 'Adds right answers to Sky Shot', 'sky-shot-live': 'Brings Sky Shot questions into the game', 'sky-shot-days': 'Keeps Sky Shot days ready', 'typed-answer-check': 'Daily check of typed answers (old)', 'stock-alarm': 'Alarm when a game runs low', draw: 'Makes the next days', share: 'Shares questions between games',
};

/** Pure: the name of a program on these pages. */
export const nameOf = (m: { id: string; name: string }): string => NAMES[m.id] ?? m.name.replace(/, live$/, '');

const change = (groups: readonly Group[], to: (w: Worker) => Worker): Group[] => groups.map((g) => ({ ...g, workers: g.workers.map(to) }));
const isNewer = (a: string | null | undefined, b: string): boolean => {
  if (!a) return false;
  const [ta, tb] = [Date.parse(a), Date.parse(b)];
  return Number.isFinite(ta) && Number.isFinite(tb) ? ta > tb : a > b;
};

/** Pure: the team with what the watchman knows. A fault a person has solved is none any more; a new one of a job HQ has no program for stands as one of its own. */
export function settled(team: Team, check: HarnessFootball['check'] | undefined): Team {
  const jobs = jobsOf(check?.watch ?? [], team);
  const of = new Map(jobs.flatMap((j) => (j.worker ? [[j.worker, j] as const] : [])));
  const programs = change(team.programs, (w) => {
    const named = { ...w, name: nameOf(w) };
    const job = of.get(w.id);
    if (!job || w.state === 'off' || w.state === 'working') return named;
    // Ignore watch results older than the program's latest completed run.
    if (isNewer(w.lastAt, check!.at)) return named;
    if (job.state === 'solved' && w.state === 'failed') return { ...named, state: 'waiting', failing: null, detail: 'The last run failed and a person solved it' };
    if (job.state === 'known') {
      const impact = jobImpact(job);
      if (impact.needsAction) return { ...named, state: 'failed', failing: job.detail, heals: healSays(job.detail), detail: job.detail };
      return { ...named, ...(w.state === 'failed' && { state: 'waiting' as const, failing: null }), detail: `${impact.forPlayers} ${impact.action}` };
    }
    return job.state === 'new' && w.state !== 'failed' ? { ...named, state: 'failed', failing: job.detail, heals: healSays(job.detail), detail: job.detail } : named;
  });
  const lost = jobs.filter((j) => j.state === 'new' && !j.worker).map((j): Worker => ({
    id: `job:${j.id}`, group: 'facts', name: j.title, does: 'A job that fills the football database.', steps: [], reads: '', checkedBy: '', ai: 'No AI, a program', brand: 'none', instead: null,
    state: 'failed', detail: j.detail, now: [], made: [], failed: 0, failing: j.detail, heals: healSays(j.detail), told: true, lastAt: check!.at, games: new Set(),
  }));
  if (lost.length === 0) return { ...team, programs };
  const facts = programs.find((g) => g.key === 'facts');
  return { ...team, programs: facts ? programs.map((g) => (g === facts ? { ...g, workers: [...lost, ...g.workers] } : g)) : [{ key: 'facts', title: 'Football database', note: '', workers: lost }, ...programs] };
}

/** An AI account at its limit comes back by itself. */
export const comesBack = (w: Pick<Worker, 'agent' | 'failing'>): boolean => Boolean(w.agent) && /\blimit\b/i.test(w.failing ?? '');
/** It ran well and something is left over: nothing new came in, or a person has to decide. Only the watchman's own two sentences say so: whatever else stands there is a failure. */
export const leftOver = (w: Pick<Worker, 'state' | 'failing'>): string | null => (w.state !== 'failed' || /\bfailed\b|\bcode \d/i.test(w.failing ?? '') ? null
  : /\bIt runs, but has brought nothing new\b/.test(w.failing ?? '') ? 'It runs, but brings nothing new'
    : /^Looked for every \w+, last on [^.]*\. \d+ pairs? needs? a person\b/.test(w.failing ?? '') ? 'It runs. A person has to decide' : null);
/** Pure: is somebody broken so that a person has to do something? The one place that decides what is red. */
export const isBroken = (w: Pick<Worker, 'state' | 'agent' | 'failing' | 'heals'>): boolean => w.state === 'failed' && !w.heals && !comesBack(w) && !leftOver(w);
/** Pure: of these, who needs a hand. */
export const needHand = (workers: readonly Worker[]): Worker[] => workers.filter(isBroken);
