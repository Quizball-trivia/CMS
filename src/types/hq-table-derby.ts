// GET /admin/hq/partners/table-derby — Table Derby's dashboard for HQ → Partners, from the counts the backend syncs
// from Table Derby's database: integers per Georgia day, no player data; today every 5 minutes, every day every 30.
// A null figure is one not known for every day it covers: shown as "—", never as a smaller number.

export type TableDerbyGame = 'statSniper' | 'footballLogic' | 'putInOrder' | 'careerPath';

export interface TableDerbyDailyCounts {
  attempts: number;
  completed: number;
}

export interface TableDerbyDailies extends TableDerbyDailyCounts {
  games: Record<TableDerbyGame, TableDerbyDailyCounts>;
}

export interface TableDerbyPeriod {
  fromDay: string;
  toDay: string;
  /** Unique people who played in the period. */
  players: number | null;
  newPlayers: number | null;
  matchesSettled: number | null;
  matchesCreated: number | null;
  matchesVoided: number | null;
  dailies: TableDerbyDailies | null;
  practiceRuns: number | null;
}

export interface TableDerbyDay {
  day: string;
  activePlayers: number;
  newPlayers: number;
  matchesSettled: number;
  matchesCreated: number | null;
  matchesVoided: number | null;
  dailies: TableDerbyDailies | null;
  practiceRuns: number | null;
}

export interface HqTableDerby {
  timezone: 'Asia/Tbilisi';
  /** The latest synced Georgia day: today unless the sync has fallen behind. Null before the first sync. */
  day: string | null;
  countsUpdatedAt: string | null;
  detailUpdatedAt: string | null;
  totalUsers: number | null;
  today: TableDerbyPeriod | null;
  last7Days: TableDerbyPeriod | null;
  last30Days: TableDerbyPeriod | null;
  /** The last 30 days, oldest first; a day never synced is absent. */
  days: TableDerbyDay[];
}
