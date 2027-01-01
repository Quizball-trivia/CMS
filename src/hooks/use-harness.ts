import { useEffect, useRef } from 'react';
import { infiniteQueryOptions, type InfiniteData, useInfiniteQuery, useIsMutating, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { harnessApi } from '@/lib/harness-api';
import { ApiClientError } from '@/services';
import { categoryKeys } from './use-categories';
import type { HarnessHurtDay, HarnessCreateEvent, HarnessCreateRequest, HarnessEngTaskStatus, HarnessIdeaKind, HarnessItemAction, HarnessMarket, HarnessPriority, HarnessUpdateSettingsRequest, HarnessOutreachUpdate, HarnessReplyDecision, HarnessGameLineDetail, HarnessGameLines, HarnessMade, HarnessMadeQuery, HarnessShelfPage, HarnessTransfersQuery, GoalDecision, KickOffCopyFound } from '@/types';

// The Content tab polls: agents work in the background.
export const HARNESS_REFETCH_MS = 10_000;

export const harnessKeys = {
  all: ['harness'] as const,
  overview: () => [...harnessKeys.all, 'overview'] as const,
};

/** The Games hub. Its play counts are recomputed every five minutes on the server, so it refreshes at that pace. */
export function useHarnessGames() {
  return useQuery({ queryKey: [...harnessKeys.all, 'games'] as const, queryFn: () => harnessApi.games(), refetchInterval: 300_000, staleTime: 60_000 });
}

/** Who is online this second. The server reads one counter for it, so it can be asked this often. Asked offline too: it then fails and says so. */
export function useHqOnlineNow() {
  return useQuery({ queryKey: [...harnessKeys.all, 'online-now'] as const, queryFn: () => harnessApi.onlineNow(), refetchInterval: 5_000, staleTime: 0, retry: 1, networkMode: 'always' });
}

export function useHarnessOverview() {
  return useQuery({ queryKey: harnessKeys.overview(), queryFn: () => harnessApi.overview(), refetchInterval: HARNESS_REFETCH_MS });
}

export function useUpdateHarnessSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: HarnessUpdateSettingsRequest) => harnessApi.updateSettings(body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: harnessKeys.all }),
  });
}

export function useSetHarnessPolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { key: string; value: unknown }) => harnessApi.setPolicy(v.key, v.value),
    onSettled: () => queryClient.invalidateQueries({ queryKey: harnessKeys.all }),
  });
}

/** Every steering action refreshes the tab, so what you changed shows at once. */
function useHarnessMutation<V, R>(fn: (v: V) => Promise<R>, opts: { touchesCategories?: boolean; mutationKey?: readonly string[]; onSuccess?: (r: R) => void; onError?: (e: Error) => void } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: opts.mutationKey,
    mutationFn: fn,
    // On the hook, not on the call: they run even when the panel that asked has gone.
    onSuccess: opts.onSuccess,
    onError: opts.onError,
    // Returned, so the button stays busy until the fresh data is on screen: no second click on a stale card.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: harnessKeys.all }),
        // Creating or launching a category changes the Categories page too.
        opts.touchesCategories ? queryClient.invalidateQueries({ queryKey: categoryKeys.all }) : Promise.resolve(),
      ]),
  });
}

export function useSetSeatEmail() {
  return useHarnessMutation((v: { id: string; email: string | null }) => harnessApi.setSeatEmail(v.id, v.email));
}

export function useRefreshAccounts() {
  return useHarnessMutation(() => harnessApi.refreshAccounts());
}

export function useSetHarnessSteering() {
  return useHarnessMutation((v: { categoryId: string; priority?: HarnessPriority; direction?: string; market?: HarnessMarket; marketOnly?: boolean }) =>
    harnessApi.setSteering(v.categoryId, { priority: v.priority, direction: v.direction, market: v.market, marketOnly: v.marketOnly })
  );
}

export function useSetHarnessDirection() {
  return useHarnessMutation((direction: string) => harnessApi.setDirection(direction));
}

export function useCreateHarnessRequest() {
  return useHarnessMutation((body: HarnessCreateRequest) => harnessApi.createRequest(body));
}

