// QuizBall Ads: the small pure rules the staff screens share. Money is whole cents on the wire and dollars on screen.

import type { AdsRateCard, AdsRateCardBody } from '@/types/ads';

/** Cents as dollars: "$1,250", or "$12.50" when there are cents. */
export function usd(cents: number | null | undefined): string {
  if (cents == null || !Number.isFinite(cents)) return '—';
  const whole = Math.round(cents);
  const sign = whole < 0 ? '−' : '';
  const abs = Math.abs(whole);
  return `${sign}$${(abs / 100).toLocaleString('en-US', { minimumFractionDigits: abs % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

/** Cents as the text of a dollar field: "32" or "12.50". */
export function centsToField(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/** What to tell someone whose amount could not be read. A comma is only ever a thousands mark here, never the cents. */
export const AMOUNT_HINT = 'Type an amount in dollars, with a point for the cents: 24, 12.50 or 1,250.';

/**
 * What a person typed in a dollar field, as whole cents. Null when it is not a plain amount: empty, negative,
 * letters, more than two decimals (which would not be whole cents), or commas anywhere but between groups of three
 * digits. So "1,250.50" is $1,250.50, and "12,50" is refused: it must never be read as $1,250.
 */
export function dollarsToCents(text: string): number | null {
  const typed = text.trim().replace(/^\$/, '');
  if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/.test(typed)) return null;
  const t = typed.replace(/,/g, '');
  const [whole, frac = ''] = t.split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** The most a rate may be: $500 per 1,000 viewable impressions. Far above any real rate; it catches a typo. */
export const MAX_RATE_CENTS = 50_000;
/** The most one goodwill credit may be. */
export const MAX_CREDIT_CENTS = 500_000;
/** The most a proposal may be priced at: $100,000, the server's own limit. */
export const MAX_PROPOSAL_CENTS = 10_000_000;

/** Why a typed rate cannot be saved, or null when it can. */
export function rateProblem(text: string): string | null {
  const cents = dollarsToCents(text);
  if (cents === null) return AMOUNT_HINT;
  if (cents <= 0) return 'A rate has to be more than $0.';
  if (cents > MAX_RATE_CENTS) return `A rate cannot be more than ${usd(MAX_RATE_CENTS)}.`;
  return null;
}

export const TIER_LETTERS = ['A', 'B', 'C'] as const;
export const tierLetter = (tier: number): string => TIER_LETTERS[tier] ?? '?';

export interface RateChange {
  /** What changed, in words: "Stadium boards, tier A rate". */
  what: string;
  from: string;
  to: string;
}

/** What saving would change, one line per value, and nothing for what stayed the same. */
export function rateCardChanges(before: AdsRateCard, after: AdsRateCardBody): RateChange[] {
  const changes: RateChange[] = [];
  for (const next of after.placements) {
    const was = before.placements.find((p) => p.id === next.id);
    if (!was) continue;
    next.rates.forEach((cents, tier) => {
      if (cents !== was.rates[tier]) changes.push({ what: `${was.name}, tier ${tierLetter(tier)} rate`, from: usd(was.rates[tier]), to: usd(cents) });
    });
    if (next.enabled !== was.enabled) changes.push({ what: `${was.name}, on sale`, from: was.enabled ? 'Yes' : 'No', to: next.enabled ? 'Yes' : 'No' });
  }
  for (const next of after.markets) {
    const was = before.markets.find((m) => m.code === next.code);
    if (!was) continue;
    if (next.tier !== was.tier) changes.push({ what: `${was.name}, tier`, from: tierLetter(was.tier), to: tierLetter(next.tier) });
    if (next.enabled !== was.enabled) changes.push({ what: `${was.name}, on sale`, from: was.enabled ? 'Yes' : 'No', to: next.enabled ? 'Yes' : 'No' });
  }
  return changes;
}

const sameRates = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * What a save sends: only the rows this editor changed since the rate card was opened. The server stores a row
 * whole, so inside such a row every value this editor did not touch is taken from `stored` (the rate card as the
 * server holds it at the moment of saving), not from what was on this screen. A colleague's change is therefore
 * only written over where this editor changed the very same value.
 */
export function changedRows(opened: AdsRateCard, edited: AdsRateCardBody, stored: AdsRateCard = opened): AdsRateCardBody {
  const body: AdsRateCardBody = { placements: [], markets: [] };
  for (const next of edited.placements) {
    const was = opened.placements.find((p) => p.id === next.id);
    if (!was || (sameRates(was.rates, next.rates) && was.enabled === next.enabled)) continue;
    const now = stored.placements.find((p) => p.id === next.id) ?? was;
    body.placements.push({
      id: next.id,
      rates: next.rates.map((cents, tier) => (cents !== was.rates[tier] ? cents : now.rates[tier]!)) as [number, number, number],
      enabled: next.enabled !== was.enabled ? next.enabled : now.enabled,
    });
  }
  for (const next of edited.markets) {
    const was = opened.markets.find((m) => m.code === next.code);
    if (!was || (was.tier === next.tier && was.enabled === next.enabled)) continue;
    const now = stored.markets.find((m) => m.code === next.code) ?? was;
    body.markets.push({ code: next.code, tier: next.tier !== was.tier ? next.tier : now.tier, enabled: next.enabled !== was.enabled ? next.enabled : now.enabled });
  }
  return body;
}

/**
 * The values this editor changed that someone else also changed on the server after this screen read them, in the
 * same words as the list of changes. Saving writes this editor's value over theirs for exactly these.
 */
export function changedElsewhere(opened: AdsRateCard, stored: AdsRateCard, edited: AdsRateCardBody): string[] {
  const whats: string[] = [];
  for (const next of edited.placements) {
    const was = opened.placements.find((p) => p.id === next.id);
    const now = stored.placements.find((p) => p.id === next.id);
    if (!was || !now) continue;
    next.rates.forEach((cents, tier) => {
      if (cents !== was.rates[tier] && now.rates[tier] !== was.rates[tier]) whats.push(`${was.name}, tier ${tierLetter(tier)} rate`);
    });
    if (next.enabled !== was.enabled && now.enabled !== was.enabled) whats.push(`${was.name}, on sale`);
  }
  for (const next of edited.markets) {
    const was = opened.markets.find((m) => m.code === next.code);
    const now = stored.markets.find((m) => m.code === next.code);
    if (!was || !now) continue;
    if (next.tier !== was.tier && now.tier !== was.tier) whats.push(`${was.name}, tier`);
    if (next.enabled !== was.enabled && now.enabled !== was.enabled) whats.push(`${was.name}, on sale`);
  }
  return whats;
}

/** How full a country's week is, in five steps: 0 nothing sold, 4 sold out. */
export function fullness(sold: number, capacity: number): 0 | 1 | 2 | 3 | 4 {
  if (capacity <= 0 || sold <= 0) return 0;
  const f = sold / capacity;
  return f >= 1 ? 4 : f < 0.34 ? 1 : f < 0.67 ? 2 : 3;
}

const MARKET_NAMES: Record<string, string> = {
  tr: 'Türkiye', br: 'Brazil', gb: 'United Kingdom', es: 'Spain', ar: 'Argentina', us: 'United States', in: 'India', ge: 'Georgia', de: 'Germany', row: 'Every other country',
};
/** A market code as a country name; an unknown code is shown as it is. */
export const marketName = (code: string | null | undefined): string => (code ? MARKET_NAMES[code.toLowerCase()] ?? code.toUpperCase() : '—');
/** The markets an invite link can be made for: a company's main country, so not "every other country". */
export const INVITE_MARKETS = Object.keys(MARKET_NAMES).filter((c) => c !== 'row');

const PLACEMENT_NAMES: Record<string, string> = {
  boards: 'Stadium boards', queue: 'Matchmaking screen', result: 'Full-time card', daily: 'Daily game partner', home: 'Home billboard', tifo: 'Kick-off tifo',
};
export const PLACEMENT_IDS = Object.keys(PLACEMENT_NAMES);
export const placementName = (id: string, given?: string | null): string => given || PLACEMENT_NAMES[id] || id;
/** Card placements carry a headline, a line, a code and a link next to the brand. */
export const isCardPlacement = (id: string): boolean => ['queue', 'result', 'daily', 'home'].includes(id);

/** A board line's share of the eight-slot loop, in words. */
export function slotsLabel(slots: number): string {
  if (slots >= 8) return 'takeover, all 8 slots';
  if (slots === 4) return 'half the loop';
  return slots === 1 ? 'one slot' : `${slots} slots`;
}

const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayYearFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** "5 Jan" from a date or a timestamp; a dash when there is none or it cannot be read. */
export function shortDay(iso: string | null | undefined, withYear = false): string {
  if (!iso) return '—';
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00Z` : iso);
  return Number.isNaN(date.getTime()) ? '—' : (withYear ? dayYearFormat : dayFormat).format(date);
}

