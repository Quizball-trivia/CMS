import { afterEach, describe, expect, it } from 'vitest';
import {
  clearAnalyticsBoardStorage,
  georgiaToday,
  readDashboardSnapshot,
  writeDashboardSnapshot,
} from './board-cache';
import type { TilesBatchResult } from './types';

const sampleBatch: TilesBatchResult = {
  tiles: {
    '11916540': {
      id: '11916540',
      columns: ['registered_members'],
      rows: [{ registered_members: 100 }],
      note: null,
      computedAt: '2026-12-10T10:00:00.000Z',
    },
  },
  missing: ['999'],
  errors: {},
};

afterEach(() => {
  localStorage.clear();
});

describe('analytics board browser snapshot cache', () => {
  it('stores and reads back a snapshot for the same Georgia day', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    writeDashboardSnapshot('active-users', sampleBatch, now);

    const snap = readDashboardSnapshot('active-users', now);
    expect(snap).not.toBeNull();
    expect(snap!.data).toEqual(sampleBatch);
    expect(snap!.savedAt).toBe(Date.parse('2026-12-10T10:00:00.000Z'));
  });

  it('ignores snapshots from a previous Georgia day and prunes them on write', () => {
    const day1 = new Date('2026-12-10T12:00:00Z');
    const day2 = new Date('2026-12-11T12:00:00Z');
    writeDashboardSnapshot('active-users', sampleBatch, day1);
    expect(georgiaToday(day1)).not.toBe(georgiaToday(day2));

    expect(readDashboardSnapshot('active-users', day2)).toBeNull();

    writeDashboardSnapshot('table-derby', sampleBatch, day2);
    // Only day2 entry remains in localStorage.
    expect(localStorage.length).toBe(1);
    expect(readDashboardSnapshot('table-derby', day2)).not.toBeNull();
  });

  it('clears all analytics snapshots on logout without touching unrelated keys', () => {
    localStorage.setItem('qb.analytics.pins', '{"active-users":true}');
    writeDashboardSnapshot('active-users', sampleBatch);
    writeDashboardSnapshot('table-derby', sampleBatch);

    clearAnalyticsBoardStorage();

    expect(readDashboardSnapshot('active-users')).toBeNull();
    expect(readDashboardSnapshot('table-derby')).toBeNull();
    expect(localStorage.getItem('qb.analytics.pins')).toBe('{"active-users":true}');
  });
});