export function useCancelHarnessRequest() {
  return useHarnessMutation((id: string) => harnessApi.cancelRequest(id));
}

export function useHarnessItemAction() {
  return useHarnessMutation((v: { itemId: string; action: HarnessItemAction; version: number; note?: string }) =>
    harnessApi.itemAction(v.itemId, { action: v.action, version: v.version, note: v.note })
  );
}

export function useCreateHarnessEvent() {
  return useHarnessMutation((body: HarnessCreateEvent) => harnessApi.createEvent(body));
}

export function useCancelHarnessEvent() {
  return useHarnessMutation((id: string) => harnessApi.cancelEvent(id));
}

export function useCreateHarnessProposal() {
  return useHarnessMutation((body: { name: string; why?: string; target?: number; market?: HarnessMarket }) => harnessApi.createProposal(body), { touchesCategories: true });
}

export function useHarnessProposalGoLive() {
  return useHarnessMutation((id: string) => harnessApi.proposalGoLive(id), { touchesCategories: true });
}

export function useCancelHarnessProposal() {
  return useHarnessMutation((id: string) => harnessApi.cancelProposal(id));
}

export function useCreateHarnessIdea() {
  return useHarnessMutation((body: { text: string; market: HarnessMarket; kind: HarnessIdeaKind }) => harnessApi.createIdea(body));
}

export function useScoutHarnessIdeas() {
  return useHarnessMutation((market: HarnessMarket) => harnessApi.scoutIdeas(market));
}

/** Accepting may start a new category, so the category lists are refreshed too. */
export function useAcceptHarnessIdea() {
  return useHarnessMutation((v: { id: string; actions?: unknown[] }) => harnessApi.acceptIdea(v.id, v.actions), { touchesCategories: true });
}

export function useRefuseHarnessIdea() {
  return useHarnessMutation((v: { id: string; reason: string }) => harnessApi.refuseIdea(v.id, v.reason));
}

export function useCreateHarnessAsk() {
  return useHarnessMutation((message: string) => harnessApi.createAsk(message));
}

export function useApplyHarnessAsk() {
  return useHarnessMutation((v: { id: string; indexes: number[] }) => harnessApi.applyAsk(v.id, v.indexes));
}

export function useDismissHarnessAsk() {
  return useHarnessMutation((id: string) => harnessApi.dismissAsk(id));
}

// Every change to the show pack shares one key, so the page knows one is in flight even after its buttons were
// unmounted and mounted again (leaving the tab and coming back).
const SHOW_CHANGE = { mutationKey: ['harness', 'show-change'] as const };

/** A swap, rebuild or approval of the show pack is on its way (and the fresh data not yet on screen). */
export function useShowPackChanging(): boolean {
  return useIsMutating({ mutationKey: SHOW_CHANGE.mutationKey }) > 0;
}

export function useSwapShowQuestion() {
  return useHarnessMutation((v: { id: string; index: number; seen: string }) => harnessApi.swapShowQuestion(v.id, v.index, v.seen), SHOW_CHANGE);
}

export function useCheckShowPack() {
  return useHarnessMutation((id: string) => harnessApi.checkShowPack(id), SHOW_CHANGE);
}

export function useNewShowPack() {
  return useHarnessMutation((id: string) => harnessApi.newShowPack(id), SHOW_CHANGE);
}

/** The reminder email's state; polls every 2 s while a send is running. */
export function useShowEmail() {
  return useQuery({
    queryKey: [...harnessKeys.all, 'show-email'] as const,
    queryFn: () => harnessApi.showEmail(),
    refetchInterval: (q) => (q.state.data?.running ? 2_000 : 60_000),
  });
}

export function useTestShowEmail() {
  return useHarnessMutation(() => harnessApi.testShowEmail(), {
    onSuccess: () => toast.success('Test email sent to your address.'),
  });
}

export function useSendShowEmail() {
  return useHarnessMutation((eventDate: string) => harnessApi.sendShowEmail(eventDate), {
    onSuccess: () => toast.success('Sending the reminder to Georgian players.'),
  });
}

export function useApproveShowPack() {
  return useHarnessMutation((v: { id: string; seen: string }) => harnessApi.approveShowPack(v.id, v.seen), SHOW_CHANGE);
}

