import type { HqPurchase, PurchaseFilter, PurchaseState } from '@/types';

/** Minor units in any currency, as people write it: 149 USD → "$1.49". */
export function money(minor: number, currency = 'USD'): string {
  const format = new Intl.NumberFormat('en-US', { style: 'currency', currency });
  // Stripe counts these two in hundredths although they have no smaller unit.
  const digits = currency === 'ISK' || currency === 'UGX' ? 2 : (format.resolvedOptions().maximumFractionDigits ?? 2);
  return format.format(minor / 10 ** digits);
}

export const count = (v: number) => v.toLocaleString('en-US');
export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;

const time = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Tbilisi' });
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Tbilisi' });
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDate = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
/** An instant in Georgia time. */
export const at = (iso: string) => time.format(new Date(iso));
export const onDate = (iso: string) => date.format(new Date(iso));
/** A Georgia day (YYYY-MM-DD). */
export const shortDay = (day: string) => shortDate.format(new Date(`${day}T00:00:00Z`));
export const longDay = (day: string) => longDate.format(new Date(`${day}T00:00:00Z`));

export const STATES: Record<PurchaseState, { label: string; tone: string; hint: string }> = {
  paid: { label: 'Paid', tone: 'bg-emerald-50 text-emerald-700', hint: 'Paid and delivered.' },
  part_refunded: { label: 'Part refunded', tone: 'bg-amber-50 text-amber-800', hint: 'Some of the money went back to the buyer, or is on its way.' },
  refunded: { label: 'Refunded', tone: 'bg-slate-100 text-slate-700', hint: 'All of the money went back to the buyer, or is on its way.' },
  disputed: { label: 'Disputed', tone: 'bg-red-50 text-red-700', hint: 'The buyer asked their bank for the money back and it is not decided yet. Check it in Stripe.' },
  dispute_lost: { label: 'Dispute lost', tone: 'bg-slate-100 text-slate-700', hint: 'The bank gave the buyer their money back.' },
  refund_owed: { label: 'Refund owed', tone: 'bg-red-50 text-red-700', hint: 'They paid but got nothing new, for example the same kit twice. The money still has to go back, unless someone already refunded it in Stripe.' },
  refund_sent: { label: 'Refund sent', tone: 'bg-slate-100 text-slate-700', hint: 'They were charged but got nothing, so the refund was sent to Stripe. Stripe shows when it arrived.' },
  open: { label: 'Checkout open', tone: 'bg-slate-100 text-slate-600', hint: 'The checkout was started and is not paid yet.' },
  not_paid: { label: 'Not paid', tone: 'bg-slate-100 text-slate-600', hint: 'The checkout was left or ran out without a payment.' },
  card_country: { label: 'Card turned away', tone: 'bg-amber-50 text-amber-800', hint: 'The lower price was shown, but the card is from a full-price country. Nothing was charged.' },
};

export const FILTERS: { key: PurchaseFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'bought', label: 'Bought' },
  { key: 'returned', label: 'Refunds and disputes' },
  { key: 'unpaid', label: 'Not paid' },
];

export const PLATFORM = { web: 'Web', ios: 'App Store', android: 'Google Play' } as const;

const titled = (slug: string) => slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/** What the purchase put in the player's account, in one line. */
export function gotLine(got: HqPurchase['got']): string {
  return [
    got.coins > 0 && `${count(got.coins)} coins`,
    got.freezes > 0 && plural(got.freezes, 'streak freeze'),
    ...got.items,
    got.packs.length > 0 && `Auction ${got.packs.length === 1 ? 'pack' : 'packs'}: ${got.packs.map(titled).join(', ')}`,
  ].filter(Boolean).join(' · ');
}
