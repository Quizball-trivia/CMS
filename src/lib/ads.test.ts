import { describe, expect, it } from 'vitest';
import type { AdsRateCard } from '@/types/ads';
import {
  centsToField, changedElsewhere, changedRows, compact, dollarsToCents, fillShare, flightDays, fullness, MAX_PROPOSAL_CENTS, pacingFrom, pacingProblems, pacingText, pricingFrom, pricingProblems,
  pricingText, proposalItems, rateCardChanges, rateProblem, safeHex, safeUrl, settingConflicts, shortDay, usd,
} from './ads';

describe('money', () => {
  it('shows cents as dollars, with cents only when there are some', () => {
    expect(usd(125000)).toBe('$1,250');
    expect(usd(1250)).toBe('$12.50');
    expect(usd(0)).toBe('$0');
    expect(usd(-4000)).toBe('−$40');
    expect(usd(null)).toBe('—');
  });

  it('reads a typed dollar amount as whole cents, and refuses anything that is not one', () => {
    expect(dollarsToCents('32')).toBe(3200);
    expect(dollarsToCents(' $1,250.5 ')).toBe(125050);
    expect(dollarsToCents('0.07')).toBe(7);
    // 19.99 * 100 is 1998.9999… in floating point: the cents are read from the text, not multiplied.
    expect(dollarsToCents('19.99')).toBe(1999);
    for (const bad of ['', 'abc', '-5', '12.345', '1e3', '12.', '.5']) expect(dollarsToCents(bad)).toBeNull();
    // A comma is a thousands mark only. "12,50" (a decimal comma) must never become $1,250.
    expect(dollarsToCents('1,250')).toBe(125000);
    expect(dollarsToCents('1,250,000.5')).toBe(125000050);
    for (const bad of ['12,50', '1,25', '1,2345', ',250', '1250,', '1,,250', '12,50.00', '1234,567']) expect(dollarsToCents(bad)).toBeNull();
    expect(rateProblem('12,50')).toMatch(/point for the cents/);
    expect(centsToField(3200)).toBe('32');
    expect(centsToField(1250)).toBe('12.50');
  });

  it('accepts a CPM only when it is a positive amount under the upper bound', () => {
    expect(rateProblem('24')).toBeNull();
    expect(rateProblem('0.01')).toBeNull();
    expect(rateProblem('500')).toBeNull();
    expect(rateProblem('0')).toMatch(/more than \$0/);
    expect(rateProblem('500.01')).toMatch(/cannot be more than \$500/);
    expect(rateProblem('3200')).toMatch(/cannot be more/);
    expect(rateProblem('twelve')).toMatch(/dollars/);
  });
});

