// QuizBall Ads (HQ → Partners → Ads): what the staff endpoints under `/admin/ads` answer.
// Hand-typed to the build contract: these endpoints are not in the generated OpenAPI types.
// Money is integer US cents on the wire. Dates are YYYY-MM-DD; a week is named by its Monday.
//
// Pricing is CPM: a company sets one budget, pays the public price per 1,000 viewable impressions of each
// placement and country, is charged only for impressions that were counted, and gets the unspent budget back.

export type AdsPlacementId = 'boards' | 'queue' | 'result' | 'daily' | 'home' | 'tifo';
export type AdsAdvertiserStatus = 'pending' | 'active' | 'blocked';
export type AdsLeadStage = 'new' | 'proposal' | 'won' | 'lost';
export type AdsTopupStatus = 'pending' | 'paid' | 'cancelled';

export interface AdsOverview {
  /** The budgets of every order in review, scheduled, running or paused. */
  bookedCents: number;
  /** What was charged for counted impressions over the last 30 days. */
  spentCents30: number;
  /** Planned board impressions of the next 7 days, as a share of what can be sold, 0 to 1. */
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
}

/** One placement in one country inside an order: its locked CPM and its part of the budget. */
export interface AdsCell {
  placementId: string;
  market: string;
  /** Cents per 1,000 viewable impressions, locked when the order was submitted. */
  cpmCents: number;
  budgetCents: number;
  /** What the cell's budget is expected to buy, capped by the audience that is still open. */
  plannedImpressions: number;
  /** Counted so far. */
  impressions: number;
  spentCents: number;
}

/** An order waiting for a person to say yes. */
export interface AdsQueueItem {
  id: string;
  name: string;
  advertiser: { id: string; name: string; status: AdsAdvertiserStatus };
  lines: AdsCampaignLine[];
  markets: string[];
  startsOn: string | null;
  endsOn: string | null;
  /** The whole budget: the amount held from the advertiser's balance. */
  budgetCents: number;
  /** How the held money splits, when the server says. */
  creditCents: number | null;
  cashCents: number | null;
  plannedImpressions: number;
  /** Expected spend per 1,000 planned impressions, over all cells (0 when nothing is planned). */
  blendedCpmCents: number;
  /** The budget is larger than the audience can use: under 90% of it is expected to be spent, the rest goes back. */
  limited: boolean;
  cells: AdsCell[];
  submittedAt: string | null;
  creative: AdsCreative | null;
  card: AdsCard | null;
}

/** One placement over the next weeks: per country, the viewable impressions forecast and those already planned by orders. */
export interface AdsInventory {
  weeks: string[];
  rows: Array<{ market: string; name: string; cpmCents: number; forecast: number[]; planned: number[] }>;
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
  /** The budgets of its orders in review, scheduled, running or paused. */
  bookedCents: number;
  /** What it has been charged for counted impressions. */
  spentCents: number;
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
  /** Which weekly base its impressions are forecast from (board, queue, result, daily, home, kickoff). */
  base: string;
  coverage: number;
  /** The CPM: cents per 1,000 viewable impressions for tier A, B, C. */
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

/** The limits of an order an advertiser can submit. */
export interface AdsPricing {
  minBudgetCents: number;
  maxBudgetCents: number;
  minDays: number;
  maxDays: number;
  /** Days between today and the earliest first day. */
  leadDays: number;
  /** How many days ahead the last day may be. */
  horizonDays: number;
}

/** How fast and how much of the audience the game gives to sponsors. */
export interface AdsPacing {
  /** How far ahead of an even pace a campaign is served: 1.15 aims 15% above it. */
  headroom: number;
  /** The share of the forecast audience that orders may plan on, 0 to 1. */
  sellableShare: number;
  /** The lowest chance that a campaign with budget left is in a given match, 0 to 1. */
  minChance: number;
}

export interface AdsSettings {
  loop?: { slots: number; seconds: number; sponsorSlots: number };
  pricing?: AdsPricing;
  pacing?: AdsPacing;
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
export interface AdsCreditGranted {
  /** False when this grant's key had already been used, so nothing was added; null when the server did not say. */
  credited: boolean | null;
}

export interface AdsTopupPaid {
  /** Null when the server did not say. */
  credited: boolean | null;
  /** The first-top-up match added with it, in cents (0 when there was none). */
  matchCents: number;
}

export interface AdsRateCardBody {
  placements: Array<{ id: string; rates: [number, number, number]; enabled: boolean }>;
  markets: Array<{ code: string; tier: number; enabled: boolean }>;
  /** Each setting sent is stored whole; one left out is not touched. */
  settings?: { pricing?: AdsPricing; pacing?: AdsPacing };
}
