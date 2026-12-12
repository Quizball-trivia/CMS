import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readHqSnapshot } from '@/lib/analytics/hq-cache';
import { hqApi } from '@/lib/hq-api';
import type { HqAnalytics, HqPosthog } from '@/types';
import { useHqAnalytics, useHqPosthog, useRefreshHqAnalytics } from './use-hq';

vi.mock('@/lib/hq-api', () => ({ hqApi: { analytics: vi.fn(), posthog: vi.fn() } }));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.resetAllMocks();
  vi.useRealTimers();
});

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

async function advance(ms = 10) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

function players(second: number) {
  return { generatedAt: new Date(second * 1000).toISOString(), engine: 'clickhouse' } as HqAnalytics;
}

it('rejects late poll writes to both caches after a manual Players refresh', async () => {
  let finish!: (value: HqAnalytics) => void;
  const slow = new Promise<HqAnalytics>((resolve) => { finish = resolve; });
  const api = vi.mocked(hqApi.analytics)
    .mockResolvedValueOnce(players(0)).mockReturnValueOnce(slow).mockResolvedValueOnce(players(30));
  const { result } = renderHook(() => ({
    query: useHqAnalytics(30), action: useRefreshHqAnalytics(),
  }), { wrapper: setup() });
  await advance(20_010);
  expect(api).toHaveBeenCalledTimes(2);
  await act(async () => result.current.action.refresh('players', 30));
  expect(api.mock.calls[1][1]?.signal?.aborted).toBe(true);
  expect(api.mock.calls[2][1]?.fresh).toBe(true);
  finish(players(20));
  await advance();
  expect(result.current.query.data).toEqual(players(30));
  expect(readHqSnapshot('players:30')?.data).toEqual(players(30));
});

it('keeps polling Website after a configured source fails and recovers without a click', async () => {
  const initial: HqPosthog = {
    connected: true, engine: 'clickhouse', generatedAt: players(0).generatedAt,
    visitorsByDay: [], topCountries: [], topReferrers: [], topPages: [],
    funnel: { visitors: 0, signups: 0, firstMatch: 0 },
  };
  const updated = { ...initial, generatedAt: players(40).generatedAt };
  vi.mocked(hqApi.posthog).mockResolvedValueOnce(initial)
    .mockResolvedValueOnce({ connected: true, error: 'temporarily unavailable' })
    .mockResolvedValueOnce(updated);
  const { result } = renderHook(() => useHqPosthog(7), { wrapper: setup() });
  await advance(20_010);
  expect(result.current.isRefetchError).toBe(true);
  expect(result.current.data).toEqual(initial);
  expect(readHqSnapshot('website:7')?.data).toEqual(initial);
  await advance(20_010);
  expect(result.current.error).toBeNull();
  expect(result.current.data).toEqual(updated);
  expect(readHqSnapshot('website:7')?.data).toEqual(updated);
});

it('limits a failed manual refresh to its period and clears the warning after recovery', async () => {
  const api = vi.mocked(hqApi.analytics).mockResolvedValue(players(0));
  const { result } = renderHook(() => ({
    month: useHqAnalytics(30), week: useHqAnalytics(7), action: useRefreshHqAnalytics(),
  }), { wrapper: setup() });
  await advance();
  api.mockRejectedValueOnce(new Error('offline'));
  await act(async () => result.current.action.refresh('players', 30));
  await advance();
  expect(result.current.month.isRefetchError).toBe(true);
  expect(result.current.month.data).toEqual(players(0));
  expect(result.current.week.error).toBeNull();
  api.mockResolvedValue(players(20));
  await advance(20_010);
  expect(result.current.month.error).toBeNull();
  expect(result.current.month.data).toEqual(players(20));
  expect(api.mock.calls.at(-1)?.[1]?.fresh).toBe(false);
});