// ── Changes to a game ──

/** Polls while the planner is working, so a plan appears by itself; otherwise once a minute. */
export function useHarnessGameChanges() {
  return useQuery({
    queryKey: [...harnessKeys.all, 'game-changes'] as const,
    queryFn: () => harnessApi.gameChanges(),
    select: (d) => d.items,
    refetchInterval: (q) => (q.state.data?.items.some((c) => c.status === 'planning' || c.status === 'building' || (c.status === 'ready' && c.builds?.some((b) => b.part === 'website' && !b.previewUrl))) ? HARNESS_REFETCH_MS : 60_000),
  });
}

/** Whether HQ can build a planned change: true, false, or undefined while unknown (loading, or a backend that predates building). */
export function useGameBuildingConnected(): boolean | undefined {
  return useQuery({ queryKey: [...harnessKeys.all, 'game-changes'] as const, queryFn: () => harnessApi.gameChanges(), select: (d) => d.building?.connected }).data;
}

export function useBuildGameChange() {
  return useHarnessMutation((id: string) => harnessApi.buildGameChange(id));
}

export function useMergeGameChange() {
  return useHarnessMutation((v: { id: string; seen: Partial<Record<'web' | 'backend', string>> }) => harnessApi.mergeGameChange(v.id, v.seen));
}

export function useDiscardGameChange() {
  return useHarnessMutation((id: string) => harnessApi.discardGameChange(id));
}

export function useCreateGameChange() {
  return useHarnessMutation((body: { gameKey: string; title: string; request: string }) => harnessApi.createGameChange(body));
}

export function useReplanGameChange() {
  return useHarnessMutation((v: { id: string; request: string }) => harnessApi.replanGameChange(v.id, v.request));
}

export function useCancelGameChange() {
  return useHarnessMutation((id: string) => harnessApi.cancelGameChange(id));
}

/** What the desk agents wrote. Refreshes quickly while one is being written. */
/** Investor outreach. Founders only: anyone else gets a 403 and the panel stays hidden (no retries on it). */
export function useHarnessOutreach() {
  return useQuery({
    queryKey: [...harnessKeys.all, 'outreach'] as const,
    queryFn: () => harnessApi.outreach(),
    // Quicker while a reply is being written or is on its way out.
    refetchInterval: (q) => (q.state.data?.investors.some((i) => i.drafting || i.draft?.status === 'approved' || i.draft?.status === 'sending') ? HARNESS_REFETCH_MS : 60_000),
    retry: (n, e) => !(e instanceof ApiClientError && (e.status === 403 || e.status === 401)) && n < 2,
  });
}

export function useInvestorMessages(id: string, enabled: boolean) {
  return useQuery({
    queryKey: [...harnessKeys.all, 'outreach', 'messages', id] as const,
    queryFn: () => harnessApi.investorMessages(id),
    enabled,
    // While open: a reply or a finished send shows up without closing and reopening.
    refetchInterval: 30_000,
  });
}

export function useUpdateOutreach() {
  return useHarnessMutation((body: HarnessOutreachUpdate) => harnessApi.updateOutreach(body));
}

export function useSetInvestor() {
  return useHarnessMutation((v: { id: string; status?: 'do_not_contact' | 'replied' | 'interested' | 'declined'; note?: string }) => harnessApi.setInvestor(v.id, { status: v.status, note: v.note }));
}

/** Sends a suggested reply (with the text on the screen) or refuses it. */
export function useDecideReply() {
  return useHarnessMutation(({ id, ...body }: { id: string } & HarnessReplyDecision) => harnessApi.decideReply(id, body as HarnessReplyDecision));
}

export function useHarnessReports() {
  return useQuery({
    queryKey: [...harnessKeys.all, 'reports'] as const,
    queryFn: () => harnessApi.reports(),
    refetchInterval: (q) => (q.state.data?.items.some((r) => r.status === 'writing') ? HARNESS_REFETCH_MS : 60_000),
  });
}

export function useCreateReport() {
  return useHarnessMutation((agent: string) => harnessApi.createReport(agent));
}

export function useArchiveReport() {
  return useHarnessMutation((id: string) => harnessApi.archiveReport(id));
}