describe('rate card changes', () => {
  const card: AdsRateCard = {
    placements: [
      { id: 'boards', name: 'Stadium boards', kind: 'board', mode: 'self', base: 'board', coverage: 1, rates: [3200, 2400, 1400], freq: 2.9, enabled: true },
      { id: 'queue', name: 'Matchmaking screen', kind: 'card', mode: 'self', base: 'queue', coverage: 1, rates: [1400, 1000, 600], freq: 2.6, enabled: true },
    ],
    markets: [{ code: 'ge', name: 'Georgia', tier: 1, enabled: true }, { code: 'gb', name: 'United Kingdom', tier: 0, enabled: true }],
    settings: {
      pricing: { minBudgetCents: 5000, maxBudgetCents: 5000000, minDays: 3, maxDays: 56, leadDays: 2, horizonDays: 90 },
      pacing: { headroom: 1.15, sellableShare: 0.85, minChance: 0.02 },
    },
    inventory: null,
  };
  const pricing = card.settings.pricing!;
  const pacing = card.settings.pacing!;
  const same = () => ({
    placements: card.placements.map((p) => ({ id: p.id, rates: [...p.rates] as [number, number, number], enabled: p.enabled })),
    markets: card.markets.map((m) => ({ code: m.code, tier: m.tier, enabled: m.enabled })),
  });

  it('sends only the rows this editor changed, so a colleague’s rows are not written back', () => {
    expect(changedRows(card, same())).toEqual({ placements: [], markets: [] });
    const next = same();
    next.placements[0]!.rates[1] = 2650;
    next.markets[1]!.enabled = false;
    expect(changedRows(card, next)).toEqual({ placements: [{ id: 'boards', rates: [3200, 2650, 1400], enabled: true }], markets: [{ code: 'gb', tier: 0, enabled: false }] });
  });

  it('draws the confirmation against what is stored now, and names the rows someone else changed meanwhile', () => {
    const mine = same();
    mine.placements[0]!.rates[1] = 2650;
    const sending = changedRows(card, mine);
    // Since this screen read the card, a colleague changed boards tier A (a row being saved) and Georgia's tier (not being saved).
    const stored: AdsRateCard = { ...card, placements: [{ ...card.placements[0]!, rates: [3000, 2400, 1400] }, card.placements[1]!], markets: [{ ...card.markets[0]!, tier: 2 }, card.markets[1]!] };
    // Against the stale copy, the row would go back with the old tier A and undo the colleague's $30.
    expect(sending.placements[0]!.rates).toEqual([3200, 2650, 1400]);
    // Against what is stored now, their tier A is kept and only this editor's tier B changes.
    const merged = changedRows(card, mine, stored);
    expect(merged).toEqual({ placements: [{ id: 'boards', rates: [3000, 2650, 1400], enabled: true }], markets: [] });
    expect(rateCardChanges(stored, merged)).toEqual([{ what: 'Stadium boards, tier B CPM', from: '$24', to: '$26.50' }]);
    expect(changedElsewhere(card, stored, mine)).toEqual([]);
    // Both changed the same value: this editor's wins, and the confirmation says whose it replaces.
    const clash: AdsRateCard = { ...card, placements: [{ ...card.placements[0]!, rates: [3200, 2500, 1400] }, card.placements[1]!] };
    expect(rateCardChanges(clash, changedRows(card, mine, clash))).toEqual([{ what: 'Stadium boards, tier B CPM', from: '$25', to: '$26.50' }]);
    expect(changedElsewhere(card, clash, mine)).toEqual(['Stadium boards, tier B CPM']);
  });

  it('sends a changed setting whole, with a colleague’s other values kept, and lists it in plain words', () => {
    // Settings typed back exactly as stored are not a change, and nothing is sent for them.
    expect(changedRows(card, { ...same(), settings: { pricing: pricingFrom(pricingText(pricing))!, pacing: pacingFrom(pacingText(pacing))! } })).toEqual({ placements: [], markets: [] });
    const mine = { ...same(), settings: { pricing: { ...pricing, minBudgetCents: 10000 }, pacing: { ...pacing, sellableShare: 0.8 } } };
    expect(changedRows(card, mine)).toEqual({ placements: [], markets: [], settings: { pricing: { ...pricing, minBudgetCents: 10000 }, pacing: { ...pacing, sellableShare: 0.8 } } });
    expect(rateCardChanges(card, changedRows(card, mine))).toEqual([
      { what: 'Smallest budget', from: '$50', to: '$100' },
      { what: 'Sellable share of the forecast', from: '85%', to: '80%' },
    ]);
    // A colleague moved the longest campaign to 84 days and the sellable share to 90% in the meantime.
    const stored: AdsRateCard = { ...card, settings: { pricing: { ...pricing, maxDays: 84 }, pacing: { ...pacing, sellableShare: 0.9 } } };
    const merged = changedRows(card, mine, stored);
    expect(merged.settings).toEqual({ pricing: { ...pricing, minBudgetCents: 10000, maxDays: 84 }, pacing: { ...pacing, sellableShare: 0.8 } });
    expect(rateCardChanges(stored, merged)).toEqual([
      { what: 'Smallest budget', from: '$50', to: '$100' },
      { what: 'Sellable share of the forecast', from: '90%', to: '80%' },
    ]);
    expect(changedElsewhere(card, stored, mine)).toEqual(['Sellable share of the forecast']);
    // Only pacing was edited: pricing is not sent at all.
    expect(changedRows(card, { ...same(), settings: { pricing, pacing: { ...pacing, headroom: 1.2 } } }).settings).toEqual({ pacing: { ...pacing, headroom: 1.2 } });
    expect(rateCardChanges(card, { ...same(), settings: { pacing: { ...pacing, headroom: 1.2, minChance: 0.025 } } })).toEqual([
      { what: 'Pacing headroom', from: '15%', to: '20%' },
      { what: 'Lowest chance of being shown', from: '2%', to: '2.5%' },
    ]);
    // A server that sent no settings has none to change.
    expect(changedRows({ ...card, settings: {} }, mine)).toEqual({ placements: [], markets: [] });
  });

  it('treats two shares as the same setting only when this screen writes them the same way', () => {
    const at = (sellableShare: number): AdsRateCard => ({ ...card, settings: { pacing: { ...pacing, sellableShare } } });
    const to = (sellableShare: number) => ({ ...same(), settings: { pacing: { ...pacing, sellableShare } } });
    expect(rateCardChanges(at(0.85004), to(0.85))).toEqual([]);
    // Shown as 85.01%, so typing 85 is a change, small as it is.
    expect(rateCardChanges(at(0.85005), to(0.85))).toEqual([{ what: 'Sellable share of the forecast', from: '85.01%', to: '85%' }]);
  });

  it('says why two editors’ limits cannot be stored together', () => {
    const mine = { ...same(), settings: { pricing: { ...pricing, maxBudgetCents: 40000 } } };
    const stored: AdsRateCard = { ...card, settings: { pricing: { ...pricing, minBudgetCents: 60000 } } };
    expect(settingConflicts(changedRows(card, mine))).toEqual([]);
    expect(settingConflicts(changedRows(card, mine, stored))).toEqual(['The largest budget cannot be below the smallest.']);
    expect(settingConflicts({ placements: [], markets: [] })).toEqual([]);
  });

  it('keeps the proposal limit at the server’s $100,000', () => {
    expect(MAX_PROPOSAL_CENTS).toBe(10_000_000);
  });

  it('lists nothing when nothing changed', () => {
    expect(rateCardChanges(card, same())).toEqual([]);
  });

  it('lists each changed value with what it was and what it becomes, in dollars', () => {
    const next = same();
    next.placements[0]!.rates[1] = 2650;
    next.placements[1]!.enabled = false;
    next.markets[0]!.tier = 0;
    next.markets[1]!.enabled = false;
    expect(rateCardChanges(card, next)).toEqual([
      { what: 'Stadium boards, tier B CPM', from: '$24', to: '$26.50' },
      { what: 'Matchmaking screen, on sale', from: 'Yes', to: 'No' },
      { what: 'Georgia, tier', from: 'B', to: 'A' },
      { what: 'United Kingdom, on sale', from: 'Yes', to: 'No' },
    ]);
  });
});

