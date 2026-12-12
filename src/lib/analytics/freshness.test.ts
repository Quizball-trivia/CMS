import { expect, it } from 'vitest';
import { snapshotAge } from './freshness';

it('uses the source time even when a fresh request returns an old file', () => {
  const at = '2026-12-12T00:00:00Z';
  const t = Date.parse(at);
  expect(snapshotAge(at, t + 24_000)).toEqual({ delayed: false, text: '24s ago' });
  expect(snapshotAge(at, t + 120_000)).toEqual({ delayed: true, text: '2m ago' });
  expect(snapshotAge(at, t + 43_200_000)).toEqual({ delayed: true, text: '12h ago' });
  expect(snapshotAge('invalid', t).delayed).toBe(true);
});
