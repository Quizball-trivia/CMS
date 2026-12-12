// Types for what is left of the old HQ: the product analytics, and the departments the sidebar groups the CMS by.

/** The departments of the company; the sidebar has one group per department. */
export type HqDepartmentKey = 'content' | 'games' | 'competitions' | 'marketing' | 'partners' | 'investors';

export interface HqAnalyticsBreakdown {
  quizball: number;
  members: number;
  guests: number;
  freecroco: number;
  tableDerby: number;
}

export interface HqAnalytics {
  engine?: 'clickhouse';
  generatedAt: string;
  days: number;
  series: Array<{ date: string; newUsers: number; activePlayers: number; matches: number }>;
  actives: {
    dau: number;
    wau: number;
    mau: number;
    breakdown?: {
      dau: HqAnalyticsBreakdown;
      wau: HqAnalyticsBreakdown;
      mau: HqAnalyticsBreakdown;
    };
  };
  /** All platforms combined in usersInclPartners = registeredUsers (Quizball) + freecrocoUsers + tableDerbyUsers. */
  totals: {
    registeredUsers: number;
    freecrocoUsers?: number;
    tableDerbyUsers?: number;
    usersInclPartners?: number;
  };
  /** Table Derby's latest synced counts; its actives are in `actives` only when inActives (its day is today). */
  tableDerby?: {
    day: string;
    updatedAt: string;
    totalUsers: number;
    dau: number;
    wau: number;
    mau: number;
    inActives: boolean;
  } | null;
  modes: Array<{ mode: string; matches: number; share: number }>;
  /** Top modes + 'other' per day: `{ date, [mode]: count }`. */
  modesByDay: Array<{ date: string } & Record<string, number | string>>;
  modeLabels: Record<string, string>;
  /** Top 30 by players. */
  countries: Array<{ country: string; players: number; registered: number }>;
  /** Players / registered users across ALL countries (before the top-30 cut), for true shares. */
  countriesTotalPlayers: number;
  countriesTotalRegistered: number;
  /** Shares 0–1; null while the window hasn't elapsed. */
  retention: Array<{ cohortStart: string; size: number; d1: number | null; d7: number | null; d30: number | null }>;
}

/** The main numbers at the top of the HQ home page. */
export interface HqMainNumbers {
  engine?: 'clickhouse';
  generatedAt: string;
  /** Unique visitors ever; `since` is the first day counted. 'own' is our own tracking, which holds less history than PostHog. Null when neither could be read. */
  visitors: { total: number; since: string | null; source: 'posthog' | 'own' } | null;
  /** Players and guests who played at least one game, from `since`. */
  played: { total: number; since: string | null };
  registered: number;
  active: { last30Days: number; last7Days: number; last24Hours: number };
  /** The ten countries with the most registered players; `played` is ever, `active30` the last 30 days. */
  countries: Array<{ country: string; registered: number; played: number; active30: number }>;
  countriesCount: number;
  /** Registered players with no country on the account. */
  noCountry: number;
}

export type HqPosthog =
  | { connected: false }
  | {
      connected: true;
      engine?: 'clickhouse';
      generatedAt?: string;
      source?: 'own' | 'posthog';
      visitorsByDay: Array<{ date: string; visitors: number; pageviews: number }>;
      topCountries: Array<{ country: string; visitors: number }>;
      topReferrers: Array<{ source: string; visitors: number }>;
      topPages: Array<{ path: string; views: number }>;
      funnel: { visitors: number; signups: number; firstMatch: number };
      error?: undefined;
    }
  /** Configured, but query failed this time. */
  | { connected: true; error: string };
