import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AdsAdvertiser, AdsQueueItem, AdsRateCard } from '@/types/ads';

const h = vi.hoisted(() => ({
  api: {
    overview: vi.fn(), queue: vi.fn(), topups: vi.fn(), advertisers: vi.fn(), rateCard: vi.fn(), saveRateCard: vi.fn(), markTopupPaid: vi.fn(),
    creditAdvertiser: vi.fn(), unblockAdvertiser: vi.fn(), approve: vi.fn(), verifyAdvertiser: vi.fn(), invites: vi.fn(), createInvite: vi.fn(), leads: vi.fn(), sendProposal: vi.fn(),
  },
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}));
vi.mock('@/lib/ads-api', () => ({ adsApi: h.api }));
vi.mock('sonner', () => ({ toast: h.toast }));
vi.mock('next/navigation', () => ({ usePathname: () => '/hq/partners/ads' }));

import AdvertisersPage from '../partners/ads/advertisers/page';
import InvitesPage from '../partners/ads/invites/page';
import LeadsPage from '../partners/ads/leads/page';
import ReviewPage from '../partners/ads/page';
import RateCardPage from '../partners/ads/rate-card/page';
import TopupsPage from '../partners/ads/top-ups/page';

const card = (over: Partial<AdsRateCard> = {}): AdsRateCard => ({
  placements: [
    { id: 'boards', name: 'Stadium boards', kind: 'board', mode: 'self', capacity: 8, base: 'board', coverage: 1, rates: [3200, 2400, 1400], freq: 2.9, enabled: true },
    { id: 'daily', name: 'Daily game partner', kind: 'card', mode: 'self', capacity: 3, base: 'daily', coverage: 0.34, rates: [2200, 1600, 900], freq: 3.4, enabled: false },
  ],
  markets: [{ code: 'ge', name: 'Georgia', tier: 1, enabled: true }, { code: 'gb', name: 'United Kingdom', tier: 0, enabled: true }],
  settings: {},
  inventory: null,
  ...over,
});
const advertiser = (over: Partial<AdsAdvertiser> = {}): AdsAdvertiser => ({
  id: 'a1', name: 'Anadolu', status: 'active', country: 'TR', market: 'tr', industry: null, website: null, ownerEmail: null, bookedCents: 0, cashCents: 1000, creditCents: 2000,
  pendingPilotCreditCents: 0, createdAt: null, verifiedAt: null, ...over,
});
const order = (status: AdsAdvertiser['status']): AdsQueueItem => ({
  id: 'c1', name: 'January boards', advertiser: { id: 'a1', name: 'Anadolu', status }, lines: [{ id: 'l1', placementId: 'boards', slots: 1 }], markets: ['tr'], weeks: ['2027-01-04'],
  startsOn: '2027-01-04', endsOn: '2027-01-10', priceCents: 24000, creditCents: null, cashCents: null, promiseImpressions: null, submittedAt: null, creative: null, card: null,
});

function show(page: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return { client, ...render(<QueryClientProvider client={client}>{page}</QueryClientProvider>) };
}
/** A request that stays out until the test lets it answer. */
function held<T>() {
  let answer!: (value: T) => void;
  const promise = new Promise<T>((resolve) => { answer = resolve; });
  return { promise, answer };
}

beforeEach(() => {
  h.api.overview.mockResolvedValue({ bookedCents: 0, boardSellThrough: 0, queueCount: 0, newLeads: 0, advertisers: 0 });
  h.api.topups.mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  Object.values(h.api).forEach((f) => f.mockReset());
  Object.values(h.toast).forEach((f) => f.mockReset());
});

const tierB = () => screen.getByLabelText<HTMLInputElement>('Stadium boards, tier B, dollars per 1,000 viewable impressions');

