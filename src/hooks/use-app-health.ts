import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError } from '@/services/api-client';
import { appHealthService } from '@/services/app-health.service';
import type { AppHealthFilters, AppSessionsPage, AppSessionsQuery, ProblemStateFilter } from '@/lib/app-health/types';

const KEY = 'app-health';
// The server keeps its answers for a minute.
const STALE_MS = 60_000;
const retry = (failures: number, err: unknown) => !(err instanceof ApiClientError && err.status === 404) && failures < 2;

export function useAppHealthOverview(filters: AppHealthFilters) {
  return useQuery({
    queryKey: [KEY, 'overview', filters],
    queryFn: ({ signal }) => appHealthService.overview(filters, signal),
    staleTime: STALE_MS, refetchOnWindowFocus: false, retry,
  });
}

export function useAppVersions({ range, platform, includeTest }: AppHealthFilters) {
  return useQuery({
    queryKey: [KEY, 'versions', range, platform, includeTest],
    queryFn: ({ signal }) => appHealthService.versions({ range, platform, includeTest }, signal),
    staleTime: STALE_MS, refetchOnWindowFocus: false, retry,
  });
}

export function useAppProblems(params: AppHealthFilters & { state: ProblemStateFilter; limit: number; offset: number }) {
  return useQuery({
    queryKey: [KEY, 'problems', params],
    queryFn: ({ signal }) => appHealthService.problems(params, signal),
    staleTime: STALE_MS, refetchOnWindowFocus: false, retry,
  });
}

export function useAppProblem(fingerprint: string, includeTest: boolean) {
  return useQuery({
    queryKey: [KEY, 'problem', fingerprint, includeTest],
    queryFn: ({ signal }) => appHealthService.problem(fingerprint, includeTest, signal),
    refetchOnWindowFocus: false, retry,
  });
}

export function useSetProblemState(fingerprint: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (state: 'open' | 'fixed' | 'ignored') => appHealthService.setProblemState(fingerprint, state),
    onSuccess: () => Promise.all([
      client.invalidateQueries({ queryKey: [KEY, 'problem', fingerprint] }),
      client.invalidateQueries({ queryKey: [KEY, 'problems'] }),
    ]),
  });
}

export function useAppSessions(query: AppSessionsQuery) {
  return useInfiniteQuery({
    queryKey: [KEY, 'sessions', query],
    queryFn: ({ pageParam, signal }) => appHealthService.sessions(query, pageParam, signal),
    initialPageParam: null as AppSessionsPage['next'],
    getNextPageParam: (last) => last.next ?? undefined,
    refetchOnWindowFocus: false, retry,
  });
}

export function useAppSession(id: string) {
  return useQuery({
    queryKey: [KEY, 'session', id],
    queryFn: ({ signal }) => appHealthService.session(id, signal),
    refetchOnWindowFocus: false, retry,
  });
}
