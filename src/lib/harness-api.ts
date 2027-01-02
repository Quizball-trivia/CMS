// Data layer for the HQ Content tab (`/admin/harness`), through the shared apiClient like hq-api.ts.
import type {
  LocalDeskCancelOrderResult,
  LocalDeskConfirmIdeaResult,
  LocalDeskStopCampaignResult,
  LocalDeskStopTopicResult,
  LocalDeskCreateOrderPayload,
  LocalDeskCreateOrderResult,
  LocalDeskData,
  LocalDeskEditorItem,
  LocalDeskIdeaChange,
  LocalDeskOrder,
  DeskLook,
  DeskQueueFilter, LocalDeskBringBackPayload, LocalDeskBringBackResult, LocalDeskReadItPayload, LocalDeskReadItResult, LocalDeskReviewPayload,
  LocalDeskReviewResult,
  LocalDeskUndoResult,
} from '@/app/(dashboard)/hq/local/local-desk.types';
import { apiClient } from '@/services';
import type { EditorAccess, EditorRight } from '@/lib/editor-pages';
import type { HqOnlineNow, EditorAnswers, EditorAnswerWord, EditorGoals, EditorGoalWord, HarnessHurtBoard, HarnessHurtDay, HarnessOutputBoard, HarnessReadsBoard, HarnessAgentLatest, HarnessAgentsWork, HarnessMade, HarnessMadeQuery, HarnessMadeText, HarnessGameLines, HarnessGameLineDetail, HarnessShelfPage, HarnessAnswerChecks, HarnessTransfers, HarnessTransferScout, HarnessTransfersQuery, HarnessTriedAnswer, HarnessFlow, HarnessFootball, HarnessFootballClubDetail, HarnessFootballPeople, HarnessMakers, HarnessRefused, HarnessRefusedAnswer, HarnessReportedPage, HarnessShowEmail, HarnessContentDay, HarnessContentMap, HarnessEngTask, HarnessEngTaskStatus, HarnessEngTasks, HarnessDayRound, HarnessDays, HarnessFeedback, HarnessFeedbackPastEmails, HarnessFeedbackRead, HarnessIdeaKind, HarnessMarket, HarnessGameChange, HarnessGameChanges, HarnessGames, HarnessReport, HarnessReports, HarnessCreateEvent, HarnessCreateRequest, HarnessItemAction, HarnessOverview, HarnessPriority, HarnessSettings, HarnessUpdateSettingsRequest, HarnessOutreach, HarnessOutreachMessage, HarnessOutreachSettings, HarnessOutreachUpdate, HarnessInvestorStatus, HarnessReplyDecision, HarnessItemMark, HarnessMarks, HarnessShelfItem, QuestionChecker, QuestionByHand, QuestionPutBack, HarnessAnswerFind, HarnessAnswerTester, HarnessTrial, HarnessTrialGame, HarnessTrialTitle, CountryGame, CountryLevel, CountryList, CountryView, AskCategory, AskContentBody, AskedContent, ContentDesk, CountryAsked, GoalBoards, GoalDecision, GoalState, HarnessDoubtChecker, KickOffCopies, KickOffCopyFound, KickOffCopyPair, KickOffCopyProtection } from '@/types';

const BASE = '/admin/harness';

