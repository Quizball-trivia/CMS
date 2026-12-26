import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readHqSnapshot } from '@/lib/analytics/hq-cache';
import { hqApi } from '@/lib/hq-api';
import type { HqAnalytics } from '@/types';
import { useHqAnalytics } from './use-hq';

vi.mock('@/lib/hq-api', () => ({ hqApi: { analytics: vi.fn() } }));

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

it('keeps the last numbers when a poll fails and recovers on the next one', async () => {
  const api = vi.mocked(hqApi.analytics).mockResolvedValueOnce(players(0))
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(players(40));
  const { result } = renderHook(() => useHqAnalytics(30), { wrapper: setup() });
  await advance(20_010);
  expect(api).toHaveBeenCalledTimes(2);
  expect(result.current.isRefetchError).toBe(true);
  expect(result.current.data).toEqual(players(0));
  expect(readHqSnapshot('players:30')?.data).toEqual(players(0));
  await advance(20_010);
  expect(result.current.error).toBeNull();
  expect(result.current.data).toEqual(players(40));
  expect(readHqSnapshot('players:30')?.data).toEqual(players(40));
});
