import { API_BASE_URL } from '@/lib/constants';
import type { TilesBatchResult } from './types';

const STORAGE_PREFIX = 'qb.analytics.board.v1:';
const GEORGIA_DAY_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tbilisi',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export interface DashboardSnapshot {
  savedAt: number;
  data: TilesBatchResult;
}

export function georgiaToday(now = new Date()): string {
  return GEORGIA_DAY_FMT.format(now);
}

function snapshotKey(slug: string, day = georgiaToday()): string {
  return `${STORAGE_PREFIX}${API_BASE_URL}:${day}:${slug}`;
}

/** Read today's cached dashboard snapshot from localStorage (never serves a previous Georgia day). */
export function readDashboardSnapshot(slug: string, now = new Date()): DashboardSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(snapshotKey(slug, georgiaToday(now)));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DashboardSnapshot>;
    if (
      typeof parsed?.savedAt !== 'number'
      || !Number.isFinite(parsed.savedAt)
      || !parsed.data
      || typeof parsed.data.tiles !== 'object'
      || !Array.isArray(parsed.data.missing)
      || typeof parsed.data.errors !== 'object'
    ) {
      return null;
    }
    return parsed as DashboardSnapshot;
  } catch {
    return null;
  }
}

/** Persist today's dashboard tiles for instant reload paint, pruning older Georgia-day entries. */
export function writeDashboardSnapshot(slug: string, data: TilesBatchResult, now = new Date()): void {
  if (typeof window === 'undefined') return;
  const day = georgiaToday(now);
  const currentDayPrefix = `${STORAGE_PREFIX}${API_BASE_URL}:${day}:`;
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX) && !k.startsWith(currentDayPrefix)) {
        localStorage.removeItem(k);
      }
    }
    // Use the oldest tile's computedAt (when available) so TanStack Query knows true staleness.
    const timestamps = Object.values(data.tiles)
      .map((t) => Date.parse(t.computedAt))
      .filter(Number.isFinite);
    const savedAt = timestamps.length > 0 ? Math.min(...timestamps) : now.getTime();
    localStorage.setItem(snapshotKey(slug, day), JSON.stringify({ savedAt, data } satisfies DashboardSnapshot));
  } catch {
    // Private mode or storage quota full: in-memory TanStack Query cache still works.
  }
}

/** Remove every cached analytics dashboard snapshot (called on logout or session expiry). */
export function clearAnalyticsBoardStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors in restricted environments.
  }
}
