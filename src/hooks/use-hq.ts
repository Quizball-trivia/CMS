import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { readHqSnapshot, writeHqSnapshot } from '@/lib/analytics/hq-cache';
import { hqApi } from '@/lib/hq-api';
import type { HqAnalytics, HqMainNumbers, HqPosthog, PurchaseFilter } from '@/types';

// Product analytics for HQ (players, growth, retention, website) with instant
// Georgia-day browser snapshot hydration + hover/tab prefetching.

export const hqKeys = {
  all: ['hq'] as const,
  analytics: (days: number) => [...hqKeys.all, 'analytics', days] as const,
  mainNumbers: () => [...hqKeys.all, 'main-numbers'] as const,
  posthog: (days: number) => [...hqKeys.all, 'posthog', days] as const,
  tableDerby: () => [...hqKeys.all, 'partners', 'table-derby'] as const,
  money: (days: number) => [...hqKeys.all, 'money', days] as const,
  purchases: (filter: PurchaseFilter, page: number) => [...hqKeys.all, 'money', 'purchases', filter, page] as const,
  stripeMoney: (days: number) => [...hqKeys.all, 'money', 'stripe', days] as const,
};

const STALE_MS = 20_000;
const GC_MS = 30 * 60_000;

function snapshotInterval(data: HqAnalytics | HqMainNumbers | HqPosthog | undefined) {
  return data && 'engine' in data && data.engine === 'clickhouse' ? STALE_MS : false;
}

function playersQuery(days: number, fresh = false) {
  return {
    queryKey: hqKeys.analytics(days),
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const data = await hqApi.analytics(days, { fresh, signal });
      signal.throwIfAborted();
      writeHqSnapshot(`players:${days}`, data);
      return data;
    },
    staleTime: fresh ? 0 : STALE_MS,
  };
}

function websiteQuery(days: number, fresh = false) {
  return {
    queryKey: hqKeys.posthog(days),
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const data = await hqApi.posthog(days, { fresh, signal });
      signal.throwIfAborted();
      // A configured source can report failure in a successful HTTP response.
      // Keep the last good data and its engine so snapshot polling continues.
      if (data.connected && data.error !== undefined) throw new Error('Could not load website stats.');
      if (data.connected) writeHqSnapshot(`website:${days}`, data);
      return data;
    },
    staleTime: fresh ? 0 : STALE_MS,
  };
}

export function useHqAnalytics(days: number, enabled = true) {
  const scope = `players:${days}`;
  const snapshot = useMemo(() => readHqSnapshot<HqAnalytics>(scope), [scope]);
  return useQuery({
    enabled,
    ...playersQuery(days),
    initialData: snapshot?.data,
    initialDataUpdatedAt: snapshot?.updatedAt,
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
    ...websiteQuery(days),
    initialData: snapshot?.data,
    initialDataUpdatedAt: snapshot?.updatedAt,
    gcTime: GC_MS,
    refetchInterval: (query) => snapshotInterval(query.state.data),
  });
}

export function usePrefetchHqAnalytics() {
  const qc = useQueryClient();
  const prefetchPlayers = useCallback(
    (days: number) => { void qc.prefetchQuery(playersQuery(days)); },
    [qc],
  );
  const prefetchWebsite = useCallback(
    (days: number) => { void qc.prefetchQuery(websiteQuery(days)); },
    [qc],
  );
  return { prefetchPlayers, prefetchWebsite };
}

export function useRefreshHqAnalytics() {
  const qc = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refresh = useCallback(
    async (tab: 'players' | 'website', days: number) => {
      setIsRefreshing(true);
      try {
        // Supersede in-flight polls and hover requests for this tab and period only.
        const queryKey = tab === 'players' ? hqKeys.analytics(days) : hqKeys.posthog(days);
        await qc.cancelQueries({ queryKey, exact: true });
        if (tab === 'players') {
          await qc.fetchQuery({ ...playersQuery(days, true), retry: false });
        } else {
          await qc.fetchQuery({ ...websiteQuery(days, true), retry: false });
        }
      } catch {
        // The query owns the warning and clears it on the next successful fetch.
      } finally {
        setIsRefreshing(false);
      }
    },
    [qc],
  );

  return { refresh, isRefreshing };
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

/** Table Derby's dashboard (HQ → Partners). The backend syncs today every 5 minutes; a 1-minute poll shows it soon after. */
export function useHqTableDerby() {
  return useQuery({
    queryKey: hqKeys.tableDerby(),
    queryFn: ({ signal }) => hqApi.tableDerby(signal),
    staleTime: 60_000,
    gcTime: GC_MS,
    refetchInterval: 60_000,
  });
}

/** Real-money sales (HQ → Money), from our own records. */
export function useHqMoney(days: number) {
  return useQuery({ queryKey: hqKeys.money(days), queryFn: ({ signal }) => hqApi.money(days, signal), staleTime: 30_000, gcTime: GC_MS, refetchInterval: 60_000 });
}

export function useHqPurchases(filter: PurchaseFilter, page: number) {
  return useQuery({
    queryKey: hqKeys.purchases(filter, page),
    queryFn: ({ signal }) => hqApi.purchases(filter, page, signal),
    staleTime: 30_000,
    gcTime: GC_MS,
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
}

/** Balance, payouts and fees read from Stripe; the backend asks Stripe at most every 5 minutes. */
export function useHqStripeMoney(days: number) {
  return useQuery({ queryKey: hqKeys.stripeMoney(days), queryFn: ({ signal }) => hqApi.stripeMoney(days, signal), staleTime: 5 * 60_000, gcTime: GC_MS, refetchInterval: 5 * 60_000 });
}
