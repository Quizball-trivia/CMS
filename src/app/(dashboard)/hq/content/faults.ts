import type { HarnessFootball, HarnessFootballFault, HarnessFootballTest } from '@/types';
import { some } from './numbers';
import { listed } from './play';

// The faults of the football data: which ones a program repairs by itself, which only a person can settle, which were
// not looked at again, and what got better last night. Pure.

/** What it does that the newest matches are missing. */
export const BEHIND = 'The games go on, but a right answer about a new match can be refused.';

type Fault = Pick<HarnessFootballFault, 'id' | 'title' | 'status' | 'count' | 'checkedAt' | 'history'>;
/** HQ has no page to settle these yet. */
const BY_PERSON: ReadonlySet<string> = new Set(['clubs_stored_twice', 'same_man_twice', 'stars_split_in_two', 'two_men_merged']);

export interface PreviousCount { count: number; day: string; isDayBefore: boolean }
/** Pure: the earlier measurement from history, with its date. Never guesses "day before" when history has gaps or is missing. */
export function previousCount(f: Pick<HarnessFootballFault, 'count' | 'history'>): PreviousCount | null {
  const [was, is] = (f.history ?? []).slice(-2);
  if (!was || !is || was.count === f.count) return null;
  const gap = Date.parse(is.day) - Date.parse(was.day);
  if (!Number.isFinite(gap) || gap <= 0) return null;
  return { count: was.count, day: was.day, isDayBefore: gap === 86_400_000 };
}

/** Pure: the count from the day before, only when history confirms consecutive days and the count changed. */
export function dayBefore(f: Pick<HarnessFootballFault, 'count' | 'history'>): number | null {
  const prev = previousCount(f);
  return prev?.isDayBefore ? prev.count : null;
}

const betterFirst = <T extends Fault>(list: T[]): T[] => {
  const isBetter = (f: T) => { const w = dayBefore(f); return w !== null && f.count < w; };
  return [...list.filter(isBetter), ...list.filter((f) => !isBetter(f))];
};

/** Pure: a fault counted before the newest copy came may be gone by now, so it is never told as a fact. */
export const lookedAt = (f: Pick<Fault, 'checkedAt'>, takenAt: string | null): boolean => !takenAt || f.checkedAt >= takenAt;
export function sortFaults<T extends Fault>(faults: readonly T[], takenAt: string | null): { person: T[]; program: T[]; repaired: T[]; stale: T[] } {
  const fresh = faults.filter((f) => lookedAt(f, takenAt));
  const open = fresh.filter((f) => f.status !== 'fixed' && f.count > 0);
  return { person: betterFirst(open.filter((f) => BY_PERSON.has(f.id))), program: betterFirst(open.filter((f) => !BY_PERSON.has(f.id))), repaired: fresh.filter((f) => !open.includes(f)), stale: faults.filter((f) => !fresh.includes(f)) };
}

/** What a kind of gap is called here: the server's own title is written for somebody who knows the database. */
const TITLES: Readonly<Record<string, string>> = {
  clue_players_missing_from_tic_tac_toe: 'Right answers missing from Tic Tac Toe', wikidata_only_links: 'Footballers at a club that only one site confirms', nationality_missing: 'Footballers without a country',
  b_team_as_first_team: 'Footballers who perhaps played only for the B team', current_season_thin: 'Clubs with too few footballers this season', seasons_missing: 'League seasons with hardly any footballers',
  sources_disagree: 'Footballers whose number of games differs from site to site', labels_as_clubs: 'Names of clubs we cannot match to a club', nationality_conflict: 'Footballers with two possible countries',
  same_man_twice: 'Footballers who may be stored twice', stars_split_in_two: 'Famous footballers who may be stored twice', old_open_spells: 'Retired footballers still shown at a club', players_not_in_game_list: 'Footballers the games do not know',
  women_at_mens_clubs: 'Women shown at a men’s club', two_men_merged: 'Two footballers stored as one',
};
export const titleOf = (f: { id: string; title: string }): string => TITLES[f.id] ?? plainWords(f.title);

export interface Change { id: string; title: string; before: number; now: number }
/** Pure: what the last night changed, the biggest first. Only two nights in a row are compared. */
export function lastNight(faults: readonly Fault[], takenAt: string | null): { better: Change[]; worse: Change[] } {
  const all = faults.filter((f) => lookedAt(f, takenAt)).flatMap((f): Change[] => {
    const [was, is] = (f.history ?? []).slice(-2);
    if (!was || !is || Date.parse(is.day) - Date.parse(was.day) !== 86_400_000 || was.count === is.count) return [];
    return [{ id: f.id, title: f.title, before: was.count, now: is.count }];
  });
  const size = (c: Change) => Math.abs(c.before - c.now);
  const by = (list: Change[]) => list.sort((a, b) => size(b) - size(a));
  return { better: by(all.filter((c) => c.now < c.before)), worse: by(all.filter((c) => c.now > c.before)) };
}