/** Work on the game that the engineers build by hand. */
export function useHarnessEngineering() {
  return useQuery({
    queryKey: [...harnessKeys.all, 'engineering'] as const,
    queryFn: () => harnessApi.engineering(),
    refetchInterval: 60_000,
  });
}

export function useSetEngTask() {
  return useHarnessMutation((v: { id: string; status: HarnessEngTaskStatus }) => harnessApi.setEngTask(v.id, v.status));
}

/** What players wrote to us. Refreshes quickly while the reader is working or past emails are being brought in. */
export function useHarnessFeedback() {
  return useQuery({
    queryKey: [...harnessKeys.all, 'feedback'] as const,
    queryFn: () => harnessApi.feedback(),
    refetchInterval: (q) => (q.state.data?.reading || q.state.data?.pastEmails.running ? HARNESS_REFETCH_MS : 60_000),
  });
}

export function useReadFeedback() {
  return useHarnessMutation(() => harnessApi.readFeedback());
}

export function useImportFeedbackEmails() {
  return useHarnessMutation(() => harnessApi.importFeedbackEmails());
}

/** The Day Builder. Refreshes quickly while rounds are on their way. */
/** The content map: every game and its next `days` days. */
export function useHarnessContentMap(days: number) {
  return useQuery({ queryKey: [...harnessKeys.all, 'content-map', days] as const, queryFn: () => harnessApi.contentMap(days), refetchInterval: 120_000, staleTime: 30_000, placeholderData: (prev) => prev });
}

/** The live map. Read every few seconds while it is on screen (react-query stops when the browser tab is hidden). */
export function useHarnessFlow() {
  return useQuery({ queryKey: [...harnessKeys.all, 'flow'] as const, queryFn: () => harnessApi.contentFlow(), refetchInterval: 5_000, retry: 1 });
}

