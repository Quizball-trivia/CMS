// QuizBall Ads, staff side (`/admin/ads`). These endpoints are not in the generated OpenAPI spec, so they go through
// the shared `apiClient` (bearer token, 401 refresh, `ApiClientError`) with hand-written types, as `hq-api.ts` does.
//
// Each answer is read field by field, by the backend's own wire names (`src/modules/ads` in quizball-backend:
// camelCase objects, every list under its own key). A missing value becomes a zero, an empty string or null so a
// screen never crashes, but no second spelling or wrapper is tried: a renamed field must show as a gap on the screen.

import { apiClient } from '@/services/api-client';
import type {
  AdsAdvertiser, AdsAdvertiserStatus, AdsCampaignLine, AdsCard, AdsCell, AdsCreative, AdsCreditGranted, AdsInventory, AdsInventorySnapshot, AdsInvite, AdsInviteBody, AdsInviteCreated,
  AdsLead, AdsLeadStage, AdsOverview, AdsProposalBody, AdsQueueItem, AdsRateCard, AdsRateCardBody, AdsTopupPaid, AdsRateMarket, AdsRatePlacement, AdsSettings, AdsTopup, AdsTopupStatus,
} from '@/types/ads';

const BASE = '/admin/ads';

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : fallback);
const numOrNull = (v: unknown): number | null => (v == null || v === '' ? null : Number.isFinite(num(v, NaN)) ? num(v) : null);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
/** An array of objects (`[]` for anything else). List endpoints wrap theirs: `list(obj(answer).campaigns)`. */
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.map(obj) : []);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

function readOverview(v: unknown): AdsOverview {
  const o = obj(v);
  return { bookedCents: num(o.bookedCents), spentCents30: num(o.spentCents30), boardSellThrough: num(o.boardSellThrough), queueCount: num(o.queueCount), newLeads: num(o.newLeads), advertisers: num(o.advertisers) };
}

function readCreative(v: unknown): AdsCreative | null {
  if (!v || typeof v !== 'object') return null;
  const o = obj(v);
  const spec = obj(o.spec);
  return { id: str(o.id), name: str(o.name), spec: { text: str(spec.text), line: str(spec.line), bg: str(spec.bg), fg: str(spec.fg) }, imageUrl: strOrNull(o.imageUrl) };
}

function readCard(v: unknown): AdsCard | null {
  const o = obj(v);
  const card = { headline: str(o.headline), line: str(o.line), code: str(o.code), url: str(o.url) };
  return card.headline || card.line || card.code || card.url ? card : null;
}

function readLine(v: Raw): AdsCampaignLine {
  return { id: str(v.id), placementId: str(v.placementId) };
}

function readCell(v: Raw): AdsCell {
  return {
    placementId: str(v.placementId), market: str(v.market), cpmCents: num(v.cpmCents), budgetCents: num(v.budgetCents),
    plannedImpressions: num(v.plannedImpressions), impressions: num(v.impressions), spentCents: num(v.spentCents),
  };
}

/**
 * An order in review: `{campaign, advertiser: {id, name, status}, lines, creative, cells, limited, …}`. The contract
 * puts the budget, the dates, the planned impressions and the blended CPM on the item, and the campaign object
 * carries the same fields: each is read from the item, and from the campaign when the item does not have it.
 */
function readQueueItem(v: Raw): AdsQueueItem {
  const c = obj(v.campaign);
  const advertiser = obj(v.advertiser);
  const own = (key: string): unknown => v[key] ?? c[key];
  return {
    id: str(c.id),
    name: str(c.name),
    advertiser: { id: str(advertiser.id), name: str(advertiser.name), status: oneOf<AdsAdvertiserStatus>(advertiser.status, ['pending', 'active', 'blocked'], 'pending') },
    lines: list(v.lines).map(readLine),
    markets: strings(c.markets),
    startsOn: strOrNull(own('startsOn')),
    endsOn: strOrNull(own('endsOn')),
    budgetCents: num(own('budgetCents')),
    creditCents: numOrNull(c.creditCents),
    cashCents: numOrNull(c.cashCents),
    plannedImpressions: num(own('plannedImpressions')),
    blendedCpmCents: num(own('blendedCpmCents')),
    limited: own('limited') === true,
    cells: list(v.cells).map(readCell),
    submittedAt: strOrNull(c.submittedAt),
    creative: readCreative(v.creative),
    card: readCard(c.card),
  };
}