describe('order limits and pacing', () => {
  const limits = { minBudgetCents: 5000, maxBudgetCents: 5000000, minDays: 3, maxDays: 56, leadDays: 2, horizonDays: 90 };
  const pace = { headroom: 1.15, sellableShare: 0.85, minChance: 0.02 };

  it('writes the stored values as text and reads them back unchanged', () => {
    expect(pricingText(limits)).toEqual({ minBudgetCents: '50', maxBudgetCents: '50000', minDays: '3', maxDays: '56', leadDays: '2', horizonDays: '90' });
    expect(pricingFrom(pricingText(limits))).toEqual(limits);
    // The headroom is typed as the percentage above an even pace: 1.15 is "15".
    expect(pacingText(pace)).toEqual({ headroom: '15', sellableShare: '85', minChance: '2' });
    expect(pacingFrom(pacingText(pace))).toEqual(pace);
    expect(pacingFrom({ headroom: '0', sellableShare: '100%', minChance: '2.5' })).toEqual({ headroom: 1, sellableShare: 1, minChance: 0.025 });
    expect(pricingFrom({ ...pricingText(limits), minBudgetCents: '1,250.50' })!.minBudgetCents).toBe(125050);
  });

  it('refuses limits that are not numbers, are out of range or contradict each other', () => {
    const text = pricingText(limits);
    expect(pricingProblems(text)).toEqual({});
    expect(pricingProblems({ ...text, minBudgetCents: '0.50' }).minBudgetCents).toMatch(/at least \$1/);
    expect(pricingProblems({ ...text, minBudgetCents: '12,50' }).minBudgetCents).toMatch(/point for the cents/);
    expect(pricingProblems({ ...text, maxBudgetCents: '40' }).maxBudgetCents).toMatch(/below the smallest/);
    expect(pricingProblems({ ...text, maxBudgetCents: '2,000,000' }).maxBudgetCents).toMatch(/cannot be more than \$1,000,000/);
    expect(pricingProblems({ ...text, minDays: '0' }).minDays).toMatch(/at least 1 day/);
    expect(pricingProblems({ ...text, minDays: '2.5' }).minDays).toMatch(/whole number/);
    expect(pricingProblems({ ...text, maxDays: '2' }).maxDays).toMatch(/shorter than the shortest/);
    expect(pricingProblems({ ...text, maxDays: '400' }).maxDays).toMatch(/365 days/);
    expect(pricingProblems({ ...text, leadDays: '31' }).leadDays).toMatch(/30 days/);
    expect(pricingProblems({ ...text, leadDays: '' }).leadDays).toMatch(/whole number/);
    // First day at least 10 days away, at least 7 days long: the last day is day 16 at the earliest.
    expect(pricingProblems({ ...text, leadDays: '10', minDays: '7', horizonDays: '15' }).horizonDays).toMatch(/at least 16/);
    expect(pricingProblems({ ...text, leadDays: '10', minDays: '7', horizonDays: '16' })).toEqual({});
    expect(pricingFrom({ ...text, maxDays: '2' })).toBeNull();
  });

  it('refuses pacing outside its limits', () => {
    const text = pacingText(pace);
    expect(pacingProblems(text)).toEqual({});
    expect(pacingProblems({ ...text, headroom: '101' }).headroom).toMatch(/more than 100%/);
    expect(pacingProblems({ ...text, headroom: '-5' }).headroom).toMatch(/percentage/);
    expect(pacingProblems({ ...text, sellableShare: '5' }).sellableShare).toMatch(/between 10% and 100%/);
    expect(pacingProblems({ ...text, sellableShare: '120' }).sellableShare).toMatch(/between 10% and 100%/);
    expect(pacingProblems({ ...text, minChance: '30' }).minChance).toMatch(/more than 25%/);
    expect(pacingProblems({ ...text, minChance: 'low' }).minChance).toMatch(/percentage/);
    expect(pacingFrom({ ...text, sellableShare: '5' })).toBeNull();
  });
});

