import { useCallback, useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { analyticsBoardService } from '@/services/analytics-board.service';
import { ApiClientError } from '@/services/api-client';
import { readDashboardSnapshot, writeDashboardSnapshot } from '@/lib/analytics/board-cache';
import type { DashboardDef, PersonDetailKind, PersonKind, TileResult, TilesBatchResult } from '@/lib/analytics/types';

export const DASHBOARD_STALE_MS = 5 * 60_000;
const DASHBOARD_GC_MS = 30 * 60_000;

export function dashboardTilesQueryKey(slug: string) {
  return ['analytics-dashboard-tiles', slug] as const;
}

function isBatchComplete(data: TilesBatchResult, insightIds: readonly string[]): boolean {
  if (insightIds.length === 0) return true;
  const missing = new Set(data.missing);
  return insightIds.every((id) => id in data.tiles || missing.has(id));
}

function oldestTileTimestamp(data: TilesBatchResult): number {
  const timestamps = Object.values(data.tiles)
    .map((t) => Date.parse(t.computedAt))
    .filter(Number.isFinite);
  return timestamps.length > 0 ? Math.min(...timestamps) : Date.now();
}

export function useAnalyticsTileIds() {
  return useQuery({
    queryKey: ['analytics-tile-ids'],
    queryFn: ({ signal }) => analyticsBoardService.tileIds(signal),
    staleTime: 5 * 60_000,
    gcTime: DASHBOARD_GC_MS,
    refetchOnWindowFocus: false,
  });
}

/**
 * Loads every insight tile of a dashboard in one batch request, hydrating immediately from today's
 * localStorage snapshot (instant paint on reload) and keeping results warm for 30 minutes.
 */
export function useAnalyticsDashboardTiles(slug: string, insightIds: readonly string[]) {
  const snapshot = useMemo(() => {
    const snap = readDashboardSnapshot(slug);
    return snap && isBatchComplete(snap.data, insightIds) ? snap : null;
  }, [slug, insightIds]);

  return useQuery({
    queryKey: dashboardTilesQueryKey(slug),
    queryFn: async ({ signal }) => {
      const data = await analyticsBoardService.tilesBatch([...insightIds], {}, signal);
      if (Object.keys(data.errors).length === 0) writeDashboardSnapshot(slug, data);
      return data;
    },
    enabled: insightIds.length > 0,
    staleTime: DASHBOARD_STALE_MS,
    gcTime: DASHBOARD_GC_MS,
    refetchInterval: 10 * 60_000,
    refetchOnWindowFocus: false,
    initialData: snapshot?.data,
    initialDataUpdatedAt: snapshot?.savedAt,
    placeholderData: keepPreviousData,
  });
}

/** Recomputes an entire dashboard live (`fresh=1`) in one batch call while keeping current charts visible. */
export function useRefreshAnalyticsDashboard(slug: string, insightIds: readonly string[]) {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (insightIds.length === 0 || isRefreshing) return;
    setIsRefreshing(true);
    setRefreshError(null);
    try {
      const data = await analyticsBoardService.tilesBatch([...insightIds], { fresh: true });
      queryClient.setQueryData<TilesBatchResult>(dashboardTilesQueryKey(slug), data);
      if (Object.keys(data.errors).length === 0) writeDashboardSnapshot(slug, data);
    } catch {
      setRefreshError('Could not refresh this dashboard. Please try again.');
    } finally {
      setIsRefreshing(false);
    }
  }, [slug, insightIds, isRefreshing, queryClient]);

  return { refresh, isRefreshing, refreshError };
}