function readInventory(v: unknown): AdsInventory {
  const o = obj(v);
  const weeks = strings(o.weeks);
  // One number per week: a short row is padded with zeros, so every row has a cell under every week.
  const perWeek = (v: unknown): number[] => {
    const given = Array.isArray(v) ? v.map((n) => num(n)) : [];
    return weeks.map((_, i) => given[i] ?? 0);
  };
  return {
    weeks,
    rows: list(o.rows).map((r) => ({ market: str(r.market), name: str(r.name), cpmCents: num(r.cpmCents), forecast: perWeek(r.forecast), planned: perWeek(r.planned) })),
  };
}

/** One row of `GET /advertisers`: the company, plus `market`, `ownerEmail`, `bookedCents`, `spentCents`, `balance` and the pilot credit still to come. */
function readAdvertiser(v: Raw): AdsAdvertiser {
  const balance = obj(v.balance);
  return {
    id: str(v.id),
    name: str(v.name),
    status: oneOf<AdsAdvertiserStatus>(v.status, ['pending', 'active', 'blocked'], 'pending'),
    country: strOrNull(v.country),
    market: strOrNull(v.market),
    industry: strOrNull(v.industry),
    website: strOrNull(v.website),
    bookedCents: num(v.bookedCents),
    spentCents: num(v.spentCents),
    ownerEmail: strOrNull(v.ownerEmail),
    cashCents: num(balance.cashCents),
    creditCents: num(balance.creditCents),
    pendingPilotCreditCents: num(v.pendingPilotCreditCents),
    createdAt: strOrNull(v.createdAt),
    verifiedAt: strOrNull(v.verifiedAt),
  };
}

function readInvite(v: Raw): AdsInvite {
  const brand = v.brand && typeof v.brand === 'object' ? obj(v.brand) : null;
  return {
    id: str(v.id),
    slug: str(v.slug),
    company: str(v.company),
    market: str(v.market),
    creditCents: num(v.creditCents),
    brand: brand && { text: str(brand.text), line: str(brand.line), bg: str(brand.bg), fg: str(brand.fg) },
    url: strOrNull(v.url),
    createdAt: strOrNull(v.createdAt),
    openedAt: strOrNull(v.openedAt),
    advertiserId: strOrNull(v.advertiserId),
  };
}

function readLead(v: Raw): AdsLead {
  return {
    id: str(v.id),
    advertiserId: strOrNull(v.advertiserId),
    company: str(v.company),
    email: str(v.email),
    wants: strings(v.wants),
    budget: str(v.budget),
    notes: str(v.notes),
    stage: oneOf<AdsLeadStage>(v.stage, ['new', 'proposal', 'won', 'lost'], 'new'),
    createdAt: strOrNull(v.createdAt),
  };
}

function readTopup(v: Raw): AdsTopup {
  return {
    id: str(v.id),
    advertiserId: strOrNull(v.advertiserId),
    advertiserName: strOrNull(v.advertiserName),
    amountCents: num(v.amountCents),
    method: oneOf(v.method, ['card', 'bank'] as const, 'bank'),
    status: oneOf<AdsTopupStatus>(v.status, ['pending', 'paid', 'cancelled'], 'pending'),
    reference: str(v.reference),
    createdAt: strOrNull(v.createdAt),
  };
}

