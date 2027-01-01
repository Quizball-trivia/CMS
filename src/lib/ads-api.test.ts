import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn() }));
vi.mock('@/services/api-client', () => ({ apiClient: h }));

import { adsApi } from './ads-api';

beforeEach(() => Object.values(h).forEach((f) => f.mockReset()));

describe('reading what the staff endpoints answer', () => {
  it('reads an order as the server sends it: `{campaign, advertiser, lines, creative, cells, limited, …}` under `campaigns`', async () => {
    const campaign = { id: 'c1', advertiserId: 'a1', name: 'January boards', markets: ['tr', 'ge'], startsOn: '2027-01-04', endsOn: '2027-01-17', budgetCents: 24000, spentCents: 0, creditCents: 10000, cashCents: 14000, impressions: 0, plannedImpressions: 13000, blendedCpmCents: 1846, submittedAt: '2026-12-25T10:00:00.000Z', card: { headline: '', line: '', code: '', url: '' } };
    const cells = [
      { placementId: 'boards', market: 'tr', cpmCents: 2400, budgetCents: 18000, plannedImpressions: 7500, impressions: 0, spentCents: 0 },
      { placementId: 'boards', market: 'ge', cpmCents: 2400, budgetCents: 6000, plannedImpressions: 2500, impressions: 0, spentCents: 0 },
    ];
    const rest = { advertiser: { id: 'a1', name: 'Anadolu', status: 'active' }, lines: [{ id: 'l1', placementId: 'boards' }], creative: { id: 'k1', advertiserId: 'a1', name: 'Main', spec: { text: 'ANADOLU', line: 'SINCE 1987', bg: '#1645FF', fg: '#FFFFFF' }, imageUrl: null, status: 'review' }, cells, limited: true };
    const read = {
      id: 'c1', name: 'January boards', advertiser: { id: 'a1', name: 'Anadolu', status: 'active' }, lines: [{ id: 'l1', placementId: 'boards' }],
      markets: ['tr', 'ge'], startsOn: '2027-01-04', endsOn: '2027-01-17', budgetCents: 24000, creditCents: 10000, cashCents: 14000,
      plannedImpressions: 13000, blendedCpmCents: 1846, limited: true, cells,
      submittedAt: '2026-12-25T10:00:00.000Z', creative: { id: 'k1', name: 'Main', spec: { text: 'ANADOLU', line: 'SINCE 1987', bg: '#1645FF', fg: '#FFFFFF' }, imageUrl: null }, card: null,
    };
    h.get.mockResolvedValueOnce({ campaigns: [{ campaign, ...rest }] });
    expect((await adsApi.queue())[0]).toEqual(read);
    expect(h.get).toHaveBeenCalledWith('/admin/ads/queue', undefined, undefined);
    // The contract names the budget, dates, planned impressions and blended CPM on the item itself: read from there too.
    const { budgetCents, startsOn, endsOn, plannedImpressions, blendedCpmCents, ...bare } = campaign;
    h.get.mockResolvedValueOnce({ campaigns: [{ campaign: bare, ...rest, budgetCents, startsOn, endsOn, plannedImpressions, blendedCpmCents }] });
    expect((await adsApi.queue())[0]).toEqual(read);
    // An order the server did not call limited is not limited, and one without cells has none.
    h.get.mockResolvedValueOnce({ campaigns: [{ campaign, advertiser: rest.advertiser, lines: rest.lines, creative: null }] });
    expect((await adsApi.queue())[0]).toMatchObject({ limited: false, cells: [], creative: null });
    // No other shape is tried: a bare list, or the campaign's id at the top, is not an order.
    h.get.mockResolvedValueOnce([{ ...campaign, ...rest }]);
    expect(await adsApi.queue()).toEqual([]);
    h.get.mockResolvedValueOnce({ campaigns: [{ ...campaign, ...rest }] });
    expect((await adsApi.queue())[0]).toMatchObject({ id: '', name: '' });
    // The v1 price is not a budget.
    h.get.mockResolvedValueOnce({ campaigns: [{ campaign: { id: 'c1', priceCents: 24000, promiseImpressions: 6844 }, priceCents: 24000 }] });
    expect((await adsApi.queue())[0]).toMatchObject({ budgetCents: 0, plannedImpressions: 0 });
  });

  it('never throws on an answer it did not expect', async () => {
    h.get.mockResolvedValue(null);
    expect(await adsApi.queue()).toEqual([]);
    expect(await adsApi.advertisers()).toEqual([]);
    expect(await adsApi.overview()).toEqual({ bookedCents: 0, spentCents30: 0, boardSellThrough: 0, queueCount: 0, newLeads: 0, advertisers: 0 });
    expect(await adsApi.inventory('boards')).toEqual({ weeks: [], rows: [] });
    expect(await adsApi.rateCard()).toEqual({ placements: [], markets: [], settings: {}, inventory: null });
  });

  it('reads the overview: booked budgets, spend of the last 30 days and the board fill', async () => {
    h.get.mockResolvedValueOnce({ bookedCents: 240000, spentCents30: 81250, boardSellThrough: 0.42, queueCount: 2, newLeads: 1, advertisers: 7 });
    expect(await adsApi.overview()).toEqual({ bookedCents: 240000, spentCents30: 81250, boardSellThrough: 0.42, queueCount: 2, newLeads: 1, advertisers: 7 });
  });

  it('reads an advertiser with its booked budgets, spend, balance, owner and the pilot credit still to come, and pads a short inventory row', async () => {
    h.get.mockResolvedValueOnce({ advertisers: [
      { id: 'a1', name: 'A', status: 'pending', country: 'TR', market: 'tr', ownerEmail: 'owner@a.example', bookedCents: 0, balance: { cashCents: 0, creditCents: 0 }, pendingPilotCreditCents: 25000 },
      { id: 'a2', name: 'B', status: 'weird', bookedCents: 24000, spentCents: 9100, balance: { cashCents: 700, creditCents: 100 }, pendingPilotCreditCents: 0, cashCents: 999 },
    ] });
    const all = await adsApi.advertisers();
    expect(all.map((a) => [a.status, a.cashCents, a.creditCents, a.pendingPilotCreditCents, a.ownerEmail])).toEqual([['pending', 0, 0, 25000, 'owner@a.example'], ['pending', 700, 100, 0, null]]);
    expect(all.map((a) => [a.bookedCents, a.spentCents])).toEqual([[0, 0], [24000, 9100]]);
    h.get.mockResolvedValueOnce({ weeks: ['2027-01-04', '2027-01-11'], rows: [{ market: 'tr', name: 'Türkiye', cpmCents: 2400, forecast: [9357, 9357], planned: [3000] }] });
    expect(await adsApi.inventory('boards')).toEqual({ weeks: ['2027-01-04', '2027-01-11'], rows: [{ market: 'tr', name: 'Türkiye', cpmCents: 2400, forecast: [9357, 9357], planned: [3000, 0] }] });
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

describe('the settings of the rate card', () => {
  it('reads the order limits and the pacing, and leaves out a setting the server did not send', async () => {
    const settings = {
      loop: { slots: 8, seconds: 6, sponsorSlots: 6 },
      pricing: { minBudgetCents: 5000, maxBudgetCents: 5000000, minDays: 3, maxDays: 56, leadDays: 2, horizonDays: 90 },
      pacing: { headroom: 1.15, sellableShare: 0.85, minChance: 0.02 },
      credits: { pilotDefaultCents: 10000, matchCapCents: 25000, validDays: 30 },
      estimate: { low: 0.8, high: 1.15, inViewRate: 0.93 },
      blockedIndustries: ['betting', 'alcohol', 'crypto'],
      inventory: null,
    };
    h.get.mockResolvedValueOnce({ placements: [], markets: [], settings, inventory: null });
    const kept: Record<string, unknown> = { ...settings };
    delete kept.inventory;
    expect((await adsApi.rateCard()).settings).toEqual(kept);
    h.get.mockResolvedValueOnce({ placements: [], markets: [], settings: { blockedIndustries: ['gambling'], shares: [{ slots: 1, mult: 1 }] }, inventory: null });
    expect((await adsApi.rateCard()).settings).toEqual({ blockedIndustries: ['gambling'] });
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

  it('says whether a credit was added by this request', async () => {
    const body = { amountCents: 5000, note: 'Sorry', key: 'k-1' };
    h.post.mockResolvedValueOnce({ id: 'a1', credited: false });
    expect(await adsApi.creditAdvertiser('a1', body)).toEqual({ credited: false });
    h.post.mockResolvedValueOnce({ id: 'a1' });
    expect(await adsApi.creditAdvertiser('a1', body)).toEqual({ credited: null });
  });

  it('returns the rate card the server stored after a save', async () => {
    h.put.mockResolvedValueOnce({ placements: [{ id: 'boards', name: 'Stadium boards', kind: 'board', mode: 'self', base: 'board', coverage: 1, rates: [3200, 2650, 1400], freq: 2.9, enabled: true }], markets: [], settings: {}, inventory: null });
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
    // Settings go in the same request, each one whole.
    const pacing = { headroom: 1.2, sellableShare: 0.85, minChance: 0.02 };
    await adsApi.saveRateCard({ placements: [], markets: [], settings: { pacing } });
    expect(h.put).toHaveBeenLastCalledWith('/admin/ads/rate-card', { placements: [], markets: [], settings: { pacing } });
    h.get.mockResolvedValueOnce({ topups: [] });
    await adsApi.topups('pending');
    expect(h.get).toHaveBeenLastCalledWith('/admin/ads/topups', { status: 'pending' }, undefined);
  });
});
