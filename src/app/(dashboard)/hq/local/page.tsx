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
import type { DeskLook, DeskQueueFilter, LocalDeskData, ReviewableGameKey } from './local-desk.types';

/** The language chosen on the page, for what is said before the page itself is there. */
const noChange = () => () => {};
const keyOf = (country: string | undefined, filter: DeskQueueFilter, game: ReviewableGameKey | undefined) => ['hq', 'local-desk', country ?? 'default', filter, game ?? 'all'] as const;
const statusOf = (error: unknown) => (error as { status?: number } | null)?.status;

export default function HqLocalDeskPage() {
  const queryClient = useQueryClient();
  const auth = useContext(AuthContext);
  const isAdmin = cmsRole(auth?.user?.role) === 'admin';
  const [selectedCountry, setSelectedCountry] = useState<string | undefined>(undefined);
  const [selectedGame, setSelectedGame] = useState<ReviewableGameKey | undefined>(undefined);
  const [filter, setFilter] = useState<DeskQueueFilter>('open');
  // Which question of the list that is here is looked at, when it is not the one the server was asked for.
  const [moved, setMoved] = useState<{ data: LocalDeskData; index: number } | null>(null);
  // What the server is asked for: `here`, the one on screen, unless something else is wanted. Another list starts at its beginning.
  const here = useRef<DeskLook>({});
  const wanted = useRef<DeskLook | null>(null);
  const [lastData, setLastData] = useState<LocalDeskData | null>(null);
  // The number in an editor's menu follows, and a right that was taken shows at the next click.
  const refreshEditor = auth?.refreshEditor;
  const lang = useSyncExternalStore(noChange, readDeskLang, () => 'en' as const);

  const queryKey = useMemo(() => keyOf(selectedCountry, filter, selectedGame), [selectedCountry, filter, selectedGame]);

  // Rule 1: NO cache on the desk query (staleTime 0, gcTime 0, always refetch on country/filter/game change).
  const { data, error, isFetching, refetch } = useQuery({
    queryKey,
    // The country once shown is asked for by its name: otherwise the server picks another one as soon as this one is done.
    queryFn: async () => {
      const look = wanted.current ?? here.current;
      try {
        const desk = await harnessApi.localDesk(selectedCountry ?? lastData?.selectedCountry, filter, selectedGame, look);
        if (wanted.current === look) wanted.current = null;
        return desk;
      } catch (e) {
        if (statusOf(e) === 403) void refreshEditor?.();
        throw e;
      }
    },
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
  const index = moved && moved.data === effectiveData ? moved.index : effectiveData?.index ?? 0;
  const shown = effectiveData?.reviewQueue[index];
  const shownRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    // What is still on screen of the list before says nothing of this one.
    if (!data) return;
    here.current = shown?.key ? { at: shown.key } : {};
    shownRef.current = shown?.id;
  }, [data, shown]);

  // Track the LIVE open country, filter, game, and query key in refs so delayed mutation responses
  // never overwrite a different country's, filter's, or game's view.
  const openCountryRef = useRef<string | undefined>(selectedCountry ?? effectiveData?.selectedCountry);
  const activeFilterRef = useRef<DeskQueueFilter>(filter);
  const activeGameRef = useRef<ReviewableGameKey | undefined>(selectedGame);
  const activeKeyRef = useRef<ReturnType<typeof keyOf>>(queryKey);
  useEffect(() => {
    openCountryRef.current = selectedCountry ?? effectiveData?.selectedCountry;
    activeFilterRef.current = filter;
    activeGameRef.current = selectedGame;
    activeKeyRef.current = queryKey;
  }, [selectedCountry, effectiveData?.selectedCountry, filter, selectedGame, queryKey]);

  const fromTheStart = () => { here.current = {}; wanted.current = null; shownRef.current = undefined; };
  const handleLook = (step: 'next' | 'previous') => {
    if (!effectiveData || !shown) return;
    const to = index + (step === 'next' ? 1 : -1);
    if (effectiveData.reviewQueue[to]) { setMoved({ data: effectiveData, index: to }); return; }
    if (!shown.key) return;
    // Over the edge of what is here: the server knows which one that is by now.
    wanted.current = { at: shown.key, step };
    void refetch();
  };

  // The one that is chosen already is no choice: the question on screen stays, and the next one is the one after it.
  const handleSelectCountry = useCallback((country: string) => {
    if (country === openCountryRef.current && activeGameRef.current === undefined) return;
    openCountryRef.current = country;
    activeGameRef.current = undefined;
    // What is held back is looked at in one country, and only from its own page.
    if (activeFilterRef.current === 'held') { activeFilterRef.current = 'open'; setFilter('open'); }
    activeKeyRef.current = keyOf(country, activeFilterRef.current, undefined);
    fromTheStart();
    setSelectedCountry(country);
    setSelectedGame(undefined);
  }, []);

  const handleSelectFilter = useCallback((nextFilter: DeskQueueFilter) => {
    if (nextFilter === activeFilterRef.current) return;
    activeFilterRef.current = nextFilter;
    activeKeyRef.current = keyOf(selectedCountry, nextFilter, activeGameRef.current);
    fromTheStart();
    setFilter(nextFilter);
  }, [selectedCountry]);

  const handleSelectGame = useCallback((nextGame: ReviewableGameKey | undefined) => {
    if (nextGame === activeGameRef.current) return;
    activeGameRef.current = nextGame;
    activeKeyRef.current = keyOf(selectedCountry, activeFilterRef.current, nextGame);
    fromTheStart();
    setSelectedGame(nextGame);
  }, [selectedCountry]);

  // Rule 2 & post-commit refresh resilience:
  // If the mutation saved cleanly (`desk` present) AND matches the currently open country, filter & game,
  // and begins with the question that has to be on screen now, apply it directly; otherwise trigger a fresh read of the active view.
  // The buttons stay shut until the list after the decision is there, so nobody decides on the same card twice.
  const applyMutationDesk = useCallback(
    async (desk: LocalDeskData | null | undefined, stands: string | undefined, find?: string) => {
      void refreshEditor?.();
      if (
        desk &&
        desk.selectedCountry === openCountryRef.current &&
        (desk.filter ?? 'open') === activeFilterRef.current &&
        (desk.selectedGame ?? undefined) === activeGameRef.current &&
        desk.reviewQueue[0]?.id === (find ?? stands)
      ) {
        queryClient.setQueryData(activeKeyRef.current, desk);
        setLastData(desk);
      } else {
        if (find) wanted.current = { ...here.current, find };
        await queryClient.refetchQueries({ queryKey: activeKeyRef.current, exact: true });
      }
    },
    [queryClient, refreshEditor],
  );

  /** The one after the one on screen, which stands there once that is decided on. */
  const after = effectiveData?.reviewQueue[index + 1]?.id;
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
        index={index}
        onLook={handleLook}
        onReview={async (itemId, body) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskReview(itemId, body);
          await applyMutationDesk(res.desk, after);
          return res;
        }}
        onUndoDecision={async (decisionId) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskUndoDecision(decisionId);
          await applyMutationDesk(res.desk, undefined, res.itemId);
          return { ...res, missing: queryClient.getQueryData<LocalDeskData>(activeKeyRef.current)?.missing };
        }}
        onBringBack={async (itemId, body) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskBringBack(itemId, body);
          // Somebody said no meanwhile: it stands elsewhere in this list now, and that has to be read.
          await applyMutationDesk(res.desk, after, res.left > 0 ? itemId : undefined);
          return res;
        }}
        onReadIt={async (itemId, body) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskReadIt(itemId, body);
          await applyMutationDesk(res.desk, after);
          return res;
        }}
        onCreateOrder={async (body) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskCreateOrder(body);
          await applyMutationDesk(res.desk, shownRef.current);
          return res;
        }}
        onAskPress={(key) => harnessApi.localDeskPress(key)}
        onGiveUpPress={(key) => harnessApi.localDeskGiveUpPress(key)}
        onCancelOrder={async (orderId) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskCancelOrder(orderId);
          await applyMutationDesk(res.desk, shownRef.current);
          return res;
        }}
        onCancelRefill={async (orderId) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskCancelRefill(orderId);
          await applyMutationDesk(res.desk, shownRef.current);
          return res;
        }}
        onConfirmIdea={async (ideaId, change) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskConfirmIdea(ideaId, change);
          await applyMutationDesk(res.desk, shownRef.current);
          return res;
        }}
        onStopCampaign={async (campaignId) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskStopCampaign(campaignId);
          await applyMutationDesk(res.desk, shownRef.current);
          return res;
        }}
        onStopTopic={async (topicId) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskStopTopic(topicId);
          await applyMutationDesk(res.desk, shownRef.current);
          return res;
        }}
        onDeclineIdea={async (ideaId, reason) => {
          await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
          const res = await harnessApi.localDeskDeclineIdea(ideaId, reason);
          await applyMutationDesk(null, undefined);
          return res;
        }}
        manage={isAdmin ? <LocalDeskEditorsBox /> : undefined}
      />
    </div>
  );
}
