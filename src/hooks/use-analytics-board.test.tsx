import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import type { TilesBatchResult } from '@/lib/analytics/types';
import { analyticsBoardService } from '@/services/analytics-board.service';
import { useAnalyticsDashboardTiles, usePrefetchAnalyticsDashboard, useRefreshAnalyticsDashboard } from './use-analytics-board';

afterEach(() => { cleanup(); localStorage.clear(); });

function batch(...ids: string[]): TilesBatchResult {
  const computedAt = new Date().toISOString();
  return {
    tiles: Object.fromEntries(ids.map((id) => [id, { id, columns: [], rows: [], note: null, computedAt }])),
    errors: {},
    missing: [],
  };
}

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

it('shows a warm chart and the fastest cold chart while another query is still pending', async () => {
  let finish!: (data: TilesBatchResult) => void;
  const slow = new Promise<TilesBatchResult>((resolve) => { finish = resolve; });
  const api = vi.spyOn(analyticsBoardService, 'tilesBatch').mockImplementation(async ([id], opts) => {
    if (opts?.cachedOnly) return { ...batch('warm'), missing: ['unported'] };
    if (id === 'slow') return slow;
    if (id === 'broken') throw new Error('timeout');
    return batch(id);
  });
  const ids = ['warm', 'slow', 'fast', 'unported', 'broken'];
  const { result } = renderHook(() => useAnalyticsDashboardTiles('example', ids), { wrapper: setup() });
  await waitFor(() => expect(result.current.data?.errors.broken).toBeTruthy());
  expect(Object.keys(result.current.data!.tiles).sort()).toEqual(['fast', 'warm']);
  expect(result.current.data?.missing).toEqual(['unported']);
  expect(result.current.isFetching).toBe(true);
  await act(async () => { finish(batch('slow')); });
  await waitFor(() => expect(result.current.isFetching).toBe(false));
  expect(result.current.data?.tiles.slow).toBeDefined();
  expect(api).toHaveBeenCalledTimes(4);
});

it('reuses cache-only hover results on open and skips cold work on a fully warm board', async () => {
  const ids = ['a', 'b'];
  const api = vi.spyOn(analyticsBoardService, 'tilesBatch').mockResolvedValue(batch(...ids));
  const wrapper = setup();
  const hover = renderHook(() => usePrefetchAnalyticsDashboard(), { wrapper });
  await act(async () => { await hover.result.current('example', ids); });
  const { result } = renderHook(() => useAnalyticsDashboardTiles('example', ids), { wrapper });
  await waitFor(() => expect(result.current.data?.tiles.b).toBeDefined());
  expect(api).toHaveBeenCalledTimes(1);
  expect(api.mock.calls[0][1]).toEqual({ cachedOnly: true });
});

it('keeps the previous chart visible when its manual refresh fails', async () => {
  const ids = ['a', 'b'];
  const api = vi.spyOn(analyticsBoardService, 'tilesBatch').mockImplementation(async (requested, opts) => {
    if (!opts?.fresh) return batch(...ids);
    if (requested[0] === 'b') throw new Error('timeout');
    return batch('a');
  });
  const { result } = renderHook(() => ({
    board: useAnalyticsDashboardTiles('example', ids),
    manual: useRefreshAnalyticsDashboard('example', ids),
  }), { wrapper: setup() });
  await waitFor(() => expect(result.current.board.data?.tiles.b).toBeDefined());
  await act(async () => { await result.current.manual.refresh(); });
  expect(result.current.board.data?.tiles.b).toBeDefined();
  expect(result.current.manual.refreshError).toBeTruthy();
  expect(api.mock.calls.filter(([, options]) => options?.fresh).map(([requested]) => requested)).toEqual([['a'], ['b']]);
});