function readPlacement(v: Raw): AdsRatePlacement {
  const rates = Array.isArray(v.rates) ? v.rates : [];
  return {
    id: str(v.id),
    name: str(v.name) || str(v.id),
    kind: oneOf(v.kind, ['board', 'card', 'custom'] as const, 'card'),
    mode: oneOf(v.mode, ['self', 'assist'] as const, 'self'),
    base: str(v.base),
    coverage: num(v.coverage, 1),
    rates: [num(rates[0]), num(rates[1]), num(rates[2])],
    freq: num(v.freq),
    enabled: v.enabled !== false,
  };
}

function readMarket(v: Raw): AdsRateMarket {
  return { code: str(v.code), name: str(v.name) || str(v.code).toUpperCase(), tier: num(v.tier), enabled: v.enabled !== false };
}

const BASE_KEYS = ['board', 'kickoff', 'queue', 'result', 'daily', 'home'];
/** The traffic the prices are built on: `{asOf, source, visitors7, visitors30, views7, views30, bases: {board, …}, …}`. */
function readSnapshot(v: unknown): AdsInventorySnapshot | null {
  if (!v || typeof v !== 'object') return null;
  const o = obj(v);
  const nested = obj(o.bases);
  const bases: Record<string, number> = {};
  for (const key of BASE_KEYS) {
    const value = numOrNull(nested[key]);
    if (value !== null) bases[key] = value;
  }
  return {
    visitors7: numOrNull(o.visitors7),
    visitors30: numOrNull(o.visitors30),
    views7: numOrNull(o.views7),
    views30: numOrNull(o.views30),
    bases,
    readAt: strOrNull(o.asOf),
    source: o.source === 'snapshot' || o.source === 'fallback' ? o.source : null,
  };
}

const given = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : null);

/** The settings, each only when the server sent it: a setting that is missing is shown as missing, not as zeros. */
function readSettings(v: unknown): AdsSettings {
  const o = obj(v);
  const settings: AdsSettings = {};
  const loop = given(o.loop);
  if (loop) settings.loop = { slots: num(loop.slots), seconds: num(loop.seconds), sponsorSlots: num(loop.sponsorSlots) };
  const pricing = given(o.pricing);
  if (pricing) {
    settings.pricing = {
      minBudgetCents: num(pricing.minBudgetCents), maxBudgetCents: num(pricing.maxBudgetCents), minDays: num(pricing.minDays), maxDays: num(pricing.maxDays),
      leadDays: num(pricing.leadDays), horizonDays: num(pricing.horizonDays),
    };
  }
  const pacing = given(o.pacing);
  if (pacing) settings.pacing = { headroom: num(pacing.headroom), sellableShare: num(pacing.sellableShare), minChance: num(pacing.minChance) };
  const credits = given(o.credits);
  if (credits) settings.credits = { pilotDefaultCents: num(credits.pilotDefaultCents), matchCapCents: num(credits.matchCapCents), validDays: num(credits.validDays) };
  const estimate = given(o.estimate);
  if (estimate) settings.estimate = { low: num(estimate.low), high: num(estimate.high), inViewRate: num(estimate.inViewRate) };
  if (Array.isArray(o.blockedIndustries)) settings.blockedIndustries = strings(o.blockedIndustries);
  return settings;
}

function readRateCard(v: unknown): AdsRateCard {
  const o = obj(v);
  return {
    placements: list(o.placements).map(readPlacement),
    markets: list(o.markets).map(readMarket),
    settings: readSettings(o.settings),
    inventory: readSnapshot(o.inventory),
  };
}

