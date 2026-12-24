/** App telemetry in plain words, for people who do not read code. */
import { humanize } from '@/lib/analytics/person';
import type { AppSession, AppStep, Named, ProblemGroup, ProblemState, SessionProblem } from './types';

interface KindWords { label: string; /** "The app crashed" + "for 3 players". */ happened: string; color: string }

const KINDS: Record<string, KindWords> = {
  js_error: { label: 'Error in the app', happened: 'Something in the app broke', color: '#f14f58' },
  render: { label: 'Screen failed to open', happened: 'A screen failed to open', color: '#9A6700' },
  promise: { label: 'Background error', happened: 'Something failed in the background', color: '#a56eff' },
  native_crash: { label: 'Crash', happened: 'The app crashed', color: '#7c1d3f' },
  freeze: { label: 'App froze', happened: 'The app froze and stopped answering', color: '#0476fb' },
  memory: { label: 'Phone ran out of memory', happened: 'The phone ran out of memory and closed the app', color: '#42827e' },
  exit: { label: 'Closed by itself', happened: 'The app closed by itself while in use, without a crash report', color: '#5B5E6B' },
};
export const PROBLEM_KINDS = Object.keys(KINDS);

export function kindLabel(kind: string): string {
  return KINDS[kind]?.label ?? humanize(kind);
}
export function kindColor(kind: string): string {
  return KINDS[kind]?.color ?? '#5B5E6B';
}

const STATES: Record<ProblemState, { label: string; hint: string; className: string }> = {
  new: { label: 'New', hint: 'First seen less than two days ago', className: 'border-[#1d4aff] text-[#1d4aff]' },
  open: { label: 'Open', hint: 'Known, not fixed yet', className: 'border-[#B64B02] text-[#B64B02]' },
  came_back: { label: 'Came back', hint: 'It was marked fixed, but happened again in a newer version', className: 'border-red-600 bg-red-50 text-red-700' },
  fixed: { label: 'Fixed', hint: 'Marked as fixed; it will show as “Came back” if a newer version still has it', className: 'border-[#30A46C] text-[#1F7A4D]' },
  ignored: { label: 'Ignored', hint: 'Marked as not worth fixing', className: 'border-[#9A9CA6] text-[#5B5E6B]' },
};
export const stateWords = (state: ProblemState) => STATES[state];

const nf = new Intl.NumberFormat('en-US');
export const count = (n: number, one: string, many = `${one}s`) => `${nf.format(n)} ${n === 1 ? one : many}`;

export function platformLabel(platform: string): string {
  return platform === 'ios' ? 'iPhone' : platform === 'android' ? 'Android' : platform;
}

/** /road-to-goal/:id → Road to goal; steps carry the real path, so ids are left out here too. */
const ID_PART = /^(:id|\(.*\)|\d+|[0-9a-f]{8}-[0-9a-f-]{27})$/i;
export function screenLabel(screen: string): string {
  const parts = screen.split('/').filter((p) => p && !ID_PART.test(p));
  return parts.length ? parts.map(humanize).join(' › ') : screen === '/' ? 'Start' : 'Unknown screen';
}

export function duration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 ? `${m} min ${s % 60} s` : `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} h`;
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

const SYSTEM_KINDS = new Set(['memory', 'exit', 'freeze']);
export function problemTitle(p: Pick<ProblemGroup, 'name' | 'message' | 'kind'>): string {
  const message = p.message.split('\n')[0]!.trim();
  // The system's own names for these ("LowMemory") say less than the kind does.
  if (!message) return p.name && p.name !== 'Error' && !SYSTEM_KINDS.has(p.kind) ? p.name : kindLabel(p.kind);
  return message;
}

