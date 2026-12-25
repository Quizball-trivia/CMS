import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn() }));
vi.mock('@/services/api-client', () => ({ apiClient: h }));

import { adsApi } from './ads-api';

beforeEach(() => Object.values(h).forEach((f) => f.mockReset()));

describe('reading what the staff endpoints answer', () => {
  it('reads an order as the server sends it: `{campaign, advertiser, lines, creative, priceCents}` under `campaigns`', async () => {
    const campaign = { id: 'c1', advertiserId: 'a1', name: 'January boards', markets: ['tr', 'ge'], weeks: ['2027-01-04'], startsOn: '2027-01-04', endsOn: '2027-01-10', priceCents: 24000, creditCents: 10000, cashCents: 14000, promiseImpressions: 6844, submittedAt: '2026-12-25T10:00:00.000Z', card: { headline: '', line: '', code: '', url: '' } };
    const rest = { advertiser: { id: 'a1', name: 'Anadolu', status: 'active' }, lines: [{ id: 'l1', placementId: 'boards', slots: 2 }], creative: { id: 'k1', advertiserId: 'a1', name: 'Main', spec: { text: 'ANADOLU', line: 'SINCE 1987', bg: '#1645FF', fg: '#FFFFFF' }, imageUrl: null, status: 'review' }, priceCents: 24000 };
    h.get.mockResolvedValueOnce({ campaigns: [{ campaign, ...rest }] });
    const [order] = await adsApi.queue();
    expect(order).toEqual({
      id: 'c1', name: 'January boards', advertiser: { id: 'a1', name: 'Anadolu', status: 'active' }, lines: [{ id: 'l1', placementId: 'boards', slots: 2 }],
      markets: ['tr', 'ge'], weeks: ['2027-01-04'], startsOn: '2027-01-04', endsOn: '2027-01-10', priceCents: 24000, creditCents: 10000, cashCents: 14000,
      promiseImpressions: 6844, submittedAt: '2026-12-25T10:00:00.000Z', creative: { id: 'k1', name: 'Main', spec: { text: 'ANADOLU', line: 'SINCE 1987', bg: '#1645FF', fg: '#FFFFFF' }, imageUrl: null }, card: null,
    });
    expect(h.get).toHaveBeenCalledWith('/admin/ads/queue', undefined, undefined);
    // No second shape is tried: a bare list, or the campaign's fields at the top, is not an order.
    h.get.mockResolvedValueOnce([{ ...campaign, ...rest }]);
    expect(await adsApi.queue()).toEqual([]);
    h.get.mockResolvedValueOnce({ campaigns: [{ ...campaign, ...rest }] });
    expect((await adsApi.queue())[0]).toMatchObject({ id: '', priceCents: 0 });
  });

  it('never throws on an answer it did not expect', async () => {
    h.get.mockResolvedValue(null);
    expect(await adsApi.queue()).toEqual([]);
    expect(await adsApi.advertisers()).toEqual([]);
    expect(await adsApi.overview()).toEqual({ bookedCents: 0, boardSellThrough: 0, queueCount: 0, newLeads: 0, advertisers: 0 });
    expect(await adsApi.inventory('boards')).toEqual({ capacity: 0, weeks: [], rows: [] });
    expect(await adsApi.rateCard()).toEqual({ placements: [], markets: [], settings: {}, inventory: null });
  });

  it('reads an advertiser with its balance, owner and the pilot credit still to come, and pads a short inventory row', async () => {
    h.get.mockResolvedValueOnce({ advertisers: [
      { id: 'a1', name: 'A', status: 'pending', country: 'TR', market: 'tr', ownerEmail: 'owner@a.example', bookedCents: 0, balance: { cashCents: 0, creditCents: 0 }, pendingPilotCreditCents: 25000 },
      { id: 'a2', name: 'B', status: 'weird', bookedCents: 24000, balance: { cashCents: 700, creditCents: 100 }, pendingPilotCreditCents: 0, cashCents: 999 },
    ] });
    const all = await adsApi.advertisers();
    expect(all.map((a) => [a.status, a.cashCents, a.creditCents, a.pendingPilotCreditCents, a.ownerEmail])).toEqual([['pending', 0, 0, 25000, 'owner@a.example'], ['pending', 700, 100, 0, null]]);
    h.get.mockResolvedValueOnce({ capacity: 8, weeks: ['2027-01-04', '2027-01-11'], rows: [{ market: 'tr', name: 'Türkiye', sold: [3] }] });
    expect((await adsApi.inventory('boards')).rows[0]!.sold).toEqual([3, 0]);
    expect(h.get).toHaveBeenLastCalledWith('/admin/ads/inventory', { placement: 'boards' }, undefined);
  });

  it('reads invite links, bank top-ups and the traffic snapshot from where the server puts them', async () => {
    h.get.mockResolvedValueOnce({ invites: [{ id: 'i1', slug: 'anadolu-1a2b3c4d', url: 'https://adsmanager.quizball.io/for/anadolu-1a2b3c4d', company: 'Anadolu', market: 'tr', creditCents: 25000, brand: {}, createdAt: '2026-12-25T10:00:00.000Z', openedAt: null, advertiserId: null }] });
    expect((await adsApi.invites())[0]).toMatchObject({ id: 'i1', url: 'https://adsmanager.quizball.io/for/anadolu-1a2b3c4d', creditCents: 25000, advertiserId: null });
    h.get.mockResolvedValueOnce({ topups: [{ id: 't1', advertiserId: 'a1', advertiserName: 'Anadolu', amountCents: 60000, method: 'bank', status: 'pending', reference: 'QBA-7Y6EE3', createdAt: '2026-12-25T10:00:00.000Z', paidAt: null }] });
    expect((await adsApi.topups('pending'))[0]).toMatchObject({ advertiserName: 'Anadolu', amountCents: 60000, reference: 'QBA-7Y6EE3' });
    h.get.mockResolvedValueOnce({ placements: [], markets: [], settings: { inventory: { visitors7: 1 } }, inventory: { asOf: '2026-12-25T00:00:00.000Z', source: 'fallback', visitors7: 53168, visitors30: 143578, views7: 805095, views30: 2045362, bases: { board: 66756, kickoff: 28412, queue: 53847, result: 83461, home: 132849, daily: 59283 } } });
    expect((await adsApi.rateCard()).inventory).toEqual({ visitors7: 53168, visitors30: 143578, views7: 805095, views30: 2045362, bases: { board: 66756, kickoff: 28412, queue: 53847, result: 83461, daily: 59283, home: 132849 }, readAt: '2026-12-25T00:00:00.000Z', source: 'fallback' });
  });
});

