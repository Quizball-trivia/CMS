// QuizBall Ads (HQ → Partners → Ads): what the staff endpoints under `/admin/ads` answer.
// Hand-typed to the build contract: these endpoints are not in the generated OpenAPI types.
// Money is integer US cents on the wire. Dates are YYYY-MM-DD; a week is named by its Monday.

export type AdsPlacementId = 'boards' | 'queue' | 'result' | 'daily' | 'home' | 'tifo';
export type AdsAdvertiserStatus = 'pending' | 'active' | 'blocked';
export type AdsLeadStage = 'new' | 'proposal' | 'won' | 'lost';
export type AdsTopupStatus = 'pending' | 'paid' | 'cancelled';

export interface AdsOverview {
  bookedCents: number;
  /** Share of board slots sold over the next 8 weeks, 0 to 1. */
  boardSellThrough: number;
  queueCount: number;
  newLeads: number;
  advertisers: number;
}

/** What goes on a board panel: the brand text, a second line, and the two colours. */
export interface AdsCreativeSpec {
  text: string;
  line: string;
  bg: string;
  fg: string;
}

export interface AdsCreative {
  id: string;
  name: string;
  spec: AdsCreativeSpec;
  /** An uploaded finished board or logo, when there is one. */
  imageUrl: string | null;
}

/** The content of a card placement (matchmaking, result, home, daily). */
export interface AdsCard {
  headline: string;
  line: string;
  code: string;
  url: string;
}

export interface AdsCampaignLine {
  id: string;
  placementId: string;
  slots: number;
}

/** An order waiting for a person to say yes. */
export interface AdsQueueItem {
  id: string;
  name: string;
  advertiser: { id: string; name: string; status: AdsAdvertiserStatus };
  lines: AdsCampaignLine[];
  markets: string[];
  weeks: string[];
  startsOn: string | null;
  endsOn: string | null;
  priceCents: number;
  /** How the held money splits, when the server says. */
  creditCents: number | null;
  cashCents: number | null;
  promiseImpressions: number | null;
  submittedAt: string | null;
  creative: AdsCreative | null;
  card: AdsCard | null;
}

export interface AdsInventory {
  capacity: number;
  weeks: string[];
  rows: Array<{ market: string; name: string; sold: number[] }>;
}

export interface AdsAdvertiser {
  id: string;
  name: string;
  status: AdsAdvertiserStatus;
  /** Two-letter country, when the company gave one. */
  country: string | null;
  /** The ads market it belongs to (tr, gb, … row), when the server says. */
  market: string | null;
  industry: string | null;
  website: string | null;
  /** The address of the account's first owner: who hears about the business check and gets the invoices. */
  ownerEmail: string | null;
  bookedCents: number;
  cashCents: number;
  creditCents: number;
  /** The pilot credit passing the business check will release; 0 once the company is checked. */
  pendingPilotCreditCents: number;
  createdAt: string | null;
  verifiedAt: string | null;
}

export interface AdsInvite {
  id: string;
  slug: string;
  company: string;
  market: string;
  creditCents: number;
  brand: Partial<AdsCreativeSpec> | null;
  /** The link the company opens. */
  url: string | null;
  createdAt: string | null;
  openedAt: string | null;
  /** Set once a company has signed up through the link. */
  advertiserId: string | null;
}

export interface AdsInviteBody {
  company: string;
  market: string;
  creditCents: number;
  brand?: Partial<AdsCreativeSpec>;
}

export interface AdsInviteCreated {
  slug: string;
  url: string;
}

export interface AdsLead {
  id: string;
  advertiserId: string | null;
  company: string;
  email: string;
  wants: string[];
  budget: string;
  notes: string;
  stage: AdsLeadStage;
  createdAt: string | null;
}

export interface AdsProposalBody {
  leadId?: string;
  advertiserId: string;
  title: string;
  items: string[];
  priceCents: number;
}

export interface AdsTopup {
  id: string;
  advertiserId: string | null;
  advertiserName: string | null;
  amountCents: number;
  method: 'card' | 'bank';
  status: AdsTopupStatus;
  reference: string;
  createdAt: string | null;
}

export interface AdsRatePlacement {
  id: string;
  name: string;
  kind: 'board' | 'card' | 'custom';
  mode: 'self' | 'assist';
  capacity: number;
  /** Which weekly base it is priced from (board, queue, result, daily, home, kickoff). */
  base: string;
  coverage: number;
  /** Cents per 1,000 weekly impressions for tier A, B, C. */
  rates: [number, number, number];
  freq: number;
  enabled: boolean;
}

export interface AdsRateMarket {
  code: string;
  name: string;
  /** 0 = A, 1 = B, 2 = C. */
  tier: number;
  enabled: boolean;
}

export interface AdsSettings {
  loop?: { slots: number; seconds: number; secondsPerMatchPerSlot?: number };
  shares?: Array<{ slots: number; mult: number }>;
  pricing?: { minCents: number; roundCents: number; multiMarketMin: number; multiMarketDiscount: number };
  credits?: { pilotDefaultCents: number; matchCapCents: number; validDays: number };
  estimate?: { low: number; high: number; inViewRate: number };
  blockedIndustries?: string[];
}

/** The traffic the prices are worked out from, as the server last read it. */
export interface AdsInventorySnapshot {
  visitors7: number | null;
  visitors30: number | null;
  views7: number | null;
  views30: number | null;
  /** Weekly volume per base (board, kickoff, queue, result, daily, home). */
  bases: Record<string, number>;
  /** When the server read it, when it says. */
  readAt: string | null;
  /** `snapshot`: read from live analytics. `fallback`: the built-in figures, because analytics has not been read yet. */
  source: 'snapshot' | 'fallback' | null;
}

export interface AdsRateCard {
  placements: AdsRatePlacement[];
  markets: AdsRateMarket[];
  settings: AdsSettings;
  inventory: AdsInventorySnapshot | null;
}

/** What marking a bank top-up paid did. `credited` is false when it had already been marked: nothing was added again. */
export interface AdsTopupPaid {
  /** Null when the server did not say. */
  credited: boolean | null;
  /** The first-top-up match added with it, in cents (0 when there was none). */
  matchCents: number;
}

export interface AdsRateCardBody {
  placements: Array<{ id: string; rates: [number, number, number]; enabled: boolean }>;
  markets: Array<{ code: string; tier: number; enabled: boolean }>;
}
