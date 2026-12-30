import type { ContentDesk, HarnessGameLine, HarnessGameLineDetail, HarnessMade } from '@/types';
import { fillsWith } from './games-list';
import { shownGames } from './play';

// Every number of HQ → Content that stands on more than one page is worked out here and nowhere else, so two pages
// cannot say two things. Pure.
//
// Two numbers of a day are easy to mix up:
//   started: what agents began today, and how far each one is (passed, on the way, thrown out). Some of those on the
//            way are not written yet, so "written today" would say too much.
//   new:     what came into the game today, in the game's own unit. It can have been written on an earlier day, and one
//            new day of a daily game is made of many questions.

export const n = (v: number): string => v.toLocaleString('en-US');
export const some = (v: number, one: string, many = `${one}s`): string => `${n(v)} ${v === 1 ? one : many}`;
export const shortDay = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

// ── started today ──

export interface Written { all: number; /** Went through every check and are in. */ passed: number; moving: number; out: number; /** Waits for a person. */ person: number; /** Got their verdict: passed or thrown out. */ checked: number }
export const writtenOf = (c: HarnessMade['counts']): Written => ({ all: c.all, passed: c.live, moving: c.moving, out: c.out, person: c.person, checked: c.live + c.out });
type MadeGame = HarnessMade['games'][number];
/** Pure: the day of one game. An older server does not tell what is on its way from what was thrown out: then both are null. */
export function writtenIn(g: MadeGame | undefined): { all: number; passed: number; moving: number | null; out: number | null } | null {
  if (!g || g.n === 0) return null;
  const told = g.moving !== undefined && g.out !== undefined;
  return { all: g.n, passed: g.live, moving: told ? g.moving! : null, out: told ? g.out! : null };
}
/** Pure: of what passed today, how much is in the game already. A game can take a question in only later, after a check of its own. Null: this server does not say. */
export function takenIn(g: MadeGame | undefined): { in: number; waits: number; not: number } | null {
  const t = g?.taken;
  return t && t.in + t.waits + t.not === g!.live && g!.live > 0 ? t : null;
}
export const writtenWord = (game: string, v: number): string => (game === 'guess-the-goal' ? (v === 1 ? 'goal' : 'goals') : v === 1 ? 'question' : 'questions');

/** Pure: the day's questions in one sentence: what passed. "Passed" is not "in the game": a game can take one in later. */
export function writtenTitle(c: HarnessMade['counts'], when: string, oneGame = false): string {
  const w = writtenOf(c);
  const day = /^\w{3} \d/.test(when) ? `on ${when}` : when;
  if (w.all === 0) return `The agents wrote nothing ${day}${oneGame ? ' for this game' : ''}.`;
  return `${w.passed === 0 ? 'No question' : some(w.passed, 'question')} written ${day} ${w.passed === 1 ? 'has' : 'have'} passed the first checks.`;
}
/** Pure: and what became of the others. */
export function writtenRest(c: HarnessMade['counts']): string {
  const w = writtenOf(c);
  const says = [w.out > 0 && `${n(w.out)} ${w.out === 1 ? 'was' : 'were'} removed`, w.moving + w.person > 0 && `${n(w.moving + w.person)} ${w.moving + w.person === 1 ? 'is' : 'are'} on the way`].filter(Boolean).join(', ');
  return says && `${says}.`;
}

// ── new in a game ──

type Line = Pick<HarnessGameLine, 'made' | 'stock' | 'unit' | 'daysLeft'>;
/** Pure: what came into a game today, in its own unit. */
export function newToday(g: Pick<Line, 'made' | 'unit'>): { n: number; says: string } {
  const v = g.made[g.made.length - 1]?.n ?? 0;
  return { n: v, says: v ? `${n(v)} new ${g.unit[v === 1 ? 0 : 1]}` : 'nothing new' };
}
/** Pure: what came in 14 days. Null: not known. When everything there is seems to be new, old content only got a new id. */
export function newLately(g: Pick<Line, 'made' | 'stock'>): number | null {
  const v = g.made.reduce((t, d) => t + d.n, 0);
  return v > 0 && v >= g.stock ? null : v;
}

/** Pure: of what is new in the game today, how much was written on an earlier day. Null: not told, or nothing. */
export const writtenEarlier = (fresh: number, taken: ReturnType<typeof takenIn>): number | null => (taken && fresh >= taken.in && fresh > 0 ? fresh - taken.in : null);

/** Pure: exact sum of the numbers shown on the Questions overview rows. */
export function overviewTotal(games: readonly MadeGame[], kickOffToday: number | null): number {
  return games.reduce((t, g) => t + (g.key === 'zone-match' && kickOffToday !== null ? kickOffToday : g.live), 0);
}

