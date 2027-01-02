export type DeskLang = 'en' | 'ka';
/** 'seen': live, and where the checks open a question also looked at by this editor. 'out': somebody said no, or wished for a change. */
export type DeskQueueFilter = 'open' | 'seen' | 'out' | 'held' | 'failed';
/** What opens a question to players: our checks alone, or a person's yes after them. */
export type DeskGate = 'spot_check' | 'wait_for_good';

export type LocalGameKey = 'missingXi' | 'countdown' | 'careerPath' | 'moneyDrop' | 'ticTacToe';
export type ReviewableGameKey = 'moneyDrop' | 'careerPath' | 'missingXi' | 'countdown';
export type OrderableGameKey = 'moneyDrop';
export type DeskLevel = 'easy' | 'medium' | 'hard' | 'mixed';

export type CheckPointKey = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g';
export type CheckState = 'passed' | 'open' | 'failed';

export interface DeskCountry {
  code: string;
  name: string;
  nameKa: string;
  flag: string;
  ownerLive: boolean;
  /** Missing on an older server: every question waits for a person. */
  gate?: DeskGate;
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

/**
 * Which question of a list is asked for, by the question and never by a number: others come and go meanwhile. `at`: the `key` of
 * the one on screen, or the one after it when it is gone; with `step` the one after or before it. `find`: by its id.
 */
export interface DeskLook { at?: string; step?: 'next' | 'previous'; find?: string }

export type UnreadPart = 'clue' | 'facts';

export interface ReviewItem {
  id: string;
  /** Its place in the list: when it came in, and its id. */
  key?: string;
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
  /** Made for an order, not from the question bank. */
  order?: { by: string; topic: string };
  blockedReason?: string;
  blockedReasonKa?: string;
  previewEn: PreviewText;
  previewKa: PreviewText;
  proof: {
    quote: string;
    sourceTitle: string;
    sourceUrl: string;
    /** The writer's own words with the page they name, not a sentence copied from it. */
    said?: boolean;
    /** Every page the words come from, when there is more than one; the first is the source above. */
    pages?: Array<{ url: string; title: string }>;
  };
  checks: ReviewCheck[];
  /** Why it is out: each "no" that stands, the last one first. `change`: a wish for another wording. `since`: the text was changed after it was said. */
  against?: Array<{ id: string; at: string; by: string; note: string; change: boolean; since: boolean }>;
  /** Neither live nor taken out, and why. `said`: what a check found, in English. Missing on an older server. */
  held?: { why: 'said' | 'doubt' | 'checkers' | 'changed' | 'unfinished'; said: string[]; /** One person's word is all it lacks: this is what nobody has checked, whole. `label`: a language, or the name of a fact. */ read?: { whole: string; parts: Array<{ part: UnreadPart; lines: Array<{ label: string; text: string }> }> } };
  /** Which text this is. It goes back with the decision, so nobody decides on a text they did not see. */
  textHash?: string;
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

/** From what is really there: 'making' only while an agent is at it, 'done' only with all that was ordered. */
export type OrderStage = 'waiting' | 'making' | 'done' | 'short' | 'nothing' | 'trouble' | 'cancelled';

export interface LocalDeskOrder {
  id: string;
  game: OrderableGameKey;
  market: string;
  wanted: number;
  difficulty: DeskLevel;
  topic: string;
  note: string;
  stage: OrderStage;
  ready: number;
  /** 'trouble': it ended for a fault of ours, or because nobody was free for two days. */
  endedBy: 'fault' | 'waited' | null;
  /** What it waits for besides its turn. */
  waitsFor: 'account' | 'login' | 'drafts' | null;
  /** How many were cancelled before anybody wrote them. */
  takenBack?: number;
  /** Why questions were thrown away, with how many. */
  refused: Record<string, number>;
  canCancel: boolean;
  by: string;
  createdAt: string;
}

export interface DeskIdea {
  /** Missing on an older server, which knows this kind alone. */
  kind?: 'questions';
  id: string;
  day: string;
  country: string;
  game: OrderableGameKey;
  count: number;
  difficulty: DeskLevel;
  /** The clubs it is about, by their English names. Missing on ideas from before. */
  clubs?: string[];
  /** What the web will be searched for. */
  topic: string;
  title: Record<DeskLang, string>;
  why: Record<DeskLang, string>;
  examples: Array<Record<DeskLang, string>>;
}

/** Questions over some days around a day in the country's calendar. */
export interface DeskCampaignIdea {
  id: string;
  kind: 'campaign';
  day: string;
  country: string;
  /** The day it is about, and the page on which code found the date. */
  event: { what: string; day: string; past: boolean; url: string; /** Of a match: the page of another website. */ also?: string };
  starts: string;
  ends: string;
  days: Array<{ day: string; game: OrderableGameKey; count: number; difficulty: DeskLevel; topic: string }>;
  clubs?: string[];
  title: Record<DeskLang, string>;
  why: Record<DeskLang, string>;
  examples: Array<Record<DeskLang, string>>;
}

/** A campaign somebody said yes to. Each of its days is an order; they are not among the orders. */
export interface DeskCampaign {
  id: string;
  country: string;
  title: Record<DeskLang, string>;
  event: { what: string; day: string; past: boolean; url: string; /** Of a match: the page of another website. */ also?: string };
  starts: string;
  ends: string;
  by: string;
  stopped: boolean;
  canStop: boolean;
  days: Array<{ day: string; game: OrderableGameKey; topic: string; wanted: number; ready: number; stage: OrderStage; waitsFor: LocalDeskOrder['waitsFor'] }>;
}

interface TopicNeeds { questions: number; numbers: number }
/** A Kick Off topic for one country. A yes has it filled, and it opens by itself. */
export interface DeskTopicIdea {
  id: string;
  kind: 'topic';
  day: string;
  country: string;
  topicId: string;
  /** It was there before and was switched off. */
  back: boolean;
  title: Record<DeskLang, string>;
  why: Record<DeskLang, string>;
  imageUrl: string;
  needs: TopicNeeds;
}

/** One that somebody said yes to, and how far it is. */
export interface DeskTopic {
  id: string;
  country: string;
  title: Record<DeskLang, string>;
  /** short: too few of its number questions passed, and there are no more. */
  state: 'filling' | 'open' | 'stopped' | 'short';
  by: string;
  needs: TopicNeeds;
  questions: number;
  numbers: number;
  canStop: boolean;
}

/** Why a country has no new ideas by noon. */
export type IdeasMissingWhy = 'no_worker' | 'accounts' | 'login' | 'shut' | 'tries' | 'waiting' | 'none';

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
  weeklyUsed: number | null;
  weeklyLimit: number | null;
  resetsAt: string | null;
  resetsAtKa?: string | null;
}

/** How long a game's own questions last in a country for somebody who plays it every day. At most `targetDays` are counted. */
export interface DaysLeftLine { country: string; game: LocalGameKey; gameName: string; gameNameKa: string; days: number; players: number; low: boolean }
/** What HQ ordered by itself in the last 30 days, by game and country, and what came of it. */
export interface RefillLine {
  game: LocalGameKey; market: string;
  /** All of it is in one of the next five: nobody has brought it yet, nobody ever did, being checked, live, refused or taken out since. */
  ordered: number; waiting: number; short: number; checking: number; live: number; refused: number;
  /** Why the last order brought nothing (`reason` in English), and until when HQ orders none. */
  ended: { state: 'nothing' | 'refused' | 'expired' | 'cancelled'; reason: string; until: string } | null;
  /** The order nobody has brought anything for. */
  open: string | null; orderedAt: string;
}

/** How long a country's own daily Tic Tac Toe boards last, and the last set HQ ordered by itself. */
export interface BoardStockLine {
  market: string;
  /** Null: switched off, or not counted yet. `own`: how many of the next 30 days have a board of the country; the others have the world's. */
  days: number | null; own: number | null; low: boolean; countedAt: string | null;
  state: 'open' | 'made' | 'nothing' | 'expired' | null; boards: number | null;
  /** In English. */
  reason: string; orderedAt: string | null;
  /** No other order before. */
  until: string | null;
}

export interface LocalDeskData {
  /** Who is reading, when orders are open for them. */
  editorId?: string;
  /** Ideas and orders are open. Missing: the page only checks what is there. */
  canOrder?: boolean;
  /** The games something that runs now can make. */
  makers?: OrderableGameKey[];
  ideas?: Array<DeskIdea | DeskCampaignIdea | DeskTopicIdea>;
  /** Missing on an older server. */
  campaigns?: DeskCampaign[];
  /** Missing from a server from before. */
  topics?: DeskTopic[];
  /** From noon on: whose ideas of this morning did not come. Missing on an older server. */
  ideasMissing?: Array<{ country: string; why: IdeasMissingWhy }>;
  takenAt: string;
  targetDays: number;
  alarmDays: number;
  selectedCountry: string;
  selectedGame?: ReviewableGameKey | null;
  filter?: DeskQueueFilter | 'all';
  /** Of the selected country. */
  gate?: DeskGate;
  /** Missing on an older server. `total`: what players may get. Where the checks open a question also how much of it this editor looked at, and how many a check or a doubt holds back. */
  live?: { total: number; seen: number; out: number; held: number };
  pageSize: number;
  /** The place in its list of the first question here. Missing on an older server, which only ever sends the first page. */
  from?: number;
  /** Which question here is the one that was asked for, and whether the one to find is not in this list. */
  index?: number;
  missing?: boolean;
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
  /** Only for admins. */
  agent?: AgentInfo;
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
  /** Missing: an older server, or not counted yet. */
  daysLeft?: DaysLeftLine[];
  /** `working`: what it brought is being checked now. */
  refill?: { on: boolean; working: boolean; lines: RefillLine[] };
  /** Missing: an older server. */
  boardStock?: { on: boolean; lines: BoardStockLine[] };
}

export interface LocalDeskReviewPayload {
  game: ReviewableGameKey;
  market: string;
  action: 'good' | 'change' | 'not_good';
  reason?: 'fact_wrong' | 'too_hard' | 'too_obvious' | 'weak_options' | 'bad_wording' | 'not_local';
  note?: string;
  seen?: string;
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

/** `seen`: what stood against it on the page. What was said since is not taken back. */
/** `text`: `textHash` of the card, so that nobody brings back a text they did not see. */
/** "I read it, it is right", for the clue or the facts that were on screen. */
export interface LocalDeskReadItPayload { game: ReviewableGameKey; market: string; text: string; whole: string; parts: UnreadPart[] }
/** `live`: whether players may get it now. */
export interface LocalDeskReadItResult { itemId: string; market: string; decisionId: string; live: boolean; desk: LocalDeskData | null; refreshFailed: boolean }

export interface LocalDeskBringBackPayload { game: ReviewableGameKey; market: string; text?: string; seen: Array<{ id: string; at: string }> }
/** `left`: how many stand against it still. */
export interface LocalDeskBringBackResult { itemId: string; market: string; left: number; desk: LocalDeskData | null; refreshFailed?: boolean }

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

export interface LocalDeskStopCampaignResult {
  market: string;
  campaign: DeskCampaign;
  desk: LocalDeskData | null;
  refreshFailed?: boolean;
}

export interface LocalDeskStopTopicResult {
  market: string;
  topicId: string;
  desk: LocalDeskData | null;
  refreshFailed?: boolean;
}

export interface LocalDeskConfirmIdeaResult {
  ideaId: string;
  status: 'ordered';
  /** Null for a campaign, which became several, and for a topic. */
  order: LocalDeskOrder | null;
  desk: LocalDeskData | null;
  refreshFailed?: boolean;
}

export interface LocalDeskCreateOrderPayload {
  game: OrderableGameKey;
  market: string;
  count: number;
  difficulty: DeskLevel;
  /** The web is searched for it. */
  topic: string;
  /** For the question writer alone. */
  note: string;
  /** One for each press: the same one again is the same order. */
  requestKey: string;
}

export interface LocalDeskIdeaChange { count?: number; difficulty?: DeskLevel; note?: string }

export interface DeskOrderHandlers {
  onCreateOrder: (body: LocalDeskCreateOrderPayload) => Promise<LocalDeskCreateOrderResult>;
  /** What is known of a press whose answer has not come. It only looks: with neither, the press may still be on its way. */
  onAskPress: (requestKey: string) => Promise<{ order: LocalDeskOrder | null; givenUp: boolean }>;
  /** Only when a person says so: nothing will come of the press any more, or it had become an order already. */
  onGiveUpPress: (requestKey: string) => Promise<{ order: LocalDeskOrder | null; givenUp: boolean }>;
  onCancelOrder: (orderId: string) => Promise<LocalDeskCancelOrderResult>;
  /** Takes back what HQ ordered by itself and nobody has brought yet. */
  onCancelRefill?: (orderId: string) => Promise<unknown>;
  onConfirmIdea: (ideaId: string, change: LocalDeskIdeaChange) => Promise<LocalDeskConfirmIdeaResult>;
  /** Missing where nothing can be stopped, as in the preview. */
  onStopCampaign?: (campaignId: string) => Promise<LocalDeskStopCampaignResult>;
  onStopTopic?: (topicId: string) => Promise<LocalDeskStopTopicResult>;
  onDeclineIdea: (ideaId: string, reason?: string) => Promise<unknown>;
}

export interface LocalDeskEditorItem {
  userId: string;
  email: string | null;
  name: string | null;
  addedAt: string;
  lastSignInAt: string | null;
  /** The pages they have. Missing on an older server, which knows one. */
  rights?: { desk: boolean; goals: boolean; answers: boolean };
}
