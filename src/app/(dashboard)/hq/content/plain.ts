// Plain-language helpers for the Content tab: the tab is read by the content
// team, not engineers, so stages, events and rates are put in their words.

import type { HarnessCategoryHealth, HarnessEvent, HarnessOverview } from '@/types';

export const LANGUAGES: Array<{ code: string; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'ka', label: 'Georgian' },
  { code: 'es', label: 'Spanish' },
  { code: 'tr', label: 'Turkish' },
  { code: 'ru', label: 'Russian' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'de', label: 'German' },
  { code: 'fr', label: 'French' },
  { code: 'el', label: 'Greek' },
];

/** The five steps every question goes through, with how many are in each right now. */
export function flow(o: HarnessOverview): Array<{ key: string; label: string; hint: string; count: number }> {
  const n = (...stages: string[]) => o.stages.filter((s) => s.mode === 'classic' && stages.includes(s.stage)).reduce((t, s) => t + s.count, 0);
  const briefs = o.jobs.filter((j) => (j.kind === 'plan' || j.kind === 'make') && (j.status === 'queued' || j.status === 'running')).reduce((t, j) => t + j.count, 0);
  return [
    { key: 'writing', label: 'Writing', hint: briefs ? `${briefs} batches planned or being written` : 'the Planner and the Question Maker', count: n('draft') },
    { key: 'checking', label: 'Checking', hint: 'facts and quality, by a different AI', count: n('validated') },
    { key: 'translating', label: 'Translating', hint: 'into 9 languages, then checked', count: n('verified', 'localized') },
    { key: 'releasing', label: 'Releasing', hint: 'passed everything, going into the game', count: n('approved') },
    { key: 'live', label: 'Live today', hint: 'added to the game today', count: o.today.live },
  ];
}

/** Roughly how long until a category is full, at the pace of the last 7 days. */
export function fillEstimate(c: HarnessCategoryHealth): string {
  // Full means enough questions live; ones still being made don't count yet.
  const missingLive = c.needed - c.pool;
  if (missingLive <= 0) return 'Full';
  if (c.priority === 'hold') return 'On hold';
  if (c.liveLast7d <= 0) return c.inPipeline > 0 ? 'First ones on the way' : 'Not started';
  const days = Math.ceil(missingLive / (c.liveLast7d / 7));
  return days <= 1 ? 'About a day' : days > 60 ? 'Over 2 months' : `About ${days} days`;
}

const STEP: Record<string, string> = {
  'draft -> validated': 'written, passed the format checks',
  'draft -> rejected': 'dropped: a repeat or broken',
  'validated -> draft': 'sent back to the writer by a checker',
  'validated -> verified': 'passed the fact and quality checks',
  'validated -> rejected': 'rejected by a checker',
  'verified -> localized': 'translated into 9 languages',
  'localized -> verified': 'translation sent back for fixes',
  'localized -> approved': 'languages checked',
  'approved -> live': 'went live in Kickoff',
  'approved -> approved': 'release retried',
  'live -> retired': 'taken out of Kickoff',
  'escalated -> approved': 'approved by the team',
  'escalated -> rejected': 'rejected by the team',
  'escalated -> draft': 'sent back to the writer by the team',
};

/** One activity line in plain words, or null for engine noise the team doesn't need. */
/** Every stuck question, not just the ones listed. */
export function stuckCount(o: HarnessOverview): number {
  return o.stages.filter((s) => s.mode === 'classic' && s.stage === 'escalated').reduce((t, s) => t + s.count, 0);
}

export function plainEvent(e: HarnessEvent): { text: string; tone: 'neutral' | 'good' | 'attention' } | null {
  if (e.type === 'worker' || e.type === 'decision') return null;
  const about = [e.category, e.prompt ? `“${e.prompt}”` : null].filter(Boolean).join(': ');
  if (e.type === 'item_stage') {
    const to = e.message.split(' -> ')[1] ?? '';
    const what = to === 'escalated' ? 'got stuck and needs you' : (STEP[e.message] ?? e.message);
    return { text: about ? `${about} — ${what}` : `A question ${what}`, tone: to === 'live' ? 'good' : to === 'escalated' || to === 'rejected' ? 'attention' : 'neutral' };
  }
  if (e.type === 'trigger') return { text: e.message.replace('Classic health:', 'Kickoff check:').replace('new briefs', 'new batches ordered'), tone: 'neutral' };
  if (e.type === 'editor' || e.type === 'request') return { text: about ? `${e.message} — ${about}` : e.message, tone: 'neutral' };
  return { text: about ? `${e.message} — ${about}` : e.message, tone: e.level === 'info' ? 'neutral' : 'attention' };
}

