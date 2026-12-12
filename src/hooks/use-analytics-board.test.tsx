import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import type { TilesBatchResult } from '@/lib/analytics/types';
import { ApiClientError } from '@/services/api-client';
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

it('shows an expired hover preview while its cache-only request is pending', async () => {
  const ids = ['a'];
  const preview = batch('a');
  let finish!: (data: TilesBatchResult) => void;
  const refresh = new Promise<TilesBatchResult>((resolve) => { finish = resolve; });
  const api = vi.spyOn(analyticsBoardService, 'tilesBatch').mockResolvedValueOnce(preview).mockReturnValueOnce(refresh);
  const wrapper = setup();
  const hover = renderHook(() => usePrefetchAnalyticsDashboard(), { wrapper });
  const earlier = Date.now() - 31_000;
  const clock = vi.spyOn(Date, 'now').mockReturnValue(earlier);
  try {
    await act(async () => { await hover.result.current('example', ids); });
  } finally { clock.mockRestore(); }
  const { result } = renderHook(() => useAnalyticsDashboardTiles('example', ids), { wrapper });
  await waitFor(() => expect(result.current.data?.tiles.a).toEqual(preview.tiles.a));
  expect(api).toHaveBeenCalledTimes(2);
  expect(result.current.isFetching).toBe(true);
  await act(async () => { finish(batch('a')); });
  await waitFor(() => expect(result.current.isFetching).toBe(false));
});

it('shares two slots between cold chart reads and stale revalidation', async () => {
  const ids = ['cold1', 'cold2', 'stale'];
  const cached = batch('stale');
  cached.tiles.stale.computedAt = new Date(Date.now() - 600_000).toISOString();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let active = 0;
  let peak = 0;
  const api = vi.spyOn(analyticsBoardService, 'tilesBatch').mockImplementation(async (requested, opts) => {
    if (opts?.cachedOnly) return cached;
    peak = Math.max(peak, ++active);
    await gate;
    active--;
    return batch(...requested);
  });
  const { result } = renderHook(() => useAnalyticsDashboardTiles('example', ids), { wrapper: setup() });
  await waitFor(() => expect(result.current.data?.tiles.stale).toBeDefined());
  await act(async () => { release(); });
  await waitFor(() => expect(result.current.isFetching).toBe(false));
  expect(peak).toBe(2);
  expect(api).toHaveBeenCalledTimes(4);
});

it('loads charts normally after a cache-only request fails', async () => {
  const ids = ['a', 'b'];
  const api = vi.spyOn(analyticsBoardService, 'tilesBatch').mockImplementation(async (requested, opts) => {
    if (opts?.cachedOnly) throw new Error('preview unavailable');
    return batch(...requested);
  });
  const { result } = renderHook(() => useAnalyticsDashboardTiles('example', ids), { wrapper: setup() });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  await waitFor(() => expect(Object.keys(result.current.data!.tiles).sort()).toEqual(ids));
  expect(api).toHaveBeenCalledTimes(3);
});

it('preserves a manually recovered chart when replaying an older missing marker', async () => {
  const ids = ['a'];
  const unavailable = { ...batch(), missing: ids };
  const api = vi.spyOn(analyticsBoardService, 'tilesBatch').mockImplementation(async (requested, opts) =>
    opts?.cachedOnly ? unavailable : batch(...requested));
  const { result } = renderHook(() => ({
    board: useAnalyticsDashboardTiles('example', ids),
    manual: useRefreshAnalyticsDashboard('example', ids),
  }), { wrapper: setup() });
  await waitFor(() => expect(result.current.board.data?.missing).toEqual(ids));
  await act(async () => { await result.current.manual.refresh(); });
  await waitFor(() => expect(result.current.board.data?.tiles.a).toBeDefined());
  await act(async () => {
    const refreshed = await result.current.board.refetch();
    expect(refreshed.data?.tiles.a).toBeDefined();
  });
  expect(result.current.board.data?.tiles.a).toBeDefined();
  expect(result.current.board.data?.missing).toEqual([]);
  expect(api.mock.calls.filter(([, opts]) => opts?.cachedOnly)).toHaveLength(1);
});

it.each([401, 403])('propagates a %i preview response without scheduling chart reads', async (status) => {
  const error = new ApiClientError({ code: 'denied', message: 'denied', details: null, request_id: null }, status);
  const api = vi.spyOn(analyticsBoardService, 'tilesBatch').mockRejectedValue(error);
  const { result } = renderHook(() => useAnalyticsDashboardTiles('example', ['a']), { wrapper: setup() });
  await waitFor(() => expect(result.current.error).toBe(error));
  expect(api).toHaveBeenCalledTimes(1);
});

it('refreshes the entire ClickHouse board in one request even if its timestamp is old', async () => {
  const ids = ['a', 'b', 'c'];
  const loaded = batch(...ids);
  for (const tile of Object.values(loaded.tiles)) {
    tile.engine = 'clickhouse';
    tile.computedAt = new Date(Date.now() - 43_200_000).toISOString();
  }
  const api = vi.spyOn(analyticsBoardService, 'tilesBatch').mockResolvedValue(loaded);
  const { result } = renderHook(() => ({
    query: useAnalyticsDashboardTiles('snapshot', ids),
    action: useRefreshAnalyticsDashboard('snapshot', ids),
  }), { wrapper: setup() });
  await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
  expect(api).toHaveBeenCalledTimes(1);
  await act(async () => result.current.action.refresh());
  expect(api).toHaveBeenCalledTimes(2);
  expect(api.mock.calls[1][0]).toEqual(ids);
  expect(api.mock.calls[1][1]).toEqual({ fresh: true });
});

it.each([
  ['snapshot and missing', 2],
  ['all missing', 1],
  ['mixed engines', 1],
] as const)('uses the appropriate polling interval for %s', async (scenario, calls) => {
  vi.useFakeTimers();
  try {
    const ids = ['a', 'b'];
    const loaded = batch(...(scenario === 'mixed engines' ? ids : scenario === 'all missing' ? [] : ['a']));
    if (loaded.tiles.a) loaded.tiles.a.engine = 'clickhouse';
    loaded.missing = ids.filter((id) => !loaded.tiles[id]);
    const api = vi.spyOn(analyticsBoardService, 'tilesBatch').mockResolvedValue(loaded);
    renderHook(() => useAnalyticsDashboardTiles('snapshot', ids), { wrapper: setup() });
    await act(async () => { await vi.advanceTimersByTimeAsync(20_010); });
    expect(api).toHaveBeenCalledTimes(calls);
  } finally {
    vi.useRealTimers();
  }
});
