'use client';

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { cmsRole } from '@/lib/freecroco/access';
import { harnessApi } from '@/lib/harness-api';
import { AuthContext } from '@/providers/auth-provider';
import { EmptyState, LoadErrorState } from '../hq-ui';
import { LocalDesk } from './local-desk';
import { LocalDeskEditorsBox } from './local-desk-editors-box';
import type { DeskQueueFilter, LocalDeskData, ReviewableGameKey } from './local-desk.types';

const statusOf = (error: unknown) => (error as { status?: number } | null)?.status;

export default function HqLocalDeskPage() {
  const queryClient = useQueryClient();
  const auth = useContext(AuthContext);
  const isAdmin = cmsRole(auth?.user?.role) === 'admin';
  const [selectedCountry, setSelectedCountry] = useState<string | undefined>(undefined);
  const [selectedGame, setSelectedGame] = useState<ReviewableGameKey | undefined>(undefined);
  const [filter, setFilter] = useState<DeskQueueFilter>('open');
  const [lastData, setLastData] = useState<LocalDeskData | null>(null);

  const queryKey = useMemo(
    () => ['hq', 'local-desk', selectedCountry ?? 'default', filter, selectedGame ?? 'all'] as const,
    [selectedCountry, filter, selectedGame],
  );

  // Rule 1: NO cache on the desk query (staleTime 0, gcTime 0, always refetch on country/filter/game change).
  const { data, error, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: () => harnessApi.localDesk(selectedCountry, filter, selectedGame),
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    retry: (count, err) => statusOf(err) !== 404 && statusOf(err) !== 403 && count < 1,
  });

  if (data && data !== lastData) {
    setLastData(data);
  }

  const effectiveData = data ?? lastData;

  // Track the LIVE open country, filter, game, and query key in refs so delayed mutation responses
  // never overwrite a different country's, filter's, or game's view.
  const openCountryRef = useRef<string | undefined>(selectedCountry ?? effectiveData?.selectedCountry);
  const activeFilterRef = useRef<DeskQueueFilter>(filter);
  const activeGameRef = useRef<ReviewableGameKey | undefined>(selectedGame);
  const activeKeyRef = useRef<readonly [string, string, string, DeskQueueFilter, string]>(queryKey);
  useEffect(() => {
    openCountryRef.current = selectedCountry ?? effectiveData?.selectedCountry;
    activeFilterRef.current = filter;
    activeGameRef.current = selectedGame;
    activeKeyRef.current = queryKey;
  }, [selectedCountry, effectiveData?.selectedCountry, filter, selectedGame, queryKey]);

  const handleSelectCountry = useCallback((country: string) => {
    openCountryRef.current = country;
    activeGameRef.current = undefined;
    activeKeyRef.current = ['hq', 'local-desk', country, activeFilterRef.current, 'all'];
    setSelectedCountry(country);
    setSelectedGame(undefined);
  }, []);

  const handleSelectFilter = useCallback((nextFilter: DeskQueueFilter) => {
    activeFilterRef.current = nextFilter;
    activeKeyRef.current = ['hq', 'local-desk', selectedCountry ?? 'default', nextFilter, activeGameRef.current ?? 'all'];
    setFilter(nextFilter);
  }, [selectedCountry]);

  const handleSelectGame = useCallback((nextGame: ReviewableGameKey | undefined) => {
    activeGameRef.current = nextGame;
    activeKeyRef.current = ['hq', 'local-desk', selectedCountry ?? 'default', activeFilterRef.current, nextGame ?? 'all'];
    setSelectedGame(nextGame);
  }, [selectedCountry]);

  // Rule 2 & post-commit refresh resilience:
  // If the mutation saved cleanly (`desk` present) AND matches the currently open country, filter & game,
  // apply it directly; otherwise trigger a fresh read of the active view.
  const applyMutationDesk = useCallback(
    (desk: LocalDeskData | null | undefined) => {
      if (
        desk &&
        desk.selectedCountry === openCountryRef.current &&
        (desk.filter ?? 'open') === activeFilterRef.current &&
        (desk.selectedGame ?? undefined) === activeGameRef.current
      ) {
        queryClient.setQueryData(activeKeyRef.current, desk);
        setLastData(desk);
      } else {
        void queryClient.refetchQueries({ queryKey: activeKeyRef.current, exact: true });
      }
    },
    [queryClient],
  );

  if (error) {
    if (statusOf(error) === 404) {
      return (
        <div className="mx-auto max-w-2xl py-8">
          <EmptyState>Local content desk is switched off in HQ (local_desk.on = false).</EmptyState>
        </div>
      );
    }
    if (statusOf(error) === 403) {
      return (
        <div className="mx-auto max-w-2xl py-8">
          <EmptyState>Your Local Desk access is not active. Ask an admin if you think this is a mistake.</EmptyState>
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-2xl py-8">
        <LoadErrorState
          error={error}
          fallback="Could not load local content data."
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  if (!effectiveData) {
    return (
      <p className="flex items-center gap-2 py-8 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />
        Loading local content…
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <LocalDesk
        data={effectiveData}
        filter={filter}
        selectedGame={selectedGame}
        isFetchingCountry={isFetching && !data}
        onSelectCountry={handleSelectCountry}
        onSelectFilter={handleSelectFilter}
        onSelectGame={handleSelectGame}
        onReview={async (itemId, body) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskReview(itemId, body);
          applyMutationDesk(res.desk);
          return res;
        }}
        onUndoDecision={async (decisionId) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskUndoDecision(decisionId);
          applyMutationDesk(res.desk);
          return res;
        }}
        onCreateOrder={async (body) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskCreateOrder(body);
          applyMutationDesk(res.desk);
          return res;
        }}
        onCancelOrder={async (orderId) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskCancelOrder(orderId);
          applyMutationDesk(res.desk);
          return res;
        }}
        onCreateIdea={(body) => harnessApi.localDeskCreateIdea(body)}
        onConfirmIdea={async (ideaId) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskConfirmIdea(ideaId);
          applyMutationDesk(res.desk);
          return res;
        }}
        onCancelIdea={(ideaId) => harnessApi.localDeskCancelIdea(ideaId)}
      />
      {isAdmin && (
        <div className="mx-auto max-w-3xl">
          <LocalDeskEditorsBox />
        </div>
      )}
    </div>
  );
}
