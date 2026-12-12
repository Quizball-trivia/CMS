import { useCallback, useEffect, useState } from 'react';
import { keepPreviousData, type QueryClient, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { analyticsBoardService } from '@/services/analytics-board.service';
import { ApiClientError } from '@/services/api-client';
import { georgiaToday, readDashboardSnapshot, writeDashboardSnapshot } from '@/lib/analytics/board-cache';
import type { DashboardDef, PersonDetailKind, PersonKind, TileResult, TilesBatchResult } from '@/lib/analytics/types';

export const DASHBOARD_STALE_MS = 5 * 60_000;
const SNAPSHOT_MS = 20_000;
const fromClickHouse = (tile?: TileResult) => tile?.engine === 'clickhouse';
const DASHBOARD_GC_MS = 30 * 60_000;

// The API explicitly lists unsupported charts. They have no engine to check.
function isSnapshotBoard(ids: readonly string[], data?: TilesBatchResult) {
  if (!data) return false;
  const supported = ids.filter((id) => !data.missing.includes(id));
  return supported.length > 0 && supported.every((id) => fromClickHouse(data.tiles[id]));
}

export function dashboardTilesQueryKey(slug: string) {
  return ['analytics-dashboard-tiles', slug, georgiaToday()] as const;
}

function cachedBatchOptions(slug: string, ids: readonly string[]) {
  return {
    queryKey: [...dashboardTilesQueryKey(slug), 'preview', ids] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      analyticsBoardService.tilesBatch([...ids], { cachedOnly: true }, signal),
    // Distinguish an actual response (even with identical rows) from replaying the same preview.
    structuralSharing: false,
    staleTime: 5_000,
    gcTime: DASHBOARD_GC_MS,
    retry: false,
  };
}

/** Keep the most recent successful result even when a subsequent refresh fails. */
function mergeBatch(previous: TilesBatchResult | undefined, patch: TilesBatchResult): TilesBatchResult {
  const tiles = { ...previous?.tiles };
  const errors = { ...previous?.errors, ...patch.errors };
  const missing = new Set(previous?.missing);
  for (const id of patch.missing) {
    delete tiles[id];
    delete errors[id];
    missing.add(id);
  }
  for (const [id, tile] of Object.entries(patch.tiles)) {
    if (!tiles[id] || Date.parse(tile.computedAt) >= Date.parse(tiles[id].computedAt)) tiles[id] = tile;
    delete errors[id];
    missing.delete(id);
  }
  return { tiles, missing: [...missing], errors };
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

/** Paint cached results first. Cold charts publish independently, with two requests in flight. */
async function loadDashboard(client: QueryClient, slug: string, insightIds: readonly string[], signal: AbortSignal, fresh = false) {
  const key = dashboardTilesQueryKey(slug);
  const day = key[2];
  const publish = (patch: TilesBatchResult) => {
    signal.throwIfAborted();
    const merged = client.setQueryData<TilesBatchResult>(key, (prev) => mergeBatch(prev, patch), { updatedAt: 0 })!;
    if (georgiaToday() === day) writeDashboardSnapshot(slug, merged);
  };

  let cached: TilesBatchResult = { tiles: {}, errors: {}, missing: [] };
  if (!fresh) {
    const options = cachedBatchOptions(slug, insightIds);
    const preview = client.getQueryData<TilesBatchResult>(options.queryKey);
    if (preview) {
      const current = client.getQueryData<TilesBatchResult>(key);
      publish({ ...preview, missing: preview.missing.filter((id) => !current?.tiles[id]) });
    }
    try {
      cached = await client.fetchQuery(options);
    } catch (err) {
      signal.throwIfAborted();
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) throw err;
      // The cache lookup is optional. Normal reads can still recover every chart.
    }
    if (cached !== preview) publish(cached);
  }
  const unavailable = new Set(cached.missing);
  const cold = insightIds.filter((id) => !cached.tiles[id] && !unavailable.has(id));
  const stale = Object.values(cached.tiles)
    .filter((tile) => !fromClickHouse(tile) && Date.now() - Date.parse(tile.computedAt) >= DASHBOARD_STALE_MS)
    .map((tile) => tile.id);
  // Normal reads of existing stale entries trigger the server's background revalidation.
  const load = async (ids: string[]) => {
    try {
      const patch = await analyticsBoardService.tilesBatch(ids, fresh ? { fresh: true } : {}, signal);
      publish(patch);
    } catch (err) {
      signal.throwIfAborted();
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) throw err;
      publish({ tiles: {}, missing: [], errors: Object.fromEntries(ids.map((id) => [id, 'Could not load this chart.'])) });
    }
  };

  const previous = client.getQueryData<TilesBatchResult>(key);
  const batchRefresh = fresh && isSnapshotBoard(cold, previous);
  const batches = batchRefresh ? [cold] : cold.map((id) => [id]);
  if (stale.length) batches.push(stale);
  let nextIndex = 0;
  const runWorker = async () => {
    while (nextIndex < batches.length) {
      signal.throwIfAborted();
      const ids = batches[nextIndex];
      nextIndex += 1;
      await load(ids);
    }
  };
  await Promise.all([runWorker(), runWorker()]);
  signal.throwIfAborted();
  return client.getQueryData<TilesBatchResult>(key)!;
}

