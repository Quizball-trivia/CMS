import { beforeEach, describe, expect, it } from 'vitest';
import { clearHqAnalyticsStorage, readHqSnapshot, writeHqSnapshot } from './hq-cache';

describe('HQ analytics browser snapshot cache', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('persists and reads back same-day snapshots and clears on sign-out', () => {
    const now = Date.UTC(2026, 11, 11, 8, 0, 0);
    writeHqSnapshot('players:30', { actives: { dau: 2380 } }, now);

    const hit = readHqSnapshot<{ actives: { dau: number } }>('players:30', now + 60_000);
    expect(hit?.data).toEqual({ actives: { dau: 2380 } });

    clearHqAnalyticsStorage();
    expect(readHqSnapshot('players:30', now + 60_000)).toBeUndefined();
  });

  it('expires snapshots across Georgia midnight (UTC+4)', () => {
    const beforeMidnight = Date.UTC(2026, 11, 11, 19, 55, 0); // 23:55 Tbilisi
    const afterMidnight = Date.UTC(2026, 11, 11, 20, 5, 0); // 00:05 next Tbilisi day

    writeHqSnapshot('website:30', { connected: true }, beforeMidnight);
    expect(readHqSnapshot('website:30', afterMidnight)).toBeUndefined();
  });
});
