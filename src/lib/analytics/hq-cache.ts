/**
 * Georgia-day-scoped browser snapshot cache for HQ Analytics (`/hq` main
 * numbers, `/hq/analytics` Players & Website views). Hydrates React Query
 * immediately on open/tab switch/reload (0ms) while refreshing in the
 * background when stale (20 seconds). Cleared on sign-out via `clearHqAnalyticsStorage()`.
 */

import { georgiaToday } from './board-cache';

const PREFIX = 'qb.hq.analytics.v1:';

interface StoredHqSnapshot<T> {
  day: string;
  savedAt: number;
  data: T;
}

function keyOf(scope: string): string {
  return `${PREFIX}${scope}`;
}

export function readHqSnapshot<T>(scope: string, now = Date.now()): { data: T; updatedAt: number } | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = window.localStorage.getItem(keyOf(scope));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as StoredHqSnapshot<T>;
    if (!parsed || parsed.day !== georgiaToday(new Date(now)) || !parsed.data || typeof parsed.savedAt !== 'number') {
      window.localStorage.removeItem(keyOf(scope));
      return undefined;
    }
    return { data: parsed.data, updatedAt: parsed.savedAt };
  } catch {
    return undefined;
  }
}

export function writeHqSnapshot<T>(scope: string, data: T, now = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: StoredHqSnapshot<T> = { day: georgiaToday(new Date(now)), savedAt: now, data };
    window.localStorage.setItem(keyOf(scope), JSON.stringify(payload));
  } catch {
    // Private browsing or quota exceeded — ignore gracefully.
  }
}

export function clearHqAnalyticsStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const remove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(PREFIX)) remove.push(k);
    }
    for (const k of remove) window.localStorage.removeItem(k);
  } catch {
    // Ignore storage errors.
  }
}
