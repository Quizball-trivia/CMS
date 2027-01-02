// The data server starts a failed job again by itself and says so in the job's own words: "Tries again by itself at 15:40
// (2 of 3). The last try: …". Red is only what nobody starts again. Pure.

const AGAIN = /\b(?:Tries|Runs) again by itself (.+?[^.])[.:](?:\s|$)/;
/** It says it anew at every look, each ten minutes. Words older than this are a promise nobody keeps. */
const HEARD_MS = 45 * 60_000;

/** Pure: "at 15:40 (2 of 3)"; null when nobody starts it again. */
export const healSays = (text: string | null | undefined): string | null => AGAIN.exec(text ?? '')?.[1] ?? null;
/** Pure: the same for a program that tells HQ itself, as long as it is fresh. */
export const healsNow = (m: { says: string; seenAt: string | null }, now: number): string | null => (m.seenAt && now - Date.parse(m.seenAt) < HEARD_MS ? healSays(m.says) : null);
