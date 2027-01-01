// QuizBall Ads: the small pure rules the staff screens share. Money is whole cents on the wire and dollars on screen.

import type { AdsPacing, AdsPricing, AdsRateCard, AdsRateCardBody } from '@/types/ads';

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

/** The most a CPM may be: $500 per 1,000 viewable impressions. Far above any real rate; it catches a typo. */
export const MAX_RATE_CENTS = 50_000;
/** The most one goodwill credit may be. */
export const MAX_CREDIT_CENTS = 500_000;
/** The most a proposal may be priced at: $100,000, the server's own limit. */
export const MAX_PROPOSAL_CENTS = 10_000_000;

/** Why a typed CPM cannot be saved, or null when it can. */
export function rateProblem(text: string): string | null {
  const cents = dollarsToCents(text);
  if (cents === null) return AMOUNT_HINT;
  if (cents <= 0) return 'A CPM has to be more than $0.';
  if (cents > MAX_RATE_CENTS) return `A CPM cannot be more than ${usd(MAX_RATE_CENTS)}.`;
  return null;
}

// ── The limits of an order (`pricing`) and how the game paces delivery (`pacing`) ──
// Typed as text, like the CPMs: budgets in dollars, days as whole numbers, shares as percentages. The headroom is
// typed as the percentage above an even pace (15 for the stored 1.15).

/** The widest values this screen lets through. They catch a typo; the server has the last word. */
export const SETTING_LIMITS = {
  minBudgetCents: 100,
  maxBudgetCents: 100_000_000,
  maxDays: 365,
  leadDays: 30,
  horizonDays: 365,
  headroomPercent: 100,
  minSellablePercent: 10,
  maxMinChancePercent: 25,
} as const;

export type PricingText = Record<keyof AdsPricing, string>;
export type PacingText = Record<keyof AdsPacing, string>;

/** A share as the text of a percent field: 0.85 is "85", 0.025 is "2.5". */
const percentField = (share: number): string => String(Math.round(share * 10_000) / 100);
/** A typed percentage as a share, or null: digits with at most two decimals. */
function percentToShare(text: string): number | null {
  const t = text.trim().replace(/%$/, '').trim();
  return /^\d{1,3}(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) / 10_000 : null;
}
/** A typed whole number of days, or null. */
function wholeDays(text: string): number | null {
  const t = text.trim();
  return /^\d{1,4}$/.test(t) ? Number(t) : null;
}

export const pricingText = (p: AdsPricing): PricingText => ({
  minBudgetCents: centsToField(p.minBudgetCents),
  maxBudgetCents: centsToField(p.maxBudgetCents),
  minDays: String(p.minDays),
  maxDays: String(p.maxDays),
  leadDays: String(p.leadDays),
  horizonDays: String(p.horizonDays),
});

export const pacingText = (p: AdsPacing): PacingText => ({
  headroom: percentField(p.headroom - 1),
  sellableShare: percentField(p.sellableShare),
  minChance: percentField(p.minChance),
});

const DAYS_HINT = 'Type a whole number of days.';
const PERCENT_HINT = 'Type a percentage: 85 or 2.5.';

/** Why each typed limit cannot be saved; an empty object when all of them can. */
export function pricingProblems(text: PricingText): Partial<Record<keyof AdsPricing, string>> {
  const problems: Partial<Record<keyof AdsPricing, string>> = {};
  const L = SETTING_LIMITS;
  const min = dollarsToCents(text.minBudgetCents);
  const max = dollarsToCents(text.maxBudgetCents);
  if (min === null) problems.minBudgetCents = AMOUNT_HINT;
  else if (min < L.minBudgetCents) problems.minBudgetCents = `The smallest budget has to be at least ${usd(L.minBudgetCents)}.`;
  if (max === null) problems.maxBudgetCents = AMOUNT_HINT;
  else if (max > L.maxBudgetCents) problems.maxBudgetCents = `The largest budget cannot be more than ${usd(L.maxBudgetCents)}.`;
  else if (min !== null && max < min) problems.maxBudgetCents = 'The largest budget cannot be below the smallest.';

  const minDays = wholeDays(text.minDays);
  const maxDays = wholeDays(text.maxDays);
  const lead = wholeDays(text.leadDays);
  const horizon = wholeDays(text.horizonDays);
  if (minDays === null) problems.minDays = DAYS_HINT;
  else if (minDays < 1) problems.minDays = 'A campaign runs for at least 1 day.';
  if (maxDays === null) problems.maxDays = DAYS_HINT;
  else if (maxDays > L.maxDays) problems.maxDays = `A campaign cannot run longer than ${L.maxDays} days.`;
  else if (minDays !== null && maxDays < minDays) problems.maxDays = 'The longest campaign cannot be shorter than the shortest.';
  if (lead === null) problems.leadDays = DAYS_HINT;
  else if (lead > L.leadDays) problems.leadDays = `The notice cannot be more than ${L.leadDays} days.`;
  if (horizon === null) problems.horizonDays = DAYS_HINT;
  else if (horizon > L.horizonDays) problems.horizonDays = `Orders cannot be taken more than ${L.horizonDays} days ahead.`;
  // The first day is at least `lead` days away and the last at most `horizon`: the shortest campaign has to fit between.
  else if (lead !== null && minDays !== null && lead <= L.leadDays && minDays >= 1 && horizon < lead + minDays - 1) {
    problems.horizonDays = `With ${dayCount(lead)} of notice and a shortest campaign of ${dayCount(minDays)}, this has to be at least ${lead + minDays - 1}, or nothing can be booked.`;
  }
  return problems;
}

