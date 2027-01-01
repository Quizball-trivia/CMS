// The new HQ agent harness (`/admin/harness`): the Content tab. Hand-written
// like the HQ types; the backend shapes live in
// quizball-backend/src/modules/harness/harness.service.ts.

export type HarnessReleaseStatus = 'draft' | 'published';

export interface HarnessSettings {
  paused: boolean;
  pausedReason: string | null;
  maxConcurrentRuns: number;
  dailyRunLimit: number;
  updatedAt: string | null;
}

export interface HarnessCategoryHealth {
  categoryId: string;
  slug: string;
  views30d: number;
  pool: number;
  inPipeline: number;
  needed: number;
  shortage: number;
  /** The category's name for people (falls back to the slug). */
  name: string;
  priority: HarnessPriority;
  /** The team's direction note for this category ('' = none). */
  direction: string;
  /** Questions this category got from the agents in the last 7 days: the fill rate. */
  liveLast7d: number;
  /** The market it is made for; 'all' (or absent, from an older backend) = for everyone. */
  market?: HarnessMarket;
  /** true = only players in the home market are offered it. */
  marketOnly?: boolean;
}

/** A market content can be made for. 'all' = for everyone. The game does not filter by country yet. */
export type HarnessMarket = 'all' | 'ge' | 'tr' | 'ar' | 'uk' | 'es' | 'br';

export type HarnessPriority = 'boost' | 'normal' | 'hold';

/** A question as the Content tab shows it: every language, the right answer marked. */
export interface HarnessQuestion {
  prompt: Record<string, string>;
  options: Array<{ text: Record<string, string>; correct: boolean }>;
  explanation: Record<string, string>;
}

export interface HarnessNeedsYouItem {
  id: string;
  version: number;
  category: string | null;
  difficulty: 'easy' | 'medium' | 'hard';
  question: HarnessQuestion;
  issues: string[];
  updatedAt: string | null;
  /** How often HQ sent it through its broken step again by itself. */
  tries?: number;
}

export interface HarnessSecondReader {
  on: boolean;
  waiting: number;
  since: string | null;
  red: boolean;
  /** The oldest has waited two days. */
  late: boolean;
  /** Names of the categories it leaves with less than 30 days of questions. */
  short: string[];
  /** Items, rounds and daily drafts set aside after hitting the wait deadline in the last 30 days. */
  timedOut?: number;
  setAsideTotal: number;
  setAsideCapped?: boolean;
  /** `languages`: every one somebody objected to. */
  setAside: Array<HarnessNeedsYouItem & { languages: string[] }>;
}

export interface HarnessLiveItem {
  id: string;
  version: number;
  category: string | null;
  difficulty: 'easy' | 'medium' | 'hard';
  question: HarnessQuestion;
  questionId: string | null;
  releasedAt: string | null;
}

export interface HarnessRequest {
  id: string;
  category: string | null;
  difficulty: 'easy' | 'medium' | 'hard';
  count: number;
  topic: string;
  deadline: string | null;
  requestedBy: string | null;
  status: 'open' | 'done' | 'cancelled';
  /** The market of the order's category. */
  market?: HarnessMarket;
  live: number;
  working: number;
  dropped: number;
  createdAt: string | null;
}

export interface HarnessContentEvent {
  id: string;
  title: string;
  happensOn: string;
  notes: string;
  categories: string[];
  perCategory: number;
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  status: 'open' | 'cancelled';
  market?: HarnessMarket;
  createdBy: string | null;
  live: number;
  working: number;
  dropped: number;
}

export interface HarnessProposal {
  id: string;
  name: string;
  why: string;
  target: number;
  status: 'filling' | 'live' | 'cancelled';
  market?: HarnessMarket;
  proposedBy: string | null;
  /** The category is visible in the game. */
  inGame: boolean;
  /** Published questions in the category. */
  live: number;
  working: number;
  /** Ranked needs at least one of each besides the multiple choice ones. */
  putInOrder: number;
  clueChain: number;
  /** False in MCQ-only seasons, when ranked doesn't need the special types. */
  specialsRequired: boolean;
  createdAt: string | null;
}

export interface HarnessAskAction {
  valid: boolean;
  /** One line in plain words, e.g. "Boost: Real Madrid". */
  summary: string;
  action: unknown;
}

export interface HarnessAsk {
  id: string;
  message: string;
  askedBy: string | null;
  status: 'thinking' | 'answered' | 'failed' | 'applied' | 'dismissed';
  reply: string | null;
  actions: HarnessAskAction[];
  applied: Array<{ index: number; ok: boolean; error?: string }>;
  error: string | null;
  appliedBy: string | null;
  createdAt: string | null;
}

export type HarnessIdeaKind = 'category' | 'event' | 'questions' | 'other';

