import type { HarnessAgent, HarnessOverview } from '@/types';
import { agentName } from './each-game';
import { listed } from './play';
import { georgianDateTime } from './plain';
import { some } from './numbers';

// How much of this week's AI is used, whether it lasts, and what happens when it does not. Pure.

type Account = Pick<HarnessOverview['accounts'][number], 'provider' | 'status' | 'reservedForPeople' | 'softPct' | 'windows'>;
type Ai = Account['provider'];
export const AI_NAME: Record<Ai, string> = { claude: 'Claude', codex: 'GPT' };
const WEEK_MS = 7 * 86_400_000;
/** Shorter than this a forecast says nothing. */
const TELLING = 0.04;

export interface WeekLimit {
  ai: Ai;
  accounts: number;
  /** 0–100 of the week's allowance, and of the week itself. */
  used: number;
  gone: number;
  /** When a new week begins. */
  resets: string;
  /** When it is used up at this speed; 'now' when it is already. Null: it lasts. */
  empty: string | null;
}
/** Pure: this week of one AI, over all its accounts. Null: no account tells. */
export function weekOf(accounts: readonly Account[], ai: Ai, now: number): WeekLimit | null {
  const weeks = accounts.filter((a) => a.provider === ai && a.status === 'active' && !a.reservedForPeople).flatMap((a) => {
    const w = a.windows?.seven_day;
    const ends = w?.resets_at ? Date.parse(w.resets_at) : NaN;
    const used = w?.status === 'rejected' ? 1 : w?.utilization;
    if (typeof used !== 'number' || !Number.isFinite(used) || !(ends > now)) return [];
    const seen = w!.seen_at ? Date.parse(w!.seen_at) : now;
    // The agents leave the last part of an account to people.
    return [{ used, room: w!.status === 'rejected' ? 0 : Math.max(0, a.softPct / 100 - used), gone: Math.min(1, Math.max(0, 1 - (ends - seen) / WEEK_MS)), ends, seen }];
  });
  if (weeks.length === 0) return null;
  const mean = (of: (w: (typeof weeks)[number]) => number) => weeks.reduce((t, w) => t + of(w), 0) / weeks.length;
  const [used, gone, room] = [mean((w) => w.used), mean((w) => w.gone), mean((w) => w.room)];
  const ends = Math.min(...weeks.map((w) => w.ends));
  const seen = Math.max(...weeks.map((w) => w.seen));
  const at = gone >= TELLING && used > 0 ? seen + (room * gone * WEEK_MS) / used : Infinity;
  return { ai, accounts: weeks.length, used: Math.round(100 * used), gone: Math.round(100 * gone), resets: new Date(ends).toISOString(), empty: room === 0 || at <= now ? 'now' : at < ends ? new Date(at).toISOString() : null };
}

/** What stands still for want of an agent, in words of the games. */
const WORK: Readonly<Record<string, string>> = { 'goal-looker': 'new goals', 'goal-reader': 'new goals', 'refusal-reader-codex': 'a second check of answers our games refused', 'refusal-reader-claude': 'a second check of answers our games refused', 'words-reader-claude': 'closing reports that are not about a question', 'words-reader-codex': 'closing reports that are not about a question', 'show-checker': 'the check of the Monday show' };
/** Pure: when an AI is used up: which of its agents go on with the other AI, and what waits. */
export function without(agents: ReadonlyArray<Pick<HarnessAgent, 'slug' | 'name' | 'provider' | 'altProvider' | 'status'>>, ai: Ai): { all: number; goOn: number; waits: string[] } {
  const mine = agents.filter((a) => a.provider === ai && a.status === 'active');
  const stop = mine.filter((a) => !a.altProvider || a.altProvider === ai);
  return { all: mine.length, goOn: mine.length - stop.length, waits: [...new Set(stop.map((a) => WORK[a.slug] ?? agentName(a.name)))] };
}
/** Pure: "Sat 2 Jan, 21:00", Georgian time. */
export const limitTime = (iso: string): string => georgianDateTime(iso).replace(/ (\d\d:\d\d)$/, ', $1');

const dayOf = (at: number): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tbilisi' }).format(at);
/** Pure: "today at 10:27", "tomorrow at 10:27", "on Tue 30 Dec". */
export function whenSays(iso: string, now: number): string {
  const [day, time] = limitTime(iso).split(', ');
  const then = dayOf(Date.parse(iso));
  return then === dayOf(now) ? `today at ${time}` : then === dayOf(now + 86_400_000) ? `tomorrow at ${time}` : `on ${day}`;
}

export interface LimitSays { ai: Ai; tone: 'good' | 'soon'; /** For the title of a page: "GPT runs out tomorrow at 10:27." */ title: string; /** One line: "52% used, 13% of the week gone". */ short: string; text: string; /** What happens then. */ then: string; /** For a page about something else: how it stands in one line, and what follows. */ brief: string; after: string }
/** Pure: one AI's week in words. */
export function limitSays(w: WeekLimit, agents: Parameters<typeof without>[0], now: number): LimitSays {
  const name = AI_NAME[w.ai];
  const short = w.accounts > 1 ? `Our ${w.accounts} accounts together have used ${w.used}% of their limit for a week, and ${w.gone}% of their week is gone.` : `${w.used}% of its limit for a week is used, and ${w.gone}% of its week is gone.`;
  if (w.empty === null) return { ai: w.ai, tone: 'good', title: `${name} lasts until the new week.`, short, text: `${w.gone}% of its week is gone, so ${w.accounts > 1 ? `together our ${w.accounts} ${name} accounts last until the new week` : `it lasts until the new week, ${limitTime(w.resets)}`}.`, then: '', brief: `${w.used}% of this week’s limit is used. It lasts until the new week.`, after: '' };
  const { all, goOn, waits } = without(agents, w.ai);
  const other = AI_NAME[w.ai === 'codex' ? 'claude' : 'codex'];
  const then = [
    goOn > 0 && `${some(all, 'agent uses', 'agents use')} ${name}. ${goOn === all ? 'All' : goOn} of them ${goOn === 1 ? 'goes' : 'go'} on with ${other}.`,
    waits.length > 0 && `${goOn > 0 ? `The other ${all - goOn} wait${all - goOn === 1 ? 's' : ''}` : 'Its work waits'} for the new week, ${limitTime(w.resets)}: ${listed(waits)}.`,
    'The games go on with what is in them.',
  ].filter(Boolean).join(' ');
  return { ai: w.ai, tone: 'soon', title: w.empty === 'now' ? `${name} is used up for this week.` : `${name} runs out ${whenSays(w.empty, now)}.`, short, text: w.empty === 'now' ? `${name} is used up for this week.` : `Only ${w.gone}% of its week is gone, so at this speed it is used up on ${limitTime(w.empty)}.`, then,
    brief: w.empty === 'now' ? 'its limit for this week is used up.' : `${w.used}% of this week’s limit is used, and only ${w.gone}% of the week is gone.`,
    after: `${all === 0 ? '' : goOn === all ? `${other} then does its work. ` : `${goOn > 0 ? `${some(all, 'agent uses', 'agents use')} it. After that, ${goOn} ${goOn === 1 ? 'goes' : 'go'} on with ${other} and ${all - goOn} wait${all - goOn === 1 ? 's' : ''}` : 'Its agents then wait'} until ${limitTime(w.resets).split(', ')[0]}. `}The games go on.` };
}
