import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AdsAdvertiser, AdsQueueItem, AdsRateCard } from '@/types/ads';

const h = vi.hoisted(() => ({
  api: {
    overview: vi.fn(), queue: vi.fn(), topups: vi.fn(), advertisers: vi.fn(), inventory: vi.fn(), rateCard: vi.fn(), saveRateCard: vi.fn(), markTopupPaid: vi.fn(),
    creditAdvertiser: vi.fn(), unblockAdvertiser: vi.fn(), approve: vi.fn(), reject: vi.fn(), verifyAdvertiser: vi.fn(), invites: vi.fn(), createInvite: vi.fn(), leads: vi.fn(), sendProposal: vi.fn(),
  },
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}));
vi.mock('@/lib/ads-api', () => ({ adsApi: h.api }));
vi.mock('sonner', () => ({ toast: h.toast }));
vi.mock('next/navigation', () => ({ usePathname: () => '/hq/partners/ads' }));

import AdvertisersPage from '../partners/ads/advertisers/page';
import InventoryPage from '../partners/ads/inventory/page';
import InvitesPage from '../partners/ads/invites/page';
import LeadsPage from '../partners/ads/leads/page';
import ReviewPage from '../partners/ads/page';
import RateCardPage from '../partners/ads/rate-card/page';
import TopupsPage from '../partners/ads/top-ups/page';
import { ApiClientError } from '@/services/api-client';

