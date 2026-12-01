import type { LeaderboardPrizesRequest } from './contract';

type Prize = LeaderboardPrizesRequest['prizes'][number];

/** Why a list of leaderboard prizes cannot be shown, or null (the API's own rule,
 *  which its JSON Schema cannot say): each range the right way round, in rank
 *  order, none overlapping. */
export function prizesProblem(prizes: readonly Prize[]): string | null {
  for (const [i, p] of prizes.entries()) {
    if (p.toRank < p.fromRank) return `prize ${i + 1}: its last place is before its first`;
    const prev = prizes[i - 1];
    if (prev && p.fromRank <= prev.toRank) return `prize ${i + 1}: its places overlap the one before or come before it`;
  }
  return null;
}
