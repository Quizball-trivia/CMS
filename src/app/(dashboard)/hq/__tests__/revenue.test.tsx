import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { HqMoney, HqPurchase, HqStripeMoney, MoneyTotals } from '@/types';

const h = vi.hoisted(() => ({ sales: undefined as unknown, salesError: null as unknown, refreshError: null as unknown, purchases: [] as unknown[], total: undefined as number | undefined, stripe: undefined as unknown, asked: [] as unknown[][] }));
vi.mock('@/hooks', () => ({
  useHqMoney: (days: number) => { h.asked.push(['money', days]); return { data: h.sales, error: h.salesError, refetch: vi.fn() }; },
  useHqPurchases: (filter: string, page: number) => {
    h.asked.push(['purchases', filter, page]);
    return { data: { total: h.total ?? h.purchases.length, page, pageSize: 50, items: h.purchases }, error: h.refreshError, refetch: vi.fn(), isPlaceholderData: false };
  },
  useHqStripeMoney: () => ({ data: h.stripe, error: h.refreshError, refetch: vi.fn() }),
}));
vi.mock('recharts', async (original) => ({ ...(await original<typeof import('recharts')>()), ResponsiveContainer: () => <div data-testid="chart" /> }));
const { default: RevenuePage } = await import('../revenue/page');
const { gotLine, money } = await import('../revenue/money');

const t = (grossCents: number, returnedCents = 0, sales = 1, buyers = 1): MoneyTotals => ({ grossCents, returnedCents, netCents: grossCents - returnedCents, sales, buyers });
const sales = (over: Partial<HqMoney> = {}): HqMoney => ({
  generatedAt: '2026-12-21T19:00:00Z', timezone: 'Asia/Tbilisi', live: true, selling: true, from: '2026-11-22', today: '2026-12-21', days: 30,
  totals: { today: t(149), period: t(5000, 1000, 6, 4), before: t(2000), ever: { ...t(7000, 1000, 8, 5), since: '2026-12-01' } },
  attention: { disputed: 0, refundOwed: 0 }, checkouts: { opened: 9, paid: 6, cardCountry: 1 },
  series: [{ day: '2026-12-21', grossCents: 149, returnedCents: 0, netCents: 149, sales: 1 }],
  products: [{ slug: 'kit', name: 'Starter Kit', type: 'chest', ...t(5000, 1000, 6, 4) }],
  countries: [{ country: 'GE', ...t(4000, 1000) }, { country: null, ...t(1000) }],
  buyers: [{ userId: 'u1', nickname: 'ana', email: 'ana@example.test', country: 'GE', sales: 2, netCents: 1148, lastAt: '2026-12-21T18:47:00Z' }],
  coins: { units: 3, buyers: 2, coins: 9000, items: [{ slug: 'ball', name: 'Test Ball', type: 'cosmetic', units: 3, buyers: 2, coins: 9000 }] },
  ...over,
});
const purchase = (over: Partial<HqPurchase> = {}): HqPurchase => ({
  id: 'p1', userId: 'u1', nickname: 'ana', email: 'ana@example.test', country: 'GE', product: { slug: 'kit', name: 'Starter Kit', type: 'chest' }, platform: 'web',
  state: 'paid', priceCents: 149, returnedCents: 0, reducedPrice: true, cardCountry: 'GE', openedAt: '2026-12-21T20:46:00Z', paidAt: '2026-12-21T20:47:00Z', paymentIntent: 'pi_1',
  got: { coins: 10000, freezes: 0, items: ['Test Ball'], packs: [] }, ...over,
});
const stripe = (over: Partial<HqStripeMoney> = {}): HqStripeMoney => ({
  mode: 'live', dashboardUrl: 'https://dashboard.stripe.com/acct_x/', fetchedAt: '2026-12-21T19:00:00Z',
  balance: { status: 'ok', available: [], pending: [{ currency: 'USD', amount: 115 }] },
  payouts: { status: 'ok', items: [] },
  activity: { status: 'ok', partial: false, currencies: [{ currency: 'USD', payments: 1, charged: 149, refunded: 0, disputed: 0, fees: 34, other: 0, net: 115 }] },
  ...over,
});

beforeEach(() => { h.sales = sales(); h.salesError = null; h.refreshError = null; h.purchases = [purchase()]; h.total = undefined; h.stripe = stripe(); h.asked = []; });
afterEach(cleanup);
const section = (name: string) => screen.getByRole('heading', { name }).closest('section')!;

it('shows revenue after refunds, and what sold to whom', () => {
  render(<RevenuePage />);
  const hero = screen.getByRole('banner');
  expect(within(hero).getByText('$1.49')).toBeTruthy();
  expect(within(hero).getByText('$40.00')).toBeTruthy();
  expect(within(hero).getByText('$60.00')).toBeTruthy();
  expect(within(section('Per day')).getByText('▲ 100%').title).toBe('$20.00 in the 30 days before');
  expect(within(section('Per day')).getByText(/6 of 9/)).toBeTruthy();
  expect(within(section('Countries')).getByText('Not known')).toBeTruthy();
  expect(within(section('Top buyers')).getByRole('link', { name: 'ana' }).getAttribute('href')).toBe('/analytics/persons/registered/u1');
  expect(within(section('Bought with coins')).getByText('Test Ball')).toBeTruthy();
  expect(screen.queryByText(/test payments/)).toBeNull();
});

