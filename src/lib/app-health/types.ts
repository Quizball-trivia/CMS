/** Answers of /admin/analytics/app-health (backend app-health.schemas.ts). */
export type AppHealthRange = '24h' | '7d' | '30d';
export type AppPlatform = 'ios' | 'android';
export type ProblemState = 'new' | 'open' | 'fixed' | 'came_back' | 'ignored';
export type ProblemStateFilter = 'active' | 'all' | ProblemState;

/** [ms since the session started, kind, name, extra?] */
export type AppStep = (string | number)[];

export interface AppHealthFilters { range: AppHealthRange; platform?: AppPlatform; version?: string; includeTest: boolean }
export interface Named { name: string; count: number }

export interface AppHealthOverview {
  from: string; computedAt: string; sessions: number; players: number; sessionsWithCrash: number; playersWithCrash: number;
  crashFreeSessions: number | null; crashFreePlayers: number | null; averageSessionSeconds: number | null;
  days: { day: string; sessions: number; sessionsWithCrash: number; problems: Record<string, number> }[];
  worstScreens: { screen: string; opens: number; problems: number; deadTaps: number; angryTaps: number; badRequests: number }[];
  topScreens: { screen: string; opens: number }[];
  topButtons: { screen: string; button: string; taps: number }[];
  versions: { version: string; sessions: number; sessionsWithCrash: number }[];
}

export interface ProblemGroup {
  fingerprint: string; state: ProblemState; stateAt: string | null; kind: string; fatal: boolean; name: string; message: string;
  count: number; players: number; firstSeen: string; lastSeen: string; platforms: Named[]; versions: Named[]; phones: Named[]; screens: Named[];
}
export interface ProblemGroupsPage { total: number; groups: ProblemGroup[] }

export interface ProblemOccurrence {
  id: string; at: string; fatal: boolean; name: string; message: string; stack: string; screen: string; trail: AppStep[];
  info: Record<string, string | number | boolean>; sessionId: string | null; sessionStartedAt: string | null; install: string;
  userId: string | null; nickname: string | null; platform: string; os: string | null; model: string | null; memoryMb: number | null;
  graphics: string | null; appVersion: string; build: string | null; update: string | null; test: boolean;
}
export interface ProblemGroupDetail extends ProblemGroup { days: { day: string; count: number }[]; occurrences: ProblemOccurrence[] }

export interface AppSession {
  id: string; install: string; userId: string | null; nickname: string | null; platform: string; os: string | null; model: string | null;
  memoryMb: number | null; appVersion: string; build: string | null; update: string | null; locale: string | null; graphics: string | null;
  test: boolean; country: string | null; startedAt: string; lastAt: string; screens: number; taps: number; deadTaps: number;
  angryTaps: number; events: number; problems: number; crashed: boolean;
}
export interface AppSessionsPage { sessions: AppSession[]; next: { before: string; beforeId: string } | null }
export interface SessionProblem { id: string; fingerprint: string; kind: string; fatal: boolean; name: string; message: string; screen: string; test: boolean; at: string }
export interface AppSessionDetail { session: AppSession; steps: AppStep[]; stepsExpired: boolean; stepsCut: boolean; problems: SessionProblem[]; problemsCut: boolean }

export interface AppSessionsQuery { user?: string; install?: string; problems: boolean; platform?: AppPlatform; version?: string; includeTest: boolean }
