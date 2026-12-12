import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { readHqSnapshot, writeHqSnapshot } from '@/lib/analytics/hq-cache';
import { hqApi } from '@/lib/hq-api';
import type { HqAnalytics, HqMainNumbers, HqPosthog } from '@/types';

// Product analytics for HQ (players, growth, retention, website) with instant
// Georgia-day browser snapshot hydration + hover/tab prefetching.

export const hqKeys = {
  all: ['hq'] as const,
  analytics: (days: number) => [...hqKeys.all, 'analytics', days] as const,
  mainNumbers: () => [...hqKeys.all, 'main-numbers'] as const,
  posthog: (days: number) => [...hqKeys.all, 'posthog', days] as const,
};

const STALE_MS = 20_000;
const GC_MS = 30 * 60_000;

function snapshotInterval(data: HqAnalytics | HqMainNumbers | HqPosthog | undefined) {
  return data && 'engine' in data && data.engine === 'clickhouse' ? STALE_MS : false;
}

export function useHqAnalytics(days: number, enabled = true) {
  const scope = `players:${days}`;
  const snapshot = useMemo(() => readHqSnapshot<HqAnalytics>(scope), [scope]);
  return useQuery({
    enabled,
    queryKey: hqKeys.analytics(days),
    queryFn: async () => {
      const data = await hqApi.analytics(days);
      writeHqSnapshot(scope, data);
      return data;
    },
    initialData: snapshot?.data,
    initialDataUpdatedAt: snapshot?.updatedAt,
    staleTime: STALE_MS,
    gcTime: GC_MS,
    refetchInterval: (query) => snapshotInterval(query.state.data),
  });
}

export function useHqMainNumbers() {
  const scope = 'main';
  const snapshot = useMemo(() => readHqSnapshot<HqMainNumbers>(scope), []);
  return useQuery({
    queryKey: hqKeys.mainNumbers(),
    queryFn: async () => {
      const data = await hqApi.mainNumbers();
      writeHqSnapshot(scope, data);
      return data;
    },
    initialData: snapshot?.data,
    initialDataUpdatedAt: snapshot?.updatedAt,
    staleTime: STALE_MS,
    gcTime: GC_MS,
    refetchInterval: (query) => snapshotInterval(query.state.data),
  });
}

export function useHqPosthog(days: number) {
  const scope = `website:${days}`;
  const snapshot = useMemo(() => readHqSnapshot<HqPosthog>(scope), [scope]);
  return useQuery({
    queryKey: hqKeys.posthog(days),
    queryFn: async () => {
      const data = await hqApi.posthog(days);
      if (data.connected && !('error' in data && data.error)) writeHqSnapshot(scope, data);
      return data;
    },
    initialData: snapshot?.data,
    initialDataUpdatedAt: snapshot?.updatedAt,
    staleTime: STALE_MS,
    gcTime: GC_MS,
    refetchInterval: (query) => snapshotInterval(query.state.data),
  });
}

export function usePrefetchHqAnalytics() {
  const qc = useQueryClient();
  const prefetchPlayers = useCallback(
    (days: number) => {
      const scope = `players:${days}`;
      void qc.prefetchQuery({
        queryKey: hqKeys.analytics(days),
        queryFn: async () => {
          const data = await hqApi.analytics(days);
          writeHqSnapshot(scope, data);
          return data;
        },
        staleTime: STALE_MS,
      });
    },
    [qc],
  );
  const prefetchWebsite = useCallback(
    (days: number) => {
      const scope = `website:${days}`;
      void qc.prefetchQuery({
        queryKey: hqKeys.posthog(days),
        queryFn: async () => {
          const data = await hqApi.posthog(days);
          if (data.connected && !('error' in data && data.error)) writeHqSnapshot(scope, data);
          return data;
        },
        staleTime: STALE_MS,
      });
    },
    [qc],
  );
  return { prefetchPlayers, prefetchWebsite };
}

export function useRefreshHqAnalytics() {
  const qc = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);

  const refresh = useCallback(
    async (tab: 'players' | 'website', days: number) => {
      setIsRefreshing(true);
      setRefreshError(false);
      try {
        if (tab === 'players') {
          const data = await hqApi.analytics(days, { fresh: true });
          writeHqSnapshot(`players:${days}`, data);
          qc.setQueryData(hqKeys.analytics(days), data);
        } else {
          const data = await hqApi.posthog(days, { fresh: true });
          if (data.connected && !('error' in data && data.error)) writeHqSnapshot(`website:${days}`, data);
          qc.setQueryData(hqKeys.posthog(days), data);
        }
      } catch {
        setRefreshError(true);
      } finally {
        setIsRefreshing(false);
      }
    },
    [qc],
  );

  return { refresh, isRefreshing, refreshError };
}

/**
 * A clock for time-dependent labels ("used up until", "today") that advances
 * while the page stays open, e.g. across Tbilisi midnight.
 */
export function useHqClock(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