/** Every game's line. What runs changes by the minute, the counts every ten. */
/** The server answers at once with the last known state and renews it behind; an old one is asked for again right away. */
const soonIfOld = (ageMs: number | undefined): number => ((ageMs ?? 0) > 45_000 ? 2_500 : 15_000);
const gameLinesKey = [...harnessKeys.all, 'game-lines'] as const;
const gameLineQuery = (game: string) => ({ queryKey: [...gameLinesKey, game] as const, queryFn: () => harnessApi.gameLine(game) });
/** One list, page by page. Warming it up asks the same way: a list with several pages in memory is read again whole. */
const gameItemsQuery = (game: string, shelf: string, query: { group?: string; q?: string }) =>
  infiniteQueryOptions({
    queryKey: [...harnessKeys.all, 'game-items', game, shelf, query.group ?? '', query.q ?? ''] as const,
    queryFn: ({ pageParam }) => harnessApi.gameItems(game, shelf, { ...query, page: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last: HarnessShelfPage, pages: HarnessShelfPage[]) => (last.items.length > 0 && pages.reduce((n, p) => n + p.items.length, 0) < last.total ? pages.length : undefined),
    staleTime: 60_000,
  });

export function useHarnessGameLines() {
  return useQuery({ queryKey: gameLinesKey, queryFn: () => harnessApi.gameLines(), refetchInterval: (q) => soonIfOld(q.state.data?.ageMs), retry: 1 });
}
/** One game. What the list already knows is shown while its questions are on their way (`isPlaceholderData`). */
export function useHarnessGameLine(game: string) {
  const queryClient = useQueryClient();
  return useQuery({
    ...gameLineQuery(game),
    refetchInterval: (q) => soonIfOld(q.state.data?.ageMs),
    retry: 1,
    placeholderData: () => {
      const list = queryClient.getQueryData<HarnessGameLines>(gameLinesKey);
      const line = list?.games.find((g) => g.key === game);
      return line && list ? { ...line, at: list.at, shelves: [], problems: [], recipe: null, first: null } : undefined;
    },
  });
}
/** Asked for when a person rests on a game or a group for a moment, so it is there when they click. Passing over a list asks for nothing. */
export function useWarmHarnessGames() {
  const queryClient = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const soon = (go: () => void) => { clearTimeout(timer.current); timer.current = setTimeout(go, 120); };
  return {
    game: (game: string) => soon(() => void queryClient.prefetchQuery({ ...gameLineQuery(game), staleTime: 30_000 })),
    items: (game: string, shelf: string, group: string) =>
      soon(() => void queryClient.prefetchInfiniteQuery(gameItemsQuery(game, shelf, { group: group || undefined }))),
  };
}
export function useHarnessGameItems(game: string, shelf: string, query: { group?: string; q?: string }, first?: { page: HarnessShelfPage; at: string }) {
  return useInfiniteQuery({
    ...gameItemsQuery(game, shelf, query),
    ...(first && { initialData: { pages: [first.page], pageParams: [0] }, initialDataUpdatedAt: Date.parse(first.at) }),
    retry: 1,
  });
}

/** What the team said about one game, or about all of them. */
const marksKey = [...harnessKeys.all, 'marks'] as const;
export function useHarnessMarks(game?: string) {
  return useQuery({ queryKey: [...marksKey, game ?? ''] as const, queryFn: () => harnessApi.marks({ game }), staleTime: 60_000, retry: false });
}
const agentLatestKey = [...harnessKeys.all, 'agent-latest'] as const;
export function useSetHarnessMark(game: string, shelf: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Parameters<typeof harnessApi.setMark>[2]) => harnessApi.setMark(game, shelf, body),
    // Written into every page that shows the item: reading them all again would move the list under the reader.
    onSuccess: async ({ itemId, marks }) => {
      // A list that began to load before the save would bring the old word back.
      // The question stands in its own list and in the one of what the AI editor said.
      for (const list of [shelf, 'judged']) {
        const lists = [...harnessKeys.all, 'game-items', game, list];
        const marked = (page: HarnessShelfPage): HarnessShelfPage => ({ ...page, items: page.items.map((i) => (i.id === itemId && (i.shelf ?? list) === shelf ? { ...i, marks } : i)) });
        await queryClient.cancelQueries({ queryKey: lists, predicate: (q) => q.state.data !== undefined });
        queryClient.setQueriesData<InfiniteData<HarnessShelfPage>>({ queryKey: lists }, (old) => old && { ...old, pages: old.pages.map(marked) });
        queryClient.setQueryData<HarnessGameLineDetail>(gameLineQuery(game).queryKey, (old) => (old?.first?.shelf === list ? { ...old, first: { ...old.first, page: marked(old.first.page) } } : old));
      }
      void queryClient.invalidateQueries({ queryKey: marksKey });
      // A mark settles what players reported, and moves it to another page of that list.
      void queryClient.invalidateQueries({ queryKey: [...harnessKeys.all, 'player-reports'] });
      void queryClient.invalidateQueries({ queryKey: agentLatestKey });
    },
  });
}
export function useSettleHarnessMark() {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: (id: string) => harnessApi.settleMark(id, true), onSettled: () => queryClient.invalidateQueries({ queryKey: marksKey }) });
}

