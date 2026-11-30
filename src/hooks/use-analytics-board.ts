import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { analyticsBoardService } from '@/services/analytics-board.service';
import type { PersonKind } from '@/lib/analytics/types';

export function useAnalyticsTileIds() {
  return useQuery({
    queryKey: ['analytics-tile-ids'],
    queryFn: ({ signal }) => analyticsBoardService.tileIds(signal),
    staleTime: 5 * 60_000,
  });
}

/** refreshKey > 0 asks the server to recompute instead of serving its one-minute cache. */
export function useAnalyticsTile(id: string, enabled: boolean, refreshKey: number) {
  return useQuery({
    queryKey: ['analytics-tile', id, refreshKey],
    queryFn: ({ signal }) => analyticsBoardService.tile(id, refreshKey > 0, signal),
    enabled,
    staleTime: 60_000,
    refetchInterval: 10 * 60_000,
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