/** The typed limits as the server stores them, or null while any of them has a problem. */
export function pricingFrom(text: PricingText): AdsPricing | null {
  if (Object.keys(pricingProblems(text)).length > 0) return null;
  return {
    minBudgetCents: dollarsToCents(text.minBudgetCents)!,
    maxBudgetCents: dollarsToCents(text.maxBudgetCents)!,
    minDays: wholeDays(text.minDays)!,
    maxDays: wholeDays(text.maxDays)!,
    leadDays: wholeDays(text.leadDays)!,
    horizonDays: wholeDays(text.horizonDays)!,
  };
}

export function pacingProblems(text: PacingText): Partial<Record<keyof AdsPacing, string>> {
  const problems: Partial<Record<keyof AdsPacing, string>> = {};
  const L = SETTING_LIMITS;
  const headroom = percentToShare(text.headroom);
  const sellable = percentToShare(text.sellableShare);
  const chance = percentToShare(text.minChance);
  if (headroom === null) problems.headroom = PERCENT_HINT;
  else if (headroom * 100 > L.headroomPercent) problems.headroom = `The headroom cannot be more than ${L.headroomPercent}%.`;
  if (sellable === null) problems.sellableShare = PERCENT_HINT;
  else if (sellable * 100 < L.minSellablePercent || sellable > 1) problems.sellableShare = `The sellable share has to be between ${L.minSellablePercent}% and 100%.`;
  if (chance === null) problems.minChance = PERCENT_HINT;
  else if (chance * 100 > L.maxMinChancePercent) problems.minChance = `The lowest chance cannot be more than ${L.maxMinChancePercent}%.`;
  return problems;
}

export function pacingFrom(text: PacingText): AdsPacing | null {
  if (Object.keys(pacingProblems(text)).length > 0) return null;
  return {
    headroom: Math.round((1 + percentToShare(text.headroom)!) * 10_000) / 10_000,
    sellableShare: percentToShare(text.sellableShare)!,
    minChance: percentToShare(text.minChance)!,
  };
}

const dayCount = (days: number): string => `${days.toLocaleString('en-US')} ${days === 1 ? 'day' : 'days'}`;
const percent = (share: number): string => `${percentField(share)}%`;

type SettingGroup = 'pricing' | 'pacing';
/** Every editable setting: what it is called in the list of changes, and how its value is written there. */
const SETTING_FIELDS: Record<SettingGroup, ReadonlyArray<{ key: string; what: string; show: (v: number) => string }>> = {
  pricing: [
    { key: 'minBudgetCents', what: 'Smallest budget', show: usd },
    { key: 'maxBudgetCents', what: 'Largest budget', show: usd },
    { key: 'minDays', what: 'Shortest campaign', show: dayCount },
    { key: 'maxDays', what: 'Longest campaign', show: dayCount },
    { key: 'leadDays', what: 'Notice before the first day', show: dayCount },
    { key: 'horizonDays', what: 'How far ahead a campaign can end', show: dayCount },
  ],
  pacing: [
    { key: 'headroom', what: 'Pacing headroom', show: (v) => percent(v - 1) },
    { key: 'sellableShare', what: 'Sellable share of the forecast', show: percent },
    { key: 'minChance', what: 'Lowest chance of being shown', show: percent },
  ],
};
const SETTING_GROUPS = Object.keys(SETTING_FIELDS) as SettingGroup[];
type Numbers = Record<string, number>;
const numbers = (v: AdsPricing | AdsPacing | undefined): Numbers | undefined => v as Numbers | undefined;
// Two values this screen writes the same way are the same setting, so a stored 0.85004 that is shown as 85% is not
// listed as a change nobody made, and 85% to 85.01% still is one.
const sameSetting = (f: { show: (v: number) => string }, a: number | undefined, b: number | undefined): boolean => a !== undefined && b !== undefined && f.show(a) === f.show(b);

export const TIER_LETTERS = ['A', 'B', 'C'] as const;
export const tierLetter = (tier: number): string => TIER_LETTERS[tier] ?? '?';

