// QuizBall Ads, staff side (`/admin/ads`). These endpoints are not in the generated OpenAPI spec, so they go through
// the shared `apiClient` (bearer token, 401 refresh, `ApiClientError`) with hand-written types, as `hq-api.ts` does.
//
// The build contract fixes the paths, the request bodies and the field names, but leaves some answers loose ("a list
// with status, market, booked cents, balance"). Each answer is therefore read field by field here: a list may come
// bare or under a key, a missing number is a zero or a dash, and a screen never crashes on a shape it did not expect.

import { apiClient } from '@/services/api-client';
import type {
  AdsAdvertiser, AdsAdvertiserStatus, AdsCampaignLine, AdsCard, AdsCreative, AdsInventory, AdsInventorySnapshot, AdsInvite, AdsInviteBody, AdsInviteCreated,
  AdsLead, AdsLeadStage, AdsOverview, AdsProposalBody, AdsQueueItem, AdsRateCard, AdsRateCardBody, AdsRateMarket, AdsRatePlacement, AdsSettings, AdsTopup, AdsTopupStatus,
} from '@/types/ads';

const BASE = '/admin/ads';

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : fallback);
const numOrNull = (v: unknown): number | null => (v == null || v === '' ? null : Number.isFinite(num(v, NaN)) ? num(v) : null);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
/** A list that came bare, or under one of the usual keys. */
function list(v: unknown, ...keys: string[]): Raw[] {
  if (Array.isArray(v)) return v.map(obj);
  const o = obj(v);
  for (const key of [...keys, 'items', 'rows', 'data']) if (Array.isArray(o[key])) return (o[key] as unknown[]).map(obj);
  return [];
}
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

function readOverview(v: unknown): AdsOverview {
  const o = obj(v);
  return { bookedCents: num(o.bookedCents), boardSellThrough: num(o.boardSellThrough), queueCount: num(o.queueCount), newLeads: num(o.newLeads), advertisers: num(o.advertisers) };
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
  return { id: str(v.id), placementId: str(v.placementId), placementName: strOrNull(v.placementName) ?? strOrNull(obj(v.placement).name), slots: num(v.slots, 1) };
}

/** An order in review. The campaign's own fields may sit at the top or under `campaign`, as on the advertiser side. */
function readQueueItem(v: Raw): AdsQueueItem {
  const c = { ...v, ...obj(v.campaign) };
  const advertiser = obj(v.advertiser ?? c.advertiser);
  return {
    id: str(c.id),
    name: str(c.name),
    advertiser: { id: str(advertiser.id) || str(c.advertiserId), name: str(advertiser.name) || str(c.advertiserName), country: strOrNull(advertiser.country) },
    lines: list(v.lines ?? c.lines).map(readLine),
    markets: strings(c.markets),
    weeks: strings(c.weeks),
    startsOn: strOrNull(c.startsOn),
    endsOn: strOrNull(c.endsOn),
    priceCents: num(c.priceCents),
    creditCents: numOrNull(c.creditCents),
    cashCents: numOrNull(c.cashCents),
    promiseImpressions: numOrNull(c.promiseImpressions),
    submittedAt: strOrNull(c.submittedAt),
    creative: readCreative(v.creative ?? c.creative),
    card: readCard(c.card),
  };
}

function readInventory(v: unknown): AdsInventory {
  const o = obj(v);
  const weeks = strings(o.weeks);
  return {
    capacity: num(o.capacity),
    weeks,
    rows: list(o.rows).map((r) => {
      const sold = Array.isArray(r.sold) ? r.sold.map((n) => num(n)) : [];
      return { market: str(r.market), name: str(r.name), sold: weeks.map((_, i) => sold[i] ?? 0) };
    }),
  };
}

function readAdvertiser(v: Raw): AdsAdvertiser {
  const balance = { ...obj(v.wallet), ...obj(v.balance) };
  return {
    id: str(v.id),
    name: str(v.name),
    status: oneOf<AdsAdvertiserStatus>(v.status, ['pending', 'active', 'blocked'], 'pending'),
    country: strOrNull(v.country),
    market: strOrNull(v.market),
    industry: strOrNull(v.industry),
    website: strOrNull(v.website),
    bookedCents: num(v.bookedCents),
    cashCents: num(v.cashCents ?? balance.cashCents),
    creditCents: num(v.creditCents ?? balance.creditCents),
    createdAt: strOrNull(v.createdAt),
    verifiedAt: strOrNull(v.verifiedAt),
  };
}