// ── subscriptions (seats) and why agents are quiet ─────────────────────────

/** "Mon 00:00" in Georgian time, where the team is. */
export function georgianTime(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tbilisi' }).format(new Date(iso)).replace(',', '');
}

/** "Fri 25 Dec 00:00" in Georgian time: the date too, for times up to a week away. */
export function georgianDateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tbilisi' })
    .format(new Date(iso))
    .replace(/,/g, '');
}

// Named as claude.ai's Settings → Usage names them, so a card can be matched to the account it is.
const WINDOW_LABEL: Record<string, string> = { five_hour: 'Session (5 hours)', seven_day: 'Weekly', seven_day_opus: 'Weekly Opus allowance', seven_day_sonnet: 'Weekly Sonnet allowance' };
export const windowLabel = (key: string) => WINDOW_LABEL[key] ?? key.replace(/_/g, ' ');

type Seat = HarnessOverview['accounts'][number];

/** One allowance of a subscription: how much is used and left (whole percent), or why that is not known. */
export interface AllowanceRow {
  key: string;
  label: string;
  /** 0-100, or null when there is no reading. */
  used: number | null;
  left: number | null;
  /** When the allowance resets, if it has not yet. */
  resets: string | null;
  /** Said in place of, or after, the numbers. */
  note: string | null;
  /** At or over the share where the agents stop using this subscription. */
  high: boolean;
  /** The limit is hit: until when (the reset), or null when that time is not known. Undefined = not hit. */
  hitUntil?: string | null;
  /** Hit because Claude refused, not only the agents' own stop share. */
  hitHard?: boolean;
  /** The reset is the worker's 15-minute retry guess, not Claude's own time: no use for telling accounts apart. */
  resetGuessed?: boolean;
}

/** The two allowances every Claude subscription has. */
const CLAUDE_WINDOWS = ['five_hour', 'seven_day'];

/**
 * A subscription's allowances for its card. A Claude subscription always shows its 5-hour and weekly allowance,
 * so a missing reading is said out loud instead of leaving the card empty. Only a reading that is still current
 * gives a number.
 */
export function allowanceRows(a: Pick<Seat, 'provider' | 'windows' | 'softPct'>, now: number = Date.now()): AllowanceRow[] {
  const stored = a.windows ?? {};
  const live = (key: string) => !stored[key]?.resets_at || Date.parse(stored[key]!.resets_at as string) > now;
  const keys = a.provider === 'claude' ? [...CLAUDE_WINDOWS, ...Object.keys(stored).filter((k) => !CLAUDE_WINDOWS.includes(k) && live(k))] : Object.keys(stored).filter(live);
  return keys.map((key): AllowanceRow => {
    const w = stored[key];
    const row = (used: number | null, resets: string | null, note: string | null): AllowanceRow => ({ key, label: windowLabel(key), used, left: used === null ? null : 100 - used, resets, note, high: false });
    if (!w) return row(null, null, 'no reading yet');
    // Past its reset with no newer reading: most likely untouched, but that is a guess, so no number is shown.
    if (!live(key)) return row(null, null, 'no run since it reset');
    // When Claude gives no reset time the worker stores one 15 minutes after the reading, so it reads again then.
    const guessed = !!w.resets_at && !!w.seen_at && Date.parse(w.resets_at) - Date.parse(w.seen_at) === 15 * 60_000;
    const extra = guessed ? { resetGuessed: true } : {};
    if (w.status === 'rejected') return { ...row(100, w.resets_at, null), high: true, hitUntil: w.resets_at, hitHard: true, ...extra };
    if (typeof w.utilization !== 'number' || !Number.isFinite(w.utilization)) return { ...row(null, w.resets_at, 'no reading yet'), ...extra };
    const used = Math.min(100, Math.max(0, Math.round(w.utilization * 100)));
    // Same rule as the router and usedUpUntil: the unrounded share against the stop share.
    if (w.utilization * 100 >= a.softPct) return { ...row(used, w.resets_at, null), high: true, hitUntil: w.resets_at, hitHard: false, ...extra };
    return { ...row(used, w.resets_at, null), ...extra };
  });
}
export type SeatState = { kind: 'off' | 'login' | 'used-up' | 'working' | 'free'; label: string; until: string | null };

/** When a used-up seat comes back: the latest of its block and of every allowance that is spent. */
function usedUpUntil(a: Seat, now: number): string | null | undefined {
  const times: number[] = [];
  let spent = false;
  if (a.blockedUntil && Date.parse(a.blockedUntil) > now) {
    spent = true;
    times.push(Date.parse(a.blockedUntil));
  }
  for (const w of Object.values(a.windows ?? {})) {
    if (w.resets_at && Date.parse(w.resets_at) <= now) continue;
    if (w.status === 'rejected' || (typeof w.utilization === 'number' && w.utilization * 100 >= a.softPct)) {
      spent = true;
      if (w.resets_at) times.push(Date.parse(w.resets_at));
    }
  }
  if (!spent) return undefined;
  return times.length ? new Date(Math.max(...times)).toISOString() : null;
}