const top = (items: Named[], n: number) => items.slice(0, n).map((i) => i.name);
function list(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/** The problem page opens with this: what happened, to how many, where. */
export function problemSummary(g: ProblemGroup): string[] {
  const what = KINDS[g.kind]?.happened ?? 'Something went wrong';
  // An error that does not come from the system can still end the app.
  const ended = g.fatal && (g.kind === 'js_error' || g.kind === 'render' || g.kind === 'promise') ? `${what} and the app closed` : what;
  const players = g.players === g.count ? count(g.players, 'player') : `${count(g.players, 'player')}, ${count(g.count, 'time')} in total`;
  const lines = [`${ended}. It happened to ${players}.`];
  const screens = top(g.screens, 3).map(screenLabel);
  if (screens.length) lines.push(`${screens.length > 1 ? 'Screens' : 'Screen'}: ${list(screens)}.`);
  if (g.phones.length) lines.push(`Phones: ${list(top(g.phones, 3))}${g.phones.length > 3 ? ' and others' : ''}.`);
  if (g.versions.length) lines.push(`App ${g.versions.length > 1 ? 'versions' : 'version'}: ${list(top(g.versions, 3))}${g.versions.length > 3 ? ' and others' : ''}.`);
  return lines;
}

export type StepTone = 'screen' | 'plain' | 'bad' | 'problem' | 'quiet';
export interface StepWords { tone: StepTone; label: string; text: string; fingerprint?: string }

const OFF = / \(off\)$/;

function tapped(name: string): string {
  if (name === '(nothing)' || name === '') return 'a spot with nothing on it';
  if (name === '(area)') return 'the playing area';
  return `“${name.replace(OFF, '')}”`;
}

export function stepWords(step: AppStep, problems: ReadonlyMap<string, Pick<SessionProblem, 'fingerprint' | 'kind' | 'message' | 'name'>> = new Map()): StepWords {
  const kind = String(step[1]);
  const name = String(step[2] ?? '');
  const extra = step[3] == null ? '' : String(step[3]);
  const ms = Number.parseFloat(extra);
  switch (kind) {
    case 's': return { tone: 'screen', label: 'Screen', text: `Opened ${screenLabel(name)}` };
    case 't': return { tone: 'plain', label: 'Tap', text: `Tapped ${tapped(name)}` };
    case 'd': return {
      tone: 'bad', label: 'Tap, no effect', text: OFF.test(name) ? `Tapped ${tapped(name)}, which was switched off` : `Tapped ${tapped(name)}; nothing happened`,
    };
    case 'r': return { tone: 'bad', label: 'Angry taps', text: `Kept tapping ${tapped(name)} quickly` };
    case 'e': return { tone: 'plain', label: 'Game', text: humanize(name) };
    case 'a': return { tone: 'quiet', label: 'App', text: name === 'background' ? 'Left the app' : name === 'active' ? 'Came to the app' : humanize(name) };
    case 'n': return /^\d{3}$/.test(extra)
      ? { tone: 'bad', label: 'Server', text: `The server refused a request (${extra}): ${name}` }
      : /ms$/.test(extra) || (extra !== '' && Number.isFinite(ms))
        ? { tone: 'bad', label: 'Server', text: `The server took ${(ms / 1000).toFixed(1)} s to answer: ${name}` }
        : { tone: 'bad', label: 'Server', text: `The server did not answer: ${name}` };
    case 'l': return { tone: 'bad', label: 'Stuck', text: Number.isFinite(ms) ? `The app stood still for ${(ms / 1000).toFixed(1)} s` : 'The app stood still' };
    case 'p': {
      const p = problems.get(name.toLowerCase());
      return { tone: 'problem', label: 'Problem', text: p ? `${kindLabel(p.kind)}: ${problemTitle(p)}` : 'A problem was reported', fingerprint: p?.fingerprint };
    }
    default: return { tone: 'quiet', label: humanize(kind), text: name };
  }
}

/** Trail times count from the start of the session; next to a problem "how long before" says more. */
export function trailEnd(trail: AppStep[], at: string, sessionStartedAt: string | null): number {
  const last = trail.reduce((max, s) => Math.max(max, Number(s[0])), 0);
  const known = sessionStartedAt ? Date.parse(at) - Date.parse(sessionStartedAt) : NaN;
  // A corrected phone clock can put the problem before its own steps, or days after them.
  return known >= last && known - last < 10 * 60_000 ? known : last;
}

export function before(ms: number): string {
  return ms < 1000 ? 'at that moment' : `${duration(ms / 1000)} before`;
}

/** The session's steps plus the problems the steps do not mention (a crash is only known at the next start). */
export function sessionTimeline(steps: AppStep[], problems: SessionProblem[], startedAt: string): AppStep[] {
  const told = new Set(steps.filter((s) => s[1] === 'p').map((s) => String(s[2]).toLowerCase()));
  const start = Date.parse(startedAt);
  const missing = problems.filter((p) => !told.has(p.id)).map((p): AppStep => [Math.max(0, Date.parse(p.at) - start), 'p', p.id]);
  return missing.length ? [...steps, ...missing].sort((a, b) => Number(a[0]) - Number(b[0])) : steps;
}

export function sessionPlayer(s: Pick<AppSession, 'nickname' | 'userId' | 'install'>): string {
  return s.nickname ?? (s.userId ? `Player ${s.userId.slice(0, 8)}` : `Guest phone ${s.install.slice(0, 8)}`);
}
