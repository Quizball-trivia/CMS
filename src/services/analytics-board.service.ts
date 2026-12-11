import { apiClient, ApiClientError } from './api-client';
import type {
  PersonDetail, PersonDetailKind, PersonEventsPage, PersonKind, PersonsPage, TileResult, TilesBatchResult, TileValue,
} from '@/lib/analytics/types';

const NUMERIC = /^-?\d+(?:\.\d+)?$/;

/** Postgres numeric/bigint arrive as strings (postgres.js); the charts need numbers to find series and funnel counts. */
export function normalizeTileResult(result: TileResult): TileResult {
  const num = (v: TileValue): TileValue => (typeof v === 'string' && NUMERIC.test(v) ? Number(v) : v);
  return { ...result, rows: result.rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, num(v)]))) };
}

function normalizeBatchResult(result: TilesBatchResult): TilesBatchResult {
  const tiles: Record<string, TileResult> = {};
  for (const [id, tile] of Object.entries(result.tiles)) {
    tiles[id] = normalizeTileResult(tile);
  }
  return {
    tiles,
    missing: result.missing ?? [],
    errors: result.errors ?? {},
  };
}

export const analyticsBoardService = {
  tileIds(signal?: AbortSignal) {
    return apiClient.get<{ ids: string[] }>('/admin/analytics/tiles', undefined, signal);
  },
  async tile(id: string, fresh: boolean, signal?: AbortSignal) {
    return normalizeTileResult(await apiClient.get<TileResult>(`/admin/analytics/tiles/${id}`, fresh ? { fresh: '1' } : undefined, signal));
  },
  /** Fetch all tiles for a dashboard in one request; falls back to per-tile endpoints if backend is mid-deploy. */
  async tilesBatch(
    ids: string[],
    opts: { fresh?: boolean; cachedOnly?: boolean } = {},
    signal?: AbortSignal,
  ): Promise<TilesBatchResult> {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length === 0) return { tiles: {}, missing: [], errors: {} };
    try {
      const res = await apiClient.get<TilesBatchResult>('/admin/analytics/tiles/batch', {
        ids: uniqueIds.join(','),
        ...(opts.fresh ? { fresh: '1' } : {}),
        ...(opts.cachedOnly ? { cachedOnly: '1' } : {}),
      }, signal);
      return normalizeBatchResult(res);
    } catch (err) {
      if (!(err instanceof ApiClientError && err.status === 404)) throw err;
      // Backend predates /tiles/batch: skip preload completely, or fall back to individual tile requests.
      if (opts.cachedOnly) return { tiles: {}, missing: [], errors: {} };
      const settled = await Promise.allSettled(
        uniqueIds.map((id) => analyticsBoardService.tile(id, Boolean(opts.fresh), signal)),
      );
      const tiles: Record<string, TileResult> = {};
      const missing: string[] = [];
      const errors: Record<string, string> = {};
      for (let i = 0; i < uniqueIds.length; i += 1) {
        const id = uniqueIds[i]!;
        const r = settled[i]!;
        if (r.status === 'fulfilled') {
          tiles[id] = r.value;
        } else if (r.reason instanceof ApiClientError && r.reason.status === 404) {
          missing.push(id);
        } else {
          errors[id] = 'Could not load this chart.';
        }
      }
      return { tiles, missing, errors };
    }
  },
  persons(
    params: { kind: PersonKind; search?: string; hideInternal: boolean; sort: 'newest' | 'oldest'; limit: number; offset: number },
    signal?: AbortSignal,
  ) {
    return apiClient.get<PersonsPage>('/admin/analytics/persons', {
      kind: params.kind,
      ...(params.search ? { search: params.search } : {}),
      hideInternal: String(params.hideInternal),
      sort: params.sort,
      limit: params.limit,
      offset: params.offset,
    }, signal);
  },
  person(kind: PersonDetailKind, id: string, signal?: AbortSignal) {
    return apiClient.get<PersonDetail>(`/admin/analytics/persons/${kind}/${encodeURIComponent(id)}`, undefined, signal);
  },
  personEvents(kind: PersonDetailKind, id: string, before: string | null, signal?: AbortSignal) {
    return apiClient.get<PersonEventsPage>(`/admin/analytics/persons/${kind}/${encodeURIComponent(id)}/events`, {
      limit: 100,
      ...(before ? { before } : {}),
    }, signal);
  },
};
