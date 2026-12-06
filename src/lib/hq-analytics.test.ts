import { describe, expect, it } from 'vitest';
import { countryShares, latestD7, topModesWithOther } from './hq-analytics';

describe('countries', () => {
  it('uses the all-countries total for shares when the backend sends it', () => {
    const rows = countryShares([{ country: 'GE', players: 40, registered: 50 }], 15, 200);
    expect(rows[0].share).toBe(0.2);
    expect(rows[0].basis).toBe('all');
  });

  it('falls back to the visible sum (basis "top") when the total is missing or inconsistent', () => {
    const list = [{ country: 'GE', players: 40, registered: 50 }, { country: 'TR', players: 10, registered: 20 }];
    expect(countryShares(list, 15).map((r) => [r.share, r.basis])).toEqual([[0.8, 'top'], [0.2, 'top']]);
    // A total smaller than what's listed can't be right — ignore it.
    expect(countryShares(list, 15, 30)[0].basis).toBe('top');
    expect(countryShares(list, 15, 0)[0].basis).toBe('top');
  });
});

describe('game modes', () => {
  it('merges a real "other" mode from the API into the single Other row', () => {
    const rows = topModesWithOther(
      [
        { mode: 'ranked', matches: 50, share: 0.5 },
        { mode: 'other', matches: 40, share: 0.4 },
        { mode: 'friendly', matches: 10, share: 0.1 },
        { mode: 'auction', matches: 5, share: 0.05 },
      ],
      undefined,
      2
    );
    expect(rows.map((r) => [r.mode, r.matches])).toEqual([
      ['ranked', 50],
      ['friendly', 10],
      ['other', 45],
    ]);
    expect(rows.filter((r) => r.mode === 'other')).toHaveLength(1);
  });
});

describe('retention', () => {
  it('picks the newest cohort with a finished day-7 window', () => {
    expect(
      latestD7([
        { cohortStart: '2026-10-26', size: 10, d1: 0.5, d7: null, d30: null },
        { cohortStart: '2026-10-19', size: 12, d1: 0.4, d7: 0.2, d30: null },
        { cohortStart: '2026-10-12', size: 9, d1: 0.3, d7: 0.1, d30: null },
      ])
    ).toEqual({ pct: 20, cohortStart: '2026-10-19' });
    expect(latestD7([])).toBeNull();
  });
});
