'use client';

import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { cmsRole } from '@/lib/freecroco/access';
import { harnessApi } from '@/lib/harness-api';
import { readDeskLang } from '@/lib/local-desk-lang';
import { AuthContext } from '@/providers/auth-provider';
import { EmptyState, LoadErrorState } from '../hq-ui';
import { LocalDesk } from './local-desk';
import { COPY } from './local-desk.copy';
import { LocalDeskEditorsBox } from './local-desk-editors-box';
import type { DeskQueueFilter, LocalDeskData, ReviewableGameKey } from './local-desk.types';

/** The language chosen on the page, for what is said before the page itself is there. */
const noChange = () => () => {};
const statusOf = (error: unknown) => (error as { status?: number } | null)?.status;

export default function HqLocalDeskPage() {
  const queryClient = useQueryClient();
  const auth = useContext(AuthContext);
  const isAdmin = cmsRole(auth?.user?.role) === 'admin';
  const [selectedCountry, setSelectedCountry] = useState<string | undefined>(undefined);
  const [selectedGame, setSelectedGame] = useState<ReviewableGameKey | undefined>(undefined);
  const [filter, setFilter] = useState<DeskQueueFilter>('open');
  const [lastData, setLastData] = useState<LocalDeskData | null>(null);
  // The number in an editor's menu follows, and a right that was taken shows at the next click.
  const refreshEditor = auth?.refreshEditor;
  const lang = useSyncExternalStore(noChange, readDeskLang, () => 'en' as const);

  const queryKey = useMemo(
    () => ['hq', 'local-desk', selectedCountry ?? 'default', filter, selectedGame ?? 'all'] as const,
    [selectedCountry, filter, selectedGame],
  );

  // Rule 1: NO cache on the desk query (staleTime 0, gcTime 0, always refetch on country/filter/game change).
  const { data, error, isFetching, refetch } = useQuery({
    queryKey,
    // The country once shown is asked for by its name: otherwise the server picks another one as soon as this one is done.
    queryFn: () => harnessApi.localDesk(selectedCountry ?? lastData?.selectedCountry, filter, selectedGame).catch((e: unknown) => { if (statusOf(e) === 403) void refreshEditor?.(); throw e; }),
    // Offline it fails and is said, it never waits in silence with an old card on screen.
    networkMode: 'always',
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    // While something is being made its state changes by itself. After a failure it is asked again until it answers: the buttons are off till then.
    refetchInterval: (query) => {
      const failed = statusOf(query.state.error);
      if (query.state.error) return failed === 403 || failed === 404 ? false : 30_000;
      return query.state.data?.orders.some((o) => o.stage === 'waiting' || o.stage === 'making') ? 30_000 : false;
    },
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
  // The buttons stay shut until the list after the decision is there, so nobody decides on the same card twice.
  const applyMutationDesk = useCallback(
    async (desk: LocalDeskData | null | undefined) => {
      void refreshEditor?.();
      if (
        desk &&
        desk.selectedCountry === openCountryRef.current &&
        (desk.filter ?? 'open') === activeFilterRef.current &&
        (desk.selectedGame ?? undefined) === activeGameRef.current
      ) {
        queryClient.setQueryData(activeKeyRef.current, desk);
        setLastData(desk);
      } else {
        await queryClient.refetchQueries({ queryKey: activeKeyRef.current, exact: true });
      }
    },
    [queryClient, refreshEditor],
  );

  const t = COPY[lang];
  const status = statusOf(error);
  // With something on screen a failed reload is said in the page, so the last decision and its Undo stay.
  if (error && (!effectiveData || status === 403 || status === 404)) {
    if (status === 404) {
      return (
        <div className="mx-auto max-w-2xl space-y-4 py-8">
          <EmptyState>{t.deskOff}</EmptyState>
          {/* Goals and doubtful answers go on without the desk, and so does who may open them. */}
          {isAdmin && <LocalDeskEditorsBox />}
        </div>
      );
    }
    if (status === 403) {
      return (
        <div className="mx-auto max-w-2xl py-8">
          <EmptyState>{t.noAccess}</EmptyState>
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-2xl py-8">
        <LoadErrorState
          error={error}
          fallback={t.loadFailed}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  if (!effectiveData) {
    return (
      <p className="flex items-center gap-2 py-8 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />
        {COPY[lang].loading}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <LocalDesk
        data={effectiveData}
        filter={filter}
        selectedGame={selectedGame}
        isFetchingCountry={!data && !error}
        refreshing={isFetching}
        refreshFailed={Boolean(error)}
        onRefresh={() => refetch()}
        onSelectCountry={handleSelectCountry}
        onSelectFilter={handleSelectFilter}
        onSelectGame={handleSelectGame}
        onReview={async (itemId, body) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskReview(itemId, body);
          await applyMutationDesk(res.desk);
          return res;
        }}
        onUndoDecision={async (decisionId) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskUndoDecision(decisionId);
          await applyMutationDesk(res.desk);
          return res;
        }}
        onBringBack={async (itemId, body) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskBringBack(itemId, body);
          await applyMutationDesk(res.desk);
          return res;
        }}
        onCreateOrder={async (body) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskCreateOrder(body);
          await applyMutationDesk(res.desk);
          return res;
        }}
        onAskPress={(key) => harnessApi.localDeskPress(key)}
        onGiveUpPress={(key) => harnessApi.localDeskGiveUpPress(key)}
        onCancelOrder={async (orderId) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskCancelOrder(orderId);
          await applyMutationDesk(res.desk);
          return res;
        }}
        onConfirmIdea={async (ideaId, change) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskConfirmIdea(ideaId, change);
          await applyMutationDesk(res.desk);
          return res;
        }}
        onStopCampaign={async (campaignId) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskStopCampaign(campaignId);
          await applyMutationDesk(res.desk);
          return res;
        }}
        onStopTopic={async (topicId) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskStopTopic(topicId);
          await applyMutationDesk(res.desk);
          return res;
        }}
        onDeclineIdea={async (ideaId, reason) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskDeclineIdea(ideaId, reason);
          await applyMutationDesk(null);
          return res;
        }}
        manage={isAdmin ? <LocalDeskEditorsBox /> : undefined}
      />
    </div>
  );
}
