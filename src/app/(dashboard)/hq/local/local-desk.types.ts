export type DeskLang = 'en' | 'ka';
export type DeskQueueFilter = 'open' | 'failed';

export type LocalGameKey = 'missingXi' | 'countdown' | 'careerPath' | 'moneyDrop' | 'ticTacToe';
export type ReviewableGameKey = 'moneyDrop' | 'careerPath' | 'missingXi' | 'countdown';
export type OrderableGameKey = 'moneyDrop' | 'careerPath' | 'missingXi' | 'countdown' | 'ticTacToe';
export type LocalHelperState = 'working' | 'waiting_for_account' | 'done';

export type CheckPointKey = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g';
export type CheckState = 'passed' | 'open' | 'failed';

export interface DeskCountry {
  code: string;
  name: string;
  nameKa: string;
  flag: string;
  ownerLive: boolean;
  shortGames: number;
  firstWave: boolean;
  reviewCount: number;
}

export interface LocalNeed {
  id: string;
  country: string;
  game: LocalGameKey;
  gameName: string;
  gameNameKa: string;
  count: number;
  orderBatchMax: number;
  unit: string;
  unitKa: string;
  have: number;
  target: number;
  places: number;
  level: string;
  levelKa: string;
  why: string;
  whyKa: string;
  where: string;
  whereKa: string;
  readyTime: string;
  readyTimeKa: string;
  makerAvailable: boolean;
  makerNote: string | null;
  makerNoteKa: string | null;
  ownerLive: boolean;
  priority: number;
}

export interface PreviewText {
  heading: string;
  subheading?: string;
  prompt?: string;
  slots?: string[];
  options?: string[];
  steps?: string[];
  listSample?: string[];
  rows?: string[];
  cols?: string[];
  counts?: number[];
  expected: string;
}

export interface ReviewCheck {
  key: CheckPointKey;
  state: CheckState;
  detail: string;
}

export interface ReviewItem {
  id: string;
  country: string;
  game: ReviewableGameKey;
  gameName: string;
  gameNameKa: string;
  level: 'easy' | 'medium' | 'hard';
  where: string;
  whereKa: string;
  madeBy: string;
  madeAt: string;
  madeAtKa: string;
  blockedReason?: string;
  blockedReasonKa?: string;
  previewEn: PreviewText;
  previewKa: PreviewText;
  proof: {
    quote: string;
    sourceTitle: string;
    sourceUrl: string;
  };
  checks: ReviewCheck[];
}

export type BatchStatus = 'live' | 'ready_off' | 'waiting_checks';

export interface MadeBatch {
  id: string;
  country: string;
  game: LocalGameKey;
  gameName: string;
  gameNameKa: string;
  title: string;
  titleKa: string;
  status: BatchStatus;
  ownerLive: boolean;
  waitingChecks: number;
  builtOff: number;
  live: number;
  daysLabel: string;
  daysLabelKa: string;
}

export interface LocalDeskOrder {
  id: string;
  name: string;
  game: OrderableGameKey;
  gameName: string;
  gameNameKa: string;
  market: string;
  wanted: number;
  difficulty: string;
  topic: string;
  state: 'queued' | 'running' | 'done' | 'cancelled';
  nightDay: string;
  by: string;
  createdAt: string;
}

export interface NightlyCapInfo {
  nightDay: string;
  maxTotal: number;
  usedTotal: number;
  remainingTotal: number;
  maxPerGameCountry: number;
  usedByGameCountry: Record<string, number>;
}

export interface AgentInfo {
  name: string;
  seatConnected: boolean;
  seatLabel: string;
  seatLabelKa?: string;
  isOn: boolean;
  status: 'unconnected' | 'idle' | 'paused' | 'empty';
  helperState?: LocalHelperState;
  weeklyUsed: number | null;
  weeklyLimit: number | null;
  resetsAt: string | null;
  resetsAtKa?: string | null;
}

