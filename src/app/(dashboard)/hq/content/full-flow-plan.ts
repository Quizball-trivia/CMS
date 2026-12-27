// What The loop says about each step: how it works now and what is missing. Live states come from HQ; this is only the text. When a part goes live, change it here in the same pull request.

/** works: runs by itself. partly: runs, and what it lacks is being fixed. building: waits for the owner. */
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
    key: 'read', title: 'Read new facts', short: 'Read facts', by: 'both', when: 'Every day and night', state: 'partly',
    does: 'Readers collect results, line-ups, careers and leagues from sources that allow it. The Transfer Scout reads this season’s moves in the news.',
    gap: 'Full line-ups after 6 July 2026 and new market values: our source refuses us. Since 27 December 2026 a reader takes this season’s club pages instead. A paid source with everything costs €99 a month.',
    makers: ['season-pages', 'squad-reader', 'world-careers', 'old-careers', 'world-leagues', 'league-pages', 'georgian-sheets', 'regional-archives', 'german-goals', 'match-archives', 'transfer-watcher'],
  },
  {
    key: 'database', title: 'Put them in one football database', short: 'One database', by: 'code', when: 'Every day at 05:30', state: 'works',
    does: 'Code builds a new copy: who played where and when, with the source of each fact. Second teams, youth teams and women’s teams stay apart from the club. The old copy stays until the new one passes its checks.',
    gap: null, makers: ['career-store', 'kickoff-numbers'],
  },
  {
    key: 'gaps', title: 'Find what is missing or wrong', short: 'Find gaps', by: 'code', when: 'Every day at 06:30', state: 'works',
    does: 'Code counts missing footballers, clubs stored twice, thin squads and facts with only one source, and compares every game’s lists with the database. A watchman looks at whether each nightly job really brought something.',
    gap: null, makers: ['facts-gaps', 'facts-watch', 'football-copy', 'footballer-matching'],
  },
  {
    key: 'fix', title: 'Fix the worst gaps, then check the fix', short: 'Fix gaps', by: 'ai', when: 'Every night', state: 'building',
    does: 'An AI takes the gaps players meet most and looks for proof on pages. An AI of another maker looks at the same gap without seeing the answer. A fact needs two separate sources. Clubs, transfers and spellings are already repaired by jobs without AI.',
    gap: 'The AI part is built and tested, but not started: its computer needs its own login to both AIs. It may spend at most $5 a day.', makers: ['facts-fixer'],
  },
  {
    key: 'gate', title: 'Let only a better copy through', short: 'Safety gate', by: 'code', when: 'After every rebuild', state: 'works',
    does: 'Code tests the new copy: facts we know are true must still be true, no footballer or club may get lost, and no kind of mistake may grow. If one test fails, yesterday’s copy stays and a person looks at it.',
    gap: null, makers: ['facts-gate'],
  },
  {
    key: 'build', title: 'Build each game’s content', short: 'Build rounds', by: 'both', when: 'Every day, weeks ahead', state: 'partly',
    does: 'Every game has one recipe: what a round looks like, which facts it needs, how hard it is. Code picks the facts. AI only writes words.',
    gap: 'Guess the Goal: a maker is being built. New boards for Tic Tac Toe and new spins for Squad Spin still come from a person; there are enough of both.',
    makers: ['sky-shot-builder', 'sky-shot-days', 'darts-days', 'auction-keeper-prod', 'auction-values-weekly', 'auction-values-monthly', 'ttt-difficulty', 'ttt-labels', 'kickoff-labels', 'old-question-line', 'hand-days', 'hand-pools', 'hand-goals', 'hand-ttt', 'hand-auction', 'hand-show'],
  },
  {
    key: 'check', title: 'Check it and write all 12 languages', short: 'Check, translate', by: 'ai', when: 'Before anything goes out', state: 'partly',
    does: 'Code proves the answer from the stored facts. Two different AIs answer it blind and must agree. Then all 12 languages are written and checked.',
    gap: 'Football Draft, Codenames and Horserace have no check before players see them. What a person loads skips some checks.', makers: ['hand-translate', 'hand-old-facts'],
  },
  {
    key: 'publish', title: 'Publish and keep stock', short: 'Publish', by: 'code', when: 'By itself', state: 'partly',
    does: 'What passed goes live. An alarm comes when a game has less than 14 days left or a job stops.',
    gap: 'Guess the Goal still waits for a person. The Monday show does so on purpose.', makers: ['sky-shot-live', 'stock-alarm', 'match-proof', 'ttt-pages', 'ttt-refusals', 'squad-spin-price-prod', 'goal-video-check'],
  },
  {
    key: 'judge', title: 'Judge what players answer', short: 'Judge answers', by: 'both', when: 'On every answer', state: 'partly',
    does: 'On the list: right. Not on the list: wrong. In Tic Tac Toe and Longshot an AI looks up an unknown answer at once. Most games keep the answer, so it can be read again the next morning.',
    gap: 'Top 10 suggestions, Darts 501 and the phone app still read some misspelt names in their own way.', makers: ['live-answer-check', 'judge-test'],
  },
  {
    key: 'learn', title: 'Learn from refused answers', short: 'Learn', by: 'both', when: 'Every morning', state: 'partly',
    does: 'Yesterday’s refused answers are read again, and the Answer Tester looks for right ones nobody typed yet. In Tic Tac Toe one source that shows games at the club is enough to accept a footballer. A question or an exact number needs two.',
    gap: 'Name Chain, the daily challenges, partner games and the Monday show are not read again yet. Only Tic Tac Toe, Played for Both, Squad Spin and Pass Chain add missing footballers by themselves every day.',
    makers: ['refused-answers', 'typed-answer-check', 'ttt-morning-live', 'shared-player-lists-prod', 'squad-spin-lists-prod', 'sky-shot-learner'],
  },
];

/** The three ways something goes wrong, and the steps each one passes when the whole flow runs. */
export const REPAIRS: ReadonlyArray<{ key: string; title: string; steps: ReadonlyArray<{ at: FlowStepKey; does: string }> }> = [
  {
    key: 'missing', title: 'A footballer is missing', steps: [
      { at: 'gaps', does: 'The nightly count finds the gap, or a player types the name' },
      { at: 'fix', does: 'Somebody looks for proof. Today that is a person; the AI for it is built and not started' },
      { at: 'gate', does: 'The new copy is tested before anything uses it' },
      { at: 'database', does: 'The footballer enters the one database' },
      { at: 'judge', does: 'The games that update every day know the name the next morning' },
    ],
  },
  {
    key: 'refused', title: 'A right answer was refused', steps: [
      { at: 'judge', does: 'The answer is kept with its question' },
      { at: 'learn', does: 'The next morning a reader finds that it was right' },
      { at: 'gate', does: 'It must be proven before it counts' },
      { at: 'database', does: 'The name or the fact is added in one place, and the games take it from there' },
    ],
  },
  {
    key: 'wrong', title: 'A question is wrong', steps: [
      { at: 'learn', does: 'A check, a player’s report or a changed fact points to it. What only looks untrue is looked up by two AIs first' },
      { at: 'publish', does: 'It leaves the game at once' },
      { at: 'build', does: 'It is written again from stored facts' },
      { at: 'check', does: 'Two AIs answer it blind; then all 12 languages are checked' },
      { at: 'publish', does: 'It returns, or stays out for good' },
    ],
  },
];