/** Pure: how many passed Kick Off questions still wait to enter the game, and in words. What came in today can be older questions, so without the server's own count only the number that passed is said, never a difference. */
export function kickOffWaiting(passed: number, taken: ReturnType<typeof takenIn>): { waits: number | null; says: string } {
  if (taken) return { waits: taken.waits, says: waitingNote(taken.waits) };
  return passed > 0 ? { waits: null, says: `${n(passed)} passed, HQ does not know how many of them wait` } : { waits: 0, says: '' };
}
export const waitingNote = (waits: number): string => (waits > 0 ? `${n(waits)} of them still wait for the final check` : '');

// ── what players can get ──

/** Their stock on the server also counts what labels and quality rules took out; only the list of the game's own page knows the rest. */
const STOCK_WITH_REMOVED: ReadonlySet<string> = new Set(['football-grid']);
/** Pure: how many a player can get, and how many are stored and not used. Null: this server does not say. */
export function inGame(g: Pick<HarnessGameLine, 'key' | 'stock' | 'playable'> & { shelves?: HarnessGameLineDetail['shelves'] }): { live: number | null; unused: number | null } {
  if (g.playable != null) return { live: g.playable, unused: Math.max(0, g.stock - g.playable) };
  if (!STOCK_WITH_REMOVED.has(g.key)) return { live: g.stock, unused: null };
  const groups = g.shelves?.[0]?.groups;
  if (!groups?.length) return { live: null, unused: null };
  const live = groups.reduce((t, x) => t + x.live, 0);
  return { live, unused: Math.max(0, g.stock - live) };
}

// ── how long it lasts ──

/** Fewer days than this and a person has to help. */
export const URGENT_DAYS = 7;
/** Their own keeper counts today as one of the days it keeps; the others do not. */
const COUNTS_TODAY: ReadonlySet<string> = new Set(['sky-shot']);
/** The owner's rule: every daily game has this many days ready, whatever its maker is set to. */
export const WANTED_DAYS = 30;
export interface Days { left: number; /** How many it should have. */ wants: number; /** "9 Jan" */ to: string | null; /** How many days HQ keeps ready after today. Null: a person loads them, or not known. */ keeps: number | null; short: boolean; urgent: boolean; /** Somebody or something adds days by itself. */ filling: boolean }
/** Pure: how long a daily game lasts after today. Null: a game without a calendar. */
export function daysOf(g: Pick<HarnessGameLine, 'key' | 'daysLeft' | 'storedThrough' | 'makers'>, desk: Pick<ContentDesk, 'games'> | undefined): Days | null {
  if (g.daysLeft === null) return null;
  const keep = desk?.games[g.key]?.keeps;
  const keeps = keep ? keep - Number(COUNTS_TODAY.has(g.key)) : null;
  const wants = Math.max(WANTED_DAYS, keeps ?? 0);
  return { left: g.daysLeft, wants, to: g.storedThrough && `${shortDay(g.storedThrough)}${g.daysLeft > 180 ? ` ${g.storedThrough.slice(0, 4)}` : ''}`, keeps, short: g.daysLeft < wants, urgent: g.daysLeft < URGENT_DAYS, filling: Boolean(fillsWith(g, keep)?.alone) };
}
export const daysWords = (d: Pick<Days, 'left'>): string => (d.left === 0 ? 'today only' : some(d.left, 'day'));
/** Pure: its maker has done all it is set to, and that is less than the game should have. */
export const stopsEarly = (d: Pick<Days, 'left' | 'wants' | 'keeps'>): boolean => d.keeps !== null && d.keeps < d.wants && d.left >= d.keeps;
/** Pure: how a short game that a program fills goes on. */
export const fillWord = (d: Pick<Days, 'left' | 'wants' | 'keeps'>): string => (stopsEarly(d) ? `For now it is filled only up to ${some(d.keeps!, 'day')}` : 'Refills by itself');
/** Pure: is a game full or short, in one word, and what that means. */
export function daysStand(d: Days): { word: 'Runs out' | 'Short' | 'Full'; more: string } {
  if (d.urgent && !d.filling) return { word: 'Runs out', more: 'nobody adds more' };
  if (d.short) return { word: 'Short', more: `${d.left} of ${d.wants} days${stopsEarly(d) ? `. For now it is filled only up to ${some(d.keeps!, 'day')}; more is being prepared` : d.filling ? ', more are added by themselves' : ''}` };
  return { word: 'Full', more: `we want ${some(d.wants, 'day')}` };
}
export const daysSay = (d: Days): string => { const { word, more } = daysStand(d); return more ? `${word}: ${more}` : word; };

export interface DayGame { key: string; name: string; days: Days }
/** Pure: the games with a calendar that players can open, what runs out first on top. */
export function runningOut(games: readonly HarnessGameLine[], desk: Pick<ContentDesk, 'games'> | undefined): DayGame[] {
  return shownGames(games).flatMap((g) => { const days = daysOf(g, desk); return days ? [{ key: g.key, name: g.name, days }] : []; }).sort((a, b) => a.days.left - b.days.left || a.name.localeCompare(b.name));
}