export interface LocalDeskData {
  /** Orders and own ideas are really built. Missing: the page only checks what is there. */
  canOrder?: boolean;
  takenAt: string;
  targetDays: number;
  alarmDays: number;
  selectedCountry: string;
  selectedGame?: ReviewableGameKey | null;
  filter?: 'open' | 'failed' | 'all';
  pageSize: number;
  reviewTotal: number;
  openTotal?: number;
  failedTotal?: number;
  hasMore: boolean;
  reviewCountsByCountry: Record<string, number>;
  openCountsByCountry?: Record<string, number>;
  failedCountsByCountry?: Record<string, number>;
  openCountsByGame?: Partial<Record<ReviewableGameKey, number>>;
  failedCountsByGame?: Partial<Record<ReviewableGameKey, number>>;
  reviewedToday: number;
  agent: AgentInfo;
  countries: DeskCountry[];
  needs: LocalNeed[];
  reviewQueue: ReviewItem[];
  orders: LocalDeskOrder[];
  nightlyCap: NightlyCapInfo;
  madeSummary: {
    liveDays: number;
    builtSwitchedOffDays: number;
    openQuestions: number;
    failedQuestions: number;
  };
  madeBatches: MadeBatch[];
}

export interface LocalDeskReviewPayload {
  game: ReviewableGameKey;
  market: string;
  action: 'good' | 'change' | 'not_good';
  reason?: 'fact_wrong' | 'too_hard' | 'too_obvious' | 'weak_options' | 'bad_wording' | 'not_local';
  note?: string;
}

export interface LocalDeskReviewResult {
  decisionId: string;
  itemId: string;
  game: ReviewableGameKey;
  market: string;
  action: 'good' | 'change' | 'not_good';
  mark: 'good' | 'bad';
  hardStop: boolean;
  removedMarkets: string[];
  reportedToCheckLine: boolean;
  reportId: string | null;
  by: string;
  reviewTotal: number | null;
  reviewCountsByCountry: Record<string, number> | null;
  reviewedToday: number | null;
  desk: LocalDeskData | null;
  refreshFailed?: boolean;
}

export interface LocalDeskUndoResult {
  decisionId: string;
  itemId: string;
  game: ReviewableGameKey;
  market: string;
  country?: string;
  undone: boolean;
  restoredMarkets: string[];
  reviewTotal: number | null;
  reviewCountsByCountry: Record<string, number> | null;
  reviewedToday: number | null;
  desk: LocalDeskData | null;
  refreshFailed?: boolean;
}

export interface LocalDeskCreateOrderResult extends LocalDeskOrder {
  desk: LocalDeskData | null;
  refreshFailed?: boolean;
}

export interface LocalDeskCancelOrderResult {
  id: string;
  state: 'cancelled';
  market: string;
  desk: LocalDeskData | null;
  refreshFailed?: boolean;
}

export interface LocalDeskConfirmIdeaResult {
  ideaId: string;
  status: 'ordered';
  order: LocalDeskOrder;
  desk: LocalDeskData | null;
  refreshFailed?: boolean;
}

export interface LocalDeskCreateOrderPayload {
  game: LocalGameKey;
  market: string;
  count: number;
  difficulty?: 'easy' | 'medium' | 'hard' | 'mixed';
  name?: string;
  topic?: string;
}

export interface LocalDeskEditorItem {
  userId: string;
  email: string | null;
  name: string | null;
  addedAt: string;
  lastSignInAt: string | null;
}

export interface LocalDeskIdeaPlan {
  country: string;
  game: OrderableGameKey;
  count: number;
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  examples: Array<{ en: string; ka: string }>;
  question: string | null;
}

export interface LocalDeskIdeaResult {
  id: string;
  seatConnected: boolean;
  status: 'no_seat' | 'planned';
  message: string | null;
  messageKa: string | null;
  plan: LocalDeskIdeaPlan | null;
  createdAt: string;
}
