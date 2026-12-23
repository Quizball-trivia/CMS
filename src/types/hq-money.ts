// GET /admin/hq/money, /money/purchases and /money/stripe: real-money sales for HQ → Money. Sales are prices in USD
// cents from our own records; the Stripe part is in the currency Stripe settles in.

export interface MoneyTotals {
  grossCents: number;
  /** Refunded or disputed, counted on the day of the sale. */
  returnedCents: number;
  netCents: number;
  sales: number;
  buyers: number;
}

export interface HqMoney {
  generatedAt: string;
  timezone: 'Asia/Tbilisi';
  /** False off production: every sale is a Stripe test payment. */
  live: boolean;
  /** The sales switch (REAL_MONEY_ENABLED). */
  selling: boolean;
  from: string;
  today: string;
  days: number;
  totals: { today: MoneyTotals; period: MoneyTotals; before: MoneyTotals; ever: MoneyTotals & { since: string | null } };
  attention: { disputed: number; refundOwed: number };
  /** Stripe checkouts started in the period, and how many of those were paid. */
  checkouts: { opened: number; paid: number; cardCountry: number };
  series: { day: string; grossCents: number; returnedCents: number; netCents: number; sales: number }[];
  products: ({ slug: string; name: string; type: string } & MoneyTotals)[];
  countries: ({ country: string | null } & MoneyTotals)[];
  buyers: { userId: string; nickname: string | null; email: string | null; country: string | null; sales: number; netCents: number; lastAt: string }[];
  coins: { units: number; buyers: number; coins: number; items: { slug: string; name: string; type: string; units: number; buyers: number; coins: number }[] };
}

export type PurchaseState = 'paid' | 'part_refunded' | 'refunded' | 'disputed' | 'dispute_lost' | 'refund_owed' | 'refund_sent' | 'open' | 'not_paid' | 'card_country';
export type PurchaseFilter = 'all' | 'bought' | 'returned' | 'unpaid';

export interface HqPurchase {
  id: string;
  userId: string;
  nickname: string | null;
  email: string | null;
  country: string | null;
  product: { slug: string; name: string; type: string };
  platform: 'web' | 'ios' | 'android';
  state: PurchaseState;
  priceCents: number;
  returnedCents: number;
  /** Sold at the lower-income country price. */
  reducedPrice: boolean;
  /** Known for reduced-price checkouts only. */
  cardCountry: string | null;
  openedAt: string;
  paidAt: string | null;
  paymentIntent: string | null;
  got: { coins: number; freezes: number; items: string[]; packs: string[] };
}

export interface HqPurchases {
  total: number;
  page: number;
  pageSize: number;
  items: HqPurchase[];
}

/** One part of the Stripe answer; the key may be allowed to read one and not another. */
export type StripePart<T> = ({ status: 'ok' } & T) | { status: 'no_permission' | 'error' };
export interface StripeAmount { currency: string; amount: number }

export interface HqStripeMoney {
  mode: 'live' | 'test' | null;
  dashboardUrl: string | null;
  fetchedAt: string;
  balance: StripePart<{ available: StripeAmount[]; pending: StripeAmount[] }>;
  payouts: StripePart<{ items: { id: string; amount: number; currency: string; status: string; arrivesAt: string }[] }>;
  activity: StripePart<{
    currencies: { currency: string; payments: number; charged: number; refunded: number; disputed: number; fees: number; other: number; net: number }[];
    partial: boolean;
  }>;
}
