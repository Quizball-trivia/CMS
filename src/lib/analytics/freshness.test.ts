import { expect, it } from 'vitest';
import { oldestTimestamp, snapshotAge } from './freshness';

it('uses the source time even when a fresh request returns an old file', () => {
  const at = '2026-12-12T00:00:00Z';
  const t = Date.parse(at);
  expect(snapshotAge(at, t + 24_000)).toEqual({ delayed: false, text: '24s ago' });
  expect(snapshotAge(at, t + 120_000)).toEqual({ delayed: true, text: '2m ago' });
  expect(snapshotAge(at, t + 43_200_000)).toEqual({ delayed: true, text: '12h ago' });
  expect(snapshotAge('invalid', t).delayed).toBe(true);
});

it('orders chart times by instant across precisions and UTC offsets', () => {
  const at = '2026-12-12T08:00:00Z';
  const earlier = '2026-12-12T10:00:00+04:00';
  expect(oldestTimestamp(['invalid', '2026-12-12T08:00:00.500Z', at])).toBe(at);
  expect(oldestTimestamp([at, earlier])).toBe(earlier);
  expect(oldestTimestamp(['invalid'])).toBeUndefined();
  expect(oldestTimestamp([])).toBeUndefined();
});
