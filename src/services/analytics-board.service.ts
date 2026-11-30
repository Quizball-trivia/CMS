import { apiClient } from './api-client';
import type { PersonKind, PersonsPage, TileResult } from '@/lib/analytics/types';

export const analyticsBoardService = {
  tileIds(signal?: AbortSignal) {
    return apiClient.get<{ ids: string[] }>('/admin/analytics/tiles', undefined, signal);
  },
  tile(id: string, fresh: boolean, signal?: AbortSignal) {
    return apiClient.get<TileResult>(`/admin/analytics/tiles/${id}`, fresh ? { fresh: '1' } : undefined, signal);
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
};
