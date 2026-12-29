export type DeskLang = 'en' | 'ka';

export type PreviewScenario = 'normal' | 'empty' | 'quota' | 'check_failed' | 'stuck' | 'offline';

export type LocalGameKey = 'missingXi' | 'countdown' | 'careerPath' | 'moneyDrop' | 'ticTacToe';

export type CheckPointKey = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g';

export type CheckState = 'passed' | 'open' | 'failed';

export interface DeskCountry {
  code: string;
  name: string;
  nameKa: string;
  flag: string;
  ownerLive: boolean;
  shortGames: number;
}

export interface LocalNeed {
  id: string;
  country: string;
  game: LocalGameKey;
  gameName: string;
  gameNameKa: string;
  count: number;
  unit: string;
  unitKa: string;
  have: number;
  target: number;
  level: string;
  levelKa: string;
  why: string;
  whyKa: string;
  where: string;
  whereKa: string;
  ownerLive: boolean;
  priority: number;
  estUnits: number;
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
  game: LocalGameKey;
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

export type BatchStatus = 'live' | 'ready_off' | 'waiting_checks' | 'making' | 'blocked' | 'stuck';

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
  ready: number;
  live: number;
  daysLabel: string;
  daysLabelKa: string;
  plays: number;
  solveRate: number | null;
  refusedNote: string;
  refusedNoteKa: string;
}

export interface AgentInfo {
  name: string;
  provider: string;
  providerKa?: string;
  secondReader: string;
  isOn: boolean;
  status: 'idle' | 'working' | 'paused' | 'empty';
  currentTask: string | null;
  weeklyUsed: number;
  weeklyCapacity: number;
  weeklyLimit: number;
  resetsAt: string;
  resetsAtKa?: string;
  scope: string;
}

export interface LocalDeskData {
  takenAt: string;
  targetDays: number;
  alarmDays: number;
  agent: AgentInfo;
  countries: DeskCountry[];
  needs: LocalNeed[];
  reviewQueue: ReviewItem[];
  failedCheckItem: ReviewItem;
  madeSummary: {
    waitingChecks: number;
    readySwitchOff: number;
    liveDaysTotal: number;
    liveCountries: string[];
    blockedChecks: number;
  };
  madeBatches: MadeBatch[];
  stuckOrder: MadeBatch;
  planExamples: Record<string, Partial<Record<LocalGameKey, Array<{ en: string; ka: string }>>>>;
}

export interface PlannedOrder {
  prompt: string;
  countryCode: string;
  game: LocalGameKey;
  count: number;
  level: 'easy' | 'medium' | 'hard' | 'mixed';
  examples: Array<{ en: string; ka: string }>;
  question: {
    text: string;
    textKa: string;
    options: Array<{ id: string; label: string; labelKa: string }>;
  } | null;
  selectedOption: string | null;
  estUnits: number;
}