const card = (over: Partial<AdsRateCard> = {}): AdsRateCard => ({
  placements: [
    { id: 'boards', name: 'Stadium boards', kind: 'board', mode: 'self', base: 'board', coverage: 1, rates: [3200, 2400, 1400], freq: 2.9, enabled: true },
    { id: 'daily', name: 'Daily game partner', kind: 'card', mode: 'self', base: 'daily', coverage: 0.34, rates: [2200, 1600, 900], freq: 3.4, enabled: false },
  ],
  markets: [{ code: 'ge', name: 'Georgia', tier: 1, enabled: true }, { code: 'gb', name: 'United Kingdom', tier: 0, enabled: true }],
  settings: {},
  inventory: null,
  ...over,
});
const advertiser = (over: Partial<AdsAdvertiser> = {}): AdsAdvertiser => ({
  id: 'a1', name: 'Anadolu', status: 'active', country: 'TR', market: 'tr', industry: null, website: null, ownerEmail: null, bookedCents: 0, spentCents: 0, cashCents: 1000, creditCents: 2000,
  pendingPilotCreditCents: 0, createdAt: null, verifiedAt: null, ...over,
});
const order = (status: AdsAdvertiser['status'], over: Partial<AdsQueueItem> = {}): AdsQueueItem => ({
  id: 'c1', name: 'January boards', advertiser: { id: 'a1', name: 'Anadolu', status }, lines: [{ id: 'l1', placementId: 'boards' }], markets: ['tr', 'ge'],
  startsOn: '2027-01-04', endsOn: '2027-01-17', budgetCents: 24000, creditCents: null, cashCents: null, plannedImpressions: 10000, blendedCpmCents: 2400, limited: false,
  cells: [
    { placementId: 'boards', market: 'tr', cpmCents: 2400, budgetCents: 18000, plannedImpressions: 7500, impressions: 0, spentCents: 0 },
    { placementId: 'boards', market: 'ge', cpmCents: 2400, budgetCents: 6000, plannedImpressions: 2500, impressions: 0, spentCents: 0 },
  ],
  submittedAt: null, creative: null, card: null, ...over,
});
const settings = (): AdsRateCard['settings'] => ({
  pricing: { minBudgetCents: 5000, maxBudgetCents: 5000000, minDays: 3, maxDays: 56, leadDays: 2, horizonDays: 90 },
  pacing: { headroom: 1.15, sellableShare: 0.85, minChance: 0.02 },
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
  h.api.overview.mockResolvedValue({ bookedCents: 0, spentCents30: 0, boardSellThrough: 0, queueCount: 0, newLeads: 0, advertisers: 0 });
  h.api.topups.mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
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
  expect(screen.getByRole('alert').textContent).toMatch(/Someone else also changed Stadium boards, tier B CPM/);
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

/** Opens the credit dialog and sends the default $50 with a note. */
async function grantFifty() {
  fireEvent.click(await screen.findByRole('button', { name: 'Grant credit to Anadolu' }));
  fireEvent.change(await screen.findByLabelText('Why (required)'), { target: { value: 'Late approval' } });
  fireEvent.click(screen.getByRole('button', { name: 'Grant $50 credit' }));
}
const sentCredits = () => h.api.creditAdvertiser.mock.calls.map(([, body]) => body as { amountCents: number; note: string; key: string });

it('advertisers: a credit whose answer was lost is the same credit when tried again, also after the dialog was closed and the page reloaded', async () => {
  h.api.advertisers.mockResolvedValueOnce([advertiser()]).mockResolvedValue([advertiser({ creditCents: 7000 })]);
  h.api.creditAdvertiser.mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce({ credited: false });
  show(<AdvertisersPage />);
  await grantFifty();
  const retry = await screen.findByRole<HTMLButtonElement>('button', { name: 'Try the $50 credit again' });
  // Opening the dialog read the list again: the figure is the fresh $70, not the $20 the row showed.
  await waitFor(() => expect(screen.getByRole('dialog').textContent).toMatch(/which is now \$70\./));
  await waitFor(() => expect(retry.disabled).toBe(false));
  // Another amount under the same key would be answered "done" for the first amount, so neither field can be changed.
  expect(screen.getByLabelText<HTMLInputElement>('Amount, in dollars').disabled).toBe(true);
  expect(screen.getByLabelText<HTMLTextAreaElement>('Why (required)').disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  cleanup();

  show(<AdvertisersPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Grant credit to Anadolu' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/may already be on their balance/);
  fireEvent.click(screen.getByRole('button', { name: 'Try the $50 credit again' }));
  await waitFor(() => expect(h.toast.message).toHaveBeenCalledWith(expect.stringMatching(/has the \$50 credit, and nothing was added a second time/)));
  expect(h.toast.success).not.toHaveBeenCalled();
  const sent = sentCredits();
  expect(sent).toHaveLength(2);
  expect(sent[0]!.key).toMatch(/^[0-9a-f-]{36}$/);
  expect(sent[1]).toEqual(sent[0]);

  // Settled: the next credit is a new one.
  h.api.creditAdvertiser.mockResolvedValueOnce({ credited: true });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await grantFifty();
  await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('$50 credit granted to Anadolu.'));
  expect(sentCredits()[2]!.key).not.toBe(sent[0]!.key);
});

it('advertisers: a credit the server refused can be corrected, but a refused repeat keeps the first try open', async () => {
  const no = (status: number) => new ApiClientError({ code: 'X', message: 'Not allowed', details: null, request_id: null }, status);
  h.api.advertisers.mockResolvedValue([advertiser()]);
  h.api.creditAdvertiser.mockRejectedValueOnce(no(422)).mockRejectedValueOnce(no(503)).mockRejectedValueOnce(no(403));
  show(<AdvertisersPage />);
  await grantFifty();
  await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith('Not allowed'));
  const amount = screen.getByLabelText<HTMLInputElement>('Amount, in dollars');
  await waitFor(() => expect(amount.disabled).toBe(false));
  fireEvent.change(amount, { target: { value: '40' } });
  fireEvent.click(screen.getByRole('button', { name: 'Grant $40 credit' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Try the $40 credit again' }));
  await waitFor(() => expect(h.api.creditAdvertiser).toHaveBeenCalledTimes(3));
  await waitFor(() => expect(h.toast.error).toHaveBeenCalledTimes(3));
  expect(screen.getByRole('button', { name: 'Try the $40 credit again' })).toBeTruthy();
  const sent = sentCredits();
  expect(sent[1]!.key).not.toBe(sent[0]!.key);
  expect(sent[2]).toEqual(sent[1]);
  // Given up on purpose: the fields open again for a new credit.
  fireEvent.click(screen.getByRole('button', { name: 'Forget it and start a new credit' }));
  expect(screen.getByLabelText<HTMLInputElement>('Amount, in dollars').disabled).toBe(false);
  expect(screen.queryByText(/may already be on their balance/)).toBeNull();
});

it('advertisers: the business check cannot be passed for a company a colleague has blocked meanwhile', async () => {
  const waiting = advertiser({ status: 'pending', pendingPilotCreditCents: 10000 });
  h.api.advertisers.mockResolvedValueOnce([waiting]).mockResolvedValue([{ ...waiting, status: 'blocked', pendingPilotCreditCents: 0 }]);
  show(<AdvertisersPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Pass business check' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/Someone has blocked this company meanwhile/);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Pass the check' }).disabled).toBe(true);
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
  expect(screen.queryByText('Board loop and estimates')).toBeNull();
  cleanup();
  h.api.rateCard.mockResolvedValue(card({ settings: { blockedIndustries: [] } }));
  show(<RateCardPage />);
  expect(await screen.findByText('The server sent no settings.')).toBeTruthy();
});

it('review queue: an order shows its budget, planned impressions, blended CPM and the split by placement and country', async () => {
  h.api.overview.mockResolvedValue({ bookedCents: 240000, spentCents30: 81250, boardSellThrough: 0.42, queueCount: 1, newLeads: 0, advertisers: 7 });
  h.api.queue.mockResolvedValue([order('active')]);
  show(<ReviewPage />);
  const card = await screen.findByRole('article', { name: 'Order January boards' });
  expect(card.textContent).toMatch(/4 Jan – 17 Jan 2027 · 14 days/);
  expect(card.textContent).toMatch(/10,000 viewable/);
  expect(card.textContent).toMatch(/\$24 per 1,000 viewable impressions/);
  const rows = within(within(card).getByRole('table')).getAllByRole('row').map((r) => r.textContent);
  expect(rows).toEqual(['PlacementCountryCPMBudgetPlanned impressions', 'Stadium boardsTürkiye$24$1807,500', 'Stadium boardsGeorgia$24$602,500', 'Whole order$24$24010,000']);
  // The budget is not larger than the audience can use: no warning.
  expect(within(card).queryByRole('alert')).toBeNull();
  // The numbers of the business: budgets booked, spend and the fill of the boards.
  await waitFor(() => expect(screen.getByText('$2,400')).toBeTruthy());
  expect(screen.getByText('$812.50')).toBeTruthy();
  expect(screen.getByText('42%')).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/slot|week price|promise|shortfall/i);
});

it('review queue: a budget the audience cannot use is flagged on the order and in the approval', async () => {
  h.api.queue.mockResolvedValue([order('active', { limited: true, plannedImpressions: 6000, blendedCpmCents: 2400 })]);
  show(<ReviewPage />);
  const card = await screen.findByRole('article', { name: 'Order January boards' });
  expect(within(card).getByRole('alert').textContent).toMatch(/larger than the audience can use.*goes back to the advertiser/);
  // It can still be approved: the unspent part is returned.
  fireEvent.click(within(card).getByRole('button', { name: 'Approve' }));
  const dialog = await screen.findByRole('dialog');
  expect(dialog.textContent).toMatch(/charged only for viewable impressions that are counted/);
  expect(dialog.textContent).toMatch(/part of it is expected to come back to them unspent/);
});

it('inventory: each week shows planned of forecast, with the country’s CPM and what is still open', async () => {
  h.api.rateCard.mockResolvedValue(card({ settings: settings() }));
  h.api.inventory.mockResolvedValue({ weeks: ['2027-01-04', '2027-01-11'], rows: [{ market: 'tr', name: 'Türkiye', cpmCents: 2400, forecast: [10000, 12000], planned: [4250, 0] }] });
  show(<InventoryPage />);
  const row = await screen.findByRole('row', { name: /Türkiye/ });
  expect(h.api.inventory).toHaveBeenCalledWith('boards', expect.anything());
  expect(within(row).getAllByRole('cell').map((c) => c.textContent)).toEqual(['$24', '4.3kof 10k', '0of 12k']);
  // 85% of the forecast can be sold: 8,500 in the first week, of which 4,250 is planned.
  await waitFor(() => expect(within(row).getAllByRole('cell')[1]!.getAttribute('title')).toBe('Türkiye, week of 4 Jan 2027: 4,250 planned of 10,000 forecast. 8,500 can be sold, 4,250 still open.'));
  expect(screen.getByText('4,250 planned of 22,000 forecast (23% of what can be sold)')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Matchmaking screen' }));
  await waitFor(() => expect(h.api.inventory).toHaveBeenCalledWith('queue', expect.anything()));
});

it('advertisers: the list shows booked budgets and spend', async () => {
  h.api.advertisers.mockResolvedValue([advertiser({ bookedCents: 240000, spentCents: 81250 })]);
  show(<AdvertisersPage />);
  const row = await screen.findByRole('row', { name: /Anadolu/ });
  expect(within(row).getAllByRole('cell').slice(2, 4).map((c) => c.textContent)).toEqual(['$2,400', '$812.50']);
  expect(screen.getByRole('columnheader', { name: 'Booked budgets' })).toBeTruthy();
  expect(screen.getByRole('columnheader', { name: 'Spent' })).toBeTruthy();
});

it('rate card: the CPM by country follows the typed CPMs and tiers', async () => {
  h.api.rateCard.mockResolvedValue(card());
  show(<RateCardPage />);
  fireEvent.change(await waitFor(tierB), { target: { value: '26.50' } });
  const preview = screen.getByRole('table', { name: 'Preview of the CPM of each placement in each country' });
  const cells = (country: RegExp) => within(within(preview).getByRole('row', { name: country })).getAllByRole('cell').map((c) => c.textContent);
  // Georgia is tier B: the typed $26.50, not the stored $24. The UK is tier A and unchanged.
  expect(cells(/Georgia/)).toEqual(['$26.50 (was $24)', '$16']);
  expect(cells(/United Kingdom/)).toEqual(['$32', '$22']);
  // Moving Georgia to tier A moves it to the tier A CPMs.
  fireEvent.click(within(screen.getByRole('group', { name: 'Tier of Georgia' })).getByRole('button', { name: 'A' }));
  expect(cells(/Georgia/)).toEqual(['$32 (was $24)', '$22 (was $16)']);
});

it('rate card: order limits and pacing are checked as typed and saved whole, only the ones changed', async () => {
  h.api.rateCard.mockResolvedValue(card({ settings: settings() }));
  h.api.saveRateCard.mockResolvedValueOnce(card({ settings: { ...settings(), pacing: { headroom: 1.15, sellableShare: 0.8, minChance: 0.02 } } }));
  show(<RateCardPage />);
  const sellable = await screen.findByLabelText<HTMLInputElement>('Sellable share of the forecast');
  expect(sellable.value).toBe('85');
  expect(screen.getByLabelText<HTMLInputElement>('Headroom').value).toBe('15');
  expect(screen.getByLabelText<HTMLInputElement>('Smallest budget').value).toBe('50');
  // The editors for slot shares, the price floor, rounding and the multi-market discount are gone.
  expect(document.body.textContent).not.toMatch(/share of the loop|rounded to|Discount for many countries|Lowest price of a line/);
  // A value out of range cannot be saved.
  fireEvent.change(sellable, { target: { value: '5' } });
  expect(screen.getByText('The sellable share has to be between 10% and 100%.')).toBeTruthy();
  expect(screen.getByText(/1 value is not valid/)).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /Save/ }).disabled).toBe(true);
  fireEvent.change(sellable, { target: { value: '80' } });
  expect(screen.getByText('was 85%')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Save/ }));
  const list = await screen.findByRole('list', { name: 'What changes' });
  expect(list.textContent).toBe('Sellable share of the forecast85%80%');
  fireEvent.click(screen.getByRole('button', { name: 'Save the rate card' }));
  // Pacing goes whole; the order limits and every row were not touched, so they are not sent.
  await waitFor(() => expect(h.api.saveRateCard).toHaveBeenCalledWith({ placements: [], markets: [], settings: { pacing: { headroom: 1.15, sellableShare: 0.8, minChance: 0.02 } } }));
  await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Sellable share of the forecast').value).toBe('80'));
  expect(screen.getByText('No unsaved changes.')).toBeTruthy();
});