export const harnessApi = {
  onlineNow(): Promise<HqOnlineNow> {
    return apiClient.get<HqOnlineNow>(`${BASE}/online-now`);
  },
  games(): Promise<HarnessGames> {
    return apiClient.get<HarnessGames>(`${BASE}/games`);
  },
  gameChanges(): Promise<HarnessGameChanges> {
    return apiClient.get<HarnessGameChanges>(`${BASE}/games/changes`);
  },
  createGameChange(body: { gameKey: string; title: string; request: string }) {
    return apiClient.post<HarnessGameChange>(`${BASE}/games/changes`, body);
  },
  replanGameChange(id: string, request: string) {
    return apiClient.post<HarnessGameChange>(`${BASE}/games/changes/${encodeURIComponent(id)}/replan`, { request });
  },
  cancelGameChange(id: string) {
    return apiClient.post<HarnessGameChange>(`${BASE}/games/changes/${encodeURIComponent(id)}/cancel`, {});
  },
  /** Every game with what it runs on and its next days. */
  contentMap(days: number): Promise<HarnessContentMap> {
    return apiClient.get<HarnessContentMap>(`${BASE}/content/map?days=${days}`);
  },
  /** The live map: who makes each game's content, from what, and what is running now. */
  contentFlow(): Promise<HarnessFlow> {
    return apiClient.get<HarnessFlow>(`${BASE}/content/flow`);
  },
  /** What the agents wrote on a day, with every step each question went through. */
  made(query: HarnessMadeQuery): Promise<HarnessMade> {
    const params = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]));
    return apiClient.get<HarnessMade>(`${BASE}/content/made?${params}`);
  },
  /** One question of the bank in every language it is written in. */
  madeTexts(id: string): Promise<{ texts: Record<string, HarnessMadeText> }> {
    return apiClient.get(`${BASE}/content/made/${encodeURIComponent(id)}/texts`);
  },
  /** Every game: who makes what it asks, whether that works, and how much was made lately. */
  gameLines(): Promise<HarnessGameLines> {
    return apiClient.get<HarnessGameLines>(`${BASE}/content/games`);
  },
  gameLine(game: string): Promise<HarnessGameLineDetail> {
    return apiClient.get<HarnessGameLineDetail>(`${BASE}/content/games/${encodeURIComponent(game)}`);
  },
  /** What a game has in one category, kind or day, thirty at a time. */
  gameItems(game: string, shelf: string, query: { group?: string; q?: string; page: number }): Promise<HarnessShelfPage> {
    const params = new URLSearchParams({ page: String(query.page), ...(query.group ? { group: query.group } : {}), ...(query.q ? { q: query.q } : {}) });
    return apiClient.get<HarnessShelfPage>(`${BASE}/content/games/${encodeURIComponent(game)}/${encodeURIComponent(shelf)}?${params}`);
  },
  /** One person's word on one item; `mark: null` takes it back. */
  setMark(game: string, shelf: string, body: { itemId: string; mark: 'good' | 'bad' | null; reasons?: string[]; note?: string; /** Reports of players that were shown with it: the mark answers these and no others. */ reports?: string[]; } & Partial<Pick<HarnessShelfItem, 'title' | 'lines' | 'tags' | 'madeBy'>>) {
    return apiClient.put<{ itemId: string; marks: HarnessItemMark[] }>(`${BASE}/content/games/${encodeURIComponent(game)}/${encodeURIComponent(shelf)}/mark`, body);
  },
  marks(query: { game?: string; open?: boolean } = {}): Promise<HarnessMarks> {
    const params = new URLSearchParams({ open: String(query.open ?? true), ...(query.game ? { game: query.game } : {}) });
    return apiClient.get<HarnessMarks>(`${BASE}/content/marks?${params}`);
  },
  settleMark(id: string, settled: boolean) {
    return apiClient.put<{ id: string; settledBy: string | null }>(`${BASE}/content/marks/${encodeURIComponent(id)}/settled`, { settled });
  },
  /** Our football database: every club with its counts, and what is missing or wrong. */
  football(): Promise<HarnessFootball> {
    return apiClient.get<HarnessFootball>(`${BASE}/football`);
  },
  /** The same without the clubs. */
  footballSummary(): Promise<Omit<HarnessFootball, 'clubs'>> {
    return apiClient.get<Omit<HarnessFootball, 'clubs'>>(`${BASE}/football/summary`);
  },
  /** Answers players typed and a game refused, read again every day. */
  refused(game = ''): Promise<HarnessRefused> {
    return apiClient.get<HarnessRefused>(`${BASE}/refused${game ? `?game=${encodeURIComponent(game)}` : ''}`);
  },
  decideRefused(id: string, state: 'ready' | 'held'): Promise<HarnessRefusedAnswer> {
    return apiClient.put<HarnessRefusedAnswer>(`${BASE}/refused/${encodeURIComponent(id)}/state`, { state });
  },
  /** What players reported in the games, a page at a time: what waits for a person first. */
  playerReports(page: number): Promise<HarnessReportedPage> {
    return apiClient.get<HarnessReportedPage>(`${BASE}/player-reports?page=${page}`);
  },
  /** "It is fine": closes the reports the person was shown (`reports`), and with the last of them the row. `left`: what is open still. An older server closes the row, and takes no `reports`. */
  playerReportFine(body: { game: string; shelf: string; itemId: string; reports?: string[] }): Promise<{ state: string; said: string; left?: number }> {
    return apiClient.put<{ state: string; said: string; left?: number }>(`${BASE}/player-reports/fine`, body);
  },
  /** This season's transfers, and whether the games count each footballer for his new club. */
  transfers(query: HarnessTransfersQuery): Promise<HarnessTransfers> {
    const q = new URLSearchParams(Object.entries(query).filter(([, v]) => v) as Array<[string, string]>).toString();
    return apiClient.get<HarnessTransfers>(`${BASE}/transfers${q ? `?${q}` : ''}`);
  },
  /** What the Transfer Scout read on the web. */
  transferScout(): Promise<HarnessTransferScout> {
    return apiClient.get<HarnessTransferScout>(`${BASE}/transfers/scout`);
  },
  footballPeople(q: string): Promise<HarnessFootballPeople> {
    return apiClient.get<HarnessFootballPeople>(`${BASE}/football/people?q=${encodeURIComponent(q)}`);
  },
  footballClub(id: string): Promise<HarnessFootballClubDetail> {
    return apiClient.get<HarnessFootballClubDetail>(`${BASE}/football/clubs/${encodeURIComponent(id)}`);
  },
  /** How each game judges answers, and what the last check of real answers found. */
  answerChecks(): Promise<HarnessAnswerChecks> {
    return apiClient.get<HarnessAnswerChecks>(`${BASE}/answer-checks`);
  },
  /** A text as a player types it, read by the games' shared rules. Nothing is stored. */
  tryAnswer(body: { typed: string; answer?: string }): Promise<HarnessTriedAnswer> {
    return apiClient.post<HarnessTriedAnswer>(`${BASE}/answer-checks/try`, body);
  },
  /** The games with typed answers, the questions of one, and an answer tried on a question by that game's own rules. */
  trialGames(): Promise<{ games: HarnessTrialGame[] }> {
    return apiClient.get<{ games: HarnessTrialGame[] }>(`${BASE}/answer-checks/games`);
  },
  trialQuestions(game: string, q: string): Promise<{ questions: HarnessTrialTitle[] }> {
    return apiClient.get<{ questions: HarnessTrialTitle[] }>(`${BASE}/answer-checks/games/${encodeURIComponent(game)}/questions${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  },
  tryInGame(game: string, body: { question: string; typed: string }): Promise<HarnessTrial> {
    return apiClient.post<HarnessTrial>(`${BASE}/answer-checks/games/${encodeURIComponent(game)}/try`, body);
  },
  /** An agent that answers our questions without seeing our answers: what the games refused, and what was added. */
  answerTester(): Promise<HarnessAnswerTester> {
    return apiClient.get<HarnessAnswerTester>(`${BASE}/answer-tester`);
  },
  answerFinds(query: { state: HarnessAnswerFind['state']; game: string; limit: number }): Promise<{ total: number; finds: HarnessAnswerFind[] }> {
    const params = new URLSearchParams({ state: query.state, limit: String(query.limit), ...(query.game ? { game: query.game } : {}) });
    return apiClient.get(`${BASE}/answer-tester/finds?${params}`);
  },
  decideFind(id: string, action: 'add' | 'hold' | 'undo') {
    return apiClient.post<{ id: string; state: 'added' | 'held' | 'undone'; note: string }>(`${BASE}/answer-tester/finds/${encodeURIComponent(id)}`, { action });
  },
  /** Goals of Guess the Goal, drawn from their clips: a person looks at each one next to its clip. */
  goalBoards(): Promise<GoalBoards> {
    return apiClient.get<GoalBoards>('/admin/goal-boards');
  },
  decideGoal(id: string, body: GoalDecision) {
    return apiClient.post<{ state: GoalState }>(`/admin/goal-boards/${encodeURIComponent(id)}/decide`, body);
  },
  undoGoal(id: string, at: string) {
    return apiClient.post<{ state: GoalState }>(`/admin/goal-boards/${encodeURIComponent(id)}/undo`, { at });
  },
  /** The question bank, answered blind every night: how far it is, what it took off and what it repaired. */
  questionChecker(): Promise<QuestionChecker> {
    return apiClient.get<QuestionChecker>('/admin/question-checker');
  },
  switchQuestionChecker(on: boolean) {
    return apiClient.put<{ on: boolean }>('/admin/question-checker', { on });
  },
  putQuestionBack(id: string) {
    return apiClient.post<QuestionPutBack>(`/admin/question-checker/questions/${encodeURIComponent(id)}/back`, {});
  },
  /** May a person take this question out here, and has one done it. */
  questionByHand(id: string) {
    return apiClient.get<QuestionByHand>(`/admin/question-checker/questions/${encodeURIComponent(id)}`);
  },
  /** `version`: the question as the person read it; one corrected since is not taken out. */
  takeQuestionOut(id: string, version?: string) {
    return apiClient.post<QuestionByHand>(`/admin/question-checker/questions/${encodeURIComponent(id)}/out`, version ? { version } : {});
  },
  undoTakeQuestionOut(id: string, removedAt: string) {
    return apiClient.post<QuestionPutBack>(`/admin/question-checker/questions/${encodeURIComponent(id)}/undo-out`, { removedAt });
  },
  /** What the Quality Reader found untrue, looked up by two AIs: what waits for a person, and what they did. */
  doubtChecker(): Promise<HarnessDoubtChecker> {
    return apiClient.get<HarnessDoubtChecker>('/admin/doubt-checker');
  },
  decideDoubt(id: string, action: 'fine' | 'out' | 'undo') {
    return apiClient.put<{ state: string; note: string }>(`/admin/doubt-checker/${encodeURIComponent(id)}/decision`, { action });
  },
  /** What the players of each country play, and what they are shown more or less of. */
  countries(days: number): Promise<CountryList> {
    return apiClient.get<CountryList>(`${BASE}/countries?days=${days}`);
  },
  /** HQ -> Local content (Tato's desk): access probe, fast prepared read, review/undo, orders, and ideas. */
  /** `rights` and `waiting`: missing on an older server. */
  localDeskMe(): Promise<{ localEditor: boolean; role: string } & Partial<EditorAccess>> {
    return apiClient.get(`${BASE}/local-desk/me`);
  },
  /** An editor's two other pages. */
  editorGoals(): Promise<EditorGoals> {
    return apiClient.get<EditorGoals>(`${BASE}/local-desk/goals`);
  },
  editorDecideGoal({ id, ...body }: { id: string; word: EditorGoalWord; at: string; note?: string }): Promise<{ state: string }> {
    return apiClient.post(`${BASE}/local-desk/goals/${encodeURIComponent(id)}`, body);
  },
  editorAnswers(): Promise<EditorAnswers> {
    return apiClient.get<EditorAnswers>(`${BASE}/local-desk/answers`);
  },
  editorDecideAnswer({ kind, id, word }: { kind: 'doubts' | 'refused'; id: string; word: EditorAnswerWord }): Promise<{ note: string }> {
    return apiClient.post(`${BASE}/local-desk/answers/${kind}/${encodeURIComponent(id)}`, { word });
  },
  editorUndo(page: 'goals' | 'answers', decisionId: string): Promise<{ undone: true; /** What became of it, when it does not wait here again. */ note: string }> {
    return apiClient.delete(`${BASE}/local-desk/${page}/decisions/${encodeURIComponent(decisionId)}`);
  },
  localDesk(
    country?: string,
    filter?: DeskQueueFilter,
    game?: 'moneyDrop' | 'careerPath' | 'missingXi' | 'countdown',
    look: DeskLook = {},
  ): Promise<LocalDeskData> {
    const params = new URLSearchParams();
    if (country) params.set('country', country);
    if (filter) params.set('filter', filter);
    if (game) params.set('game', game);
    for (const [key, value] of Object.entries(look)) if (value) params.set(key, value);
    const qs = params.toString();
    return apiClient.get<LocalDeskData>(`${BASE}/local-desk${qs ? `?${qs}` : ''}`);
  },
  localDeskReview(itemId: string, body: LocalDeskReviewPayload): Promise<LocalDeskReviewResult> {
    return apiClient.post(`${BASE}/local-desk/review/${encodeURIComponent(itemId)}`, body);
  },
  localDeskBringBack(itemId: string, body: LocalDeskBringBackPayload): Promise<LocalDeskBringBackResult> {
    return apiClient.post(`${BASE}/local-desk/bring-back/${encodeURIComponent(itemId)}`, body);
  },
  localDeskReadIt(itemId: string, body: LocalDeskReadItPayload): Promise<LocalDeskReadItResult> {
    return apiClient.post(`${BASE}/local-desk/read-it/${encodeURIComponent(itemId)}`, body);
  },
  localDeskUndoDecision(decisionId: string): Promise<LocalDeskUndoResult> {
    return apiClient.delete(`${BASE}/local-desk/decisions/${encodeURIComponent(decisionId)}`);
  },
  localDeskCreateOrder(body: LocalDeskCreateOrderPayload): Promise<LocalDeskCreateOrderResult> {
    return apiClient.post(`${BASE}/local-desk/orders`, body);
  },
  localDeskPress(requestKey: string): Promise<{ order: LocalDeskOrder | null; givenUp: boolean }> {
    return apiClient.get(`${BASE}/local-desk/presses/${encodeURIComponent(requestKey)}`);
  },
  localDeskGiveUpPress(requestKey: string): Promise<{ order: LocalDeskOrder | null; givenUp: boolean }> {
    return apiClient.post(`${BASE}/local-desk/presses/${encodeURIComponent(requestKey)}/give-up`, {});
  },
  localDeskCancelOrder(orderId: string): Promise<LocalDeskCancelOrderResult> {
    return apiClient.post(`${BASE}/local-desk/orders/${encodeURIComponent(orderId)}/cancel`, {});
  },
  /** What HQ ordered by itself. */
  localDeskCancelRefill(orderId: string): Promise<LocalDeskCancelOrderResult> {
    return apiClient.post(`${BASE}/local-desk/refill/${encodeURIComponent(orderId)}/cancel`, {});
  },
  localDeskStopCampaign(campaignId: string): Promise<LocalDeskStopCampaignResult> {
    return apiClient.post(`${BASE}/local-desk/campaigns/${encodeURIComponent(campaignId)}/stop`, {});
  },
  localDeskStopTopic(topicId: string): Promise<LocalDeskStopTopicResult> {
    return apiClient.post(`${BASE}/local-desk/topics/${encodeURIComponent(topicId)}/stop`, {});
  },
  localDeskConfirmIdea(ideaId: string, change: LocalDeskIdeaChange): Promise<LocalDeskConfirmIdeaResult> {
    return apiClient.post(`${BASE}/local-desk/ideas/${encodeURIComponent(ideaId)}/confirm`, change);
  },
  localDeskDeclineIdea(ideaId: string, reason?: string): Promise<{ ideaId: string; status: 'declined' }> {
    return apiClient.post(`${BASE}/local-desk/ideas/${encodeURIComponent(ideaId)}/decline`, reason ? { reason } : {});
  },
  /** Admin-only management of people who can work on /hq/local. */
  localDeskEditors(): Promise<{ items: LocalDeskEditorItem[] }> {
    return apiClient.get<{ items: LocalDeskEditorItem[] }>(`${BASE}/local-desk-editors`);
  },
  localDeskEditorsAdd(email: string): Promise<{ editor: LocalDeskEditorItem; alreadyActive: boolean }> {
    return apiClient.post(`${BASE}/local-desk-editors`, { email });
  },
  /** One page of one person, on or off; the others stay as they are. */
  localDeskEditorsRight(userId: string, right: EditorRight, on: boolean): Promise<{ userId: string; rights: EditorAccess['rights'] }> {
    return apiClient.put(`${BASE}/local-desk-editors/${encodeURIComponent(userId)}/right`, { right, on });
  },
  localDeskEditorsDisable(userId: string): Promise<{ userId: string; active: false; changed: boolean }> {
    return apiClient.delete(`${BASE}/local-desk-editors/${encodeURIComponent(userId)}`);
  },
  country(market: string, days: number): Promise<CountryView> {
    return apiClient.get<CountryView>(`${BASE}/countries/${market}?days=${days}`);
  },
  countryGame(market: string, game: string, days: number): Promise<CountryGame> {
    return apiClient.get<CountryGame>(`${BASE}/countries/${market}/games/${game}?days=${days}`);
  },
  setCountryLevels(market: string, game: string, body: { keys: string[]; level: CountryLevel }, days: number): Promise<CountryGame> {
    return apiClient.put<CountryGame>(`${BASE}/countries/${market}/games/${game}/levels?days=${days}`, body);
  },
  desk(): Promise<ContentDesk> {
    return apiClient.get<ContentDesk>(`${BASE}/content/desk`);
  },
  /** What was asked for one country: the desk stops at the newest of all countries. */
  countryAsked(market: string): Promise<CountryAsked> {
    return apiClient.get<CountryAsked>(`${BASE}/countries/${market}/asked`);
  },
  askCategories(order: 'kick-off' | 'quiz'): Promise<{ categories: AskCategory[] }> {
    return apiClient.get<{ categories: AskCategory[] }>(`${BASE}/content/wishes/categories?order=${order}`);
  },
  askForContent(body: AskContentBody): Promise<AskedContent> {
    return apiClient.post<AskedContent>(`${BASE}/content/wishes`, body);
  },
  cancelAsked(id: string): Promise<AskedContent> {
    return apiClient.post<AskedContent>(`${BASE}/content/wishes/${id}/cancel`, {});
  },
  /** Everything that makes content outside HQ's own agents, with its switch and its last runs. */
  makers(): Promise<HarnessMakers> {
    return apiClient.get<HarnessMakers>(`${BASE}/makers`);
  },
  /** What really came out for every game, and what stands still. */
  output(): Promise<HarnessOutputBoard> {
    return apiClient.get<HarnessOutputBoard>(`${BASE}/output`);
  },
  /** How much of what players get was read by a checker. */
  reads(): Promise<HarnessReadsBoard> {
    return apiClient.get<HarnessReadsBoard>(`${BASE}/reads`);
  },
  /** Stored days with an old mistake; one is made again, or put back as it was. */
  hurtDays(): Promise<HarnessHurtBoard> {
    return apiClient.get<HarnessHurtBoard>(`${BASE}/hurt-days`);
  },
  changeHurtDay({ game, day, version, plan }: Pick<HarnessHurtDay, 'game' | 'day' | 'version' | 'plan'>, what: 'remake' | 'undo') {
    return apiClient.post<{ asked?: boolean; undone?: boolean }>(`${BASE}/hurt-days/${encodeURIComponent(game)}/${encodeURIComponent(day)}/${what}`, what === 'undo' ? { version, plan } : { version });
  },
  /** How Kick Off's copies stand against the question bank, and with `found` a page of those. */
  kickOffCopies(query: { found?: KickOffCopyFound; after?: string } = {}): Promise<KickOffCopies> {
    const params = new URLSearchParams({ ...(query.found ? { found: query.found } : {}), ...(query.after ? { after: query.after } : {}) });
    return apiClient.get<KickOffCopies>(`${BASE}/kick-off-copies${params.size ? `?${params}` : ''}`);
  },
  kickOffCopy(id: string) {
    return apiClient.get<KickOffCopyPair>(`${BASE}/kick-off-copies/${encodeURIComponent(id)}`);
  },
  /** `hash`: the version that was on the screen. */
  keepKickOffCopy(id: string, hash: string, keep: boolean) {
    return apiClient.put<{ id: string; kept: boolean; protection?: KickOffCopyProtection | null }>(`${BASE}/kick-off-copies/${encodeURIComponent(id)}/keep`, { hash, keep });
  },
  switchMaker(id: string, on: boolean) {
    return apiClient.put<{ id: string; on: boolean }>(`${BASE}/makers/${encodeURIComponent(id)}/on`, { on });
  },
  runMaker(id: string) {
    return apiClient.post<{ id: string; asked: boolean }>(`${BASE}/makers/${encodeURIComponent(id)}/run`, {});
  },
  /** One of HQ's own agents: a paused one takes no new job. */
  switchAgent(slug: string, on: boolean) {
    return apiClient.put<{ slug: string; on: boolean }>(`${BASE}/agents/${encodeURIComponent(slug)}/on`, { on });
  },
  /** What every content agent does now, and what it made in the last 24 hours. */
  agentsWork(): Promise<HarnessAgentsWork> {
    return apiClient.get<HarnessAgentsWork>(`${BASE}/agents/work`);
  },
  /** The latest ten things one agent made. */
  agentLatest(slug: string): Promise<HarnessAgentLatest> {
    return apiClient.get<HarnessAgentLatest>(`${BASE}/agents/${encodeURIComponent(slug)}/work`);
  },
  /** What players get from one game on one day. */
  contentDay(game: string, day: string): Promise<HarnessContentDay> {
    return apiClient.get<HarnessContentDay>(`${BASE}/content/map/${encodeURIComponent(game)}/days/${encodeURIComponent(day)}`);
  },
  /** The Day Builder: days ahead and rounds on their way, per daily game. */
  days(): Promise<HarnessDays> {
    return apiClient.get<HarnessDays>(`${BASE}/days`);
  },
  dayRounds(game: string): Promise<{ items: HarnessDayRound[] }> {
    return apiClient.get<{ items: HarnessDayRound[] }>(`${BASE}/days/${encodeURIComponent(game)}/rounds`);
  },
  buildDays(game: string) {
    return apiClient.post<{ built: string[]; ordered: number }>(`${BASE}/days/${encodeURIComponent(game)}/build`, {});
  },
  /** Minuto, blocked by clashes: release one of the goals that block a day (the owner only). */
  releaseDayRound(game: string, id: string, version: string) {
    return apiClient.post<{ released: boolean; number: number }>(`${BASE}/days/${encodeURIComponent(game)}/rounds/${encodeURIComponent(id)}/release`, { version });
  },
  /** Undo a release: the goal is ready again (the owner only). */
  restoreDayRound(game: string, id: string, version: string) {
    return apiClient.post<{ restored: boolean; number: number }>(`${BASE}/days/${encodeURIComponent(game)}/rounds/${encodeURIComponent(id)}/restore`, { version });
  },
  /** What players wrote to us, with the Feedback Reader's recap. */
  feedback(): Promise<HarnessFeedback> {
    return apiClient.get<HarnessFeedback>(`${BASE}/feedback`);
  },
  readFeedback() {
    return apiClient.post<HarnessFeedbackRead>(`${BASE}/feedback/read`, {});
  },
  importFeedbackEmails() {
    return apiClient.post<HarnessFeedbackPastEmails>(`${BASE}/feedback/past-emails`, {});
  },
  outreach(): Promise<HarnessOutreach> {
    return apiClient.get<HarnessOutreach>(`${BASE}/outreach`);
  },
  updateOutreach(body: HarnessOutreachUpdate) {
    return apiClient.patch<HarnessOutreachSettings>(`${BASE}/outreach`, body);
  },
  investorMessages(id: string): Promise<HarnessOutreachMessage[]> {
    return apiClient.get<HarnessOutreachMessage[]>(`${BASE}/outreach/investors/${encodeURIComponent(id)}/messages`);
  },
  setInvestor(id: string, body: { status?: Extract<HarnessInvestorStatus, 'do_not_contact' | 'replied' | 'interested' | 'declined'>; note?: string }) {
    return apiClient.patch<{ id: string; name: string; status: HarnessInvestorStatus }>(`${BASE}/outreach/investors/${encodeURIComponent(id)}`, body);
  },
  decideReply(id: string, body: HarnessReplyDecision) {
    return apiClient.post<{ id: string; status: 'approved' | 'refused' }>(`${BASE}/outreach/replies/${encodeURIComponent(id)}`, body);
  },
  reports(): Promise<HarnessReports> {
    return apiClient.get<HarnessReports>(`${BASE}/reports`);
  },
  createReport(agent: string) {
    return apiClient.post<HarnessReport>(`${BASE}/reports`, { agent });
  },
  archiveReport(id: string) {
    return apiClient.post<{ id: string; status: 'archived' }>(`${BASE}/reports/${encodeURIComponent(id)}/archive`, {});
  },
  buildGameChange(id: string) {
    return apiClient.post<HarnessGameChange>(`${BASE}/games/changes/${encodeURIComponent(id)}/build`, {});
  },
  /** `seen`: the commit of each built part as the page showed it. */
  mergeGameChange(id: string, seen: Partial<Record<'web' | 'backend', string>>) {
    return apiClient.post<HarnessGameChange>(`${BASE}/games/changes/${encodeURIComponent(id)}/merge`, { seen });
  },
  discardGameChange(id: string) {
    return apiClient.post<HarnessGameChange>(`${BASE}/games/changes/${encodeURIComponent(id)}/discard`, {});
  },
  overview(): Promise<HarnessOverview> {
    return apiClient.get<HarnessOverview>(`${BASE}/overview`);
  },
  updateSettings(body: HarnessUpdateSettingsRequest): Promise<HarnessSettings> {
    return apiClient.patch<HarnessSettings>(`${BASE}/settings`, body);
  },
  setSeatEmail(id: string, email: string | null): Promise<{ id: string; email: string | null }> {
    return apiClient.put(`${BASE}/accounts/${encodeURIComponent(id)}/email`, { email });
  },
  refreshAccounts(): Promise<{ requestedAt: string; accepted?: boolean; cooldownSeconds?: number }> {
    return apiClient.post(`${BASE}/accounts/refresh`, {});
  },
  setPolicy(key: string, value: unknown): Promise<{ key: string; value: unknown }> {
    return apiClient.put(`${BASE}/policies/${encodeURIComponent(key)}`, { value });
  },
  setSteering(categoryId: string, body: { priority?: HarnessPriority; direction?: string; market?: HarnessMarket; marketOnly?: boolean }) {
    return apiClient.put<{ categoryId: string; priority: HarnessPriority; direction: string }>(`${BASE}/steering/${encodeURIComponent(categoryId)}`, body);
  },
  setDirection(direction: string) {
    return apiClient.put<{ direction: string }>(`${BASE}/direction`, { direction });
  },
  createRequest(body: HarnessCreateRequest) {
    return apiClient.post<{ id: string }>(`${BASE}/requests`, body);
  },
  cancelRequest(id: string) {
    return apiClient.post<{ id: string; status: string }>(`${BASE}/requests/${encodeURIComponent(id)}/cancel`, {});
  },
  createEvent(body: HarnessCreateEvent) {
    return apiClient.post<{ id: string }>(`${BASE}/events`, body);
  },
  cancelEvent(id: string) {
    return apiClient.post<{ id: string; status: string }>(`${BASE}/events/${encodeURIComponent(id)}/cancel`, {});
  },
  createProposal(body: { name: string; why?: string; target?: number; market?: HarnessMarket }) {
    return apiClient.post<{ id: string; categoryId: string; slug: string }>(`${BASE}/proposals`, body);
  },
  proposalGoLive(id: string) {
    return apiClient.post<{ id: string; status: string }>(`${BASE}/proposals/${encodeURIComponent(id)}/go-live`, {});
  },
  cancelProposal(id: string) {
    return apiClient.post<{ id: string; status: string }>(`${BASE}/proposals/${encodeURIComponent(id)}/cancel`, {});
  },
  createIdea(body: { text: string; market: HarnessMarket; kind: HarnessIdeaKind }) {
    return apiClient.post<{ id: string; number: number; status: 'planning' }>(`${BASE}/ideas`, body);
  },
  /** Asks the Market Scout for ideas now, for one market or for all. */
  scoutIdeas(market: HarnessMarket) {
    return apiClient.post<{ started: true; market: HarnessMarket }>(`${BASE}/ideas/scout`, { market });
  },
  /** `actions`: the idea's steps as a person changed them, one entry per step, null for a step left out. Without it the idea is accepted as it is. */
  acceptIdea(id: string, actions?: unknown[]) {
    return apiClient.post<{ id: string; status: 'accepted'; results: Array<{ index: number; ok: boolean; error?: string }> }>(`${BASE}/ideas/${encodeURIComponent(id)}/accept`, actions ? { actions } : {});
  },
  refuseIdea(id: string, reason: string) {
    return apiClient.post<{ id: string; status: 'refused' }>(`${BASE}/ideas/${encodeURIComponent(id)}/refuse`, { reason });
  },
  /** Work on the game that the engineers build by hand. */
  engineering(): Promise<HarnessEngTasks> {
    return apiClient.get<HarnessEngTasks>(`${BASE}/engineering`);
  },
  setEngTask(id: string, status: HarnessEngTaskStatus) {
    return apiClient.post<HarnessEngTask>(`${BASE}/engineering/${encodeURIComponent(id)}/status`, { status });
  },
  createAsk(message: string) {
    return apiClient.post<{ id: string }>(`${BASE}/asks`, { message });
  },
  applyAsk(id: string, indexes: number[]) {
    return apiClient.post<{ id: string; results: Array<{ index: number; ok: boolean; error?: string }> }>(`${BASE}/asks/${encodeURIComponent(id)}/apply`, { indexes });
  },
  dismissAsk(id: string) {
    return apiClient.post<{ id: string; status: string }>(`${BASE}/asks/${encodeURIComponent(id)}/dismiss`, {});
  },
  /** `seen`: the pack's updatedAt as it was read, so a pack that changed since is not changed or approved unread. */
  swapShowQuestion(id: string, index: number, seen: string) {
    return apiClient.post<{ id: string; status: string }>(`${BASE}/show/${encodeURIComponent(id)}/swap`, { index, seen });
  },
  checkShowPack(id: string) {
    return apiClient.post<{ id: string; status: string; sent: number }>(`${BASE}/show/${encodeURIComponent(id)}/check`, {});
  },
  newShowPack(id: string) {
    return apiClient.post<{ id: string; status: string }>(`${BASE}/show/${encodeURIComponent(id)}/new`, {});
  },
  showEmail() {
    return apiClient.get<HarnessShowEmail>(`${BASE}/show/email`);
  },
  testShowEmail() {
    return apiClient.post<{ sent: boolean }>(`${BASE}/show/email/test`, {});
  },
  /** `eventDate`: the Monday the page showed, so a stale page can't send another week's reminder. */
  sendShowEmail(eventDate: string) {
    return apiClient.post<{ started: boolean }>(`${BASE}/show/email/send`, { eventDate });
  },
  approveShowPack(id: string, seen: string) {
    return apiClient.post<{ id: string; status: string }>(`${BASE}/show/${encodeURIComponent(id)}/approve`, { seen });
  },
  itemAction(itemId: string, body: { action: HarnessItemAction; version: number; note?: string }) {
    return apiClient.post<{ id: string; stage: string }>(`${BASE}/items/${encodeURIComponent(itemId)}/action`, body);
  },
};