/** One subscription in plain words: off, needs a login, used up (until when), working, or free. */
export function seatState(a: Seat, now: number = Date.now()): SeatState {
  if (a.reservedForPeople || a.status !== 'active') return { kind: 'off', label: 'Not used by agents', until: null };
  // A rejected login stays a login problem until a run succeeds on the seat again, whether or not its retry pause is over.
  if (a.state === 'auth') return { kind: 'login', label: 'Needs a new login', until: null };
  const until = usedUpUntil(a, now);
  if (until !== undefined) return { kind: 'used-up', label: until ? `Used up until ${georgianDateTime(until)}` : 'Used up for now', until };
  const running = a.running ?? 0;
  if (running > 0) return { kind: 'working', label: `Working: ${running} of ${a.maxParallel ?? running} at once`, until: null };
  return { kind: 'free', label: 'Free', until: null };
}

export type AgentsNow = { tone: 'working' | 'paused' | 'waiting' | 'idle'; headline: string; detail: string };

/** One honest line on what the agents are doing right now, and if they are quiet, why. */
export function agentsNow(o: HarnessOverview, now: number = Date.now()): AgentsNow {
  if (o.settings.paused) return { tone: 'paused', headline: 'Agents paused', detail: 'Nothing new starts until someone switches them on.' };
  const q = o.queue;
  if (!q) return { tone: 'working', headline: 'Agents working', detail: '' };
  const active = o.accounts.filter((a) => !a.reservedForPeople && a.status === 'active');
  const seats = active.map((a) => seatState(a, now));
  const jobs = (n: number) => `${n} job${n === 1 ? '' : 's'}`;
  // Counted from the runs themselves: a seat that just ran out can still be finishing one.
  const on = active.filter((a) => (a.running ?? 0) > 0).length;
  const runningText = `${q.running} running now on ${on} subscription${on === 1 ? '' : 's'}`;
  if (q.dailyLimitReached) {
    const when = "Today's run limit is reached. New work starts again at midnight, or when the limit is raised in the Engine room.";
    return q.running > 0
      ? { tone: 'waiting', headline: 'Agents finishing for today', detail: `${runningText}; nothing new starts. ${when}` }
      : { tone: 'waiting', headline: 'Agents stopped for today', detail: when };
  }
  if (q.running > 0) return { tone: 'working', headline: 'Agents working', detail: `${runningText}${q.ready ? `, ${jobs(q.ready)} next in line` : ''}.` };
  // Jobs put off because no seat was usable count too: they are waiting for a seat, not resting.
  const pending = q.ready + q.waiting;
  const usable = seats.filter((s) => s.kind === 'working' || s.kind === 'free').length;
  if (pending > 0 && seats.length === 0) return { tone: 'waiting', headline: 'Agents cannot work', detail: `No subscription is switched on for the agents. ${jobs(pending)} waiting.` };
  if (pending > 0 && usable === 0) {
    const logins = seats.filter((s) => s.kind === 'login').length;
    if (logins === seats.length) return { tone: 'waiting', headline: 'Agents cannot work', detail: `Every subscription needs a new login on the worker. ${jobs(pending)} waiting.` };
    const back = seats.map((s) => s.until).filter((t): t is string => !!t).sort()[0];
    return {
      tone: 'waiting',
      headline: 'Agents waiting',
      detail: `Every subscription is used up${logins ? ` or needs a new login (${logins})` : ''}${back ? `. The first one is back ${georgianTime(back)}` : ''}. ${jobs(pending)} waiting.`,
    };
  }
  if (q.ready > 0) return { tone: 'working', headline: 'Agents working', detail: `${jobs(q.ready)} about to start.` };
  if (q.waiting > 0) return { tone: 'idle', headline: 'Agents resting', detail: `${jobs(q.waiting)} scheduled${q.nextAt ? `, the next ${georgianTime(q.nextAt)}` : ''}.` };
  // The planner works in rounds: between two of them the queue is empty even though questions are still missing.
  const missing = o.classic?.totalShortage ?? 0;
  if (missing > 0) return { tone: 'idle', headline: 'Between rounds', detail: `${missing.toLocaleString()} questions are still missing; the planner starts the next batch within minutes.` };
  return { tone: 'idle', headline: 'Nothing to do right now', detail: 'Every Kickoff category is full; new questions start when one runs short. Daily games are on the Runway.' };
}
