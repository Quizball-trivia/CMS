import { describe, expect, it } from 'vitest';
import { normalizeTileResult } from '@/services/analytics-board.service';

describe('normalizeTileResult', () => {
  it('turns numeric strings into numbers and leaves days and labels alone', () => {
    const out = normalizeTileResult({
      id: 't', columns: ['step', 'users', 'conversion_pct', 'day'], note: null, computedAt: '2026-11-30T00:00:00Z',
      rows: [{ step: 'Hub viewed', users: '120', conversion_pct: '100.0', day: '2026-11-30' }],
    });
    expect(out.rows[0]).toEqual({ step: 'Hub viewed', users: 120, conversion_pct: 100, day: '2026-11-30' });
  });
});