it('rate card: a save that fails keeps every typed edit, and a save sends only the rows changed here', async () => {
  h.api.rateCard.mockResolvedValue(card());
  h.api.saveRateCard.mockRejectedValueOnce(new Error('The server is busy'));
  show(<RateCardPage />);
  fireEvent.change(await waitFor(tierB), { target: { value: '26.50' } });
  fireEvent.click(screen.getByRole('button', { name: /Save/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Save the rate card' }));
  await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith('The server is busy'));
  // Georgia, the UK and the daily placement were not touched, so they are not sent.
  expect(h.api.saveRateCard).toHaveBeenCalledWith({ placements: [{ id: 'boards', rates: [3200, 2650, 1400], enabled: true }], markets: [] });
  expect(tierB().value).toBe('26.50');
  expect(screen.getByText(/1 unsaved change/)).toBeTruthy();

  // The retry goes through: the screen then shows what the server stored, a colleague's change included.
  h.api.saveRateCard.mockResolvedValueOnce(card({ placements: [{ ...card().placements[0]!, rates: [3000, 2650, 1400] }, card().placements[1]!] }));
  fireEvent.click(screen.getByRole('button', { name: 'Save the rate card' }));
  await waitFor(() => expect(h.toast.success).toHaveBeenCalled());
  await waitFor(() => expect(tierB().value).toBe('26.50'));
  expect(screen.getByLabelText<HTMLInputElement>('Stadium boards, tier A, dollars per 1,000 viewable impressions').value).toBe('30');
  expect(screen.getByText('No unsaved changes.')).toBeTruthy();
});

it('rate card: the confirmation is drawn against what is stored now and names a row a colleague changed meanwhile', async () => {
  h.api.rateCard.mockResolvedValueOnce(card());
  show(<RateCardPage />);
  fireEvent.change(await waitFor(tierB), { target: { value: '26.50' } });
  h.api.rateCard.mockResolvedValueOnce(card({ placements: [{ ...card().placements[0]!, rates: [3200, 2500, 1400] }, card().placements[1]!] }));
  fireEvent.click(screen.getByRole('button', { name: /Save/ }));
  const list = await screen.findByRole('list', { name: 'What changes' });
  expect(within(list).getByText('$25')).toBeTruthy();
  expect(within(list).getByText('$26.50')).toBeTruthy();
  expect(screen.getByRole('alert').textContent).toMatch(/Someone else also changed Stadium boards, tier B rate/);
});

it('rate card: a placement that is off says so, and putting it on sale is asked about first', async () => {
  h.api.rateCard.mockResolvedValue(card());
  show(<RateCardPage />);
  const box = await screen.findByLabelText<HTMLInputElement>('Daily game partner on sale');
  expect(box.checked).toBe(false);
  expect(screen.getByText('Not on sale')).toBeTruthy();
  fireEvent.click(box);
  expect(screen.getByText(/Only do this once the game shows this placement/)).toBeTruthy();
  expect(box.checked).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'The game shows it: put it on sale' }));
  expect(screen.getByLabelText<HTMLInputElement>('Daily game partner on sale').checked).toBe(true);
  expect(screen.queryByText('Not on sale')).toBeNull();
});

it('top-ups: says "already marked paid" when nothing was added, and names the match credit when there was one', async () => {
  const topup = { id: 't1', advertiserId: 'a1', advertiserName: 'Anadolu', amountCents: 50000, method: 'bank' as const, status: 'pending' as const, reference: 'QBA-7F3K2M', createdAt: null };
  h.api.topups.mockResolvedValue([topup]);
  h.api.markTopupPaid.mockResolvedValueOnce({ credited: false, matchCents: 0 });
  show(<TopupsPage />);
  fireEvent.click(await screen.findByRole('button', { name: /QBA-7F3K2M/ }));
  fireEvent.click(screen.getByRole('button', { name: /The money arrived/ }));
  await waitFor(() => expect(h.toast.message).toHaveBeenCalledWith(expect.stringMatching(/^Already marked paid: nothing was added again/)));
  expect(h.toast.success).not.toHaveBeenCalled();

  h.api.markTopupPaid.mockResolvedValueOnce({ credited: true, matchCents: 25000 });
  fireEvent.click(await screen.findByRole('button', { name: /QBA-7F3K2M/ }));
  fireEvent.click(screen.getByRole('button', { name: /The money arrived/ }));
  await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith(expect.stringMatching(/\$500 cash added.*plus \$250 matching credit/)));
});

it('advertisers: a credit is sent with one key however often it is retried, and the dialog shows the balance as it is now', async () => {
  h.api.advertisers.mockResolvedValueOnce([advertiser()]).mockResolvedValue([advertiser({ creditCents: 7000 })]);
  h.api.creditAdvertiser.mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce({});
  show(<AdvertisersPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Grant credit to Anadolu' }));
  // Opening the dialog read the list again: the figure is the fresh $70, not the $20 the row showed.
  expect(await screen.findByText(/which is now/)).toBeTruthy();
  await waitFor(() => expect(screen.getByRole('dialog').textContent).toMatch(/which is now \$70\./));
  fireEvent.change(screen.getByLabelText('Why (required)'), { target: { value: 'Late approval' } });
  fireEvent.click(screen.getByRole('button', { name: 'Grant $50 credit' }));
  await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Grant $50 credit' }).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'Grant $50 credit' }));
  await waitFor(() => expect(h.toast.success).toHaveBeenCalled());
  const keys = h.api.creditAdvertiser.mock.calls.map(([, body]) => (body as { key: string }).key);
  expect(keys).toHaveLength(2);
  expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
  expect(keys[1]).toBe(keys[0]);
});

it('advertisers: a blocked company can be unblocked, after a confirmation', async () => {
  h.api.advertisers.mockResolvedValue([advertiser({ status: 'blocked' })]);
  h.api.unblockAdvertiser.mockResolvedValue({});
  show(<AdvertisersPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Lift the block on Anadolu' }));
  expect(h.api.unblockAdvertiser).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Grant credit to Anadolu' })).toBeNull();
  fireEvent.click(await screen.findByRole('button', { name: 'Lift the block' }));
  await waitFor(() => expect(h.api.unblockAdvertiser).toHaveBeenCalledWith('a1'));
});

it('review queue: shows the advertiser’s status, and an order from a blocked advertiser cannot be approved', async () => {
  h.api.queue.mockResolvedValue([order('blocked')]);
  show(<ReviewPage />);
  expect(await screen.findByText('Blocked advertiser')).toBeTruthy();
  expect(screen.getByRole('note').textContent).toMatch(/cannot be approved/);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Approve' }).disabled).toBe(true);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Ask for changes' }).disabled).toBe(false);
  cleanup();

  h.api.queue.mockResolvedValue([order('active')]);
  show(<ReviewPage />);
  expect(await screen.findByText('Active advertiser')).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Approve' }).disabled).toBe(false);
});

