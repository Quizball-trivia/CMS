import { apiClient } from './api-client';
import type {
  AppHealthFilters, AppHealthOverview, AppSessionDetail, AppSessionsPage, AppSessionsQuery, ProblemGroupDetail, ProblemGroupsPage, ProblemStateFilter,
} from '@/lib/app-health/types';

const BASE = '/admin/analytics/app-health';

function filterParams(f: Pick<AppHealthFilters, 'platform' | 'version' | 'includeTest'>) {
  return {
    ...(f.platform ? { platform: f.platform } : {}),
    ...(f.version ? { version: f.version } : {}),
    ...(f.includeTest ? { includeTest: 'true' } : {}),
  };
}

export const appHealthService = {
  overview(f: AppHealthFilters, signal?: AbortSignal) {
    return apiClient.get<AppHealthOverview>(`${BASE}/overview`, { range: f.range, ...filterParams(f) }, signal);
  },
  versions(f: Omit<AppHealthFilters, 'version'>, signal?: AbortSignal) {
    return apiClient.get<{ versions: string[] }>(`${BASE}/versions`, { range: f.range, ...filterParams(f) }, signal);
  },
  problems(f: AppHealthFilters & { state: ProblemStateFilter; limit: number; offset: number }, signal?: AbortSignal) {
    return apiClient.get<ProblemGroupsPage>(`${BASE}/problems`, { range: f.range, ...filterParams(f), state: f.state, limit: f.limit, offset: f.offset }, signal);
  },
  problem(fingerprint: string, includeTest: boolean, signal?: AbortSignal) {
    return apiClient.get<ProblemGroupDetail>(`${BASE}/problems/${encodeURIComponent(fingerprint)}`, includeTest ? { includeTest: 'true' } : undefined, signal);
  },
  setProblemState(fingerprint: string, state: 'open' | 'fixed' | 'ignored') {
    return apiClient.put<void>(`${BASE}/problems/${encodeURIComponent(fingerprint)}/state`, { state });
  },
  sessions(q: AppSessionsQuery, cursor: AppSessionsPage['next'], signal?: AbortSignal) {
    return apiClient.get<AppSessionsPage>(`${BASE}/sessions`, {
      ...filterParams(q),
      ...(q.user ? { user: q.user } : {}),
      ...(q.install ? { install: q.install } : {}),
      ...(q.problems ? { problems: 'true' } : {}),
      ...(cursor ?? {}),
      limit: 50,
    }, signal);
  },
  session(id: string, signal?: AbortSignal) {
    return apiClient.get<AppSessionDetail>(`${BASE}/sessions/${encodeURIComponent(id)}`, undefined, signal);
  },
};
