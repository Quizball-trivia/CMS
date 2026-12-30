// The games as players meet them: the names of the Play page, and which games are not on it (web: useSeason3Cards.ts,
// playCatalog.ts). A game that is not there keeps working by link, but nobody has to look after it here.

const NAMES: Readonly<Record<string, string>> = {
  'zone-match': 'Kick Off', 'kick-off': 'Kick Off', ranked: 'Kick Off',
  'football-grid': 'Tic Tac Toe', 'tic-tac-toe': 'Tic Tac Toe', 'grid-daily': 'Daily Tic Tac Toe', 'daily-tic-tac-toe': 'Daily Tic Tac Toe',
  tenable: 'Top 10', darts501: 'Darts 501', darts: 'Darts 501', draft: 'Draft',
  conexiones: 'Connections', connections: 'Connections', codenames: 'Codenames',
  'football-race': 'Horserace', horserace: 'Horserace',
  pistas: 'Who Am I?', 'who-am-i': 'Who Am I?', minuto: 'What Minute?', minute: 'What Minute?',
  'shared-player': 'Played for Both', 'played-for-both': 'Played for Both',
  'dato-falso': 'Odd One Out', 'odd-one-out': 'Odd One Out',
  buscaminas: 'Minesweeper', minesweeper: 'Minesweeper',
  aproximado: 'Closest Wins', ultimo: 'Last Answer Standing',
  orshabatoba: 'Monday show', 'monday-show': 'Monday show',
  'partner-games': 'Partner games', 'party-quiz': 'Party quiz', 'daily-challenges': 'Daily challenges',
};
const NOT_SHOWN: ReadonlySet<string> = new Set(['free-kicks', 'squad-spin', 'true-or-false', 'road-to-goal', 'trivia-mines', 'higher-or-lower', 'imposter', 'football-logic', 'ultimo', 'weekend-league', 'ranked']);

/** Games that ask another game's questions: they stand under that game and are not counted. */
const SAME_AS: Readonly<Record<string, string>> = { friendly: 'zone-match', 'party-quiz': 'zone-match' };

export const isShown = (key: string): boolean => !NOT_SHOWN.has(key);
export const playName = (g: { key: string; name: string }): string => NAMES[g.key] ?? g.name;
/** Pure: the games players can open, by the names they know. */
export const shownGames = <T extends { key: string; name: string }>(games: readonly T[]): T[] => games.filter((g) => isShown(g.key)).map((g) => ({ ...g, name: playName(g) }));
export const hiddenGames = <T extends { key: string; name: string }>(games: readonly T[]): T[] => games.filter((g) => !isShown(g.key));
/** Pure: the games that are counted, each with those that ask its questions. The same number stands everywhere. */
export function ownGames<T extends { key: string; sameAs?: string | null }>(games: readonly T[]): Array<{ game: T; also: T[] }> {
  const asks = (g: T) => g.sameAs ?? SAME_AS[g.key];
  return games.filter((g) => !games.some((x) => x.key === asks(g))).map((game) => ({ game, also: games.filter((x) => asks(x) === game.key) }));
}
/** Pure: "a, b and c". */
export const listed = (names: readonly string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
