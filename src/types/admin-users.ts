import type { components, paths } from './api.generated';

export type AdminUsersListResponse = components['schemas']['AdminUsersListResponse'];
// `is_banned` is appended locally so the ban UI works before the OpenAPI spec is
// regenerated. Once the spec includes it, this intersection becomes a no-op.
// `game_ranks` likewise: it is absent from a backend that predates the per-game rank edit, and null while no ranked
// season is open.
export type AdminUserListItem = AdminUsersListResponse['items'][number] & {
  is_banned?: boolean;
  game_ranks?: AdminGameRanks | null;
};

/** The three main ranked games, each with its own rank for the season. */
export const ADMIN_RANK_GAMES = [
  { key: 'kickoff', label: 'Kickoff' },
  { key: 'tic_tac_toe', label: 'Tic Tac Toe' },
  { key: 'auction', label: 'Auction' },
] as const;
export type AdminRankGame = (typeof ADMIN_RANK_GAMES)[number]['key'];

/** A player's rank in one game this season: `rp` null = never played it; on the leaderboard only once `placed`. */
export interface AdminGameRank {
  rp: number | null;
  placement_played: number;
  placed: boolean;
}
export type AdminGameRanks = Record<AdminRankGame, AdminGameRank>;

/** The lowest and highest rank the backend accepts. */
export const ADMIN_RANK_MIN = 100;
export const ADMIN_RANK_MAX = 10_000;
export type AdminProgressionResult = components['schemas']['AdminProgressionResult'];
export type LeaderboardResetResponse = components['schemas']['LeaderboardResetResponse'];

export type AdminUsersListQuery =
  paths['/api/v1/admin/users']['get']['parameters']['query'];

export type AdminSetProgressionBody = NonNullable<
  paths['/api/v1/admin/users/{userId}/progression']['patch']['requestBody']
>['content']['application/json'] & {
  gameRanks?: Partial<Record<AdminRankGame, { mode: AdminEditMode; value: number }>>;
};

export type LeaderboardResetBody = NonNullable<
  paths['/api/v1/admin/leaderboard/reset']['post']['requestBody']
>['content']['application/json'];

/** Which currency/stat a single edit row targets. */
export type AdminEditField = 'xp' | 'rp' | 'coins';

/** How a single edit applies: set an absolute value or grant a delta. */
export type AdminEditMode = 'set' | 'delta';