export const adsApi = {
  async overview(signal?: AbortSignal): Promise<AdsOverview> {
    return readOverview(await apiClient.get<unknown>(`${BASE}/overview`, undefined, signal));
  },
  async queue(signal?: AbortSignal): Promise<AdsQueueItem[]> {
    return list(obj(await apiClient.get<unknown>(`${BASE}/queue`, undefined, signal)).campaigns).map(readQueueItem);
  },
  approve(campaignId: string): Promise<unknown> {
    return apiClient.post(`${BASE}/campaigns/${encodeURIComponent(campaignId)}/approve`);
  },
  reject(campaignId: string, reason: string): Promise<unknown> {
    return apiClient.post(`${BASE}/campaigns/${encodeURIComponent(campaignId)}/reject`, { reason });
  },
  async inventory(placement: string, signal?: AbortSignal): Promise<AdsInventory> {
    return readInventory(await apiClient.get<unknown>(`${BASE}/inventory`, { placement }, signal));
  },
  async advertisers(signal?: AbortSignal): Promise<AdsAdvertiser[]> {
    return list(obj(await apiClient.get<unknown>(`${BASE}/advertisers`, undefined, signal)).advertisers).map(readAdvertiser);
  },
  verifyAdvertiser(id: string): Promise<unknown> {
    return apiClient.post(`${BASE}/advertisers/${encodeURIComponent(id)}/verify`);
  },
  /** `key` names this one grant: sent again with the same key (a retry after a lost answer), the server credits once. */
  async creditAdvertiser(id: string, body: { amountCents: number; note: string; key: string }): Promise<AdsCreditGranted> {
    const o = obj(await apiClient.post<unknown>(`${BASE}/advertisers/${encodeURIComponent(id)}/credit`, body));
    return { credited: typeof o.credited === 'boolean' ? o.credited : null };
  },
  blockAdvertiser(id: string): Promise<unknown> {
    return apiClient.post(`${BASE}/advertisers/${encodeURIComponent(id)}/block`);
  },
  unblockAdvertiser(id: string): Promise<unknown> {
    return apiClient.post(`${BASE}/advertisers/${encodeURIComponent(id)}/unblock`);
  },
  async invites(signal?: AbortSignal): Promise<AdsInvite[]> {
    return list(obj(await apiClient.get<unknown>(`${BASE}/invites`, undefined, signal)).invites).map(readInvite);
  },
  async createInvite(body: AdsInviteBody): Promise<AdsInviteCreated> {
    const o = obj(await apiClient.post<unknown>(`${BASE}/invites`, body));
    return { slug: str(o.slug), url: str(o.url) };
  },
  async leads(signal?: AbortSignal): Promise<AdsLead[]> {
    return list(obj(await apiClient.get<unknown>(`${BASE}/leads`, undefined, signal)).leads).map(readLead);
  },
  setLeadStage(id: string, stage: AdsLeadStage): Promise<unknown> {
    return apiClient.patch(`${BASE}/leads/${encodeURIComponent(id)}`, { stage });
  },
  /** The server also moves a `new` lead named in `leadId` to `proposal`, in the same step: no second call is needed. */
  sendProposal(body: AdsProposalBody): Promise<unknown> {
    return apiClient.post(`${BASE}/proposals`, body);
  },
  async topups(status: AdsTopupStatus, signal?: AbortSignal): Promise<AdsTopup[]> {
    return list(obj(await apiClient.get<unknown>(`${BASE}/topups`, { status }, signal)).topups).map(readTopup);
  },
  /** Answers `{topup, credited, matchCents}`: a second click on the same top-up is not credited again. */
  async markTopupPaid(id: string): Promise<AdsTopupPaid> {
    const o = obj(await apiClient.post<unknown>(`${BASE}/topups/${encodeURIComponent(id)}/mark-paid`));
    return { credited: typeof o.credited === 'boolean' ? o.credited : null, matchCents: Math.max(0, num(o.matchCents)) };
  },
  async rateCard(signal?: AbortSignal): Promise<AdsRateCard> {
    return readRateCard(await apiClient.get<unknown>(`${BASE}/rate-card`, undefined, signal));
  },
  /** Rows and settings left out of the body are not touched. Answers the whole rate card as it is stored after the save. */
  async saveRateCard(body: AdsRateCardBody): Promise<AdsRateCard> {
    return readRateCard(await apiClient.put<unknown>(`${BASE}/rate-card`, body));
  },
};