/** Our football database. It changes once a night. */
export function useHarnessFootball(enabled = true) {
  return useQuery({ queryKey: [...harnessKeys.all, 'football'] as const, queryFn: () => harnessApi.football(), enabled, staleTime: 5 * 60_000, retry: 1 });
}
/** The same without the clubs, for the pages that only show totals. */
export function useHarnessFootballSummary() {
  return useQuery({ queryKey: [...harnessKeys.all, 'football-summary'] as const, queryFn: () => harnessApi.footballSummary(), staleTime: 5 * 60_000, retry: 1 });
}
/** Refused answers, read again. A new day comes every morning. */
export function useHarnessRefused() {
  return useQuery({ queryKey: [...harnessKeys.all, 'refused'] as const, queryFn: () => harnessApi.refused(), staleTime: 60_000, retry: 1 });
}
/** The refused answers of one game: the page of all games holds only the newest of each kind. */
export function useHarnessRefusedOf(game: string) {
  return useQuery({ queryKey: [...harnessKeys.all, 'refused', game] as const, queryFn: () => harnessApi.refused(game), enabled: game !== '', staleTime: 60_000, retry: 1 });
}
export function useDecideRefused() {
  return useHarnessMutation((v: { id: string; state: 'ready' | 'held' }) => harnessApi.decideRefused(v.id, v.state), { onError: (e) => toast.error(e.message || 'Could not save it') });
}
/** What players reported. The page before stays on screen while the next one loads. */
export function useHarnessPlayerReports(page: number, on: boolean) {
  return useQuery({ queryKey: [...harnessKeys.all, 'player-reports', page] as const, queryFn: () => harnessApi.playerReports(page), enabled: on, staleTime: 60_000, retry: 1, placeholderData: (prev) => prev });
}
export function usePlayerReportFine() {
  return useHarnessMutation((v: { game: string; shelf: string; itemId: string; reports?: string[] }) => harnessApi.playerReportFine(v), { onError: (e) => toast.error(e.message || 'Could not save it') });
}
/** This season's transfers. The list before stays on screen while another one loads. */
export function useHarnessTransfers(query: HarnessTransfersQuery) {
  return useQuery({ queryKey: [...harnessKeys.all, 'transfers', query] as const, queryFn: () => harnessApi.transfers(query), staleTime: 60_000, retry: 1, placeholderData: (prev) => prev });
}
export function useHarnessTransferScout() {
  return useQuery({ queryKey: [...harnessKeys.all, 'transfer-scout'] as const, queryFn: () => harnessApi.transferScout(), staleTime: 30_000, refetchInterval: 60_000, retry: 1 });
}
/** Footballers by name; asked from three letters on. */
export function useHarnessFootballPeople(q: string) {
  return useQuery({ queryKey: [...harnessKeys.all, 'football-people', q] as const, queryFn: () => harnessApi.footballPeople(q), enabled: q.length >= 3, staleTime: 5 * 60_000, retry: 1, placeholderData: (prev) => prev });
}
export function useHarnessFootballClub(id: string) {
  return useQuery({ queryKey: [...harnessKeys.all, 'football', id] as const, queryFn: () => harnessApi.footballClub(id), staleTime: 5 * 60_000, retry: 1 });
}

/** How each game judges answers. */
export function useHarnessAnswerChecks() {
  return useQuery({ queryKey: [...harnessKeys.all, 'answer-checks'] as const, queryFn: () => harnessApi.answerChecks(), staleTime: 5 * 60_000, retry: 1 });
}

export function useTryAnswer() {
  return useMutation({ mutationFn: (body: { typed: string; answer?: string }) => harnessApi.tryAnswer(body) });
}

export function useTrialGames() {
  return useQuery({ queryKey: [...harnessKeys.all, 'trial-games'] as const, queryFn: () => harnessApi.trialGames(), staleTime: 60 * 60_000 });
}
export function useTrialQuestions(game: string, q: string) {
  return useQuery({ queryKey: [...harnessKeys.all, 'trial-questions', game, q] as const, queryFn: () => harnessApi.trialQuestions(game, q), enabled: game !== '', staleTime: 60_000, retry: 1 });
}
export function useTryInGame() {
  return useMutation({ mutationFn: ({ game, ...body }: { game: string; question: string; typed: string }) => harnessApi.tryInGame(game, body) });
}

export function useAnswerTester() {
  return useQuery({ queryKey: [...harnessKeys.all, 'answer-tester'] as const, queryFn: () => harnessApi.answerTester(), staleTime: 60_000, refetchInterval: 60_000, retry: 1 });
}
export function useAnswerFinds(query: Parameters<typeof harnessApi.answerFinds>[0]) {
  return useQuery({
    queryKey: [...harnessKeys.all, 'answer-finds', query] as const,
    queryFn: () => harnessApi.answerFinds(query),
    // "Show more" keeps the rows on screen; another state or game never shows the old one's.
    placeholderData: (before, from) => { const was = from?.queryKey.at(-1) as typeof query | undefined; return was?.state === query.state && was.game === query.game ? before : undefined; },
    staleTime: 60_000, refetchInterval: 60_000, retry: 1,
  });
}
export function useDecideFind() {
  return useHarnessMutation(({ id, action }: { id: string; action: 'add' | 'hold' | 'undo' }) => harnessApi.decideFind(id, action));
}

