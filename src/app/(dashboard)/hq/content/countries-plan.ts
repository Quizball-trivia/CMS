import type { CountryGame, CountryLevel, CountryRow } from '@/types';

// The counting part of HQ → Content → Countries. Pure; countries.tsx draws it.

/** Pure: the answer as it will be once the server has it (its chances come with its reply). */
export const withLevel = (game: CountryGame, keys: readonly string[], level: CountryLevel): CountryGame => ({
  ...game, rows: game.rows.map((r) => (keys.includes(r.key) ? { ...r, level, by: null, setAt: level === 'normal' ? null : game.at, chance: null } : r)),
});

/** Under this many offers or plays a share says nothing. */
const ENOUGH = 20;
export interface Liking {
  /** 0-1; null: too few to say. */
  here: number | null;
  everyone: number | null;
  /** What `here` counts: of the times it was offered, or of all plays of the game. */
  of: 'offers' | 'plays';
}
/** Pure: how much a country likes a category. Where players choose, how often they choose it; else its share of the plays. */
export function likingOf(row: CountryRow, all: Pick<CountryGame, 'rows'>): Liking {
  const offers = all.rows.some((r) => r.offered > 0);
  const sum = (pick: (r: CountryRow) => number) => all.rows.reduce((t, r) => t + pick(r), 0);
  const part = (a: number, b: number) => (b >= ENOUGH ? a / b : null);
  return offers
    ? { here: part(row.picked, row.offered), everyone: part(row.everyone.picked, row.everyone.offered), of: 'offers' }
    : { here: part(row.plays, sum((r) => r.plays)), everyone: part(row.everyone.plays, sum((r) => r.everyone.plays)), of: 'plays' };
}

export type RowOrder = 'liked' | 'played' | 'wrong' | 'questions';
/** Pure: the rows of a game in the order asked for; what cannot be told yet comes last. */
export function inOrder(game: Pick<CountryGame, 'rows'>, by: RowOrder): CountryRow[] {
  const of: Record<RowOrder, (r: CountryRow) => number | null> = {
    liked: (r) => likingOf(r, game).here,
    played: (r) => Math.max(r.plays, r.picked),
    wrong: (r) => (r.answered >= ENOUGH ? 1 - r.correct / r.answered : null),
    questions: (r) => -r.questions,
  };
  return [...game.rows].sort((a, b) => (of[by](b) ?? -Infinity) - (of[by](a) ?? -Infinity) || a.name.localeCompare(b.name));
}

/** Pure: a share as a person says it: 0.341 is 34 of 100. */
export const ofHundred = (share: number): string => (share > 0 && share < 0.005 ? 'under 1' : String(Math.round(share * 100)));

/** Pure: is it clearly more, or clearly less, than everywhere? */
export function against(here: number | null, everyone: number | null): 'more' | 'less' | 'same' {
  if (here === null || everyone === null) return 'same';
  if (here >= everyone * 1.25 && here - everyone >= 0.02) return 'more';
  if (here <= everyone * 0.75 && everyone - here >= 0.02) return 'less';
  return 'same';
}

/** Pure: how often a category nobody touched comes up, as most of them do; null where it is not known. */
export function usualChance(game: Pick<CountryGame, 'rows'>): number | null {
  const all = game.rows.flatMap((r) => (r.level === 'normal' && !r.worldCup && r.chance !== null ? [r.chance] : [])).sort((a, b) => a - b);
  return all.length ? all[Math.floor(all.length / 2)]! : null;
}

/** The other quiz games are one line on the page of a country; questions for them are asked for under this one. */
export const askIn = (game: string): string => (game === 'quiz' ? 'party-quiz' : game);