/** What a player would notice of a change, in plain words: for the better, for the worse. */
const FELT: Readonly<Record<string, readonly [(v: string) => string, (v: string) => string]>> = {
  clue_players_missing_from_tic_tac_toe: [(v) => `Tic Tac Toe accepts ${v} more right answers`, (v) => `Tic Tac Toe can refuse ${v} more right answers`],
  current_season_thin: [(v) => `${v} more clubs have enough footballers this season`, (v) => `${v} more clubs have too few footballers this season`],
  seasons_missing: [(v) => `${v} more league ${v === '1' ? 'season has' : 'seasons have'} a proper list of footballers`, (v) => `${v} more league ${v === '1' ? 'season has' : 'seasons have'} hardly any footballers`],
  nationality_missing: [(v) => `${v} fewer ${v === '1' ? 'footballer' : 'footballers'} with no country listed`, (v) => `${v} more ${v === '1' ? 'footballer' : 'footballers'} with no country listed`],
};
const LINES = 3;
/** Pure: the last night in plain lines; what got better comes first (at most three), and a worse number is never dropped behind them. */
export function newsOf({ better, worse }: ReturnType<typeof lastNight>, transfers = 0): Array<{ text: string; good: boolean }> {
  const say = (good: boolean) => (c: Change) => (FELT[c.id] ? [{ text: FELT[c.id]![good ? 0 : 1](Math.abs(c.before - c.now).toLocaleString('en-US')), good }] : []);
  const good = [...(transfers > 0 ? [{ text: `${transfers} new ${transfers === 1 ? 'transfer' : 'transfers'} confirmed`, good: true }] : []), ...better.flatMap(say(true))];
  const bad = worse.flatMap(say(false));
  return [...good.slice(0, LINES), ...bad];
}

const COMPARE: Readonly<Record<string, readonly [string, string]>> = { clubs_stored_twice: ['club', 'clubs'], same_man_twice: ['footballer', 'footballers'], stars_split_in_two: ['famous footballer', 'famous footballers'], two_men_merged: ['mix-up', 'mix-ups'] };
/** Pure: what a programmer still has to compare, "562 clubs, 190 footballers and 10 stars". */
export const toCompare = (person: readonly Fault[]): string => listed(person.map((f) => some(f.count, ...(COMPARE[f.id] ?? ['thing', 'things']))));

/** Pure: the server's words without the names only a programmer knows. */
export const plainWords = (text: string): string => text
  .replace(/\bonly Wikidata knows\b/g, 'only one site knows').replace(/\bWikidata\b/g, 'the public fact list')
  .replace(/\bsecond record\b/g, 'second entry').replace(/^the public/, 'The public').replace(/\bOne man\b/g, 'One player').replace('His career looks empty, so no check about him works', 'Their career looks empty, so no check on them works').replace(/\bcorpus\b/gi, 'football data').replace(/\bnight(ly)? job\b/gi, 'program');

/** Pure: how many right answers Tic Tac Toe still refuses. Undefined: not counted in the copy the games have. */
export const missingAnswers = (data: Pick<HarnessFootball, 'faults' | 'takenAt'> | null): number | undefined => data?.faults?.find((f) => f.id === 'clue_players_missing_from_tic_tac_toe' && lookedAt(f, data.takenAt))?.count;

/** new: somebody has to look. solved: a person did. known: an old source, or one that brings nothing new. off: switched off. */
export type JobState = 'fine' | 'new' | 'solved' | 'known' | 'off';
export interface Job extends Omit<HarnessFootballTest, 'state'> { state: JobState; /** The program that does it, when HQ knows it. */ worker: string | null }

/** The job that reads squad lists, by its title. */
export const SQUADS = /squad list/i;
export const plainTitle = (title: string): string => title.replace(/ \((production|prod|live)\)$/, '').replace(/^The (.)/, (_, c: string) => c.toUpperCase());