/** The goals the Goal maker drew from their clips. */
export function useGoalBoards() {
  return useQuery({ queryKey: [...harnessKeys.all, 'goal-boards'] as const, queryFn: () => harnessApi.goalBoards(), staleTime: 60_000, refetchInterval: 60_000, retry: 1 });
}
export function useDecideGoal() {
  return useHarnessMutation(({ id, ...body }: GoalDecision & { id: string }) => harnessApi.decideGoal(id, body));
}
export function useUndoGoal() {
  return useHarnessMutation(({ id, at }: { id: string; at: string }) => harnessApi.undoGoal(id, at));
}

/** The makers outside HQ's own agents. */
export function useHarnessMakers() {
  return useQuery({ queryKey: [...harnessKeys.all, 'makers'] as const, queryFn: () => harnessApi.makers(), refetchInterval: HARNESS_REFETCH_MS, retry: 1 });
}
/** What really came out for every game. An older server has no such page, so it is asked once. */
export function useHarnessOutput() {
  return useQuery({ queryKey: [...harnessKeys.all, 'output'] as const, queryFn: () => harnessApi.output(), refetchInterval: 5 * 60_000, retry: false });
}
/** How much was read. Counted every half hour; an older server has no such page. */
export function useHarnessReads() {
  return useQuery({ queryKey: [...harnessKeys.all, 'reads'] as const, queryFn: () => harnessApi.reads(), refetchInterval: 30 * 60_000, retry: false });
}
export function useHarnessHurtDays() {
  return useQuery({ queryKey: [...harnessKeys.all, 'hurt-days'] as const, queryFn: () => harnessApi.hurtDays(), refetchInterval: 5 * 60_000, retry: false });
}
/** Kick Off's copies against the question bank. */
export function useKickOffCopies() {
  return useQuery({ queryKey: [...harnessKeys.all, 'kick-off-copies'] as const, queryFn: () => harnessApi.kickOffCopies(), refetchInterval: 3 * 60_000, retry: false });
}
/** One kind of them, a page at a time. Not read again by itself: a row somebody works on would leave. */
export function useKickOffCopyList(found: KickOffCopyFound) {
  return useInfiniteQuery({ queryKey: ['kick-off-copy-list', found] as const, queryFn: ({ pageParam }) => harnessApi.kickOffCopies({ found, after: pageParam }), initialPageParam: '', getNextPageParam: (last) => last.next ?? undefined, retry: false, staleTime: 60_000, refetchOnWindowFocus: false });
}
export function useChangeHurtDay() {
  return useHarnessMutation((v: { day: HarnessHurtDay; what: 'remake' | 'undo' }) => harnessApi.changeHurtDay(v.day, v.what));
}
export function useSwitchMaker() {
  return useHarnessMutation((v: { id: string; on: boolean }) => harnessApi.switchMaker(v.id, v.on));
}
export function useRunMaker() {
  return useHarnessMutation((id: string) => harnessApi.runMaker(id));
}
export function useSwitchAgent() {
  return useHarnessMutation((v: { slug: string; on: boolean }) => harnessApi.switchAgent(v.slug, v.on));
}

