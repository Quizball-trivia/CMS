import { gameLabel } from '@/lib/audience-labels';
import type { ActivityEntry } from '@/services/admin-persons.service';
import type { PersonEvent, PropValue } from './types';

const TZ = 'Asia/Tbilisi';

/** Labels for the database journey types (same set as the old journey page). */
export const DB_TYPE_LABELS: Record<string, string> = {
  account_created: 'Account created',
  guest_journey_started: 'Guest journey started',
  converted_to_account: 'Converted to account',
  match: 'Match',
  daily_challenge: 'Daily challenge',
  squad_spin: 'Squad Spin',
  trivia_mines: 'Trivia Mines',
  free_kicks: 'Free Kicks',
  road_to_goal: 'Road to Goal',
  guess_the_goal: 'Guess the Goal',
  ultimo: 'Último',
  name_chain: 'Name Chain',
  coins: 'Coins',
  weekend_league: 'Weekend League',
  orshabatoba: 'ორშაბათობა',
};

const EVENT_LABELS: Record<string, string> = { $pageview: 'Page view', $identify: 'Signed in', $web_vitals: 'Web vitals' };

export function humanize(name: string): string {
  const s = name.replace(/^\$/, '').replace(/[_-]+/g, ' ').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : name;
}

export function eventLabel(event: string): string {
  return EVENT_LABELS[event] ?? humanize(event);
}

export function activityLabel(type: string): string {
  return DB_TYPE_LABELS[type] ?? humanize(type);
}

export function activitySummary(type: string, meta: Record<string, unknown>): string {
  const parts: string[] = [];
  if (type === 'match') {
    parts.push(String(meta.variant ?? meta.mode ?? ''));
    if (meta.placement != null) parts.push(`placement ${meta.placement}`);
    if (meta.points != null) parts.push(`${meta.points} pts`);
  } else if (type === 'coins') {
    parts.push(String(meta.event ?? ''));
    if (meta.delta != null) parts.push(`${Number(meta.delta) > 0 ? '+' : ''}${meta.delta} coins`);
    if (meta.reason) parts.push(String(meta.reason));
  } else {
    if (meta.game) parts.push(gameLabel(String(meta.game)));
    if (meta.challenge) parts.push(String(meta.challenge));
    if (meta.stake != null) parts.push(`stake ${meta.stake}`);
    if (meta.payout != null) parts.push(`payout ${meta.payout}`);
    if (meta.status) parts.push(String(meta.status));
    if (meta.score != null) parts.push(`score ${meta.score}`);
    if (meta.points != null) parts.push(`${meta.points} pts`);
    if (meta.correct != null) parts.push(meta.correct ? 'correct' : 'wrong');
    if (meta.country) parts.push(String(meta.country));
    if (meta.first_mode) parts.push(gameLabel(String(meta.first_mode)));
    if (meta.link_type) parts.push(String(meta.link_type));
  }
  return parts.filter(Boolean).join(' · ');
}

export function formatPropValue(v: PropValue): string {
  if (v == null) return '—';
  return String(v);
}

/** Page views say where; other events show up to three of their own (non-$) properties, else the page they fired on. */
export function eventSummary(e: PersonEvent): string {
  if (e.event !== '$pageview') {
    const own = Object.entries(e.props).filter(([k, v]) => !k.startsWith('$') && v != null && v !== '').slice(0, 3);
    if (own.length) return own.map(([k, v]) => `${k}: ${truncate(formatPropValue(v), 40)}`).join(' · ');
  }
  return e.path ?? '';
}