/** An http(s) address as a link target, or null: what an advertiser typed is never trusted as a link. */
export function safeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** A hex colour as given, or the fallback: a creative's colours go into a style, so only a plain hex gets there. */
export function safeHex(raw: string | null | undefined, fallback: string): string {
  return raw && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw.trim()) ? raw.trim() : fallback;
}

/** The reasons a reviewer most often sends an order back with. */
export const REJECT_REASONS = [
  'The creative shows a club crest, kit or player without a licence.',
  'The words are too small to read on a phone board.',
  'This product category is not accepted.',
  'The claim cannot be checked. Please reword it.',
  'The link does not match the advertiser.',
] as const;

export const REVIEW_CHECKS = [
  'The category is allowed in every country booked (betting, alcohol, tobacco, crypto and political ads are blocked everywhere).',
  'No crest, kit, player photo or competition mark without a licence on file.',
  'Readable on a phone board: the name fills at least half the panel height.',
  'The link goes to the advertiser’s own site, and the offer code works.',
] as const;

const WANT_LABELS: Record<string, string> = {
  cup: 'A sponsored cup or event', pack: 'A brand question pack', kit: 'A kit drop', tifo: 'Kick-off tifo', show: 'The Monday live show (Georgia)', year: 'A season-long partnership',
};
/** What a lead ticked on the request form, in words; anything else is shown as written. */
export const wantLabel = (key: string): string => WANT_LABELS[key] ?? key;

/** One proposal line per row of the composer; empty rows are dropped. */
export const proposalItems = (text: string): string[] => text.split('\n').map((row) => row.trim()).filter(Boolean);