it('advertisers: a failed read on opening is not a fresh read: the figure is held back, the business check stays off, Retry reads again', async () => {
  const waiting = advertiser({ status: 'pending', pendingPilotCreditCents: 10000 });
  // A failed read is tried once more before it counts as failed: both tries fail here.
  h.api.advertisers.mockResolvedValueOnce([waiting]).mockRejectedValueOnce(new Error('Server down')).mockRejectedValueOnce(new Error('Server down')).mockResolvedValue([{ ...waiting, pendingPilotCreditCents: 25000 }]);
  show(<AdvertisersPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Pass business check' }));
  const dialog = await screen.findByRole('dialog');
  expect((await within(dialog).findByRole('alert', {}, { timeout: 4000 })).textContent).toMatch(/could not be read.*stays switched off/);
  // The $100 the list still holds is an older figure: it is neither shown as the amount nor released.
  expect(dialog.textContent).not.toMatch(/\$100/);
  expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Pass the check' }).disabled).toBe(true);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Pass the check and release $250' }).disabled).toBe(false));
  expect(within(dialog).queryByRole('alert')).toBeNull();
});

it('review queue: approval stays off when the read on opening failed, and comes back after a retry that succeeds', async () => {
  h.api.queue.mockResolvedValueOnce([order('active')]).mockRejectedValueOnce(new Error('Server down')).mockRejectedValueOnce(new Error('Server down')).mockResolvedValueOnce([order('blocked')]);
  show(<ReviewPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
  const dialog = await screen.findByRole('dialog');
  expect((await within(dialog).findByRole('alert', {}, { timeout: 4000 })).textContent).toMatch(/could not be read/);
  expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Approve the order' }).disabled).toBe(true);
  // The retry succeeds, and shows what the stale copy hid: the company has been blocked meanwhile.
  fireEvent.click(within(dialog).getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Blocked advertiser: cannot approve' }).disabled).toBe(true));
  expect(h.api.approve).not.toHaveBeenCalled();
});

it('invites: nothing can be typed while the link is being made, so success clears only what was sent', async () => {
  h.api.invites.mockResolvedValue([]);
  const request = held<{ slug: string; url: string }>();
  h.api.createInvite.mockReturnValueOnce(request.promise);
  show(<InvitesPage />);
  const company = await screen.findByLabelText<HTMLInputElement>('Company');
  fireEvent.change(company, { target: { value: 'Anadolu Sportswear' } });
  fireEvent.click(screen.getByRole('button', { name: 'Make the invite link' }));
  await waitFor(() => expect(h.api.createInvite).toHaveBeenCalled());
  expect(company.closest('fieldset')!.disabled).toBe(true);
  expect(company.matches(':disabled')).toBe(true);
  expect(screen.getByLabelText('Brand text on the board (optional)').matches(':disabled')).toBe(true);
  await act(async () => request.answer({ slug: 'anadolu', url: 'https://ads.example/for/anadolu' }));
  await waitFor(() => expect(company.matches(':disabled')).toBe(false));
  expect(company.value).toBe('');
  expect(screen.getByText('https://ads.example/for/anadolu')).toBeTruthy();
});

it('leads: a proposal cannot be sent to an account that has left the list since it was chosen', async () => {
  const lead = { id: 'l1', advertiserId: 'a1', company: 'Anadolu', email: 'a@anadolu.example', wants: ['cup'], budget: '', notes: '', stage: 'new' as const, createdAt: null };
  h.api.leads.mockResolvedValue([lead]);
  h.api.advertisers.mockResolvedValue([advertiser(), advertiser({ id: 'a2', name: 'Northfield' })]);
  const { client } = show(<LeadsPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Write a proposal' }));
  const to = await screen.findByLabelText<HTMLSelectElement>('Send to (advertiser account)');
  await waitFor(() => expect(within(to).getByRole('option', { name: 'Northfield' })).toBeTruthy());
  fireEvent.change(to, { target: { value: 'a2' } });
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'The Cup' } });
  fireEvent.change(screen.getByLabelText('What they get, one item per row'), { target: { value: 'A weekend knockout' } });
  fireEvent.change(screen.getByLabelText('Price, in dollars'), { target: { value: '1,500' } });
  const send = () => screen.getByRole<HTMLButtonElement>('button', { name: /Send the \$1,500 proposal/ });
  expect(send().disabled).toBe(false);
  // Northfield is blocked from another session; the list is read again.
  h.api.advertisers.mockResolvedValue([advertiser(), advertiser({ id: 'a2', name: 'Northfield', status: 'blocked' })]);
  await act(async () => { await client.refetchQueries({ queryKey: ['ads', 'advertisers'] }); });
  await waitFor(() => expect(send().disabled).toBe(true));
  expect(to.value).toBe('');
  expect(screen.getByRole('alert').textContent).toMatch(/no longer available/);
  fireEvent.click(send());
  expect(h.api.sendProposal).not.toHaveBeenCalled();
  // "12,50" is not $1,250: no price, no send.
  fireEvent.change(to, { target: { value: 'a1' } });
  fireEvent.change(screen.getByLabelText('Price, in dollars'), { target: { value: '12,50' } });
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Send the proposal' }).disabled).toBe(true);
  expect(screen.getByText(/point for the cents/)).toBeTruthy();
});

