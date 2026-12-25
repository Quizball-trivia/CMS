import { describe, expect, it } from 'vitest';
import type { AdsRateCard } from '@/types/ads';
import { centsToField, changedElsewhere, changedRows, MAX_PROPOSAL_CENTS, dollarsToCents, fullness, proposalItems, rateCardChanges, rateProblem, safeHex, safeUrl, shortDay, usd } from './ads';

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

  it('accepts a rate only when it is a positive amount under the upper bound', () => {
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
      { id: 'boards', name: 'Stadium boards', kind: 'board', mode: 'self', capacity: 8, base: 'board', coverage: 1, rates: [3200, 2400, 1400], freq: 2.9, enabled: true },
      { id: 'queue', name: 'Matchmaking screen', kind: 'card', mode: 'self', capacity: 1, base: 'queue', coverage: 1, rates: [1400, 1000, 600], freq: 2.6, enabled: true },
    ],
    markets: [{ code: 'ge', name: 'Georgia', tier: 1, enabled: true }, { code: 'gb', name: 'United Kingdom', tier: 0, enabled: true }],
    settings: {},
    inventory: null,
  };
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
    expect(rateCardChanges(stored, merged)).toEqual([{ what: 'Stadium boards, tier B rate', from: '$24', to: '$26.50' }]);
    expect(changedElsewhere(card, stored, mine)).toEqual([]);
    // Both changed the same value: this editor's wins, and the confirmation says whose it replaces.
    const clash: AdsRateCard = { ...card, placements: [{ ...card.placements[0]!, rates: [3200, 2500, 1400] }, card.placements[1]!] };
    expect(rateCardChanges(clash, changedRows(card, mine, clash))).toEqual([{ what: 'Stadium boards, tier B rate', from: '$25', to: '$26.50' }]);
    expect(changedElsewhere(card, clash, mine)).toEqual(['Stadium boards, tier B rate']);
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
      { what: 'Stadium boards, tier B rate', from: '$24', to: '$26.50' },
      { what: 'Matchmaking screen, on sale', from: 'Yes', to: 'No' },
      { what: 'Georgia, tier', from: 'B', to: 'A' },
      { what: 'United Kingdom, on sale', from: 'Yes', to: 'No' },
    ]);
  });
});

describe('inventory, links and text', () => {
  it('puts a week in one of five steps of fullness', () => {
    expect(fullness(0, 8)).toBe(0);
    expect(fullness(2, 8)).toBe(1);
    expect(fullness(4, 8)).toBe(2);
    expect(fullness(7, 8)).toBe(3);
    expect(fullness(8, 8)).toBe(4);
    expect(fullness(1, 1)).toBe(4);
    expect(fullness(3, 0)).toBe(0);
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
