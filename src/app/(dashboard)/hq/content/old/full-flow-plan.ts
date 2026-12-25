// What the old Full flow view says about each game: what is agreed to come. The steps themselves are the ones of the new
// page (../full-flow-plan), so both pages say the same.

import type { FlowStepKey } from '../full-flow-plan';

/** What a game will be made from once it is on the shared line, in the order the games move. */
export const RECIPES = [
  { key: 'facts', title: 'Made by code from the football database', note: 'No AI writes the answers, so they cannot be made up. These games move first.' },
  { key: 'lists', title: 'Complete lists', note: 'Code collects the full list of right answers, AI checks that nobody is missing.' },
  { key: 'written', title: 'Written from facts', note: 'AI writes the words from stored facts and pages it has read. Two others check it blind.' },
  { key: 'media', title: 'Pictures and video', note: 'A person still looks at each one.' },
] as const;
export type RecipeKey = (typeof RECIPES)[number]['key'];

export const GAME_PLAN: Readonly<Record<string, { recipe: RecipeKey; goal: string }>> = {
  'football-grid': { recipe: 'facts', goal: 'Code picks clubs and countries with enough shared footballers and takes every answer from the database' },
  'grid-daily': { recipe: 'facts', goal: 'One of the same boards each day' },
  conexiones: { recipe: 'facts', goal: 'Code picks four groups that share exactly one thing and proves that no footballer fits two' },
  'shared-player': { recipe: 'facts', goal: 'Code picks club pairs and lists everyone who played for both' },
  'dato-falso': { recipe: 'facts', goal: 'Four true facts from the database and one that code proves false' },
  buscaminas: { recipe: 'facts', goal: 'Code picks who fits the condition and who clearly does not' },
  darts501: { recipe: 'facts', goal: 'Code counts goals and matches from the database' },
  'squad-spin': { recipe: 'facts', goal: 'The answer lists follow the database every night' },
  'name-chain': { recipe: 'facts', goal: 'Code draws a starting footballer who leaves enough names to go on' },
  draft: { recipe: 'facts', goal: 'Code draws the league, years and formation' },
  'football-race': { recipe: 'facts', goal: 'Code picks four teams from tournament results' },
  minuto: { recipe: 'facts', goal: 'Code picks goals from match sheets, a second source confirms the minute' },
  aproximado: { recipe: 'facts', goal: 'Code counts the number in the database' },
  duels: { recipe: 'facts', goal: 'Rounds from the same recipes as the daily games' },
  tenable: { recipe: 'lists', goal: 'Code ranks the ten from the database or an official table' },
  'sky-shot': { recipe: 'lists', goal: 'The full answer list comes from the database first, AI looks for who is missing' },
  'zone-match': { recipe: 'written', goal: 'AI writes from an article it has read, wrong options are proven wrong' },
  ranked: { recipe: 'written', goal: 'The same question line' },
  friendly: { recipe: 'written', goal: 'The same question line' },
  'daily-challenges': { recipe: 'written', goal: 'The same question line instead of the old one' },
  'party-quiz': { recipe: 'written', goal: 'The same question line' },
  'free-kicks': { recipe: 'written', goal: 'The same question line' },
  'weekend-league': { recipe: 'written', goal: 'The same question line, when it comes back' },
  'partner-games': { recipe: 'written', goal: 'The same question line' },
  orshabatoba: { recipe: 'written', goal: 'A pack from the same line, a person approves the show' },
  pistas: { recipe: 'written', goal: 'Ten facts per footballer from the database, AI words the clues' },
  auction: { recipe: 'written', goal: 'Career facts from the database, AI words the clues' },
  codenames: { recipe: 'written', goal: 'Word boards only: a list of football words in each language, code deals a new daily board two weeks ahead' },
  'guess-the-goal': { recipe: 'media', goal: 'Code finds goals with footage we may use, a person approves the clip' },
};

/** The three ways something goes wrong, and the steps each one passes when the whole flow runs. */
export const REPAIRS: ReadonlyArray<{ key: string; title: string; steps: ReadonlyArray<{ at: FlowStepKey; does: string }> }> = [
  {
    key: 'missing', title: 'A footballer is missing', steps: [
      { at: 'gaps', does: 'The nightly count finds the gap, or a player types the name' },
      { at: 'fix', does: 'An AI finds proof on two separate sources; a second AI checks without seeing the first' },
      { at: 'gate', does: 'The new copy is tested before anything uses it' },
      { at: 'database', does: 'The footballer enters the one database' },
      { at: 'judge', does: 'Every game knows the name the next morning' },
    ],
  },
  {
    key: 'refused', title: 'A right answer was refused', steps: [
      { at: 'judge', does: 'The answer is kept with its question' },
      { at: 'learn', does: 'The next morning a reader finds that it was right' },
      { at: 'gate', does: 'It must be proven, and it joins the tests, so it cannot come back' },
      { at: 'database', does: 'The name or the fact is added, for every game at once' },
    ],
  },
  {
    key: 'wrong', title: 'A question is wrong', steps: [
      { at: 'learn', does: 'A check, a player’s report or a changed fact points to it' },
      { at: 'publish', does: 'It leaves the game at once' },
      { at: 'build', does: 'It is written again from stored facts' },
      { at: 'check', does: 'Two AIs answer it blind; then all 12 languages are checked' },
      { at: 'publish', does: 'It returns, or stays out for good' },
    ],
  },
];
