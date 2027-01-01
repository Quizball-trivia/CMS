import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { readHqSnapshot, writeHqSnapshot } from '@/lib/analytics/hq-cache';
import { hqApi } from '@/lib/hq-api';
import type { HqAnalytics, HqMainNumbers, PurchaseFilter } from '@/types';

// Product analytics for the HQ home page, with instant Georgia-day browser
// snapshot hydration.

export const hqKeys = {
  all: ['hq'] as const,
  analytics: (days: number) => [...hqKeys.all, 'analytics', days] as const,
  mainNumbers: () => [...hqKeys.all, 'main-numbers'] as const,
  tableDerby: () => [...hqKeys.all, 'partners', 'table-derby'] as const,
  money: (days: number) => [...hqKeys.all, 'money', days] as const,
  purchases: (filter: PurchaseFilter, page: number) => [...hqKeys.all, 'money', 'purchases', filter, page] as const,
  stripeMoney: (days: number) => [...hqKeys.all, 'money', 'stripe', days] as const,
};

const STALE_MS = 20_000;
const GC_MS = 30 * 60_000;

function snapshotInterval(data: HqAnalytics | HqMainNumbers | undefined) {
  return data?.engine === 'clickhouse' ? STALE_MS : false;
}

function playersQuery(days: number) {
  return {
    queryKey: hqKeys.analytics(days),
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const data = await hqApi.analytics(days, { signal });
      signal.throwIfAborted();
      writeHqSnapshot(`players:${days}`, data);
      return data;
    },
    staleTime: STALE_MS,
  };
}

export function useHqAnalytics(days: number) {
  const scope = `players:${days}`;
  const snapshot = useMemo(() => readHqSnapshot<HqAnalytics>(scope), [scope]);
  return useQuery({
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