function truncate(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

export type FeedSource = 'db' | 'web' | 'server';
export interface FeedItem {
  key: string;
  at: string;
  source: FeedSource;
  type: string;
  label: string;
  summary: string;
  color: string;
  /** The tracked event behind the row, for its properties. */
  event?: PersonEvent;
}

const ACCOUNT_TYPES = new Set(['account_created', 'converted_to_account', 'guest_journey_started', '$identify']);

export function feedColor(type: string): string {
  if (ACCOUNT_TYPES.has(type)) return '#389E0D';
  if (type === 'match') return '#1d4aff';
  if (type === 'coins') return '#D48806';
  if (type === '$pageview') return '#5B5E6B';
  if (type === '$web_vitals') return '#08979C';
  if (type.startsWith('$')) return '#7A2E52';
  return DB_TYPE_LABELS[type] ? '#531DAB' : '#C41D7F';
}

/** Database journey + tracked events in one list, newest first. */
export function buildFeed(
  activity: (ActivityEntry & { asGuest?: boolean })[], events: PersonEvent[], opts: { hidePageviews?: boolean } = {},
): FeedItem[] {
  const items: FeedItem[] = [];
  activity.forEach((a, i) => {
    const summary = activitySummary(a.type, a.meta);
    items.push({
      key: `db:${i}:${a.at}:${a.type}`, at: a.at, source: 'db', type: a.type,
      label: activityLabel(a.type), summary: a.asGuest ? `as guest${summary ? ` · ${summary}` : ''}` : summary,
      color: feedColor(a.type),
    });
  });
  for (const e of events) {
    if (opts.hidePageviews && e.event === '$pageview') continue;
    items.push({
      key: `ev:${e.source}:${e.id}`, at: e.at, source: e.source, type: e.event,
      label: eventLabel(e.event), summary: eventSummary(e), color: feedColor(e.event), event: e,
    });
  }
  return items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

const dayKeyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const dayPartsFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** YYYY-MM-DD of the Georgia calendar day. */
export function georgiaDay(iso: string): string {
  return dayKeyFmt.format(new Date(iso));
}

export function georgiaTime(iso: string): string {
  return timeFmt.format(new Date(iso));
}

/** 2026-11-30 → "Mon, 30 Nov 2026"; with weekday false → "30 Nov 2026". */
export function dayLabel(day: string, weekday = true): string {
  const p = Object.fromEntries(dayPartsFmt.formatToParts(new Date(`${day.slice(0, 10)}T00:00:00Z`)).map((x) => [x.type, x.value]));
  const date = `${p.day} ${p.month} ${p.year}`;
  return weekday ? `${p.weekday}, ${date}` : date;
}

export interface FeedDay { day: string; label: string; items: FeedItem[] }

/** Consecutive items (already newest first) under their Georgia day. */
export function groupByDay(items: FeedItem[]): FeedDay[] {
  const out: FeedDay[] = [];
  for (const item of items) {
    const day = georgiaDay(item.at);
    const last = out[out.length - 1];
    if (last && last.day === day) last.items.push(item);
    else out.push({ day, label: dayLabel(day), items: [item] });
  }
  return out;
}

/** Own properties first, then PostHog's $ ones, each alphabetical; the search matches keys and values. */
export function sortedProperties(props: Record<string, PropValue>, search = ''): [string, PropValue][] {
  const q = search.trim().toLowerCase();
  return Object.entries(props)
    .filter(([k, v]) => !q || k.toLowerCase().includes(q) || (v != null && String(v).toLowerCase().includes(q)))
    .sort(([a], [b]) => {
      const da = a.startsWith('$');
      const db = b.startsWith('$');
      if (da !== db) return da ? 1 : -1;
      return a.localeCompare(b);
    });
}

export function winRate(wins: number, matches: number): string {
  return matches > 0 ? `${Math.round((wins / matches) * 100)}%` : '—';
}

/** Stripe's zero-decimal currencies: amounts are whole units. Everything else (ISK and UGX included) is ×100. */
const ZERO_DECIMAL = new Set(['bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf', 'vnd', 'vuv', 'xaf', 'xof', 'xpf']);

/** A stored Stripe amount in its own currency ("usd" 998 → $9.98, "jpy" 1500 → ¥1,500); an unknown code is "9.98 XYZ". */
export function formatMoney(cents: number, currency: string): string {
  try {
    const units = ZERO_DECIMAL.has(currency.toLowerCase()) ? cents : cents / 100;
    // Intl shows some currencies (HUF) without decimals; a charge that has them keeps them.
    const exact = Number.isInteger(units) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase(), ...exact }).format(units);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
  }
}

/** Avatar hosts the CMS may load: generated avatars, sign-in providers and our own site. Others leak the admin's IP. */
const AVATAR_HOSTS = [/^api\.dicebear\.com$/, /(^|\.)googleusercontent\.com$/, /(^|\.)quizball\.io$/,
  /^platform-lookaside\.fbsbx\.com$/, /^graph\.facebook\.com$/];
export function trustedAvatar(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && AVATAR_HOSTS.some((h) => h.test(u.hostname)) ? url : null;
  } catch {
    return null;
  }
}
