import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn() }));
vi.mock('@/services/api-client', () => ({ apiClient: h }));

import { adsApi } from './ads-api';

beforeEach(() => Object.values(h).forEach((f) => f.mockReset()));

describe('reading what the staff endpoints answer', () => {
  it('reads an order whether its fields sit at the top or under `campaign`', async () => {
    const campaign = { id: 'c1', name: 'January boards', markets: ['tr', 'ge'], weeks: ['2027-01-04'], startsOn: '2027-01-04', endsOn: '2027-01-10', priceCents: 24000, creditCents: 10000, cashCents: 14000, card: { headline: '', line: '', code: '', url: '' } };
    const rest = { advertiser: { id: 'a1', name: 'Anadolu', country: 'TR' }, lines: [{ id: 'l1', placementId: 'boards', slots: 2 }], creative: { id: 'k1', name: 'Main', spec: { text: 'ANADOLU', line: 'SINCE 1987', bg: '#1645FF', fg: '#FFFFFF' }, imageUrl: null } };
    h.get.mockResolvedValueOnce([{ ...campaign, ...rest }]);
    const flat = await adsApi.queue();
    h.get.mockResolvedValueOnce({ campaigns: [{ campaign, ...rest }] });
    const nested = await adsApi.queue();
    expect(nested).toEqual(flat);
    expect(flat[0]).toMatchObject({ id: 'c1', priceCents: 24000, advertiser: { name: 'Anadolu' }, lines: [{ placementId: 'boards', slots: 2 }], creative: { spec: { text: 'ANADOLU' } }, card: null });
    expect(h.get).toHaveBeenCalledWith('/admin/ads/queue', undefined, undefined);
  });

  it('never throws on an answer it did not expect', async () => {
    h.get.mockResolvedValue(null);
    expect(await adsApi.queue()).toEqual([]);
    expect(await adsApi.advertisers()).toEqual([]);
    expect(await adsApi.overview()).toEqual({ bookedCents: 0, boardSellThrough: 0, queueCount: 0, newLeads: 0, advertisers: 0 });
    expect(await adsApi.inventory('boards')).toEqual({ capacity: 0, weeks: [], rows: [] });
    expect(await adsApi.rateCard()).toEqual({ placements: [], markets: [], settings: {}, inventory: null });
  });

  it('reads a balance given as two numbers or as an object, and pads a short inventory row', async () => {
    h.get.mockResolvedValueOnce([{ id: 'a1', name: 'A', status: 'active', cashCents: 500, creditCents: 100 }, { id: 'a2', name: 'B', status: 'weird', balance: { cashCents: 700, creditCents: 0 } }]);
    const list = await adsApi.advertisers();
    expect(list.map((a) => [a.status, a.cashCents, a.creditCents])).toEqual([['active', 500, 100], ['pending', 700, 0]]);
    h.get.mockResolvedValueOnce({ capacity: 8, weeks: ['2027-01-04', '2027-01-11'], rows: [{ market: 'tr', name: 'Türkiye', sold: [3] }] });
    expect((await adsApi.inventory('boards')).rows[0]!.sold).toEqual([3, 0]);
    expect(h.get).toHaveBeenLastCalledWith('/admin/ads/inventory', { placement: 'boards' }, undefined);
  });
});

describe('what is sent', () => {
  it('sends each action to the contract path with the contract body', async () => {
    h.post.mockResolvedValue({});
    await adsApi.reject('c 1', 'Too small');
    expect(h.post).toHaveBeenLastCalledWith('/admin/ads/campaigns/c%201/reject', { reason: 'Too small' });
    await adsApi.creditAdvertiser('a1', { amountCents: 5000, note: 'Sorry' });
    expect(h.post).toHaveBeenLastCalledWith('/admin/ads/advertisers/a1/credit', { amountCents: 5000, note: 'Sorry' });
    await adsApi.markTopupPaid('t1');
    expect(h.post).toHaveBeenLastCalledWith('/admin/ads/topups/t1/mark-paid');
    await adsApi.setLeadStage('l1', 'won');
    expect(h.patch).toHaveBeenLastCalledWith('/admin/ads/leads/l1', { stage: 'won' });
    await adsApi.saveRateCard({ placements: [{ id: 'boards', rates: [3200, 2400, 1400], enabled: true }], markets: [{ code: 'ge', tier: 1, enabled: true }] });
    expect(h.put).toHaveBeenLastCalledWith('/admin/ads/rate-card', { placements: [{ id: 'boards', rates: [3200, 2400, 1400], enabled: true }], markets: [{ code: 'ge', tier: 1, enabled: true }] });
    h.get.mockResolvedValueOnce([]);
    await adsApi.topups('pending');
    expect(h.get).toHaveBeenLastCalledWith('/admin/ads/topups', { status: 'pending' }, undefined);
  });
});