it('rate card: a server that sent no order limits or pacing gets no editor for them', async () => {
  h.api.rateCard.mockResolvedValue(card());
  show(<RateCardPage />);
  expect(await screen.findByText('The server sent no order limits and no pacing, so they cannot be edited here.')).toBeTruthy();
  expect(screen.queryByLabelText('Smallest budget')).toBeNull();
});

it.each([
  ['Approve', 'Approve the order', 'approve', /^Approved\. Anadolu/],
  ['Ask for changes', 'Send it back and return the money', 'reject', /^Sent back with the reason\. \$240/],
] as const)('review queue: %s is confirmed on screen although the order leaves the queue before the action ends', async (open, confirm, call, said) => {
  // The queue without the order is read while the other lists are still on their way, so the dialog is gone first.
  const numbers = held<unknown>();
  h.api.queue.mockResolvedValue([order('active')]);
  h.api[call].mockImplementationOnce(() => {
    h.api.queue.mockResolvedValue([order('active', { id: 'c2', name: 'February boards' })]);
    h.api.overview.mockReturnValue(numbers.promise);
    return Promise.resolve({});
  });
  show(<ReviewPage />);
  fireEvent.click(await screen.findByRole('button', { name: open }));
  if (call === 'reject') fireEvent.change(await screen.findByLabelText(/Reason the advertiser reads/), { target: { value: 'Too small to read' } });
  const button = await screen.findByRole<HTMLButtonElement>('button', { name: confirm });
  await waitFor(() => expect(button.disabled).toBe(false));
  fireEvent.click(button);
  await screen.findByText('February boards');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  // Another order is opened meanwhile: finishing the first one must not close it.
  fireEvent.click(screen.getByRole('button', { name: open }));
  await screen.findByRole('dialog');
  await act(async () => { numbers.answer({ bookedCents: 0, spentCents30: 0, boardSellThrough: 0, queueCount: 0, newLeads: 0, advertisers: 0 }); });
  await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith(expect.stringMatching(said)));
  expect(screen.getByRole('dialog').textContent).toMatch(/February boards/);
});

