// What the Full flow view says about each step and each game: how it works now and what is agreed to come. Live states
// come from HQ; this is only the text. When a part goes live, change it here in the same pull request.

/** works: runs by itself. partly: runs, with a hole. building: not running yet. */
export type StepState = 'works' | 'partly' | 'building';

export type FlowStepKey = 'read' | 'database' | 'gaps' | 'fix' | 'gate' | 'build' | 'check' | 'publish' | 'judge' | 'learn';

export interface FlowStep {
  key: FlowStepKey;
  title: string;
  /** The same in two or three words, for the drawing. */
  short: string;
  /** Who does it. */
  by: 'code' | 'ai' | 'both';
  when: string;
  /** What happens, in one or two sentences. */
  does: string;
  state: StepState;
  /** What is missing today, and what closes it. */
  gap: string | null;
  /** Makers outside HQ's agents that do it (ids of harness.makers). */
  makers: string[];
}

export const FLOW_STEPS: readonly FlowStep[] = [
  {
    key: 'read', title: 'Read new facts', short: 'Read facts', by: 'code', when: 'Every night', state: 'partly',
    does: 'Readers collect results, line-ups, careers and leagues from sources that allow it.',
    gap: "This season's squads and market values are missing: the site they came from refuses our computers. We now have permission from Transfermarkt and Sportmonks; the access itself still has to be set up.",
    makers: ['squad-reader', 'world-careers', 'old-careers', 'world-leagues', 'league-pages', 'georgian-sheets', 'regional-archives', 'german-goals', 'match-archives'],
  },
  {
    key: 'database', title: 'Put them in one football database', short: 'One database', by: 'code', when: 'Every day at 05:30', state: 'works',
    does: 'Code builds a new copy: who played where and when, with the source of each fact. The old copy stays until the new one passes its checks.',
    gap: null, makers: ['career-store', 'kickoff-numbers'],
  },
  {
    key: 'gaps', title: 'Find what is missing or wrong', short: 'Find gaps', by: 'code', when: 'Every night', state: 'building',
    does: 'Code counts missing footballers, clubs stored twice, thin squads and facts with only one source, and compares every game’s lists with the database. A watchman looks at whether each nightly job really brought something.',
    gap: 'Built and tested: it counts 19 kinds of fault in under a minute. It starts after your yes.', makers: ['facts-gaps', 'facts-watch', 'footballer-matching'],
  },
  {
    key: 'fix', title: 'Fix the worst gaps, then check the fix', short: 'Fix gaps', by: 'ai', when: 'Every night', state: 'building',
    does: 'An AI takes the gaps players meet most and looks for proof on pages. An AI of another maker looks at the same gap without seeing the answer. A fact needs two separate sources.',
    gap: 'Built and tested. It starts after your yes. It may spend at most $5 a day; when the money is used up it stops until the next day.', makers: ['facts-fixer'],
  },
  {
    key: 'gate', title: 'Let only a better copy through', short: 'Safety gate', by: 'code', when: 'After every rebuild', state: 'building',
    does: 'Code tests the new copy: facts we know are true must still be true, no club may lose many footballers, and yesterday’s right answers must stay right. If one test fails, yesterday’s copy stays.',
    gap: 'Built and tested: eight tests. They stopped the first repaired copy and passed the second. They start after your yes; until then the nightly rebuild has only basic checks.', makers: ['facts-gate'],
  },
  {
    key: 'build', title: 'Build each game’s content', short: 'Build rounds', by: 'both', when: 'Every day, two weeks ahead', state: 'partly',
    does: 'Every game has one recipe: what a round looks like, which facts it needs, how hard it is. Code picks the facts. AI only writes words.',
    gap: 'Some games are filled this way. The rest still wait for a person to run a script; the table below shows which.',
    makers: ['sky-shot-builder', 'sky-shot-days', 'squad-spin-lists-prod', 'squad-spin-lists-staging', 'ttt-morning', 'ttt-difficulty', 'old-question-line', 'hand-days', 'hand-pools', 'hand-goals', 'hand-ttt', 'hand-auction', 'hand-show'],
  },
  {
    key: 'check', title: 'Check it and write all 12 languages', short: 'Check, 12 languages', by: 'ai', when: 'Before anything goes out', state: 'partly',
    does: 'Code proves the answer from the stored facts. Two AIs of different makers answer it blind and must agree. Then all 12 languages are written and checked.',
    gap: 'The question lines do this. Content loaded by hand skips part of it.', makers: ['hand-translate', 'hand-old-facts'],
  },
  {
    key: 'publish', title: 'Publish and keep stock', short: 'Publish', by: 'code', when: 'By itself', state: 'partly',
    does: 'What passed goes live. An alarm comes when a game has less than 14 days left or a job stops.',
    gap: 'Games made by hand do not refill themselves after the alarm.', makers: ['stock-alarm', 'match-proof', 'ttt-pages', 'ttt-refusals', 'squad-spin-price-prod', 'goal-video-check'],
  },
  {
    key: 'judge', title: 'Judge what players answer', short: 'Judge answers', by: 'both', when: 'On every answer', state: 'partly',
    does: 'On the list: right. Clearly somebody else: wrong. Not known: Tic Tac Toe, Sky Shot and the Monday show can look it up at once.',
    gap: 'On the live site every game still reads names in its own way, so some right answers are refused. One shared name reader replaces them; it is on staging. The look-up of unknown answers was switched off on 24 December, so what our lists miss is refused.', makers: ['live-answer-check', 'judge-test'],
  },
  {
    key: 'learn', title: 'Learn from refused answers', short: 'Learn from refusals', by: 'both', when: 'Every morning', state: 'partly',
    does: 'Yesterday’s refused answers are read again. An answer that two separate sources prove goes into the game, and becomes a test for good.',
    gap: 'The new step is written and has read seven days. Its daily run and the loading start after your yes.', makers: ['refused-answers', 'typed-answer-check', 'sky-shot-learner'],
  },
];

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
