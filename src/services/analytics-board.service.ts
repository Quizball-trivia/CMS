import { apiClient } from './api-client';
import type {
  PersonDetail, PersonDetailKind, PersonEventsPage, PersonKind, PersonsPage, TileResult, TileValue,
} from '@/lib/analytics/types';

const NUMERIC = /^-?\d+(?:\.\d+)?$/;

/** Postgres numeric/bigint arrive as strings (postgres.js); the charts need numbers to find series and funnel counts. */
export function normalizeTileResult(result: TileResult): TileResult {
  const num = (v: TileValue): TileValue => (typeof v === 'string' && NUMERIC.test(v) ? Number(v) : v);
  return { ...result, rows: result.rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, num(v)]))) };
}

export const analyticsBoardService = {
  tileIds(signal?: AbortSignal) {
    return apiClient.get<{ ids: string[] }>('/admin/analytics/tiles', undefined, signal);
  },
  async tile(id: string, fresh: boolean, signal?: AbortSignal) {
    return normalizeTileResult(await apiClient.get<TileResult>(`/admin/analytics/tiles/${id}`, fresh ? { fresh: '1' } : undefined, signal));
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
  },  person(kind: PersonDetailKind, id: string, signal?: AbortSignal) {
    return apiClient.get<PersonDetail>(`/admin/analytics/persons/${kind}/${encodeURIComponent(id)}`, undefined, signal);
  },
  personEvents(kind: PersonDetailKind, id: string, before: string | null, signal?: AbortSignal) {
    return apiClient.get<PersonEventsPage>(`/admin/analytics/persons/${kind}/${encodeURIComponent(id)}/events`, {
      limit: 100,
      ...(before ? { before } : {}),
    }, signal);
  },
};