it('review queue: an order cannot be sent back until the queue has been read again', async () => {
  h.api.queue.mockResolvedValueOnce([order('active')]).mockRejectedValueOnce(new Error('Server down')).mockRejectedValueOnce(new Error('Server down')).mockResolvedValue([order('active')]);
  show(<ReviewPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ask for changes' }));
  const dialog = await screen.findByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText(/Reason the advertiser reads/), { target: { value: 'Too small to read' } });
  const send = within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Send it back and return the money' });
  expect(send.disabled).toBe(true);
  expect((await within(dialog).findByRole('alert', {}, { timeout: 4000 })).textContent).toMatch(/could not be read/);
  expect(send.disabled).toBe(true);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(send.disabled).toBe(false));
});

it('top-ups: an unfinished card checkout is neither listed nor counted', async () => {
  const topup = { id: 't1', advertiserId: 'a1', advertiserName: 'Anadolu', amountCents: 50000, method: 'bank' as const, status: 'pending' as const, reference: 'QBA-7F3K2M', createdAt: null };
  h.api.topups.mockResolvedValue([topup, { ...topup, id: 't2', method: 'card', reference: 'QBA-CARD22' }]);
  show(<TopupsPage />);
  expect(await screen.findByText('QBA-7F3K2M')).toBeTruthy();
  expect(screen.queryByText('QBA-CARD22')).toBeNull();
  expect(screen.getByText(/^\$500 announced in all/)).toBeTruthy();
});

