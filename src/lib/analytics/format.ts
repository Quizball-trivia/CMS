import { countryLabel, gameLabel } from '@/lib/audience-labels';
import type { TileValue } from './types';

const TZ = 'Asia/Tbilisi';

/** PostHog's series palette, in order. */
export const PALETTE = [
  '#1d4aff', '#621da6', '#42827e', '#ce0e74', '#f14f58', '#7c440e', '#529a0a', '#0476fb',
  '#fe729e', '#35416b', '#41cbc4', '#b64b02', '#e4a604', '#a56eff', '#30d5c8',
];

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

export function formatNumber(v: TileValue): string {
  if (v == null || v === '') return '—';
  if (typeof v === 'number') return nf.format(v);
  const n = Number(v);
  return Number.isFinite(n) && /^-?\d+(\.\d+)?$/.test(v) ? nf.format(n) : v;
}

/** Cell text: game ids and country codes get readable names, ISO days stay ISO, numbers get separators. */
export function formatCell(column: string, v: TileValue): string {
  if (v == null) return '—';
  if ((column === 'game' || column === 'first_game' || column === 'mode') && typeof v === 'string') {
    if (v.startsWith('freecroco:')) return `Freecroco · ${gameLabel(v.slice('freecroco:'.length))}`;
    return gameLabel(v);
  }
  // Some tiles return ISO codes, others names already (e.g. "Türkiye"); only codes need a label.
  if (column === 'country' && typeof v === 'string') return /^[A-Za-z]{2}$/.test(v) ? countryLabel(v.toUpperCase()) : v;
  return formatNumber(v);
}

const dayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const monthFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'short', year: 'numeric' });

/** Axis label for an x value: 2026-11-24 → 24 Nov, month buckets → Nov 2026. */
export function formatX(column: string, v: TileValue): string {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const d = new Date(`${v}T00:00:00Z`);
    return column === 'month' ? monthFmt.format(d) : dayFmt.format(d);
  }
  return formatCell(column, v);
}

const fullFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

export function georgiaDateTime(iso: string): string {
  return `${fullFmt.format(new Date(iso))} (Georgia)`;
}

/** "5 hours ago", like PostHog; day-precision values say "today" / "3 days ago". */
export function relativeTime(iso: string, dayPrecision = false, now = Date.now()): string {
  if (dayPrecision) {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(now));
    const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${iso.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    return relativeUnits(days * 86_400);
  }
  return relativeUnits(Math.max(0, (now - Date.parse(iso)) / 1000));
}

function relativeUnits(seconds: number): string {
  const units: [number, string][] = [[31_536_000, 'year'], [2_592_000, 'month'], [86_400, 'day'], [3_600, 'hour'], [60, 'minute']];
  for (const [size, name] of units) {
    const n = Math.floor(seconds / size);
    if (n >= 1) return `${n} ${name}${n === 1 ? '' : 's'} ago`;
  }
  return 'just now';
}

const AVATAR = ['#E0533D', '#9FDFC2', '#D7E36A', '#D9488F', '#D6B0EA', '#8E9BE0', '#A68F5E', '#5BC0C9', '#7A2E52', '#4FA3C7'];

/** Initial-avatar colour, stable per label (the Persons table and the person page share it). */
export function avatarColor(s: string): string {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR[h % AVATAR.length];
}