it('rate card: nothing can be edited while the stored card is being read or saved', async () => {
  h.api.rateCard.mockResolvedValueOnce(card());
  show(<RateCardPage />);
  fireEvent.change(await waitFor(tierB), { target: { value: '26.50' } });
  const read = held<AdsRateCard>();
  h.api.rateCard.mockReturnValueOnce(read.promise);
  fireEvent.click(screen.getByRole('button', { name: /Save/ }));
  await waitFor(() => expect(tierB().disabled).toBe(true));
  expect(screen.getByLabelText<HTMLInputElement>('Daily game partner on sale').disabled).toBe(true);
  expect(screen.getByLabelText<HTMLInputElement>('Georgia on sale').disabled).toBe(true);
  expect(within(screen.getByRole('group', { name: 'Tier of Georgia' })).getAllByRole<HTMLButtonElement>('button').every((b) => b.disabled)).toBe(true);
  await act(async () => read.answer(card()));
  await screen.findByRole('list', { name: 'What changes' });
  expect(tierB().disabled).toBe(false);
});

it('rate card: a colleague’s save between the list and the confirmation stops the save and shows the new list', async () => {
  const boards = card().placements[0]!;
  h.api.rateCard.mockResolvedValueOnce(card()).mockResolvedValueOnce(card());
  show(<RateCardPage />);
  fireEvent.change(await waitFor(tierB), { target: { value: '26.50' } });
  fireEvent.click(screen.getByRole('button', { name: /Save/ }));
  await screen.findByRole('list', { name: 'What changes' });
  // While the list is open a colleague sets tier A of the same row to $28. Confirming reads the card again.
  const theirs = card({ placements: [{ ...boards, rates: [2800, 2400, 1400] }, card().placements[1]!] });
  h.api.rateCard.mockResolvedValue(theirs);
  fireEvent.click(screen.getByRole('button', { name: 'Save the rate card' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/Nothing was saved/);
  expect(h.api.saveRateCard).not.toHaveBeenCalled();
  // Confirmed again against the new read: their $28 goes back as it is, with this editor's tier B.
  h.api.saveRateCard.mockResolvedValueOnce(card({ placements: [{ ...boards, rates: [2800, 2650, 1400] }, card().placements[1]!] }));
  fireEvent.click(screen.getByRole('button', { name: 'Save the rate card' }));
  await waitFor(() => expect(h.api.saveRateCard).toHaveBeenCalledWith({ placements: [{ id: 'boards', rates: [2800, 2650, 1400], enabled: true }], markets: [] }));
  await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Stadium boards, tier A, dollars per 1,000 viewable impressions').value).toBe('28'));
});

it('rate card: settings that hold only the refused categories are shown, not called missing', async () => {
  h.api.rateCard.mockResolvedValue(card({ settings: { blockedIndustries: ['gambling'] } }));
  show(<RateCardPage />);
  expect(await screen.findByText('gambling')).toBeTruthy();
  expect(screen.queryByText('The server sent no settings.')).toBeNull();
  expect(screen.queryByText('Board loop and prices')).toBeNull();
  cleanup();
  h.api.rateCard.mockResolvedValue(card({ settings: { blockedIndustries: [] } }));
  show(<RateCardPage />);
  expect(await screen.findByText('The server sent no settings.')).toBeTruthy();
});