describe('what an action answers', () => {
  it('says whether marking a top-up paid added the money, and the match that came with it', async () => {
    h.post.mockResolvedValueOnce({ topup: { id: 't1' }, credited: true, matchCents: 25000 });
    expect(await adsApi.markTopupPaid('t1')).toEqual({ credited: true, matchCents: 25000 });
    h.post.mockResolvedValueOnce({ topup: { id: 't1' }, credited: false, matchCents: 0 });
    expect(await adsApi.markTopupPaid('t1')).toEqual({ credited: false, matchCents: 0 });
    // An answer that does not say is "not known", never "added".
    h.post.mockResolvedValueOnce({ ok: true });
    expect(await adsApi.markTopupPaid('t1')).toEqual({ credited: null, matchCents: 0 });
    h.post.mockResolvedValueOnce(undefined);
    expect(await adsApi.markTopupPaid('t1')).toEqual({ credited: null, matchCents: 0 });
  });

  it('returns the rate card the server stored after a save', async () => {
    h.put.mockResolvedValueOnce({ placements: [{ id: 'boards', name: 'Stadium boards', kind: 'board', mode: 'self', capacity: 8, base: 'board', coverage: 1, rates: [3200, 2650, 1400], freq: 2.9, enabled: true }], markets: [], settings: {}, inventory: null });
    const stored = await adsApi.saveRateCard({ placements: [{ id: 'boards', rates: [3200, 2650, 1400], enabled: true }], markets: [] });
    expect(stored.placements[0]!.rates).toEqual([3200, 2650, 1400]);
  });
});

describe('what is sent', () => {
  it('sends each action to the contract path with the contract body', async () => {
    h.post.mockResolvedValue({});
    await adsApi.reject('c 1', 'Too small');
    expect(h.post).toHaveBeenLastCalledWith('/admin/ads/campaigns/c%201/reject', { reason: 'Too small' });
    await adsApi.creditAdvertiser('a1', { amountCents: 5000, note: 'Sorry', key: 'k-1' });
    expect(h.post).toHaveBeenLastCalledWith('/admin/ads/advertisers/a1/credit', { amountCents: 5000, note: 'Sorry', key: 'k-1' });
    await adsApi.unblockAdvertiser('a1');
    expect(h.post).toHaveBeenLastCalledWith('/admin/ads/advertisers/a1/unblock');
    await adsApi.markTopupPaid('t1');
    expect(h.post).toHaveBeenLastCalledWith('/admin/ads/topups/t1/mark-paid');
    // A proposal goes with its lead: the server moves the lead on, so this is the only call.
    await adsApi.sendProposal({ leadId: 'l1', advertiserId: 'a1', title: 'Cup', items: ['A weekend knockout'], priceCents: 30000 });
    expect(h.post).toHaveBeenLastCalledWith('/admin/ads/proposals', { leadId: 'l1', advertiserId: 'a1', title: 'Cup', items: ['A weekend knockout'], priceCents: 30000 });
    expect(h.patch).not.toHaveBeenCalled();
    await adsApi.setLeadStage('l1', 'won');
    expect(h.patch).toHaveBeenLastCalledWith('/admin/ads/leads/l1', { stage: 'won' });
    await adsApi.saveRateCard({ placements: [{ id: 'boards', rates: [3200, 2400, 1400], enabled: true }], markets: [{ code: 'ge', tier: 1, enabled: true }] });
    expect(h.put).toHaveBeenLastCalledWith('/admin/ads/rate-card', { placements: [{ id: 'boards', rates: [3200, 2400, 1400], enabled: true }], markets: [{ code: 'ge', tier: 1, enabled: true }] });
    h.get.mockResolvedValueOnce({ topups: [] });
    await adsApi.topups('pending');
    expect(h.get).toHaveBeenLastCalledWith('/admin/ads/topups', { status: 'pending' }, undefined);
  });
});