function readInvite(v: Raw): AdsInvite {
  const brand = v.brand && typeof v.brand === 'object' ? obj(v.brand) : null;
  return {
    id: str(v.id) || str(v.slug),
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
  const advertiser = obj(v.advertiser);
  return {
    id: str(v.id),
    advertiserId: strOrNull(v.advertiserId) ?? strOrNull(advertiser.id),
    advertiserName: strOrNull(v.advertiserName) ?? strOrNull(advertiser.name),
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
    capacity: num(v.capacity),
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
/** The cached traffic snapshot. The contract names its numbers but not where the weekly bases or its time sit. */
function readSnapshot(v: unknown): AdsInventorySnapshot | null {
  if (!v || typeof v !== 'object') return null;
  const o = obj(v);
  const nested = obj(o.bases ?? o.base ?? o.weekly);
  const bases: Record<string, number> = {};
  for (const key of BASE_KEYS) {
    const value = numOrNull(nested[key] ?? o[key]);
    if (value !== null) bases[key] = value;
  }
  return {
    visitors7: numOrNull(o.visitors7),
    visitors30: numOrNull(o.visitors30),
    views7: numOrNull(o.views7),
    views30: numOrNull(o.views30),
    bases,
    readAt: strOrNull(o.asOf) ?? strOrNull(o.computedAt) ?? strOrNull(o.readAt) ?? strOrNull(o.updatedAt),
    source: o.source === 'snapshot' || o.source === 'fallback' ? o.source : null,
  };
}

function readRateCard(v: unknown): AdsRateCard {
  const o = obj(v);
  const settings = obj(o.settings);
  return {
    placements: list(o.placements).map(readPlacement),
    markets: list(o.markets).map(readMarket),
    settings: settings as AdsSettings,
    // The snapshot is one of the settings in the database, so it may come inside them.
    inventory: readSnapshot(o.inventory ?? settings.inventory),
  };
}

export const adsApi = {
  async overview(signal?: AbortSignal): Promise<AdsOverview> {
    return readOverview(await apiClient.get<unknown>(`${BASE}/overview`, undefined, signal));
  },
  async queue(signal?: AbortSignal): Promise<AdsQueueItem[]> {
    return list(await apiClient.get<unknown>(`${BASE}/queue`, undefined, signal), 'campaigns', 'queue').map(readQueueItem);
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
    return list(await apiClient.get<unknown>(`${BASE}/advertisers`, undefined, signal), 'advertisers').map(readAdvertiser);
  },
  verifyAdvertiser(id: string): Promise<unknown> {
    return apiClient.post(`${BASE}/advertisers/${encodeURIComponent(id)}/verify`);
  },
  creditAdvertiser(id: string, body: { amountCents: number; note: string }): Promise<unknown> {
    return apiClient.post(`${BASE}/advertisers/${encodeURIComponent(id)}/credit`, body);
  },
  blockAdvertiser(id: string): Promise<unknown> {
    return apiClient.post(`${BASE}/advertisers/${encodeURIComponent(id)}/block`);
  },
  async invites(signal?: AbortSignal): Promise<AdsInvite[]> {
    return list(await apiClient.get<unknown>(`${BASE}/invites`, undefined, signal), 'invites').map(readInvite);
  },
  async createInvite(body: AdsInviteBody): Promise<AdsInviteCreated> {
    const o = obj(await apiClient.post<unknown>(`${BASE}/invites`, body));
    return { slug: str(o.slug), url: str(o.url) };
  },
  async leads(signal?: AbortSignal): Promise<AdsLead[]> {
    return list(await apiClient.get<unknown>(`${BASE}/leads`, undefined, signal), 'leads').map(readLead);
  },
  setLeadStage(id: string, stage: AdsLeadStage): Promise<unknown> {
    return apiClient.patch(`${BASE}/leads/${encodeURIComponent(id)}`, { stage });
  },
  sendProposal(body: AdsProposalBody): Promise<unknown> {
    return apiClient.post(`${BASE}/proposals`, body);
  },
  async topups(status: AdsTopupStatus, signal?: AbortSignal): Promise<AdsTopup[]> {
    return list(await apiClient.get<unknown>(`${BASE}/topups`, { status }, signal), 'topups').map(readTopup);
  },
  markTopupPaid(id: string): Promise<unknown> {
    return apiClient.post(`${BASE}/topups/${encodeURIComponent(id)}/mark-paid`);
  },
  async rateCard(signal?: AbortSignal): Promise<AdsRateCard> {
    return readRateCard(await apiClient.get<unknown>(`${BASE}/rate-card`, undefined, signal));
  },
  saveRateCard(body: AdsRateCardBody): Promise<unknown> {
    return apiClient.put(`${BASE}/rate-card`, body);
  },
};