it('inventory: the total says how far orders plan past what can be sold, and names the forecast when the sellable share is unknown', async () => {
  h.api.inventory.mockResolvedValue({ weeks: ['2027-01-04'], rows: [{ market: 'tr', name: 'Türkiye', cpmCents: 2400, forecast: [10000], planned: [13600] }] });
  h.api.rateCard.mockResolvedValue(card({ settings: settings() }));
  show(<InventoryPage />);
  expect(await screen.findByText('13,600 planned of 10,000 forecast (160% of what can be sold)')).toBeTruthy();
  cleanup();
  h.api.rateCard.mockResolvedValue(card());
  show(<InventoryPage />);
  expect(await screen.findByText('13,600 planned of 10,000 forecast (136% of the forecast)')).toBeTruthy();
  expect(screen.getByTitle(/0 of the forecast is not planned yet\.$/)).toBeTruthy();
  expect(screen.queryByText(/Could not read how much of the forecast can be sold/)).toBeNull();
  cleanup();
  // A share that could not be read is not a share that is not set: the screen says so.
  h.api.rateCard.mockRejectedValue(new Error('Server down'));
  show(<InventoryPage />);
  expect(await screen.findByText(/Could not read how much of the forecast can be sold/, {}, { timeout: 4000 })).toBeTruthy();
});

it('rate card: limits that contradict what a colleague stored meanwhile cannot be saved', async () => {
  h.api.rateCard.mockResolvedValueOnce(card({ settings: settings() }));
  show(<RateCardPage />);
  fireEvent.change(await screen.findByLabelText('Largest budget'), { target: { value: '400' } });
  h.api.rateCard.mockResolvedValue(card({ settings: { ...settings(), pricing: { ...settings().pricing!, minBudgetCents: 60000 } } }));
  fireEvent.click(screen.getByRole('button', { name: /Save/ }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/cannot be saved together.*largest budget cannot be below the smallest/i);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save the rate card' }).disabled).toBe(true);
  expect(h.api.saveRateCard).not.toHaveBeenCalled();
});