/** Known sources in plain words: what each one feeds for players. Action text is only chosen after checking the job's state and reported detail. */
const SOURCES: Readonly<Record<string, { name: string; means: string; knownAction?: string; needsRefused?: true; log?: true }>> = {
  'source-word_list': { name: 'The list for games where players type a name', means: 'Some footballers are not in it yet, so a game can refuse a right answer.', knownAction: 'A programmer needs to rebuild the list.', log: true },
  'source-last_match': { name: 'The newest matches', means: 'Who played and who scored since then is missing.', knownAction: 'Needs a fresh import.' },
  'source-match_records': { name: 'Match records', means: 'The newest results can be missing.', knownAction: 'Needs a fresh import.' },
  seasons: { name: 'Games and goals per season', means: 'The numbers of this season can be too low.', knownAction: 'Needs a fresh import.' },
  squads: { name: 'Squad lists', means: 'Games go on with the squad lists we have.', knownAction: 'Nothing to do now. It tries again later.', needsRefused: true, log: true },
  wikidata: { name: 'Careers from a public fact list', means: 'Games go on with the careers we have.', knownAction: 'Nothing to do now. The site blocks our reader.', needsRefused: true, log: true },
  'quizball-career-refresh': { name: 'Rebuild of the football database', means: 'The games keep the last saved copy until a new build passes.' },
  'quizball-squad-spin-lists-prod': { name: 'Squad Spin answers', means: 'Squad Spin keeps its last saved answers, so new signings are not added yet.' },
};
const sourceKey = (j: Pick<Job, 'id' | 'title'>): string => (SQUADS.test(j.title) ? 'squads' : /^source-.*_seasons$/.test(j.id) ? 'seasons' : j.id);
const ASKS_PERSON = /\b(a person|human|manual|manually|look at|needs a look|needs fixing|check why|must fix)\b/i;
const matchesKnownBlock = (key: string, detail: string): boolean => {
  if (ASKS_PERSON.test(detail)) return false;
  if (key === 'squads') return /\brefuses\b/i.test(detail) && /\bwaits until\b/i.test(detail);
  if (key === 'wikidata') return /\brefuses\b/i.test(detail);
  return true;
};
/** Pure: true when a failing job asks for a person or fails outside its known wait/block pattern. */
export function asksForPerson(j: Pick<Job, 'id' | 'title' | 'detail'>): boolean {
  const key = sourceKey(j);
  const s = SOURCES[key];
  return ASKS_PERSON.test(j.detail) || Boolean(s?.needsRefused && !matchesKnownBlock(key, j.detail));
}
/** Pure: an old source as a person reads it. Those that can refuse a right answer first. */
export function oldSources(jobs: readonly Job[]): Array<{ id: string; name: string; means: string; action: string; detail: string; log: boolean; needsAction: boolean }> {
  const at = Object.keys(SOURCES);
  const place = (j: Job) => (at.includes(sourceKey(j)) ? at.indexOf(sourceKey(j)) : at.length);
  return jobs.filter((j) => j.state === 'known').sort((a, b) => place(a) - place(b)).map((j) => {
    const key = sourceKey(j);
    const s = SOURCES[key];
    const impact = jobImpact(j);
    const knownMatch = Boolean(s?.log) && (!s?.needsRefused || matchesKnownBlock(key, j.detail));
    return { id: j.id, name: s?.name ?? j.title, means: s?.means ?? '', action: impact.action, detail: j.detail.replace(/,? and no game can accept them/i, ''), log: knownMatch, needsAction: impact.needsAction };
  });
}

/** Pure: per job, what it means for players and whether somebody has to do something. The real reported reason wins over fixed text. */
export function jobImpact(j: Pick<Job, 'id' | 'title' | 'state' | 'detail'>): { name: string; forPlayers: string; action: string; needsAction: boolean } {
  const key = sourceKey(j);
  const s = SOURCES[key];
  const name = s?.name ?? plainTitle(j.title);
  if (j.state === 'fine') return { name, forPlayers: 'Up to date for players.', action: 'Nothing to do.', needsAction: false };
  if (j.state === 'solved') return { name, forPlayers: 'Players have the working copy.', action: /a person looked|new copy went in/i.test(j.detail) ? 'Nothing to do. Already solved.' : 'Marked as solved.', needsAction: false };
  if (j.state === 'off') return { name, forPlayers: s?.means ?? 'Games keep what they already have.', action: 'Switched off.', needsAction: false };
  if (j.state === 'known') {
    if (j.id === 'source-word_list') return { name, forPlayers: s?.means ?? 'Games keep using the last saved copy.', action: s?.knownAction ?? 'A programmer needs to rebuild the list.', needsAction: true };
    if (ASKS_PERSON.test(j.detail)) return { name, forPlayers: s?.means ?? 'Games keep using the last saved copy.', action: 'Somebody needs to look at this.', needsAction: true };
    if (s?.needsRefused && !matchesKnownBlock(key, j.detail)) return { name, forPlayers: s.means, action: 'Somebody needs to check why it stopped.', needsAction: true };
    return { name, forPlayers: s?.means ?? 'Games keep using the last saved copy.', action: s?.knownAction ?? 'See the details below.', needsAction: false };
  }
  // state === 'new': a broken job that needs a person — never overridden with "Nothing to do".
  return { name, forPlayers: s?.means ?? 'Games keep using the last saved copy, so new updates wait.', action: 'Somebody needs to check why it stopped.', needsAction: true };
}