export interface RateChange {
  /** What changed, in words: "Stadium boards, tier A CPM". */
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
      if (cents !== was.rates[tier]) changes.push({ what: `${was.name}, tier ${tierLetter(tier)} CPM`, from: usd(was.rates[tier]), to: usd(cents) });
    });
    if (next.enabled !== was.enabled) changes.push({ what: `${was.name}, on sale`, from: was.enabled ? 'Yes' : 'No', to: next.enabled ? 'Yes' : 'No' });
  }
  for (const next of after.markets) {
    const was = before.markets.find((m) => m.code === next.code);
    if (!was) continue;
    if (next.tier !== was.tier) changes.push({ what: `${was.name}, tier`, from: tierLetter(was.tier), to: tierLetter(next.tier) });
    if (next.enabled !== was.enabled) changes.push({ what: `${was.name}, on sale`, from: was.enabled ? 'Yes' : 'No', to: next.enabled ? 'Yes' : 'No' });
  }
  for (const group of SETTING_GROUPS) {
    const was = numbers(before.settings[group]);
    const next = numbers(after.settings?.[group]);
    if (!was || !next) continue;
    for (const f of SETTING_FIELDS[group]) {
      if (!sameSetting(f, was[f.key], next[f.key])) changes.push({ what: f.what, from: f.show(was[f.key]!), to: f.show(next[f.key]!) });
    }
  }
  return changes;
}

const sameRates = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * What a save sends: only the rows and settings this editor changed since the rate card was opened. The server
 * stores a row (and a setting such as `pricing`) whole, so inside one every value this editor did not touch is taken
 * from `stored` (the rate card as the server holds it at the moment of saving), not from what was on this screen. A
 * colleague's change is therefore only written over where this editor changed the very same value.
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
  const settings: Record<string, Numbers> = {};
  for (const group of SETTING_GROUPS) {
    const was = numbers(opened.settings[group]);
    const next = numbers(edited.settings?.[group]);
    if (!was || !next) continue;
    const fields = SETTING_FIELDS[group];
    if (fields.every((f) => sameSetting(f, was[f.key], next[f.key]))) continue;
    const now = numbers(stored.settings[group]) ?? was;
    settings[group] = Object.fromEntries(fields.map((f) => [f.key, sameSetting(f, was[f.key], next[f.key]) ? now[f.key] ?? was[f.key]! : next[f.key]!]));
  }
  if (Object.keys(settings).length > 0) body.settings = settings as AdsRateCardBody['settings'];
  return body;
}

/**
 * Why the limits about to be sent cannot be stored together. Each editor's own limits are checked as they are typed,
 * but a save joins them with what a colleague stored meanwhile, and two fine changes can contradict each other: one
 * raises the smallest budget, the other lowers the largest below it.
 */
export function settingConflicts(body: AdsRateCardBody): string[] {
  const { pricing, pacing } = body.settings ?? {};
  return [...Object.values(pricing ? pricingProblems(pricingText(pricing)) : {}), ...Object.values(pacing ? pacingProblems(pacingText(pacing)) : {})];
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
      if (cents !== was.rates[tier] && now.rates[tier] !== was.rates[tier]) whats.push(`${was.name}, tier ${tierLetter(tier)} CPM`);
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
  for (const group of SETTING_GROUPS) {
    const was = numbers(opened.settings[group]);
    const now = numbers(stored.settings[group]);
    const next = numbers(edited.settings?.[group]);
    if (!was || !now || !next) continue;
    for (const f of SETTING_FIELDS[group]) {
      if (!sameSetting(f, was[f.key], next[f.key]) && !sameSetting(f, was[f.key], now[f.key])) whats.push(f.what);
    }
  }
  return whats;
}

/**
 * How much of a week's sellable audience orders already plan to use, in five steps: 0 nothing planned, 4 all of it
 * (or more: orders may plan past it, and the part of their budget that finds no audience is returned).
 */
export function fullness(planned: number, sellable: number): 0 | 1 | 2 | 3 | 4 {
  if (planned <= 0) return 0;
  if (sellable <= 0) return 4;
  const f = planned / sellable;
  return f >= 1 ? 4 : f < 0.34 ? 1 : f < 0.67 ? 2 : 3;
}

/** Planned impressions as a share of what can be sold, 0 to 1; 0 when nothing can be sold. */
export const fillShare = (planned: number, sellable: number): number => (sellable > 0 && planned > 0 ? Math.min(1, planned / sellable) : 0);

/** A count short enough for a table cell: 950, 1.2k, 12.4k, 124k, 1.2M. */
export function compact(value: number): string {
  const v = Math.max(0, Math.round(value));
  if (v < 1000) return String(v);
  const short = (x: number, unit: string) => `${x >= 99.95 ? Math.round(x) : Math.round(x * 10) / 10}${unit}`;
  return v < 999_500 ? short(v / 1000, 'k') : short(v / 1_000_000, 'M');
}

/** How many days a campaign runs, first and last day included; null when a date is missing or they are the wrong way round. */
export function flightDays(startsOn: string | null | undefined, endsOn: string | null | undefined): number | null {
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!startsOn || !endsOn || !day.test(startsOn) || !day.test(endsOn)) return null;
  const days = Math.round((Date.parse(`${endsOn}T00:00:00Z`) - Date.parse(`${startsOn}T00:00:00Z`)) / 86_400_000) + 1;
  return Number.isFinite(days) && days >= 1 ? days : null;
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
  'The category is allowed in every country of the order (betting, alcohol, tobacco, crypto and political ads are blocked everywhere).',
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
