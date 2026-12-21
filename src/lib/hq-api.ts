// Product analytics for HQ (`/admin/hq/analytics`). These endpoints are not in
// the generated OpenAPI spec, so they go through the shared `apiClient`
// (bearer token, 401 refresh, `ApiClientError`) with hand-written types.

import { apiClient } from '@/services';
import type { HqAnalytics, HqMainNumbers, HqMoney, HqPosthog, HqPurchases, HqStripeMoney, HqTableDerby, PurchaseFilter } from '@/types';

const BASE = '/admin/hq';

export const hqApi = {
  analytics(days: number, opts?: { fresh?: boolean; signal?: AbortSignal }): Promise<HqAnalytics> {
    return apiClient.get<HqAnalytics>(`${BASE}/analytics`, opts?.fresh ? { days, fresh: 1 } : { days }, opts?.signal);
  },
  mainNumbers(opts?: { fresh?: boolean }): Promise<HqMainNumbers> {
    return apiClient.get<HqMainNumbers>(`${BASE}/analytics/main`, opts?.fresh ? { fresh: 1 } : undefined);
  },
  posthog(days: number, opts?: { fresh?: boolean; signal?: AbortSignal }): Promise<HqPosthog> {
    return apiClient.get<HqPosthog>(`${BASE}/analytics/posthog`, opts?.fresh ? { days, fresh: 1 } : { days }, opts?.signal);
  },
  tableDerby(signal?: AbortSignal): Promise<HqTableDerby> {
    return apiClient.get<HqTableDerby>(`${BASE}/partners/table-derby`, undefined, signal);
  },
  money(days: number, signal?: AbortSignal): Promise<HqMoney> {
    return apiClient.get<HqMoney>(`${BASE}/money`, { days }, signal);
  },
  purchases(filter: PurchaseFilter, page: number, signal?: AbortSignal): Promise<HqPurchases> {
    return apiClient.get<HqPurchases>(`${BASE}/money/purchases`, { filter, page }, signal);
  },
  stripeMoney(days: number, signal?: AbortSignal): Promise<HqStripeMoney> {
    return apiClient.get<HqStripeMoney>(`${BASE}/money/stripe`, { days }, signal);
  },
};