/** What every content agent does now and made in the last 24 hours. */
export function useHarnessAgentsWork() {
  return useQuery({ queryKey: [...harnessKeys.all, 'agents-work'] as const, queryFn: () => harnessApi.agentsWork(), refetchInterval: HARNESS_REFETCH_MS, retry: 1 });
}
/** The question bank's nightly check. */
export const questionCheckerKey = [...harnessKeys.all, 'question-checker'] as const;
export function useQuestionChecker() {
  return useQuery({ queryKey: questionCheckerKey, queryFn: () => harnessApi.questionChecker(), staleTime: 60_000, refetchInterval: 60_000, retry: 1 });
}
/** The Doubt Checker: what looks untrue, looked up by two AIs. */
export function useDoubtChecker() {
  return useQuery({ queryKey: [...harnessKeys.all, 'doubt-checker'] as const, queryFn: () => harnessApi.doubtChecker(), staleTime: 60_000, refetchInterval: 60_000, retry: 1 });
}
export function useDecideDoubt() {
  return useHarnessMutation(({ id, action }: { id: string; action: 'fine' | 'out' | 'undo' }) => harnessApi.decideDoubt(id, action));
}
/** What the agents wrote on a day. A new filter keeps the old list on screen until the new one is here. */
export function useHarnessMade(query: Omit<HarnessMadeQuery, 'page'>) {
  return useInfiniteQuery({
    queryKey: [...harnessKeys.all, 'made', query.day ?? '', query.state ?? '', query.game ?? ''] as const,
    queryFn: ({ pageParam }) => harnessApi.made({ ...query, page: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last: HarnessMade, pages: HarnessMade[]) => (last.items.length > 0 && pages.reduce((n, p) => n + p.items.length, 0) < last.total ? pages.length : undefined),
    refetchInterval: 20_000,
    placeholderData: (prev) => prev,
    retry: 1,
  });
}
/** A question in its other languages, asked for once somebody picks one. */
export function useHarnessMadeTexts(id: string | null) {
  return useQuery({ queryKey: [...harnessKeys.all, 'made-texts', id] as const, queryFn: () => harnessApi.madeTexts(id!), enabled: id !== null, staleTime: 5 * 60_000, retry: 1 });
}
/** One agent's latest work, asked for once somebody opens it. */
export function useHarnessAgentLatest(slug: string | null) {
  return useQuery({ queryKey: [...agentLatestKey, slug] as const, queryFn: () => harnessApi.agentLatest(slug!), enabled: slug !== null, refetchInterval: 30_000, retry: 1 });
}

/** The latest of several agents at once, each read as on its own panel. */
export function useHarnessAgentsLatest(slugs: readonly string[]) {
  return useQueries({
    queries: slugs.map((slug) => ({ queryKey: [...agentLatestKey, slug] as const, queryFn: () => harnessApi.agentLatest(slug), refetchInterval: 30_000, retry: 1 })),
    combine: (all) => ({ outputs: all.flatMap((q) => q.data?.outputs.map((o) => ({ ...o, agent: q.data.agent })) ?? []), pending: all.some((q) => q.isPending), failed: all.length > 0 && all.every((q) => q.isError) }),
  });
}

/** One day of one game, fetched once a person opens it, and again when the map says the day has changed (`state`). */
export function useHarnessContentDay(game: string | null, day: string | null, state: string | null = null) {
  return useQuery({
    queryKey: [...harnessKeys.all, 'content-day', game, day, state] as const,
    queryFn: () => harnessApi.contentDay(game!, day!),
    enabled: Boolean(game && day),
    staleTime: 60_000,
    // A stored day can be corrected without its state in the map changing: an open day is read again now and then.
    refetchInterval: 120_000,
  });
}

export function useHarnessDays() {
  return useQuery({
    queryKey: [...harnessKeys.all, 'days'] as const,
    queryFn: () => harnessApi.days(),
    refetchInterval: (q) => (q.state.data?.games.some((g) => g.planning || g.rounds.planned + g.rounds.written + g.rounds.checked + g.rounds.localized > 0) ? 30_000 : 120_000),
  });
}

/** The rounds waiting to become a day, fetched only once a person opens them. */
export function useHarnessDayRounds(game: string, enabled: boolean) {
  return useQuery({ queryKey: [...harnessKeys.all, 'day-rounds', game] as const, queryFn: async () => (await harnessApi.dayRounds(game)).items, enabled, refetchInterval: 60_000 });
}

export function useBuildDays() {
  return useHarnessMutation((game: string) => harnessApi.buildDays(game));
}

export function useReleaseDayRound(onError?: (e: Error) => void) {
  return useHarnessMutation(({ game, id, version }: { game: string; id: string; version: string }) => harnessApi.releaseDayRound(game, id, version), {
    onError,
    onSuccess: (r) => toast.success(r.released ? `Round ${r.number} released.` : `Round ${r.number} was already released.`),
  });
}

export function useRestoreDayRound(onError?: (e: Error) => void) {
  return useHarnessMutation(({ game, id, version }: { game: string; id: string; version: string }) => harnessApi.restoreDayRound(game, id, version), {
    onError,
    onSuccess: (r) => toast.success(r.restored ? `Round ${r.number} is ready again.` : `Round ${r.number} was already put back.`),
  });
}
