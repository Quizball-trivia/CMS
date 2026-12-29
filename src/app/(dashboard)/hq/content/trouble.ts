import type { HarnessFootball, HarnessFootballTest } from '@/types';
import { BEHIND } from './faults';
import { everybody, type Group, type Team, type Worker } from './agents-team';

// What is broken now and needs a hand, told apart from what a person has solved, what is switched off, and old sources
// that are known and that nobody can mend today. Today, the picture and the list of agents all count with `needHand`. Pure.

/** new: somebody has to look. solved: a person did. known: an old source, or one that brings nothing new. off: switched off. */
export type JobState = 'fine' | 'new' | 'solved' | 'known' | 'off';
export interface Job extends Omit<HarnessFootballTest, 'state'> { state: JobState; /** The program that does it, when HQ knows it. */ worker: string | null }

/** The watchman's names for programs HQ has under another name. */
const WORKER: Readonly<Record<string, string>> = {
  'quizball-career-refresh': 'career-store', 'quizball-squad-spin-lists-prod': 'squad-spin-lists-prod', 'quizball-squad-spin-price-prod': 'squad-spin-price-prod', 'world-refresh': 'world-careers', 'kickoff-facts-nightly': 'kickoff-numbers',
};
/** The job that reads squad lists, by its title. */
const SQUADS = /squad list/i;
const plainTitle = (title: string): string => title.replace(/ \((production|prod|live)\)$/, '').replace(/^The (.)/, (_, c: string) => c.toUpperCase());

/** Pure: each job the watchman looked at, and whether it still asks for a person. Until the server says it, his own words do. */
export function jobsOf(watch: readonly HarnessFootballTest[], team: Team): Job[] {
  const programs = new Map(everybody(team.programs).map((w) => [w.id, w]));
  return watch.map((t): Job => {
    const worker = [SQUADS.test(t.title) ? 'squad-reader' : WORKER[t.id], t.id].find((id) => id !== undefined && programs.has(id)) ?? null;
    const state: JobState = t.ok ? 'fine' : t.state
      ?? (worker && programs.get(worker)!.state === 'off' ? 'off'
        : /a person looked|new copy went in/i.test(t.detail) ? 'solved'
          : /^source-/.test(t.id) || /\brefuses\b/i.test(t.detail) ? 'known' : 'new');
    return { ...t, title: plainTitle(t.title), state, worker };
  });
}

/** The old sources in plain words: what each one is, what it means for players, and whether somebody has to do something. `log`: what the program wrote helps only a programmer. */
const SOURCES: Readonly<Record<string, { name: string; means: string; action: string; log?: true }>> = {
  'source-word_list': { name: 'The list for games where players type a name', means: 'Some footballers are not in it yet, so a game can refuse a right answer.', action: 'A programmer needs to rebuild the list.', log: true },
  'source-last_match': { name: 'The newest matches', means: 'Who played and who scored since then is missing.', action: 'Nothing you can fix today. Needs a fresh import.' },
  'source-match_records': { name: 'Match records', means: 'The newest results can be missing.', action: 'Nothing you can fix today. Needs a fresh import.' },
  seasons: { name: 'Games and goals per season', means: 'The numbers of this season can be too low.', action: 'Nothing you can fix today. Needs a fresh import.' },
  squads: { name: 'Squad lists', means: 'Nothing new comes in now. We go on with the lists we have.', action: 'Nothing to do now. It tries again later.', log: true },
  wikidata: { name: 'Careers from a public fact list', means: 'Nothing new comes in now. We go on with the careers we have.', action: 'Nothing to do now. The site blocks our reader.', log: true },
  'quizball-career-refresh': { name: 'Rebuild of the football database', means: 'The games keep the last saved copy until a new build passes.', action: 'Somebody needs to check why the rebuild stopped.' },
  'quizball-squad-spin-lists-prod': { name: 'Squad Spin answers', means: 'Squad Spin keeps its last saved answers, so new signings are not added yet.', action: 'Somebody needs to check why it failed.' },
};
const sourceKey = (j: Pick<Job, 'id' | 'title'>): string => (SQUADS.test(j.title) ? 'squads' : /^source-.*_seasons$/.test(j.id) ? 'seasons' : j.id);
/** Pure: an old source as a person reads it. Those that can refuse a right answer first. */
export function oldSources(jobs: readonly Job[]): Array<{ id: string; name: string; means: string; action: string; detail: string; log: boolean }> {
  const at = Object.keys(SOURCES);
  const place = (j: Job) => (at.includes(sourceKey(j)) ? at.indexOf(sourceKey(j)) : at.length);
  return jobs.filter((j) => j.state === 'known').sort((a, b) => place(a) - place(b)).map((j) => {
    const s = SOURCES[sourceKey(j)];
    return { id: j.id, name: s?.name ?? j.title, means: s?.means ?? '', action: s?.action ?? 'Nothing to do today.', detail: j.detail.replace(/,? and no game can accept them/i, ''), log: s?.log ?? false };
  });
}