describe('inventory, links and text', () => {
  it('puts a week in one of five steps by how much of its sellable audience is planned', () => {
    expect(fullness(0, 8000)).toBe(0);
    expect(fullness(2000, 8000)).toBe(1);
    expect(fullness(4000, 8000)).toBe(2);
    expect(fullness(7000, 8000)).toBe(3);
    expect(fullness(8000, 8000)).toBe(4);
    // Orders may plan past what can be sold; with no audience at all, anything planned is already too much.
    expect(fullness(9500, 8000)).toBe(4);
    expect(fullness(300, 0)).toBe(4);
    expect(fullness(0, 0)).toBe(0);
    expect(fillShare(2000, 8000)).toBe(0.25);
    expect(fillShare(9500, 8000)).toBe(1);
    expect(fillShare(300, 0)).toBe(0);
  });

  it('shortens a count for a table cell and counts the days of a campaign', () => {
    expect(compact(0)).toBe('0');
    expect(compact(950)).toBe('950');
    expect(compact(1234)).toBe('1.2k');
    expect(compact(12440)).toBe('12.4k');
    expect(compact(124400)).toBe('124k');
    expect(compact(999600)).toBe('1M');
    expect(compact(1250000)).toBe('1.3M');
    expect(flightDays('2027-01-04', '2027-01-10')).toBe(7);
    expect(flightDays('2027-01-04', '2027-01-04')).toBe(1);
    expect(flightDays('2027-01-10', '2027-01-04')).toBeNull();
    expect(flightDays(null, '2027-01-04')).toBeNull();
    expect(flightDays('soon', '2027-01-04')).toBeNull();
  });

  it('only ever links to a web page and only ever styles with a plain hex colour', () => {
    expect(safeUrl('https://anadolu.example/offer')).toBe('https://anadolu.example/offer');
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'anadolu.example', '', null]) expect(safeUrl(bad)).toBeNull();
    expect(safeHex('#1645FF', '#000000')).toBe('#1645FF');
    for (const bad of ['red', 'url(x)', '#12', '#1645FF; background:url(x)', null]) expect(safeHex(bad, '#000000')).toBe('#000000');
  });

  it('reads dates and proposal rows', () => {
    expect(shortDay('2027-01-05')).toBe('5 Jan');
    expect(shortDay('2027-01-05', true)).toBe('5 Jan 2027');
    expect(shortDay('not a date')).toBe('—');
    expect(shortDay(null)).toBe('—');
    expect(proposalItems(' A cup \n\n  Boards in every tie\n')).toEqual(['A cup', 'Boards in every tie']);
  });
});
