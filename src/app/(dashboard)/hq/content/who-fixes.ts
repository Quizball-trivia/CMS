// Present truth on who fixes each known red or orange item across HQ Content, used until the server sends a field of
// its own. No secrets, no real questions or answers. Any line older than 7 days automatically asks to check again.

import { healSays } from './heal';

export type FixOwner = 'you' | 'fixing' | 'nobody' | 'ask-again' | 'again';

export interface FixEntry {
  id: string;
  /** Matches a job id, fault id, worker id, alarm key, or plain item text. */
  match: RegExp;
  owner: 'you' | 'fixing' | 'nobody';
  /** Short plain note: by whom and until when, only if known. */
  note: string;
  /** Calendar date (YYYY-MM-DD) when this line was last checked. */
  dated: string;
  /** The day the note promises something for: after it the note asks to be checked again. */
  until?: string;
}

export interface FixMark {
  owner: FixOwner;
  label: 'You' | 'Being fixed' | 'Nobody yet' | 'Ask again' | 'Tries again by itself';
  note: string;
  dated?: string;
}

export const STALE_DAYS = 7;

// Never matched by the name of a game alone: a new fault in the same game must not get the note of an old one.
export const PRESENT_TRUTH: readonly FixEntry[] = [
  { id: 'repeats', match: /repeat|16\.2\s*%|same question/i, owner: 'fixing', note: 'A new check is live, its first week is being counted', dated: '2026-12-30' },
  { id: 'short-rooms', match: /(connections|darts)\b.*(runs out|nothing after|days? (?:left|ready))/i, owner: 'fixing', note: 'More boards are being made and checked', dated: '2026-12-29' },
  { id: 'wikidata', match: /(^|source-)wikidata\b/i, owner: 'fixing', note: 'A repaired reader works since 30 Dec, its first nights are being watched', dated: '2026-12-31', until: '2027-01-02' },
  { id: 'squad-list', match: /tm-crawl|squad list/i, owner: 'fixing', note: 'Another source took its place', dated: '2026-12-29' },
  { id: 'season-numbers', match: /transfermarkt_seasons|season numbers|seasons_missing|games and goals per season/i, owner: 'fixing', note: 'A permitted source is being connected', dated: '2026-12-31' },
  { id: 'lineups-and-records', match: /source-last_match|source-match_records|line-ups|match records|^results\b|football facts|sources? (?:is|are) out of date/i, owner: 'fixing', note: 'A permitted source is being connected (fussballdaten.de)', dated: '2026-12-31' },
  { id: 'word-list', match: /source-word_list|word games|clue_players_missing_from_tic_tac_toe|right answers in tic tac toe/i, owner: 'fixing', note: 'Many new names came in, the rest are being looked up', dated: '2026-12-30' },
  { id: 'football-build', match: /safety check stopped.*No club loses its footballers/i, owner: 'fixing', note: 'The cause was found and repaired on 31 Dec, the next build shows it', dated: '2026-12-31', until: '2027-01-02' },
  { id: 'double-footballers', match: /same_man_twice|stars_split_in_two|clubs_stored_twice|stored twice|double footballer/i, owner: 'fixing', note: 'The last pairs are being looked at one by one', dated: '2026-12-31' },
];

const LABEL: Record<'you' | 'fixing' | 'nobody', FixMark['label']> = {
  you: 'You',
  fixing: 'Being fixed',
  nobody: 'Nobody yet',
};

export const shortDated = (dated: string): string => {
  const d = new Date(`${dated}T12:00:00Z`);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : dated;
};

/** Pure: true when a line is more than 7 days old. */
export function isStaleFix(dated: string, now: number): boolean {
  const at = Date.parse(`${dated}T00:00:00Z`);
  return !Number.isFinite(at) || now - at > STALE_DAYS * 86_400_000;
}

/** Pure: what the data server says itself, else PRESENT_TRUTH; null when neither knows it. */
export function knownFix(text: string, now: number = Date.now()): FixMark | null {
  const again = healSays(text);
  if (again) return { owner: 'again', label: 'Tries again by itself', note: again };
  const hit = PRESENT_TRUTH.find((e) => e.match.test(text));
  if (!hit) return null;
  // The day ends at midnight in Georgia, four hours before UTC.
  const late = hit.until !== undefined && now >= Date.parse(`${hit.until}T20:00:00Z`);
  if (late || isStaleFix(hit.dated, now)) return { owner: 'ask-again', label: 'Ask again', note: `Last checked ${shortDated(hit.dated)}`, dated: hit.dated };
  return { owner: hit.owner, label: LABEL[hit.owner], note: hit.note, dated: hit.dated };
}

/** Pure: who fixes a red or orange item. Falls back to "You" for owner actions, or "Nobody yet" honestly. */
export function whoFixes(text: string, now: number = Date.now(), fallback: 'you' | 'nobody' = 'nobody'): FixMark {
  return knownFix(text, now) ?? { owner: fallback, label: LABEL[fallback], note: '' };
}