/** Pure: per job, what it means for players and whether somebody has to do something. */
export function jobImpact(j: Pick<Job, 'id' | 'title' | 'state' | 'detail'>): { name: string; forPlayers: string; action: string; needsAction: boolean } {
  const s = SOURCES[sourceKey(j)];
  const name = s?.name ?? plainTitle(j.title);
  if (j.state === 'fine') return { name, forPlayers: 'Up to date for players.', action: 'Nothing to do.', needsAction: false };
  if (j.state === 'solved') return { name, forPlayers: 'Players have the working copy.', action: 'Nothing to do. Already solved.', needsAction: false };
  if (j.state === 'off') return { name, forPlayers: s?.means ?? 'Games keep what they already have.', action: 'Nothing to do while it is switched off.', needsAction: false };
  if (j.state === 'known') return { name, forPlayers: s?.means ?? 'Games keep using the last saved copy.', action: s?.action ?? 'Nothing to do today.', needsAction: j.id === 'source-word_list' };
  return { name, forPlayers: s?.means ?? 'Games keep using the last saved copy, so new updates wait.', action: s?.action ?? 'Somebody needs to check why it stopped.', needsAction: true };
}

/** Pure: "6 of our 43 sources are out of date": too old, or nothing new comes from it. The one place that says it. */
export const sourcesBehind = (jobs: ReadonlyArray<Pick<Job, 'state'>>): string => { const v = jobs.filter((j) => j.state === 'known').length; return `${v} of our ${jobs.length} sources ${v === 1 ? 'is' : 'are'} out of date`; };
/** Pure: what is missing because of it, with the day when the source of the matches tells it. */
export function missingSince(jobs: ReadonlyArray<Pick<Job, 'state'> & Partial<Pick<Job, 'id' | 'detail'>>>): string {
  const day = jobs.find((j) => j.id === 'source-last_match' && j.state === 'known')?.detail?.match(/^Played on (\d{1,2} [A-Z][a-z]{2})\b/)?.[1];
  return day ? `Most line-ups and goals since ${day} are missing.` : 'Some new matches can be missing.';
}
/** What is late, for somebody who knows football and not our programs. Those that say nothing about a day are left out. */
const LATE: ReadonlyArray<readonly [(j: Pick<Job, 'id'>) => boolean, string, (day: string) => string]> = [
  [(j) => j.id === 'source-last_match', 'Line-ups and goals', (day) => `Most since ${day}`],
  [(j) => j.id === 'source-match_records', 'Results', (day) => `Last read ${day}`],
  [(j) => /^source-.*_seasons$/.test(j.id), 'Games and goals per season', (day) => `Last read ${day}`],
];
/** Pure: what of the football is missing, and since when. */
export const lateFacts = (jobs: ReadonlyArray<Pick<Job, 'id' | 'state' | 'detail'>>): Array<{ name: string; since: string }> => LATE.flatMap(([is, name, says]) => {
  const day = jobs.find((j) => is(j) && j.state === 'known')?.detail.match(/\b(?:on|since) (\d{1,2} [A-Z][a-z]{2})\b/)?.[1];
  return day ? [{ name, since: says(day) }] : [];
});
/** What still comes in every day, by the job that brings it. */
const COMES_IN: ReadonlyArray<readonly [string, string]> = [['quizball-transfers', 'transfers'], ['world-refresh', 'careers']];
/** Pure: of these, what came in as it should, in words. */
export const stillIn = (jobs: ReadonlyArray<Pick<Job, 'state' | 'id'>>): string[] => COMES_IN.filter(([id]) => jobs.some((j) => j.id === id && j.state === 'fine')).map(([, what]) => what);
export { BEHIND };

/** What a few programs are called on these pages: by what they do, not by how they run. */
const NAMES: Readonly<Record<string, string>> = {
  'career-store': 'Football database builder', 'facts-fixer': 'Fills gaps in the football database', 'facts-gaps': 'Counts gaps in the football database', 'facts-gate': 'Safety check of the football database', 'facts-watch': 'Daily look at every program',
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
    if ((job.state === 'solved' || job.state === 'known') && w.state === 'failed') return { ...named, state: 'waiting', failing: null, detail: job.state === 'solved' ? 'The last run failed and a person solved it' : 'Nothing new comes in now. The saved copy is used, nothing to do now' };
    if (job.state === 'known') return { ...named, detail: 'Nothing new comes in now. The saved copy is used, nothing to do now' };
    return job.state === 'new' && w.state !== 'failed' ? { ...named, state: 'failed', failing: job.detail, detail: job.detail } : named;
  });
  const lost = jobs.filter((j) => j.state === 'new' && !j.worker).map((j): Worker => ({
    id: `job:${j.id}`, group: 'facts', name: j.title, does: 'A job that fills the football database.', steps: [], reads: '', checkedBy: '', ai: 'No AI, a program', brand: 'none', instead: null,
    state: 'failed', detail: j.detail, now: [], made: [], failed: 0, failing: j.detail, told: true, lastAt: check!.at, games: new Set(),
  }));
  if (lost.length === 0) return { ...team, programs };
  const facts = programs.find((g) => g.key === 'facts');
  return { ...team, programs: facts ? programs.map((g) => (g === facts ? { ...g, workers: [...lost, ...g.workers] } : g)) : [{ key: 'facts', title: 'Football database', note: '', workers: lost }, ...programs] };
}

/** An AI account at its limit comes back by itself. */
export const comesBack = (w: Pick<Worker, 'agent' | 'failing'>): boolean => Boolean(w.agent) && /\blimit\b/i.test(w.failing ?? '');
/** Pure: is somebody broken so that a person has to do something? The one place that decides what is red. */
export const isBroken = (w: Pick<Worker, 'state' | 'agent' | 'failing'>): boolean => w.state === 'failed' && !comesBack(w);
/** Pure: of these, who needs a hand. */
export const needHand = (workers: readonly Worker[]): Worker[] => workers.filter(isBroken);