/** Recomputes a single tile live (`fresh=1`) and patches it into the dashboard's cached batch. */
export function useRefreshAnalyticsTile(slug: string) {
  const queryClient = useQueryClient();
  const [refreshingIds, setRefreshingIds] = useState<Set<string>>(() => new Set());
  const [tileErrors, setTileErrors] = useState<Record<string, string>>({});

  const refreshTile = useCallback(async (id: string) => {
    setRefreshingIds((prev) => new Set(prev).add(id));
    setTileErrors((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    try {
      const tile: TileResult = await analyticsBoardService.tile(id, true);
      queryClient.setQueryData<TilesBatchResult>(dashboardTilesQueryKey(slug), (prev) => {
        const next: TilesBatchResult = {
          tiles: { ...(prev?.tiles ?? {}), [id]: tile },
          missing: (prev?.missing ?? []).filter((m) => m !== id),
          errors: Object.fromEntries(Object.entries(prev?.errors ?? {}).filter(([k]) => k !== id)),
        };
        if (Object.keys(next.errors).length === 0) writeDashboardSnapshot(slug, next);
        return next;
      });
    } catch {
      setTileErrors((prev) => ({ ...prev, [id]: 'Could not load this chart.' }));
    } finally {
      setRefreshingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }, [slug, queryClient]);

  return { refreshTile, refreshingIds, tileErrors };
}

/** Prefetches a dashboard batch on row hover/focus so clicking opens instantaneously. */
export function usePrefetchAnalyticsDashboard() {
  const queryClient = useQueryClient();
  return useCallback((slug: string, insightIds: readonly string[]) => {
    if (insightIds.length === 0) return;
    void queryClient.prefetchQuery({
      queryKey: dashboardTilesQueryKey(slug),
      queryFn: async ({ signal }) => {
        const data = await analyticsBoardService.tilesBatch([...insightIds], {}, signal);
        if (Object.keys(data.errors).length === 0) writeDashboardSnapshot(slug, data);
        return data;
      },
      staleTime: DASHBOARD_STALE_MS,
      gcTime: DASHBOARD_GC_MS,
    });
  }, [queryClient]);
}

/**
 * Gently preloads already-cached tiles (`cachedOnly=1`) for pinned dashboards when viewing /analytics.
 * Never triggers DB queries on cold caches; when Redis is warm, pinned dashboards open in 0ms.
 */
export function usePreloadPinnedDashboards(dashboards: readonly DashboardDef[]) {
  const queryClient = useQueryClient();
  const pinnedSlugsKey = dashboards.filter((d) => d.pinned).map((d) => d.slug).join(',');

  useEffect(() => {
    if (!pinnedSlugsKey) return;
    const controller = new AbortController();
    const pinned = dashboards.filter((d) => d.pinned);

    void (async () => {
      for (const d of pinned) {
        if (controller.signal.aborted) return;
        if (queryClient.getQueryData(dashboardTilesQueryKey(d.slug))) continue;
        const insightIds = d.tiles.filter((t) => t.kind === 'insight').map((t) => t.id);
        if (insightIds.length === 0) continue;

        const snap = readDashboardSnapshot(d.slug);
        if (snap && isBatchComplete(snap.data, insightIds) && Date.now() - snap.savedAt < DASHBOARD_STALE_MS) {
          queryClient.setQueryData(dashboardTilesQueryKey(d.slug), snap.data, { updatedAt: snap.savedAt });
          continue;
        }

        try {
          const data = await analyticsBoardService.tilesBatch(insightIds, { cachedOnly: true }, controller.signal);
          if (controller.signal.aborted) return;
          if (isBatchComplete(data, insightIds)) {
            const updatedAt = oldestTileTimestamp(data);
            queryClient.setQueryData(dashboardTilesQueryKey(d.slug), data, { updatedAt });
            if (Object.keys(data.errors).length === 0) writeDashboardSnapshot(d.slug, data);
          }
        } catch {
          // Best-effort preload; opening the dashboard fetches normally.
        }
      }
    })();

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinnedSlugsKey, queryClient]);
}

/** Kept for single-tile callers; uses the same 5-minute freshness window as the server. */
export function useAnalyticsTile(id: string, enabled: boolean, refreshKey: number) {
  return useQuery({
    queryKey: ['analytics-tile', id, refreshKey],
    queryFn: ({ signal }) => analyticsBoardService.tile(id, refreshKey > 0, signal),
    enabled,
    staleTime: DASHBOARD_STALE_MS,
    gcTime: DASHBOARD_GC_MS,
    refetchInterval: 10 * 60_000,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
  });
}

export function useAnalyticsPersons(params: {
  kind: PersonKind; search: string; hideInternal: boolean; sort: 'newest' | 'oldest'; limit: number; offset: number;
}) {
  return useQuery({
    queryKey: ['analytics-persons', params],
    queryFn: ({ signal }) => analyticsBoardService.persons({ ...params, search: params.search || undefined }, signal),
    // Keep the old page only while paging the same list; another kind or filter must not show stale rows.
    placeholderData: (prev, prevQuery) => {
      const p = prevQuery?.queryKey[1] as typeof params | undefined;
      return p && p.kind === params.kind && p.search === params.search && p.hideInternal === params.hideInternal && p.sort === params.sort
        ? prev : undefined;
    },
  });
}

export function useAnalyticsPerson(kind: PersonDetailKind, id: string) {
  return useQuery({
    queryKey: ['analytics-person', kind, id],
    queryFn: ({ signal }) => analyticsBoardService.person(kind, id, signal),
    retry: (count, err) => !(err instanceof ApiClientError && err.status === 404) && count < 2,
  });
}

/** Tracked events newest first; each page carries the cursor for the next one. */
export function useAnalyticsPersonEvents(kind: PersonDetailKind, id: string) {
  return useInfiniteQuery({
    queryKey: ['analytics-person-events', kind, id],
    queryFn: ({ pageParam, signal }) => analyticsBoardService.personEvents(kind, id, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextBefore ?? undefined,
  });
}