/** One thing worth doing in the content: from the Market Scout, or written by a person and planned by the HQ Assistant. */
export interface HarnessIdea {
  id: string;
  number: number;
  source: 'person' | 'agent';
  agent: string | null;
  agentName: string | null;
  createdBy: string | null;
  market: HarnessMarket;
  kind: HarnessIdeaKind;
  title: string;
  /** A person's own words, or the agent's reason. */
  detail: string;
  /** A page behind a date or a fact in an agent's idea. */
  sourceUrl: string | null;
  /** planning: the HQ Assistant is working out a person's idea · open: waiting for a person */
  status: 'planning' | 'open' | 'accepted' | 'refused' | 'failed';
  /** How a person's idea would be done, in plain words. */
  plan: string | null;
  /** What accepting does. */
  actions: HarnessAskAction[];
  applied: Array<{ index: number; ok: boolean; error?: string }>;
  decidedBy: string | null;
  refuseReason: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HarnessCreateEvent {
  market?: HarnessMarket;
  title: string;
  happensOn: string;
  notes?: string;
  categoryIds: string[];
  perCategory: number;
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
}

export type HarnessItemAction = 'flag' | 'approve' | 'reject' | 'send_back' | 'again' | 'use';

export interface HarnessCreateRequest {
  categoryId: string;
  difficulty: 'easy' | 'medium' | 'hard';
  count: number;
  topic: string;
  deadline?: string | null;
}

export interface HarnessAccount {
  id: string;
  provider: 'claude' | 'codex';
  label: string;
  secretRef: string;
  status: 'active' | 'disabled';
  reservedForPeople: boolean;
  softPct: number;
  state: 'ok' | 'limit' | 'auth';
  blockedUntil: string | null;
  windows: Record<string, { status: string; utilization: number | null; resets_at: string | null; seen_at?: string; /** Kinds of work whose own share of the week is used, so they wait. */ waits?: string[] }>;
  /** On the GPT account, the last 7 days: questions a second Claude read in its place, how many of a sample GPT read again, and to how many it objected. */
  gap?: { instead: number; again: number; objected: number; /** Checks of the last 24 hours, and those where a Claude checked a Claude. */ checks: number; oneMaker: number } | null;
  lastError: string | null;
  /** The login of the seat (who it is on claude.ai / ChatGPT), set by the team on its card; null = not set. Absent from an older backend. */
  email?: string | null;
  /** Runs this seat takes at once, how many it is running now, and how many it ran today. */
  maxParallel?: number;
  running?: number;
  runsToday?: number;
  /** Only on the subscription that also checks players' answers while they play. */
  liveChecks?: LiveChecks | null;
}

/** What a memory check and a web search are: the model answers from what it knows or from our stored page, or looks on the web. Counted per UTC day. */
export interface LiveChecks {
  memory: number;
  searches: number;
  /** Whether it takes checks now; if not, why and until when. */
  open: boolean;
  why: 'limit' | 'login' | null;
  until: string | null;
  running: number;
  games: Array<{ game: string; memory: number; searches: number }>;
  /** The last seven days that had checks, newest first. */
  days: Array<{ day: string; memory: number; searches: number }>;
}

export interface HarnessAgent {
  slug: string;
  name: string;
  team: string;
  description: string;
  provider: 'claude' | 'codex';
  model: string;
  effort: string | null;
  primaryAccount: string;
  fallbackAccounts: string[];
  status: 'active' | 'paused';
  runsToday: number;
  costCentsToday: number;
  lastRunAt: string | null;
  /** A second AI the agent overflows to when its own seats are busy or used up. */
  altProvider?: 'claude' | 'codex' | null;
  altModel?: string | null;
}

export interface HarnessRun {
  id: string;
  agent: string;
  account: string | null;
  model: string;
  status: 'running' | 'succeeded' | 'failed' | 'timeout' | 'cancelled';
  tokensIn: number;
  tokensOut: number;
  costCents: number;
  error: string | null;
  startedAt: string | null;
  endedAt: string | null;
}

export interface HarnessEvent {
  id: string;
  type: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  itemId: string | null;
  /** The item's category and English question, when the event is about one. */
  category?: string | null;
  prompt?: string | null;
  createdAt: string | null;
}

export interface HarnessPolicy {
  key: string;
  value: unknown;
  note: string;
  editable: boolean;
  updatedAt: string | null;
}

export interface HarnessRunwayRow {
  key: string;
  label: string;
  storedThrough: string | null;
  /** Last day the game's code allows; null = open-ended. */
  calendarEnds: string | null;
  endsOn: string | null;
  daysLeft: number;
  limitedBy: 'content' | 'calendar' | 'both';
  /** A game whose days are built from a question library (Sky Shot): the library and its builder. */
  library?: {
    unused: number;
    daysInLibrary: number;
    drafts: number;
    /** usage: the builder's model calls today (UTC) and what they would cost at API prices; it runs on the subscription. */
    builder: { running: boolean; doing: string; seenAt: string; usage?: Record<string, { calls: number; dollars: number }> } | null;
    request: { state: string; questions: number; made: number } | null;
    href: string;
    /** The live check of answers no list knows: how often the model and the web search ran, what they decided, about what it cost. */
    liveCheck?: {
      model: string;
      on: boolean;
      limits: { recall: number; search: number };
      today: { recall: number; search: number };
      week: { recall: number; search: number };
      verdicts: { right: number; wrong: number; unsure: number; searched: number };
      costToday: number;
      costWeek: number;
    };
  };
}

export type HarnessShowText = { ka: string; en?: string };
export type HarnessShowCheck = 'unchecked' | 'ok' | 'flagged' | 'skipped';

export interface HarnessShowQuestion {
  /** Position in the whole pack (what Swap takes). */
  index: number;
  kind: 'true_false' | 'mcq' | 'put_in_order' | 'career_path' | 'who_am_i';
  check: HarnessShowCheck;
  /** Why the checker flagged it, or why it could not be checked. */
  note: string;
  prompt: HarnessShowText | null;
  image: string | null;
  options: Array<{ text: HarnessShowText; correct: boolean }>;
  /** What the hosts announce; null for put in order (the lines are the answer). */
  answer: HarnessShowText | null;
  /** Put in order: the items in the right order. Career path: the clubs. Who am I: the clues. */
  lines: HarnessShowText[];
  /** Put in order: the extra line players see under the question, when there is one. */
  instruction?: HarnessShowText;
}

export interface HarnessShowPack {
  id: string;
  /** checking: agents are verifying · flagged: flagged questions are being swapped · ready: waiting for a person · approved: loaded */
  status: 'checking' | 'flagged' | 'ready' | 'approved';
  approvedBy: string | null;
  updatedAt: string;
  counts: { total: number; ok: number; flagged: number; notChecked: number; checking: number };
  /** Questions taken out of this pack, newest first. */
  removed?: Array<{ kind: string | null; by: 'checker' | 'person'; note: string; text: HarnessShowText; at: string | null }>;
  rounds: Array<{ kind: string; title: string; cut: { keep_percent?: number; keep_count?: number } | null; questions: HarnessShowQuestion[] }>;
}

/** The next ორშაბათობა show night and the pack prepared for it. */
export interface HarnessShow {
  eventDate: string;
  episode: number;
  showAt: string;
  /** A pack is stored for the show (approved here, or loaded by hand). */
  loaded: boolean;
  loadedIsThisPack: boolean;
  pack: HarnessShowPack | null;
}

export interface HarnessOverview {
  settings: HarnessSettings;
  today: { runs: number; costCents: number; failed: number; live: number };
  /** Days of content left per daily game, shortest first. */
  runway: HarnessRunwayRow[];
  show: HarnessShow;
  /** The team's direction note for every category ('' = none). */
  direction: string;
  /** Every active category, for ordering questions (also ones with no ranked play yet). */
  allCategories: Array<{ id: string; name: string; market?: HarnessMarket; marketOnly?: boolean }>;
  /** Absent only while the backend is a version behind this page. */
  markets?: Array<{ key: Exclude<HarnessMarket, 'all'>; name: string }>;
  ideas?: HarnessIdea[];
  /** Set while the Market Scout is looking for ideas. */
  scouting?: { market: HarnessMarket } | null;
  contentEvents: HarnessContentEvent[];
  proposals: HarnessProposal[];
  asks: HarnessAsk[];
  /** The newest 30 stuck questions; the full count is the escalated stage count. */
  needsYou: HarnessNeedsYouItem[];
  /** Corrected translations that wait for the second reader, and those it refused twice. Missing on an older server. */
  secondReader?: HarnessSecondReader;
  recentLive: HarnessLiveItem[];
  requests: HarnessRequest[];
  classic: { viewCap: number; shortCategories: number; totalShortage: number; categories: HarnessCategoryHealth[] };
  stages: Array<{ mode: string; stage: string; count: number }>;
  jobs: Array<{ kind: string; status: string; count: number }>;
  accounts: HarnessAccount[];
  /** The queue right now: runs in flight, jobs ready to start, jobs waiting for a later time. */
  queue?: { running: number; ready: number; waiting: number; nextAt: string | null; dailyLimitReached: boolean };
  agents: HarnessAgent[];
  runs: HarnessRun[];
  events: HarnessEvent[];
  policies: HarnessPolicy[];
}

export interface HarnessUpdateSettingsRequest {
  paused?: boolean;
  pausedReason?: string | null;
  maxConcurrentRuns?: number;
  dailyRunLimit?: number;
}

// ── Games hub ──────────────────────────────────────────────────────────────

export type HarnessGameGroup = 'match' | 'daily' | 'party' | 'solo' | 'live' | 'partner';
export type HarnessGameState = 'on' | 'off' | 'paused' | 'beta' | 'retired';
/** Plays in the last 7 days and in the 7 before. */
export interface HarnessCounted {
  now: number;
  before: number;
}

export interface HarnessGame {
  key: string;
  name: string;
  group: HarnessGameGroup;
  what: string;
  state: HarnessGameState;
  /** The game's real page on the site. */
  route: string | null;
  /** Where it can be played alone on the staging site: the playground (every screen) or a demo (one scripted run). */
  preview: { kind: 'playground'; game: string } | { kind: 'demo'; slug: string } | null;
  stats: {
    /** Daily game: players who started a day, and how many finished it. */
    started: HarnessCounted | null;
    finished: HarnessCounted | null;
    /** Matches, games with friends or solo rounds. */
    played: HarnessCounted | null;
  };
}

export interface HarnessGames {
  generatedAt: string;
  /** The two weeks compared, as Georgian days [first, last]; the last 7 whole days end yesterday. */
  weeks?: { before: [string, string]; now: [string, string] };
  games: HarnessGame[];
}

// ── Online now ─────────────────────────────────────────────────────────────

export interface HqOnlineActivity {
  /** When it was worked out: at most half a minute ago, or up to two when the server could not refresh it. */
  at: string;
  playing: number;
  searching: number;
  /** In a room that has not started. */
  waiting: number;
  /** Players in each game, most first. */
  games: Array<{ name: string; players: number }>;
}

export interface HqOnlineNow {
  at: string;
  /** Null when the server could not count. */
  online: number | null;
  activity: HqOnlineActivity | null;
}

// ── Changes to a game ──────────────────────────────────────────────────────

export type HarnessGameChangeStatus = 'suggested' | 'planning' | 'planned' | 'building' | 'ready' | 'merged' | 'declined' | 'cancelled' | 'failed';

/** What the Game Planner writes for a person to judge before anything is built. */
export interface HarnessGamePlan {
  summary: string;
  size: 'small' | 'medium' | 'large';
  changes: Array<{ area: 'website' | 'server' | 'both'; what: string }>;
  risks: string[];
  test: string[];
  /** What the planner needs answered to build the right thing. */
  questions: string[];
}

/** One part of a change being built: the website or the server, each built by an agent on GitHub. */
export interface HarnessGameBuild {
  repo: 'web' | 'backend';
  part: 'website' | 'server';
  state: 'starting' | 'running' | 'ready' | 'failed';
  /** The agent's run on GitHub. */
  runUrl: string | null;
  /** The commit that was built; an approval names it, so it is for the code the person looked at. */
  headSha: string | null;
  prNumber: number | null;
  prUrl: string | null;
  /** Where the built website can be played before it is merged. Null for the server, and until it is deployed. */
  previewUrl: string | null;
  error: string | null;
  merged: boolean;
}

export interface HarnessGameChanges {
  items: HarnessGameChange[];
  /** Whether HQ can build at all (it needs access to GitHub). Absent from a backend that predates building. */
  building?: { connected: boolean };
}

export interface HarnessGameChange {
  id: string;
  /** A short number people can say ("change 12"). */
  number: number;
  gameKey: string;
  gameName: string;
  title: string;
  request: string;
  source: 'person' | 'agent';
  requestedBy: string | null;
  status: HarnessGameChangeStatus;
  plan: HarnessGamePlan | null;
  error: string | null;
  decidedBy: string | null;
  /** Empty until someone presses Build. */
  builds?: HarnessGameBuild[];
  createdAt: string;
  updatedAt: string;
}

// ── Reports by the desk agents ─────────────────────────────────────────────

export interface HarnessReportBody {
  summary: string;
  sections: Array<{ heading: string; points: string[] }>;
  /** People or companies to approach (the scouts). `source` is the page the agent opened. */
  leads: Array<{ name: string; kind: string; where: string; why: string; source: string; reach: string }>;
  /** What the agent needs from a person to do better next time. */
  questions: string[];
}

export interface HarnessReport {
  id: string;
  /** A short number people can say ("report 4"). */
  number: number;
  /** The agent's slug and its name. */
  agent: string;
  agentName: string;
  department: import('./hq').HqDepartmentKey;
  title: string;
  status: 'writing' | 'ready' | 'failed' | 'archived';
  body: HarnessReportBody | null;
  /** A person's name, or 'schedule' when it was due by itself. */
  requestedBy: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HarnessReports {
  items: HarnessReport[];
  /** The agents that write reports, and how often each is due by itself. */
  agents: Array<{ slug: string; department: import('./hq').HqDepartmentKey; every: 'week' | 'month' | null }>;
  /** What the agents are told about the company. */
  profile: string;
}

// ── Feedback from players ──────────────────────────────────────────────────

export interface HarnessFeedbackItem {
  id: string;
  /** A short number people can say ("feedback 12"); the recap points at these. */
  number: number;
  /** form: the contact form · season3: an idea from the Season 3 survey · game: a comment left after a game. */
  source: 'form' | 'season3' | 'game';
  category: 'bug' | 'feedback' | 'other' | 'idea' | 'rating';
  /** What the player wrote, as they wrote it. */
  message: string;
  /** The language it is written in ('ka', 'en', another code, 'unknown'); null until the Feedback Reader got to it. */
  language: string | null;
  /** English, only for a message that is neither Georgian nor English. */
  english: string | null;
  nickname: string | null;
  email: string | null;
  hasAccount: boolean;
  /** Where in the game it was sent from, when the form said. The phone app adds its version, the phone and the visit. */
  context: string | null;
  /** What it was sent from; null = before this was kept, or not said. Missing from an older server. */
  platform?: 'web' | 'android' | 'ios' | null;
  attachments: string[];
  game: string | null;
  rating: number | null;
  /** The language the player's game was in, when known. */
  locale: string | null;
  receivedAt: string;
}

export interface HarnessFeedbackRecap {
  summary: string;
  /** What players ask for or complain about, most common first. `refs` are feedback numbers. */
  themes: Array<{ title: string; count: number; points: string[]; refs: number[] }>;
  praise: string[];
  urgent: string[];
}

export interface HarnessFeedbackRead {
  id: string;
  number: number;
  status: 'writing' | 'ready' | 'failed';
  recap: HarnessFeedbackRecap | null;
  /** How many pieces of feedback the recap was written from, and how many this round translated. */
  items: number;
  translated: number;
  /** When the newest feedback it covers arrived. */
  newestAt: string | null;
  requestedBy: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Bringing in the contact-form emails the email service still holds (about 30 days). */
export interface HarnessFeedbackPastEmails {
  running: boolean;
  scanned: number;
  found: number;
  added: number;
  error: string | null;
  /** It stopped at its limit with more emails to look at; asking again carries on from there. */
  partial?: boolean;
  startedBy: string | null;
  finishedAt: string | null;
  /** Whether the server has an email service key at all. */
  possible?: boolean;
}

/** Work on the game that the engineers build by hand, with the prompt to give to Claude Code. */
export type HarnessEngTaskStatus = 'open' | 'doing' | 'done' | 'dropped';
export interface HarnessEngTask {
  id: string;
  number: number;
  title: string;
  /** What it is and why, in plain words. */
  what: string;
  /** The whole text to give to Claude Code. */
  prompt: string;
  /** The idea it came from, when there is one. */
  ideaNumber: number | null;
  createdBy: string | null;
  status: HarnessEngTaskStatus;
  /** Who took it, finished it or dropped it. */
  statusBy: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface HarnessEngTasks {
  tasks: HarnessEngTask[];
}

export interface HarnessFeedback {
  /** Newest first. Only the newest few hundred: the numbers in `stats` count everything. */
  items: HarnessFeedbackItem[];
  total: number;
  /** Counted over all the feedback, not only what is listed. */
  stats: { last7Days: number; last30Days: number; bugs: number; translated: number; /** Written with a report in a game in the last 30 days, and not about our content. Missing on an older server. */ inReports?: number };
  /** Not read by the Feedback Reader yet. */
  waiting: number;
  /** Arrived since the recap was written. */
  newSinceRecap: number;
  recap: HarnessFeedbackRead | null;
  /** The reader is working right now. */
  reading: boolean;
  /** Why the last round did not finish, when nothing finished since. */
  readError: string | null;
  pastEmails: HarnessFeedbackPastEmails;
}

// ── Day Builder (new days for the daily games) ─────────────────────────────

type DayDifficulty = 'easy' | 'medium' | 'hard';

export interface HarnessDayGame {
  /** The game's key in the harness ('pistas', 'ultimo'). */
  game: string;
  label: string;
  /** What one round of this game is about, in the singular: a footballer, a list. */
  unit?: string;
  /** How many days after today should already be stored, and how many are. */
  ahead: number;
  daysLeft: number;
  storedThrough: string | null;
  /** Off: rounds are made and wait, and no day is stored from them. */
  storing: boolean;
  /** Rounds on their way, step by step. */
  rounds: { planned: number; written: number; checked: number; localized: number; ready: number };
  readyByDifficulty: Record<DayDifficulty, number>;
  /** How many rounds of each difficulty one day takes. */
  perDay: Record<DayDifficulty, number>;
  builtLately: Array<{ day: string; at: string }>;
  /** The last seven days. */
  droppedLately: { count: number; examples: Array<{ number: number; note: string; at: string }> };
  /** The builder is choosing footballers right now. */
  planning: boolean;
  agent: 'active' | 'paused' | 'missing';
  /** Minuto only: goals not planned yet, of the ones two sources and official data agree on. */
  candidatesLeft?: Record<DayDifficulty, number>;
  /** Minuto only: easy goals have run out, so medium goals take the easy places of a day. */
  substitute?: boolean;
  /**
   * Minuto only: every difficulty has enough ready goals but no day can be made, because they share matches or scorers.
   * The goals that clash, each with the rounds it clashes with; the owner releases one. Null when not blocked.
   */
  blocked?: Array<{ id: string; number: number; difficulty: DayDifficulty; subject: string; clashesWith: number[]; version: string }> | null;
  /** Minuto only: whether the ready goals can make a day was not decided by the status itself (the next build decides). */
  blockUndecided?: boolean;
  /** Minuto only: goals a person released in the last 7 days (not planned again since); each can be put back. */
  released?: Array<{ id: string; number: number; difficulty: DayDifficulty; subject: string; note: string; version: string }>;
}

export interface HarnessDays {
  games: HarnessDayGame[];
}

/** One round that is not in a day yet. Holds the answer: HQ only. */
export interface HarnessDayRound {
  id: string;
  number: number;
  status: 'planned' | 'written' | 'checked' | 'localized' | 'ready' | 'dropped';
  difficulty: DayDifficulty;
  /** Who the round is about (the answer). */
  subject: string;
  /** What the checker changed, or why the round was dropped. */
  note: string | null;
  profile: { confed: string; position: string; foot: string | null; born: number } | null;
  /** The clues in English: what stands after the check, or what the writer wrote before it. */
  facts: string[];
  /** The pages the writer read. */
  sources: string[];
  /** The name in every language, once translated. */
  names: Record<string, string> | null;
  /** The clues in Georgian, as a sample of the translation. */
  georgian: string[];
  /** Minuto: the goal the round is about, the minute, and the official record that confirmed it. */
  goal?: {
    line: string | null;
    date: string | null;
    match: string;
    competition: string;
    scorer: string;
    scoreAfter: string | null;
    penalty: boolean;
    minute: string | null;
    official: { minute: string; source: string; scorer: string } | null;
  } | null;
  updatedAt: string;
}

// ── The content map: every game, what it runs on, and its next days (GET /admin/harness/content/map) ──

/** 'hq' = agents make its content in HQ; 'hand' = still loaded by a person. */
export type HarnessMadeIn = 'hq' | 'hand';
/** 'off' = nothing that day by design (a weekly show, or past the calendar's end). */
export type HarnessDayState = 'live' | 'ready' | 'waiting' | 'making' | 'none' | 'off';
export interface HarnessContentGame {
  key: string;
  name: string;
  group: 'match' | 'daily' | 'party' | 'solo' | 'live' | 'partner';
  state: 'on' | 'off' | 'paused' | 'beta' | 'retired';
  ranked: boolean;
  what: string;
  content: string;
  madeIn: HarnessMadeIn;
  how: string;
  shares: string[];
  /** Its days, for a game with a calendar; null for a game that draws from a pool. */
  calendar: { cells: Array<{ day: string; state: HarnessDayState }>; daysLeft: number; storedThrough: string | null; limitedBy: 'content' | 'calendar' | 'both' | null } | null;
  pool: string | null;
  /** It plays questions from the question bank (categories and questions are made in the Library). */
  questionBank: boolean;
  /** HQ can add its missing days when a person asks. */
  canBuildDays: boolean;
}
export interface HarnessContentMap {
  today: string;
  days: string[];
  games: HarnessContentGame[];
  madeInHq: number;
}
/** What players get from one game on one day (GET /admin/harness/content/map/:game/days/:day). */
export interface HarnessContentDay {
  game: string;
  name: string;
  day: string;
  stored: boolean;
  number: number | null;
  /** The day as it is stored, block by block: a round, a list, a group. Answers included. */
  sections: Array<{ title: string; lines: string[] }>;
  languages: string[];
  storedAt: string | null;
}

/** The Monday show's reminder email ("today at 22:00, register"): preview and one-button send to Georgian players. */
export interface HarnessShowEmailProgress {
  by: string;
  startedAt: string;
  finishedAt: string | null;
  total: number;
  sent: number;
  /** Refused by the provider: a later send retries them. */
  failed: number;
  /** Unclear whether they went out: never retried, to avoid doubles. */
  unclear: number;
  error: string | null;
}
export interface HarnessShowEmail {
  /** The Monday this send belongs to (YYYY-MM-DD). */
  eventDate: string;
  /** Why it can't be sent right now (not production, not Monday, show not open…), or null. */
  blocked: string | null;
  subject: string;
  html: string;
  /** Already sent for this Monday. */
  sent: number;
  /** Georgian players it would still reach (one per inbox, opted out excluded). */
  remaining: number;
  running: HarnessShowEmailProgress | null;
  last: HarnessShowEmailProgress | null;
}

// ── Investor outreach (HQ → Investors, founders only) ──────────────────────

export type HarnessInvestorStatus = 'new' | 'contacted' | 'replied' | 'interested' | 'declined' | 'bounced' | 'do_not_contact' | 'unreachable';

export interface HarnessOutreachSettings {
  enabled: boolean;
  dailyNew: number;
  followUpDays: number;
  maxFollowUps: number;
  forms: boolean;
  raise: string;
  revenue: string;
  deckUrl: string;
  founder: string;
  highlights: string;
  factsUpdatedAt: string | null;
  hasFacts: boolean;
  gmail: { connected: boolean; address: string | null; checkedAt: string | null; error: string | null };
}

export interface HarnessInvestor {
  id: string;
  name: string;
  kind: string;
  person: string | null;
  email: string | null;
  form_url: string | null;
  where_text: string;
  why: string;
  source: string;
  status: HarnessInvestorStatus;
  channel: 'email' | 'form' | null;
  follow_ups: number;
  first_contacted_at: string | null;
  last_contacted_at: string | null;
  next_follow_up_at: string | null;
  last_reply_at: string | null;
  reply_summary: string | null;
  note: string | null;
  created_at: string;
  /** A message the worker started and never finished: check by hand whether it went out. */
  stuck: boolean;
  /** The latest suggested reply to them, and what was decided about it. */
  draft: HarnessReplyDraft | null;
  /** A suggested reply is being written right now. */
  drafting: boolean;
}

export interface HarnessReplyDraft {
  id: string;
  to_address: string;
  cc: string[];
  subject: string;
  body: string;
  /** What to know, fill in or do before sending it. */
  needs: string[];
  status: 'waiting' | 'approved' | 'sending' | 'sent' | 'refused' | 'by_hand' | 'superseded';
  decided_by: string | null;
  decided_at: string | null;
  /** Why an approved reply came back instead of going out. */
  error: string | null;
  created_at: string;
  their_text: string;
  their_from: string | null;
  their_at: string;
  /** They wrote again since the message this reply is for. */
  outdated: boolean;
}

export type HarnessReplyDecision = { decision: 'send'; body: string } | { decision: 'refuse' };

export interface HarnessOutreach {
  settings: HarnessOutreachSettings;
  agentActive: boolean;
  /** What stops sending right now; empty = it sends. */
  blockers: string[];
  counts: { waiting: number; contacted: number; answered: number; interested: number; declined: number; bounced: number; sent_today: number; follow_ups: number; cap: number };
  investors: HarnessInvestor[];
}

export interface HarnessOutreachMessage {
  id: string;
  direction: 'out' | 'in';
  channel: 'email' | 'form';
  kind: 'first' | 'follow_up' | 'reply' | 'answer';
  status: 'sending' | 'sent' | 'failed' | 'received';
  to_address: string | null;
  subject: string | null;
  body: string;
  error: string | null;
  created_at: string;
  sent_at: string | null;
}

export type HarnessOutreachUpdate = Partial<Pick<HarnessOutreachSettings, 'enabled' | 'dailyNew' | 'followUpDays' | 'maxFollowUps' | 'forms' | 'raise' | 'revenue' | 'deckUrl' | 'founder' | 'highlights'>>;

// ── The live map (HQ → Content → Live map) ─────────────────────────────────

/** working: a run is going now. waiting: work is queued. today: did something in the last 24 hours. quiet: nothing in that time. off: switched off. */
export type HarnessFlowState = 'working' | 'waiting' | 'today' | 'quiet' | 'off';

interface FlowNamed {
  key: string;
  name: string;
  what: string;
}

export interface HarnessFlowStep {
  name: string;
  agent: string;
  agentName: string;
  model: string;
  /** Its latest run was on another model than the one it is set to. */
  standIn: boolean;
  /** An agent it needs is switched off. */
  off: boolean;
  running: number;
  queued: number;
  done24h: number;
  failed24h: number;
  lastAt: string | null;
}

export interface HarnessFlowMaker extends FlowNamed {
  /** agents: in HQ. code: HQ itself, no AI. outside: its own server. person: a script someone starts. */
  run: 'agents' | 'code' | 'outside' | 'person';
  state: HarnessFlowState;
  steps: HarnessFlowStep[];
  running: number;
  done24h: number;
  failed24h: number;
  /** Its last job, or for a maker with no jobs in HQ the last time it added a day. */
  lastAt: string | null;
  stores: string[];
  /** What a maker outside HQ says it is doing right now, when it reports that. */
  doing: string | null;
  /** It adds answers to lists that are there and never makes a day. */
  onlyAnswers?: true;
}

export interface HarnessFlowGame {
  key: string;
  name: string;
  state: HarnessGameState;
  content: string;
  store: string;
  /** Who makes its content, and what each of them reads. */
  routes: Array<{ maker: string; reads: string[] }>;
  /** Days still stored after today; null for a game that draws from a pool. */
  daysLeft: number | null;
  storedThrough: string | null;
  /** When a day was last added; and when one was last added or changed. */
  lastStoredAt: string | null;
  lastChangedAt: string | null;
  working: boolean;
}

export interface HarnessFlowJob {
  id: string;
  maker: string;
  step: string;
  agentName: string;
  model: string | null;
  game: string | null;
  status: 'running' | 'done' | 'failed';
  at: string;
}

/** Where every game's content comes from, and what is running now. */
export interface HarnessFlow {
  at: string;
  paused: boolean;
  sources: FlowNamed[];
  inputs: Array<FlowNamed & { from: string[] }>;
  makers: HarnessFlowMaker[];
  stores: FlowNamed[];
  games: HarnessFlowGame[];
  now: HarnessFlowJob[];
  recent: HarnessFlowJob[];
}

// ── Each game (HQ → Content → Live map → Each game) ─────────────────────────

/** working: at this minute. ok: by itself. quiet: nothing new lately. hand: only a person makes it. short: runs out soon. stuck: work waits and cannot go on. off: switched off. waste: made for a game nobody can play. */
export type HarnessLineTone = 'working' | 'ok' | 'quiet' | 'hand' | 'short' | 'stuck' | 'off' | 'waste';
export interface HarnessLineStep extends HarnessFlowStep {
  /** Why work waits here and cannot go on; empty when it moves. */
  stuck: string;
  /** What it is told to do, in plain words. */
  does: string;
}
export interface HarnessLineMaker extends Omit<HarnessFlowMaker, 'steps' | 'stores'> {
  steps: HarnessLineStep[];
  /** What it reads, by name. */
  reads: string[];
}
export interface HarnessGameLine {
  key: string;
  name: string;
  group: HarnessGameGroup;
  state: HarnessGameState;
  content: string;
  how: string;
  status: { tone: HarnessLineTone; label: string; says: string };
  makers: HarnessLineMaker[];
  /** What is counted, one and many: question, day, board. */
  unit: [string, string];
  /** Added on each of the last 14 days in Georgia, oldest first. */
  made: Array<{ day: string; n: number }>;
  /** Of those, how many the agents made; null when it cannot be told apart. */
  byAgents: number | null;
  stock: number;
  /** Of the stock, what players can get. Missing: this server does not say. */
  playable?: number | null;
  groups: number;
  groupWord: [string, string];
  lastMadeAt: string | null;
  daysLeft: number | null;
  storedThrough: string | null;
  /** It plays the same questions as this game. */
  sameAs: string | null;
  /** What an AI editor said of the part of it that was read. Null: nothing read yet; missing: this server does not know. */
  quality?: HarnessGameQuality | null;
  /** The Quality Reader reads this game. */
  qualityRead?: boolean;
  /** What every game needs to run without a person. Missing: this server does not know. */
  needs?: HarnessGameNeed[];
}
/** none: this game does not need it. */
export interface HarnessGameNeed { key: 'made' | 'checked' | 'answers' | 'reports'; state: 'ok' | 'missing' | 'none'; says: string }
export type HarnessReadVerdict = 'good' | 'medium' | 'bad';
export interface HarnessGameQuality {
  read: number;
  good: number;
  medium: number;
  bad: number;
  /** Something in it looks untrue, and nobody has settled it. */
  doubts: number;
  /** Of them: two AIs look them up (none while that is off), only a person can decide, the program that makes them corrects them. Missing: this server has no Doubt Checker. */
  checking?: number;
  person?: number;
  maker?: number;
  lastAt: string;
  /** Why the weak ones are weak, the most common first. */
  why: Array<{ reason: string; n: number }>;
}
export interface HarnessGameLines { at: string; /** How old it was when the server sent it. */ ageMs?: number; paused: boolean; games: HarnessGameLine[] }

/** A category, a kind or a day, with what it holds. */
export interface HarnessShelfGroup {
  key: string;
  name: string;
  live: number;
  /** Stored without being played. */
  off: number;
  /** Added in the last 14 days. */
  fresh: number;
  lastAt: string | null;
  split: Array<{ name: string; n: number }>;
  note: string;
}
export interface HarnessShelf {
  key: string;
  title: string;
  group: [string, string];
  item: [string, string];
  /** A page of its own, where more can be done with it. */
  href: string | null;
  search: boolean;
  groups: HarnessShelfGroup[];
}
export interface HarnessGameRecipe {
  /** What the editors want and never want; null where no rules are written yet. */
  rules: { good: string[]; never: string[] } | null;
  /** False: written and tested, but what is made today does not follow them yet. */
  rulesOn: boolean;
  mix: { title: string; rows: Array<{ name: string; n: number; wish: 'more' | 'same' | 'less' | 'never' | null }> } | null;
}
export interface HarnessGameLineDetail extends HarnessGameLine {
  at: string;
  ageMs?: number;
  shelves: HarnessShelf[];
  /** What failed in the last 24 hours, in plain words. */
  problems: Array<{ step: string; agentName: string; n: number; why: string }>;
  recipe: HarnessGameRecipe | null;
  /** The first page of what is shown first, so it needs no request of its own. */
  first: { shelf: string; group: string; page: HarnessShelfPage } | null;
}
export interface HarnessShelfItem {
  id: string;
  title: string;
  lines: Array<{ text: string; mark: 'right' | 'wrong' | null }>;
  tags: string[];
  /** Languages it is not written in. */
  missing: string[];
  madeBy: string;
  madeAt: string | null;
  live: boolean;
  sources: string[];
  note: string;
  /** What the team said about it. Missing: this server cannot keep marks, or could not read them. */
  marks?: HarnessItemMark[];
  /** What the AI editor said. `right`: of 100 fans, how many would get it right. `doubt`: what looks untrue in it. */
  quality?: { verdict: HarnessReadVerdict; reasons: string[]; right: number | null; doubt: string; why: string; at: string; /** What became of the doubt. */ check?: HarnessDoubtCheck };
  /** The list it is kept in, where it is shown in another one. */
  shelf?: string;
  /** The agent or person that wrote it, and who checked it. Missing: this server does not say. */
  writer?: string;
  checkers?: string[];
}
/** One doubt of the Quality Reader, looked up by two AIs of different makers. */
export interface HarnessDoubtCheck {
  id: string;
  /** wrong: both say so, and it is being put right. late: its day began first. maker: the program that makes it corrects it. */
  state: 'checking' | 'wrong' | 'fine' | 'fixed' | 'late' | 'person' | 'maker' | 'dropped';
  round: number;
  doubt: string;
  note: string;
  opinions: Array<{ round: number; model: string; verdict: 'fine' | 'wrong' | 'unsure'; why: string; right: string; links: Array<{ url: string; says: string }> }>;
  /** The person who had the last word. */
  by: string | null;
  canOut: boolean;
  canUndo: boolean;
  at: string;
}
export interface HarnessDoubtRow extends HarnessDoubtCheck { game: string; name: string; shelf: string; item: string; title: string }
/** GET /admin/doubt-checker. */
export interface HarnessDoubtChecker {
  on: boolean;
  perDay: number;
  /** How many of its two agents are switched on. */
  agents: number;
  /** waiting: not taken up yet. The last three: ever. */
  counts: { waiting: number; checking: number; person: number; maker: number; fine: number; fixed: number; late: number };
  /** Games the Play page does not show: their doubts are not looked up. */
  leftOut?: string[];
  person: HarnessDoubtRow[];
  maker: HarnessDoubtRow[];
  done: HarnessDoubtRow[];
}
export interface HarnessItemMark { mark: 'good' | 'bad'; reasons: string[]; note: string; by: string; at: string; /** The reader's own. */ mine: boolean }
/** GET /admin/harness/content/marks. */
export interface HarnessMarks {
  /** Every reason there is, with its words. */
  reasons: Record<'good' | 'bad', Record<string, string>>;
  marks: Array<HarnessItemMark & { id: string; game: string; shelf: string; itemId: string; title: string; lines: HarnessShelfItem['lines']; madeBy: string; settledBy: string | null }>;
  makers: Array<{ game: string; madeBy: string; good: number; bad: number; why: Array<{ reason: string; n: number }> }>;
  /** Bad ones nobody has dealt with, per game. */
  open: Record<string, number>;
}
export interface HarnessShelfPage { total: number; items: HarnessShelfItem[] }

// ── Makers (HQ → Content → Live map → Makers) ───────────────────────────────

/**
 * running · asked: "Run now" waits for its machine · ok · nothing: ran and brought nothing in · failed · late: silent for too long ·
 * off · silent: never reported to HQ · hand: a person starts it.
 */
export type HarnessMakerState = 'running' | 'asked' | 'ok' | 'nothing' | 'failed' | 'late' | 'off' | 'silent' | 'hand';

/** Something that makes, checks or loads content outside HQ's own agents. */
export interface HarnessMaker {
  id: string;
  name: string;
  host: 'server' | 'facts' | 'desk' | 'game' | 'hand';
  /** The box of the live map it belongs to: a maker or an input. */
  on: string;
  games: string;
  when: string;
  what: string;
  why: string;
  writes: string;
  /** It changes what players meet. */
  live: boolean;
  ai: string | null;
  control: 'switch' | 'own' | 'none';
  every: number | null;
  /** How long it may be off before players notice, and what they notice. */
  offFor: string;
  canRun: boolean;
  /** Built and tested, but nobody has started it yet. */
  waits?: true;
  isOn: boolean;
  /** False: its machine has never asked HQ, or a setting of the game server keeps it off. The switch would do nothing. */
  connected: boolean;
  state: HarnessMakerState;
  switchedBy: string | null;
  switchedAt: string | null;
  seenAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  lastOkAt: string | null;
  says: string;
  /** Its last runs, newest first. */
  runs: Array<{ at: string; result: 'ok' | 'failed' | 'nothing'; says: string }>;
}
/** One club of our football database, as the list shows it. */
export interface HarnessFootballClub {
  id: string;
  name: string;
  country: string | null;
  players: number;
  from: number | null;
  to: number | null;
  /** In this season's squad. */
  current: number | null;
  health: 'green' | 'yellow' | 'red' | 'grey';
  issues: Array<{ code: string; n: number }>;
  /** Top-flight seasons with fewer than eleven known footballers. */
  missing: number[];
  /** Footballers Tic Tac Toe accepts for this club. */
  answers: number;
  games: string[];
  sources: Record<string, number>;
  decades: Record<string, number>;
}
export interface HarnessFootballPlayer {
  name: string;
  nationality: string | null;
  position: string | null;
  from: number | null;
  to: number | null;
  games: number | null;
  sources: string[];
  usedIn: string[];
  flags: string[];
}
export interface HarnessFootballClubDetail extends HarnessFootballClub {
  squad: HarnessFootballPlayer[];
}
/** One footballer with every club we know him at. */
export interface HarnessFootballPerson {
  name: string;
  nationality: string | null;
  position: string | null;
  /** `asked`: Tic Tac Toe has a list for this club, so his name can be typed for it. */
  clubs: Array<HarnessFootballPlayer & { id: string; club: string; country: string | null; asked: boolean }>;
}
export interface HarnessFootballPeople {
  people: HarnessFootballPerson[];
  more: boolean;
}
export interface HarnessFootballFault {
  id: string;
  title: string;
  priority: number;
  count: number;
  countBefore: number | null;
  cause: string;
  hurts: string;
  fix: string;
  examples: string[];
  status: 'open' | 'fixing' | 'fixed' | 'accepted';
  checkedAt: string;
  /** The count of each night, the oldest first. */
  history?: Array<{ day: string; count: number }>;
}
export interface HarnessFootballTest {
  id: string;
  title: string;
  ok: boolean;
  detail: string;
  /** Of one that is not ok: does it still ask for a person? Missing: this server does not say. */
  state?: 'new' | 'solved' | 'known' | 'off';
}
/** One night of the gap fixer: what it proved, and what it left alone. */
export interface HarnessFootballFixes {
  day: string;
  at: string;
  spentCents: number;
  limitCents: number;
  byFault: Array<{ fault: string; tried: number; fixed: number; held: number }>;
  samples: Array<{ id: string; fault: string; say: string; result: 'fixed' | 'held'; why: string }>;
}
export interface HarnessFootball {
  /** The gap fixer's nights, the newest first. */
  fixes?: HarnessFootballFixes[];
  /** The last test of a new copy, before the games may use it; null: none yet. */
  check?: { at: string; passed: boolean; tests: HarnessFootballTest[]; /** Jobs the watchman looked at. */ watch: HarnessFootballTest[]; /** The faults as counted in the new copy. */ counts?: Record<string, number> } | null;
  /** The newest first. */
  checks?: Array<{ at: string; passed: boolean }>;
  /** Null: no copy has come yet. */
  takenAt: string | null;
  /** `proven`: footballers whom a match sheet or two sources show at a club; `provenKnown`: those of them the games know. */
  totals: Partial<Record<'people' | 'known' | 'clubs' | 'links' | 'proven' | 'provenKnown', number>>;
  clubs: HarnessFootballClub[];
  faults: HarnessFootballFault[];
}

export type HarnessFixState = 'open' | 'fixing' | 'staging' | 'live';
interface HarnessJudged { judged: number; wrong: number }
export type HarnessAlphabet = 'latin' | 'georgian' | 'russian' | 'greek' | 'arabic';
/** How one game decides whether an answer is right, and what a check of real answers found. */
export interface HarnessAnswerCheck {
  id: string;
  name: string;
  /** The games of the live map it belongs to. */
  boxes: string[];
  kind: 'typed' | 'choice' | 'number' | 'none';
  health: 'good' | 'weak' | 'bad' | 'blind';
  how: string[];
  /** Typed answers read by hand: refused ones that were right, accepted ones that were wrong. */
  numbers: { refused: HarnessJudged | null; accepted: HarnessJudged | null; unclear: number } | null;
  /** Stored right answers read by hand. */
  keys: (HarnessJudged & { doubtful: number }) | null;
  /** Of right answers typed in an alphabet, the share accepted: by the rules players have, and by the next ones. */
  alphabets?: Array<{ alphabet: HarnessAlphabet; judged: number; live: number; next: number | null }>;
  note: string;
  causes: Array<{ what: string; fix: string; state: HarnessFixState }>;
  examples: Array<{ typed: string; question: string; verdict: string; why: string }>;
  checkedAt: string;
}
export interface HarnessAnswerChecks {
  /** Null: no check has been stored yet. */
  checkedAt: string | null;
  games: HarnessAnswerCheck[];
  /** What goes wrong across games, the worst first. */
  causes: Array<{ title: string; where: string; fix: string; state: HarnessFixState }>;
}

/** A text read as the games would read it. */
export interface HarnessTriedAnswer {
  ready: boolean;
  alphabet: Exclude<HarnessAlphabet, 'russian'> | 'cyrillic';
  /** Null: no right answer was given. */
  result: { accepted: boolean; why: 'name' | 'surname' | 'order' | 'first_name' | 'typo' | 'several' | 'other' | 'loading' | 'unknown'; answer: string; known: boolean } | null;
  men: Array<{ name: string; fame: number; why: 'name' | 'surname' | 'sound' | 'slip'; slips: number }>;
}

/** A game a typed answer can be tried in, by the game's own rules. */
export interface HarnessTrialGame {
  id: string;
  name: string;
  about: string;
}
export interface HarnessTrialTitle {
  id: string;
  /** Null: it can come up any day. */
  day: string | null;
  title: string;
}
export interface HarnessTrial {
  verdict: 'accepted' | 'refused' | 'unclear' | 'no_data' | 'not_ready';
  means: string | null;
  note: string;
  /** `total` null: the answers are worked out from facts. `answers`: the first of them. */
  question: HarnessTrialTitle & { kind: 'many' | 'closed' | 'one'; total: number | null; answers: string[] };
}

/** One turn of a game with the Answer Tester. */
export interface HarnessAnswerHunt {
  id: string;
  number: number;
  game: string;
  step: 'hunt' | 'check' | 'done' | 'failed';
  questions: number;
  /** Null until its answers were tried in the game. */
  result: { answers: number; accepted: number; refused: number; right: number; added: number } | null;
  error: string | null;
  at: string;
}
/** An answer a game refused. `forms`: the spellings refused; none when the answer itself was. */
export interface HarnessAnswerFind {
  id: string;
  game: string;
  question: string;
  day: string | null;
  answer: string;
  forms: string[];
  cause: 'spelling' | 'missing' | 'unknown_name' | 'no_data' | 'not_on_list' | 'other_answer';
  verdict: 'right' | 'wrong' | 'unsure';
  proved: boolean;
  source: string | null;
  quote: string | null;
  why: string;
  state: 'waiting' | 'added' | 'held' | 'undone' | 'closed';
  note: string;
  at: string;
  by: string | null;
}
export interface HarnessAnswerTesterAgent {
  slug: string;
  name: string;
  model: string;
  active: boolean;
  /** The one it works on now, or used last; `others`: how many it may move to when that one is full. */
  account: string | null;
  others: number;
  /** Used of the account's 5 hours and week, 0 to 1; null when not known now. */
  fiveHour: number | null;
  week: number | null;
  workingOn: string | null;
  since: string | null;
  queued: number;
  runsToday: number;
  failedToday: number;
  lastAt: string | null;
}

export interface HarnessAnswerTester {
  at: string;
  /** All HQ agents are paused. */
  paused: boolean;
  /** Georgia hours it starts new games in. */
  hours: { from: number; until: number };
  atOnce: number;
  agents: HarnessAnswerTesterAgent[];
  /** Since midnight in Georgia; `added` counts only what it added by itself. */
  today: { games: number; failed: number; answers: number; accepted: number; right: number; added: number };
  on: boolean;
  adds: boolean;
  perDay: number;
  /** `adds`: what can be written into the game here; nothing for a game that reads the football database. */
  games: Array<{ id: string; name: string; adds: Array<'spelling' | 'answer'> }>;
  hunts: HarnessAnswerHunt[];
  counts: Partial<Record<HarnessAnswerFind['state'], number>>;
}

/** What really came out for one game: a stored day, a live question, an added answer. Never what a job says of itself. */
export interface HarnessOutput {
  key: string;
  name: string;
  unit: [string, string];
  /** missing: today, or a day between two others, has no round. seen: only the last one is known. */
  state: 'missing' | 'ok' | 'full' | 'stopped' | 'person' | 'off' | 'seen';
  lastAt: string | null;
  have: number | null;
  want: number | null;
  waiting: number;
  waitingSince: string | null;
  since: string | null;
  why: string;
}
/** How much of one part of a game a checker has read. Null in a number: it could not be counted, or nobody reads the other languages there. */
export interface HarnessReadRow {
  key: string;
  game: string;
  name: string;
  unit: 'question' | 'day';
  live: number | null;
  english: number | null;
  languages: number | null;
  /** The oldest that nobody has read, when the game is read again, and when all of it is, as things go now. */
  oldest: string | null;
  turn: string | null;
  doneBy: string | null;
  why: string;
  bad: boolean;
}
/** `old`: the last count failed, and this is the one before. */
export interface HarnessReadsBoard { at: string; on: boolean; old?: boolean; rows: HarnessReadRow[] }
/** Stored days still to come that today's facts say are wrong. */
export interface HarnessHurtDay {
  game: string;
  label: string;
  day: string;
  version: string;
  /** The remake that stands now: what Undo takes back. */
  plan: string | null;
  what: string[];
  state: 'found' | 'asked' | 'done' | 'person' | 'gone';
  note: string;
  foundAt: string;
  canRemake: boolean;
  canUndo: boolean;
}
export interface HarnessHurtBoard {
  auto: boolean;
  /** Games nothing can be held against. */
  without: string[];
  /** `unseen`: puzzles of those days that could not be compared in full. An older server does not say. */
  games: Array<{ game: string; label: string; remake: boolean; lookedAt: string | null; days: number; unseen?: number; failed: boolean }>;
  /** With a mistake too, but not in the list. */
  more: number;
  days: HarnessHurtDay[];
}
/** gone, off: its question was deleted, or is not played. answer: what is right in one is wrong in the other. wording: the right answer reads differently. texts: other words in `languages`. unclear: the two cannot be compared. */
export type KickOffCopyFound = 'gone' | 'off' | 'answer' | 'wording' | 'texts' | 'unclear';
export type KickOffCopyMode = 'off' | 'dry' | 'on';
/** A copy in Kick Off that does not fit its question in the bank. `kept`: a person called it good, so it does not go out by itself. */
export interface KickOffCopy { id: string; questionId: string | null; found: KickOffCopyFound; says: string | null; languages: string[]; kept: boolean; ask?: boolean; foundAt: string | null; question: string }
export interface KickOffCopies {
  /** The numbers are not those of all copies yet; `says` tells how far it is. */
  counting: boolean;
  says: string;
  mode: KickOffCopyMode;
  /** So many go out by themselves in 24 hours, no more. */
  most: number;
  markedAt: string | null;
  /** Null: it never looked. */
  walk: { night: string; after: string; done: boolean } | null;
  /** It switched itself off. */
  stopped: { at: string; off: number; more: number } | null;
  off24: number;
  /** Live copies by what was found, also `same`, `alone` (never had a question) and `not looked at yet`. */
  counts: Array<{ found: string; kept: boolean; /** Marked Good once, nobody knows for which version: the daily check reads it, it does not go out. */ ask?: boolean; n: number }>;
  copies: KickOffCopy[];
  next: string | null;
  /** What the reader may do: keep copies and take them out, and move the switch. An older server does not say: then nothing. */
  can?: { decide: boolean; switch: boolean };
}
export interface KickOffCopyText { prompt: Record<string, string | undefined>; options: Array<{ text: Record<string, string | undefined>; right: boolean }> }
/** kept: with Keep it · person: against the checkers, or put back by hand · good: a Good mark in HQ. */
export interface KickOffCopyProtection { how: 'kept' | 'person' | 'good'; by: string }
/** One copy beside its question, as both are now. A decision about it is sent with `hash` and `revision`: the server refuses it for any other version. */
export interface KickOffCopyPair {
  id: string;
  enabled: boolean;
  hash: string;
  revision: string;
  /** A person kept this very version here: that can be taken back. */
  kept: boolean;
  /** What keeps it in the game now, and whose word that is. Null: nothing. An older server does not say. */
  protection?: KickOffCopyProtection | null;
  /** Null: the question was deleted. */
  bank: (KickOffCopyText & { status: string }) | null;
  copy: KickOffCopyText & { value: number | null; unit: Record<string, string | undefined> };
}
export interface HarnessOutputBoard {
  at: string;
  /** When the slow numbers were counted: what is still wanted, and the lists of names. */
  countedAt: string;
  paused: boolean;
  outputs: HarnessOutput[];
  seats: Array<{ id: string; name: string; provider: string; state: 'ok' | 'empty' | 'refused'; since: string | null; backAt: string | null; waiting: number }>;
  /** The list of names each game's new days are made with. `days`, `rooms`: stored on an older one, which they keep. `lacks`: these games have no list with all its names. */
  lists: { games: Array<{ key: string; name: string; kind: string; newest: string; days: number; rooms: number; wrong: boolean; byHand: boolean }>; unfinished: { id: string; at: string } | null; lacks?: { list: string | null; games: string[] } | null };
  /** What Telegram says too. */
  alarms: Array<{ key: string; name: string; level: 'red' | 'orange'; text: string }>;
}

export interface HarnessMakers {
  at: string;
  makers: HarnessMaker[];
}

/** One day of the check of refused answers, per game. */
export interface HarnessRefusedDay {
  day: string;
  game: string;
  refused: number;
  /** Read again by the check: right after all + really wrong + not sure. */
  judged: number;
  right: number;
  unsure: number;
  spentCents: number;
  // Null or missing on a day before every refusal was read (28 December 2026).
  different?: number | null;
  /** Of the right ones: the game accepts them now, or still refuses them. */
  fixed?: number | null;
  open?: number | null;
  /** Nobody could say who was meant: no wrong refusal. */
  unclear?: number | null;
  /** A random part read by outside readers, and how many of it were right. */
  sampled?: number | null;
  sampleRight?: number | null;
  /** Of the judged: read by one outside reader, by two. The others were clear from our own football database. */
  readOnce?: number | null;
  readTwice?: number | null;
  /** Why this game was not read that day. */
  notRead?: string;
}
/** What watches the checking itself, once a day. */
export interface HarnessRefusedChecks {
  day: string;
  wrongMen: number;
  wrongMenIn: number;
  tests: number;
  testsBroken: number;
  skipped: number;
  skippedRight: number;
  late: number;
  /** The random check over all games, each weighted by how many refusals it has: percent, with the range the true share lies in. */
  sample?: { days: number; read: number; wrong: HarnessRefusedShare; open: HarnessRefusedShare } | null;
  /** Games whose refused answers nobody collects yet. */
  notCollected?: Array<{ game: string; why: string }>;
  /** What went into the games by itself last night. */
  loads?: HarnessRefusedLoads | null;
}
export interface HarnessRefusedLoads {
  on: boolean;
  spellings: number;
  facts: number;
  undone: number;
  /** Proven, for another night. */
  waiting: number;
  note: string;
  items: Array<{ answer: string; means: string; game: string; state: 'in' | 'undone' | 'left out'; why: string }>;
}
export interface HarnessRefusedShare { share: number; low: number; high: number }
export interface HarnessRefusedAnswer {
  id: string;
  day: string;
  game: string;
  question: string;
  answer: string;
  /** How many times it was typed. */
  players: number;
  verdict: 'right' | 'wrong' | 'unsure';
  reason: string;
  cause: string;
  action: string;
  /** Who or what mends it. */
  owner?: string;
  state: 'found' | 'ready' | 'added' | 'held' | 'rejected';
  stateAt: string;
  stateBy: string | null;
}
/** Why right and unsure answers were refused: different answers, how often typed, and where they stand. */
export interface HarnessRefusedCause {
  cause: string;
  answers: number;
  typed: number;
  added: number;
  ready: number;
}
/** One thing players reported, a question or a whole match or day, and what became of it. */
export type HarnessWordClass = 'fact_or_question_wrong' | 'wrong_answer_accepted' | 'answer_refused' | 'translation' | 'picture_or_name' | 'app_fault' | 'unclear' | 'not_about_content';
export interface HarnessOutstandingReport {
  id: string;
  kind: string | null;
  /** The player's own words. Null: only a button, or forgotten after 90 days. */
  comment: string | null;
  at: string;
  /** What an AI made of it; empty: nobody has read it. */
  complaints: Array<{ class: string; english: string | null; name: string | null; language: string | null; why: string | null }>;
}
export interface HarnessReportedItem {
  game: string;
  shelf: string;
  itemId: string;
  kinds: string[];
  players: number;
  state: 'waiting' | 'asked' | 'out' | 'fine' | 'person' | 'gone';
  title: string;
  said: string;
  lastAt: string;
  /** The latest few. */
  comments: string[];
  /** Every report of it that nobody has answered, however many: `id` names it when a person closes it. Missing on an older server. */
  outstanding?: HarnessOutstandingReport[];
  /** What players wrote, thing by thing, by an AI that read it: what is open first. The sentence goes after 90 days. Missing on an older server. */
  complaints?: Array<{ class: HarnessWordClass; english: string | null; name: string | null; language: string | null; open: boolean }>;
  /** It is out of the game already, and only waits for what players say besides. Missing on an older server. */
  out?: boolean;
  /** Only where players' answers themselves look wrong (`strange`): how many chose our answer, the commonest other one, and any. */
  picked?: { right: number; wrong: number; all: number } | null;
  /** It is an item of ours that a Bad mark does something to. */
  canMark: boolean;
}
export interface HarnessReportedPage {
  total: number;
  page: number;
  pageSize: number;
  items: HarnessReportedItem[];
}
export interface HarnessPlayerReports {
  on: boolean;
  week: number;
  players: number;
  answersWaiting: number;
  oldTaken: number;
  states: Partial<Record<HarnessReportedItem['state'], number>>;
  spentCents: number;
  dayCents: number;
  /** Whether AIs read what players write; how many reports were closed in the last 30 days because they had nothing to do with our content; what the reading cost today, of at most how much; and what still waits to be read. Missing on an older server. */
  words?: { on: boolean; notAbout: number; spentCents: number; dayCents: number; unread: number; /** Different reports the AI was given today, to read once or twice, of how many; and only what was written since then is ever shown to it. */ reports: number; dayReports: number; since: string | null };
}
export interface HarnessRefused {
  days: HarnessRefusedDay[];
  answers: HarnessRefusedAnswer[];
  causes?: HarnessRefusedCause[];
  checks?: HarnessRefusedChecks[];
  totals: { refused: number; judged: number; right: number; unsure: number; spentCents: number; /** Wrong refusals a game still refuses: all, and by game. */ open?: number; openByGame?: Record<string, number>; states: Partial<Record<HarnessRefusedAnswer['state'], number>> };
  /** Missing on a server that does not take reports yet. */
  reports?: HarnessPlayerReports | null;
}

/**
 * GET /admin/harness/transfers. counted: the games accept him for the club and its league · missing: he has played there
 * and a game still refuses it · waits: no match yet · unsure: we cannot see whether he has played · unknown: not in our database.
 */
export type HarnessTransferState = 'counted' | 'missing' | 'waits' | 'unsure' | 'unknown';
export interface HarnessTransfer {
  id: string;
  name: string;
  from: string;
  to: string;
  league: string | null;
  kind: 'move' | 'loan';
  day: string | null;
  /** news: only the day of the story the list cites, not of the move. An older server does not say. */
  dayKind?: 'moved' | 'news' | null;
  games: number;
  state: HarnessTransferState;
  /** What he is not counted for, in words. */
  lacks: string[];
  firstSeen: string;
  countedAt: string | null;
}
export type HarnessTransferLeague = Record<HarnessTransferState, number> & { league: string | null; moves: number };
export interface HarnessTransfers {
  season: number | null;
  at: string | null;
  total: Record<HarnessTransferState, number> & { moves: number; newMoves: number; newlyCounted: number };
  leagues: HarnessTransferLeague[];
  /** The newest of what was asked for, not all. */
  moves: HarnessTransfer[];
}
/** GET /admin/harness/transfers/scout: what the Transfer Scout read on the web. `one_site`: neither a club or league nor two newspapers say it so far. */
export interface HarnessScoutMove {
  id: string;
  name: string;
  from: string;
  to: string;
  kind: 'move' | 'loan' | 'back';
  day: string | null;
  /** `counts`: a newspaper or broadcaster whose word counts next to another one's. */
  sources: Array<{ site: string; url: string; official: boolean; counts?: boolean }>;
  state: 'one_site' | 'confirmed';
  firstSeen: string;
  /** Whether the games count him there; null: the football database has not looked yet, or `unmatched` says why it cannot. */
  games: HarnessTransferState | null;
  unmatched: string;
}
export interface HarnessTransferScout {
  on: boolean;
  perDay: number;
  windowOpen: boolean;
  working: boolean;
  lastAt: string | null;
  sites: string[];
  today: { found: number; confirmed: number };
  moves: HarnessScoutMove[];
  /** Both readers found a match he played for the new club. */
  played: Array<{ name: string; to: string; match: string; url: string; at: string }>;
}
export interface HarnessTransfersQuery {
  league?: string;
  state?: HarnessTransferState;
  q?: string;
}

/** GET /admin/harness/content/made: every question and puzzle the agents wrote on a day (Georgia), and how far each one is. */
export type HarnessMadeState = 'moving' | 'live' | 'out' | 'person';
export type HarnessMadeStepKey = 'write' | 'facts' | 'quality' | 'languages' | 'game';
/** `now`: an agent is on it; `waits`: its turn, nobody is on it; `next`: later; `none`: this kind has no such step. */
export interface HarnessMadeStep {
  key: HarnessMadeStepKey;
  state: 'done' | 'now' | 'waits' | 'out' | 'next' | 'none';
  who: string;
  model: string;
  at: string | null;
  says: string;
}
export interface HarnessMadeItem {
  id: string;
  game: string;
  gameName: string;
  inKickOff: boolean;
  state: HarnessMadeState;
  at: string;
  shelf: string | null;
  item: HarnessShelfItem;
  steps: HarnessMadeStep[];
}
/** A question as players of one language read it, its answers in the order of the English ones. */
export interface HarnessMadeText {
  title: string;
  lines: HarnessShelfItem['lines'];
  note: string;
}
export interface HarnessMade {
  at: string;
  day: string;
  counts: Record<'all' | HarnessMadeState, number>;
  /** What is at each step this minute, whatever day it was written. */
  line: Record<HarnessMadeStepKey, number>;
  /** Who threw out the day's questions. `rule`: our own program. */
  out: Array<{ by: 'facts' | 'quality' | 'languages' | 'person' | 'rule' | 'nobody' | 'clip'; n: number }>;
  /** The last two weeks, newest first; a day without any is left out. `person`: waiting for a person (optional on older servers). */
  days: Array<{ day: string; n: number; live: number; out: number; person?: number }>;
  /** `moving`, `out`: missing on a server that does not tell them apart by game. `taken`: of the ones that passed, how many are in this very game, how many it takes in later, and how many are not for it. */
  games: Array<{ key: string; name: string; n: number; live: number; moving?: number; out?: number; taken?: { in: number; waits: number; not: number } }>;
  total: number;
  page: number;
  items: HarnessMadeItem[];
}
export interface HarnessMadeQuery { day?: string; state?: HarnessMadeState; game?: string; page?: number }

/** How often a country is shown a category: a normal chance, more, less, or never. */
export type CountryLevel = 'never' | 'less' | 'normal' | 'more' | 'most';
/** GET /admin/harness/countries: every country with its people. `counted`: days counted so far of the `days` asked for. */
export interface CountryList {
  at: string;
  from: string | null;
  to: string | null;
  counted: number;
  days: number;
  /** `share`: 0-1 of all people. `changed`: levels set. `orders`: still being made. `missing`: games with nothing yet (optional). The country "other" is everywhere else. */
  countries: Array<{ code: string; name: string; countries: string[]; people: number; share: number; changed: number; orders: number; missing?: number; making?: number }>;
}
export interface CountryOrder {
  id: string;
  about: string;
  category: string;
  game: string;
  wanted: number;
  made: number;
  live: number;
  out: number;
  status: 'planned' | 'writing' | 'done' | 'cancelled';
  by: string | null;
  at: string;
}
/** GET /admin/harness/countries/:market */
export interface CountryView {
  at: string;
  code: string;
  name: string;
  days: number;
  counted: number;
  people: number;
  share: number;
  /** `share`: 0-1 of this country's plays, `everyone`: the same in all countries. `why`: when `steer` is null, why nobody can choose what it shows. */
  games: Array<{ key: string; name: string; people: number; plays: number; share: number; everyone: number; steer: 'category' | null; why: string; changed: number }>;
  orders: CountryOrder[];
  /** The categories about this country. */
  own: Array<{ id: string; name: string; questions: number; /** Null: could not be read. */ inKickOff: boolean | null }>;
  /** What there is about it in each game. Null: everywhere else, or it could not be read. Not there: the server is older. */
  local?: CountryLocal | null;
}
/** `open`: Kick Off offers it. `filling`: too few questions there yet. `bank`: in use, but not in Kick Off. `off`: switched off. */
export interface CountryCategory {
  id: string;
  name: string;
  state: 'open' | 'filling' | 'bank' | 'off';
  /** In Kick Off, and in the question bank. */
  questions: number;
  bank: number;
  /** What it lacks before Kick Off can open it. */
  /** `checked` false: Kick Off has none of its questions yet and takes only those that pass its checks, so `questions` is the least it needs. */
  needs: { checked: boolean; questions: number; numbers: number; picture: boolean; names: boolean };
  /** Whether an order from this country can go to it. Null: could not be read. */
  takes: Record<'kick-off' | 'quiz', boolean> | null;
}
export interface CountryLocal {
  /** When it was read. `old`: it could not be read again since. */
  at: string;
  old: boolean;
  days: number;
  /** How many countries, and national teams, it stands for. */
  countries: number;
  teams: number;
  /** Null: could not be read. */
  categories: CountryCategory[] | null;
  /** Its categories in each quiz game, with the questions that game can deal. Null or not there: could not be read. */
  quiz?: Partial<Record<'free-kicks' | 'party-quiz' | 'daily-challenges', Array<{ id: string; name: string; questions: number }> | null>>;
  boards: number;
  packs: Array<{ name: string; footballers: number; /** Also for people who play in its language. */ languages: boolean }>;
  /** How many of the next `days` days have something about it. */
  ahead: Record<'grid-daily' | 'tenable' | 'football-race' | 'shared-player', number>;
}
interface CountryCounts { offered: number; picked: number; banned: number; answered: number; correct: number; plays: number }
export interface CountryRow extends CountryCounts {
  key: string;
  name: string;
  home: string | null;
  questions: number;
  level: CountryLevel;
  by: string | null;
  setAt: string | null;
  /** How often (0-1) a match between two people of this country offers it. */
  chance: number | null;
  people: number;
  everyone: CountryCounts;
  /** 'card': the one World Cup card, in every match. 'part': a category whose questions it can bring. */
  worldCup?: 'card' | 'part' | null;
  /** Whether an order for questions from this country can go to it. Null or not there: not known. */
  orderable?: boolean | null;
}
/** GET /admin/harness/countries/:market/games/:game. `offered`: how many categories one match offers. */
export interface CountryGame { at: string; code: string; key: string; name: string; days: number; counted: number; steer: 'category' | null; offered: number | null; rows: CountryRow[] }

/** What a person can ask for in one game. */
export interface ContentOffer {
  /** Null: nothing, and `says` tells why. */
  kind: 'questions' | 'people' | 'days' | null;
  order: 'kick-off' | 'quiz' | null;
  /** One and many: question, day, footballer. */
  unit: [string, string];
  amounts: number[];
  /** It takes words, or only a country. */
  words: boolean;
  /** The countries that can be chosen, with how many are left for each (null: no limit). Null: any country, or everybody. */
  markets: Array<{ market: string; left: number | null }> | null;
  says: string;
  /** What is asked for one country goes to its players alone: there is no category to choose. */
  alone?: boolean;
}
export interface AskedContent {
  id: string;
  kind: 'questions' | 'people' | 'days';
  game: string;
  market: string | null;
  about: string;
  category: string | null;
  unit: [string, string];
  wanted: number;
  made: number;
  ready: number;
  out: number;
  days: string[];
  /** Days a board is held for that is not in the game yet. */
  held: number;
  /** How many of its days are like any other: too little about the country was left. */
  plain: number;
  status: 'planned' | 'writing' | 'done' | 'cancelled';
  by: string | null;
  at: string;
}
/** GET /admin/harness/content/desk. `keeps`: how many days HQ keeps ready by itself; null when it does not fill the game's days. */
export interface ContentDesk { games: Record<string, { name: string; offer: ContentOffer; keeps: number | null }>; markets: Array<{ code: string; name: string }>; asked: AskedContent[] }
/** GET /admin/harness/countries/:market/asked. `peopleLately`: footballers were asked for in the last 14 days, also when the list stops before them. */
export interface CountryAsked { asked: AskedContent[]; peopleLately: boolean }
export interface AskContentBody { game: string; market: string | null; amount: number; about?: string; categoryId?: string; difficulty?: 'easy' | 'medium' | 'hard' | 'mixed' }
export interface AskCategory { id: string; name: string; home: string | null; only: boolean; questions: number }

/** GET /admin/question-checker: the question bank, answered blind by two agents every night. */
export interface QuestionCheckerNight {
  /** The date the night began on, in Tbilisi. */
  day: string;
  asked: number;
  off: number;
  back: number;
  planted: number;
  codex: number;
  claude: number;
  /** Why it switched itself off that night. */
  stopped: string | null;
  /** Rounds that came to nothing, and why the newest of them did. */
  failed: number;
  error: string | null;
}
export interface QuestionCheckerItem {
  id: string;
  /** Null when it has no English text. */
  prompt: string | null;
  category: string | null;
  reason: string | null;
  at: string;
}
/** A wording in English, with its options and the place of the right one. */
export interface QuestionCheckerText {
  prompt: string | null;
  options: string[];
  right: number;
}
/** `left`: what is still to do after a question was put back, as words to follow "but", or null. */
/** One question as a person may take it out: `why` says why not, `taken` who did and when (the undo names that very removal). */
export interface QuestionByHand { id: string; status: string; can: boolean; why: string | null; taken: { by: string; at: string } | null; version?: string; /** How Kick Off's copy reads, when it was asked for by the copy's id. */ reads?: { title: string; options: Array<{ text: string; right: boolean }> }; /** Whether Kick Off asks that copy now. */ copyOn?: boolean }
export interface QuestionPutBack {
  id: string;
  left: string | null;
}
export interface QuestionChecker {
  on: boolean;
  /** `stopped`: it switched itself off; `waiting`: on, but no round can start; `failing`: on, but its last round came to nothing. */
  state: 'off' | 'stopped' | 'waiting' | 'failing' | 'running';
  why: string | null;
  /** Whether the agent that repairs is active. */
  repairer: boolean;
  perNight: number;
  offPerNight: number;
  total: number;
  /** How many of them had their turn at least once (one with a picture is skipped and counts). */
  asked: number;
  /** Questions known to be wrong, mixed into every round. */
  tests: number;
  /** All of them; the lists below hold 200 at most. `person`: off and waiting for a person. */
  counts: { off: number; person: number; doubts: number; repaired: number };
  /** Of the planted questions of the last rounds (since it was switched on), how many each checker noticed; below the share `least` it stops. */
  noticed: { planted: number; codex: number; claude: number; least: number };
  nights: QuestionCheckerNight[];
  /** Taken off and not back. `repair`: writing, proposed (waits for both checkers), failed or person (waits for a person), null (not begun). */
  off: Array<QuestionCheckerItem & { repair: 'writing' | 'proposed' | 'failed' | 'person' | null; note: string | null }>;
  /** Still played: only one checker objects, again and again, or (`partly`) it is back, but Kick Off or a partner game still does not play it. */
  doubts: Array<QuestionCheckerItem & { partly: boolean }>;
  repaired: Array<{ id: string; before: QuestionCheckerText; after: QuestionCheckerText; category: string | null; note: string | null; source: string | null; at: string }>;
}

// ── What the content agents do and made (HQ → Content → Agents) ─────────────

export type HarnessWorkSort = 'plan' | 'write' | 'check' | 'translate';
export interface HarnessAgentWork {
  agent: string;
  /** The AI of its latest run. `standIn`: another one than it is set to. */
  model: string;
  standIn: boolean;
  now: Array<{ id: string; doing: string; game: string | null; since: string }>;
  queued: number;
  /** In the last 24 hours, the most first: "896", "questions checked". */
  made: Array<{ sort: HarnessWorkSort; n: number; word: string }>;
  failed: number;
  lastAt: string | null;
  /** Why its latest job failed; null when that one went well. */
  failing: string | null;
}
/** GET /admin/harness/agents/work. An agent with nothing in 24 hours is not in it. */
export interface HarnessAgentsWork { at: string; ageMs: number; hours: number; made: Record<HarnessWorkSort, number>; failed: number; agents: HarnessAgentWork[] }
export interface HarnessAgentOutput {
  id: string;
  at: string;
  game: string | null;
  /** The list Good and Bad are kept in; null when it is in none. */
  shelf: string | null;
  verdict: string;
  tone: 'good' | 'warn' | 'bad' | 'plain';
  why: string;
  item: HarnessShelfItem;
}
/** GET /admin/harness/agents/:slug/work, newest first. */
export interface HarnessAgentLatest { agent: string; outputs: HarnessAgentOutput[] }