export function useAnalyticsDashboardTiles(slug: string, insightIds: readonly string[]) {
  const client = useQueryClient();
  return useQuery({
    queryKey: dashboardTilesQueryKey(slug),
    queryFn: ({ signal }) => loadDashboard(client, slug, insightIds, signal),
    enabled: insightIds.length > 0,
    staleTime: (query) => insightIds.every((id) => query.state.data?.tiles[id] || query.state.data?.missing.includes(id))
      ? (isSnapshotBoard(insightIds, query.state.data) ? SNAPSHOT_MS : DASHBOARD_STALE_MS) : 0,
    gcTime: DASHBOARD_GC_MS,
    refetchInterval: (query) => isSnapshotBoard(insightIds, query.state.data)
      ? SNAPSHOT_MS : 10 * 60_000,
    refetchOnWindowFocus: false,
    initialData: () => readDashboardSnapshot(slug)?.data,
    initialDataUpdatedAt: () => readDashboardSnapshot(slug)?.savedAt,
  });
}

/** A manual refresh shares any load already in flight and keeps the last result visible per chart. */
export function useRefreshAnalyticsDashboard(slug: string, insightIds: readonly string[]) {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (insightIds.length === 0 || isRefreshing) return;
    const key = dashboardTilesQueryKey(slug);
    setIsRefreshing(true);
    setRefreshError(null);
    try {
      const data = await queryClient.fetchQuery({
        queryKey: key,
        queryFn: ({ signal }) => loadDashboard(queryClient, slug, insightIds, signal, true),
        staleTime: 0,
        retry: false,
      });
      if (Object.keys(data.errors).length) setRefreshError('Some charts could not be refreshed.');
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
    const key = dashboardTilesQueryKey(slug);
    setRefreshingIds((prev) => new Set(prev).add(id));
    setTileErrors((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    try {
      const tile: TileResult = await analyticsBoardService.tile(id, true);
      if (georgiaToday() !== key[2]) return;
      const patch = { tiles: { [id]: tile }, errors: {}, missing: [] };
      const merged = queryClient.setQueryData<TilesBatchResult>(key, (prev) => mergeBatch(prev, patch));
      if (merged) writeDashboardSnapshot(slug, merged);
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

/** Hover and pinned-list preloads only read the server cache. Opening the board shares that request. */
export function usePrefetchAnalyticsDashboard() {
  const client = useQueryClient();
  return useCallback((slug: string, ids: readonly string[]) => {
    if (ids.length) return client.prefetchQuery(cachedBatchOptions(slug, ids));
  }, [client]);
}

export function usePreloadPinnedDashboards(dashboards: readonly DashboardDef[]) {
  const prefetch = usePrefetchAnalyticsDashboard();
  useEffect(() => {
    let active = true;
    void (async () => {
      for (const board of dashboards) {
        if (!active) break;
        if (board.pinned) await prefetch(board.slug, board.tiles.filter((t) => t.kind === 'insight').map((t) => t.id));
      }
    })();
    return () => { active = false; };
  }, [dashboards, prefetch]);
}

/** Kept for single-tile callers; uses the same 5-minute freshness window as the server. */
export function useAnalyticsTile(id: string, enabled: boolean, refreshKey: number) {
  return useQuery({
    queryKey: ['analytics-tile', id, refreshKey],
    queryFn: ({ signal }) => analyticsBoardService.tile(id, refreshKey > 0, signal),
    enabled,
    staleTime: DASHBOARD_STALE_MS,
    gcTime: DASHBOARD_GC_MS,
    refetchInterval: (query) => fromClickHouse(query.state.data) ? SNAPSHOT_MS : 10 * 60_000,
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