it('lists each purchase with the buyer, what they got and Georgia time, linked to Stripe', () => {
  h.purchases = [
    purchase(),
    purchase({ id: 'p2', state: 'card_country', paidAt: null, cardCountry: 'US', paymentIntent: null, got: { coins: 0, freezes: 0, items: [], packs: [] } }),
    purchase({ id: 'p3', state: 'part_refunded', returnedCents: 50, platform: 'ios', paymentIntent: null }),
  ];
  render(<RevenuePage />);
  const [, first, second, third] = within(section('Who bought what')).getAllByRole('row');
  expect(first!.textContent).toContain('ana@example.test');
  expect(first!.textContent).toContain('10,000 coins · Test Ball');
  expect(first!.textContent).toContain('22 Dec, 00:47');
  expect(within(first!).getByRole('link', { name: /Open in Stripe/ }).getAttribute('href')).toBe('https://dashboard.stripe.com/acct_x/payments/pi_1');
  expect(second!.textContent).toContain('Card turned away');
  expect(second!.textContent).toContain('United States card');
  expect(third!.textContent).toContain('$0.50 back');
  expect(third!.textContent).toContain('App Store');
  expect(within(third!).queryByRole('link', { name: /Open in Stripe/ })).toBeNull();
});

it('filters and pages the purchases, back to the first page on a new filter', () => {
  h.total = 120;
  render(<RevenuePage />);
  fireEvent.click(screen.getByRole('button', { name: 'Older' }));
  expect(h.asked.at(-1)).toEqual(['purchases', 'all', 2]);
  expect(screen.getByText(/Page 2 of 3/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Refunds and disputes' }));
  expect(h.asked.filter((a) => a[0] === 'purchases').at(-1)).toEqual(['purchases', 'returned', 1]);
  fireEvent.click(screen.getByRole('button', { name: '7 days' }));
  expect(h.asked.filter((a) => a[0] === 'money').at(-1)).toEqual(['money', 7]);
});

it('goes back to the last page when the list got shorter', () => {
  h.total = 60;
  const page = render(<RevenuePage />);
  fireEvent.click(screen.getByRole('button', { name: 'Older' }));
  h.total = 50;
  page.rerender(<RevenuePage />);
  expect(h.asked.filter((a) => a[0] === 'purchases').at(-1)).toEqual(['purchases', 'all', 1]);
});

it('shows fees and what is left, and says which right the Stripe key lacks', () => {
  h.stripe = stripe({ payouts: { status: 'no_permission' }, balance: { status: 'error' } });
  render(<RevenuePage />);
  const s = section('Stripe');
  expect(within(s).getByText('-$0.34')).toBeTruthy();
  expect(within(s).getByText('$1.15')).toBeTruthy();
  expect(within(s).getByText(/set "Payouts" to Read/)).toBeTruthy();
  expect(within(s).getByText(/Stripe did not answer/)).toBeTruthy();
});

it('warns about test payments, disputes and refunds owed', () => {
  h.sales = sales({ live: false, selling: false, attention: { disputed: 1, refundOwed: 2 } });
  render(<RevenuePage />);
  expect(screen.getByText(/Stripe test payments, not real money/)).toBeTruthy();
  expect(screen.getByText(/Sales are switched off/)).toBeTruthy();
  expect(screen.getByText(/1 sale is disputed/)).toBeTruthy();
  expect(screen.getByText(/2 buyers paid but got nothing new, and still have to get/)).toBeTruthy();
});

it('stays readable before the first sale, and says when the sales cannot load', () => {
  const none = t(0, 0, 0, 0);
  h.sales = sales({ totals: { today: none, period: none, before: none, ever: { ...none, since: null } }, products: [], countries: [], buyers: [], checkouts: { opened: 0, paid: 0, cardCountry: 0 } });
  h.purchases = [];
  render(<RevenuePage />);
  expect(screen.getByText('no sales yet')).toBeTruthy();
  expect(screen.getByText(/No sales in these 30 days/)).toBeTruthy();
  expect(screen.getByText('Nobody has started a checkout yet.')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'What sells' })).toBeNull();
  cleanup();
  h.sales = undefined;
  h.salesError = new Error('Server is down');
  render(<RevenuePage />);
  expect(screen.getByRole('alert').textContent).toContain('Server is down');
  expect(section('Stripe')).toBeTruthy();
});

it('says a refresh failed and keeps the last figures, also over an empty list', () => {
  h.refreshError = new Error('offline');
  h.purchases = [];
  render(<RevenuePage />);
  expect(within(section('Who bought what')).getByRole('status').textContent).toContain("Couldn't refresh");
  expect(within(section('Stripe')).getByRole('status').textContent).toContain("Couldn't refresh");
  expect(within(section('Stripe')).getAllByText('$1.15')).toHaveLength(2);
});

it('writes money and contents the way people do', () => {
  expect([money(149), money(-34), money(0), money(1500, 'JPY'), money(150, 'EUR'), money(500, 'ISK').replace(/\s/, ' ')]).toEqual(['$1.49', '-$0.34', '$0.00', '¥1,500', '€1.50', 'ISK 5']);
  expect(gotLine({ coins: 0, freezes: 3, items: [], packs: ['la-liga', 'world-cup'] })).toBe('3 streak freezes · Auction packs: La Liga, World Cup');
});
