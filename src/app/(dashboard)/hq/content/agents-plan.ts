// The words of HQ → Content → Who does what: what every agent and program does and how, in plain English. What runs, how much
// and on which AI comes from HQ. An agent or program missing here is still shown, with HQ's own description. When the
// way one works changes, change it here too.

/** Which games something works for: named one by one, or by what makes and feeds them in the live map. */
export type Serves = 'all' | 'daily' | 'facts' | { lines: string[] } | string[];

export interface AgentGroup {
  key: string;
  title: string;
  note: string;
}
/** In the order the work goes. */
export const AGENT_GROUPS = [
  { key: 'plans', title: 'Plans', note: 'What should we make next?' },
  { key: 'writes', title: 'Writes', note: 'New questions and puzzles.' },
  { key: 'checks', title: 'Checks facts and quality', note: 'Nothing new goes in before this.' },
  { key: 'translates', title: 'Translates', note: 'From English into 11 more languages.' },
  { key: 'reads', title: 'Reads what is live', note: 'How good is what players get today?' },
  { key: 'repairs', title: 'Repairs', note: 'What was taken out comes back right.' },
  { key: 'others', title: 'Others', note: 'New here, not described yet.' },
] as const satisfies readonly AgentGroup[];

export interface AgentPlan {
  group: Exclude<(typeof AGENT_GROUPS)[number]['key'], 'others'>;
  does: string;
  steps: readonly string[];
  reads: string;
  checkedBy: string;
  serves: Serves;
  /** While it is off, as the server's code does it: what waits or ends, and what does not need it. */
  off: { stops: string; goesOn: string };
}

/** Games where the player types a name. */
const TYPED = ['football-grid', 'grid-daily', 'sky-shot', 'orshabatoba', 'pistas', 'tenable', 'darts501', 'name-chain', 'shared-player', 'squad-spin', 'daily-challenges'];
/** Games the Quality Reader reads. */
const READ_GAMES = ['ranked', 'friendly', 'party-quiz', 'free-kicks', 'weekend-league', 'daily-challenges', 'partner-games', 'orshabatoba', 'sky-shot', 'pistas', 'minuto', 'buscaminas', 'tenable', 'darts501', 'conexiones', 'dato-falso', 'shared-player', 'card-detective', 'aproximado', 'duels', 'squad-spin', 'guess-the-goal'];
/** Without the games that are not on the Play page (OFF_PLAY in the backend): their doubts are not looked up. */
const DOUBT_GAMES = READ_GAMES.filter((g) => g !== 'free-kicks' && g !== 'squad-spin');
const TEAM = 'The team, with Good and Bad. It reads the latest marks before it starts.';
const BLIND: Pick<AgentPlan, 'does' | 'steps' | 'reads'> = {
  does: 'Answers our questions without seeing our answer. The first of two, on GPT.',
  steps: [
    'It gets about 20 questions, without our answers. By night, with old questions, a few that we know are wrong are mixed in to test it.',
    'It answers each one, and looks on the web when it is not sure. It also reads the other languages.',
    'Our program compares its answers with ours and with the other checker’s.',
    'A new Kick Off question goes in only when both agree with us. An old question goes out only when both object.',
  ],
  reads: 'New Kick Off questions by day, all old questions by night, and web pages.',
};

const REFUSALS: Pick<AgentPlan, 'does' | 'steps' | 'reads'> = {
  does: 'Reads the answers a game refused and says which were right after all. The first of two, on GPT.',
  steps: ['It gets answers players typed and the game did not take.', 'It says right, wrong or not sure.', 'What it calls right is read by the other reader too, and our program looks for the proof.', 'Proven answers are added, so the next player is not refused.'],
  reads: 'Refused answers of every game where players type.',
};

export const AGENT_PLAN: Readonly<Record<string, AgentPlan>> = {
  'content-planner': {
    group: 'plans', does: 'Decides what to ask about next, where we have too few questions.',
    steps: ['Our program sees that a category has too few questions.', 'The planner names the stories, players and matches to ask about.', 'It passes the list to the Question Maker.'],
    reads: 'How many questions each category has, and what was asked before.', checkedBy: 'Nobody checks the plan. Every question made from it is checked.', serves: { lines: ['questions'] },
    off: { stops: 'Nobody plans what the Question Maker writes about next, and new orders for it wait.', goesOn: 'The Kick Off Writer and the day makers choose for themselves.' },
  },
  'market-scout': {
    group: 'plans', does: 'Looks at each country and suggests what to make for it.',
    steps: ['Once a week it looks at each of our countries and at what is coming up in football.', 'It suggests a new category, an event or a set of questions.', 'A person accepts or refuses each idea.'],
    reads: 'The web, and the ideas we already had.', checkedBy: 'A person decides on every idea.', serves: { lines: ['questions'] },
    off: { stops: 'No new ideas come for each country every week.', goesOn: 'Ideas that wait already, orders, and all making.' },
  },
  'hq-assistant': {
    group: 'plans', does: 'Turns a message from the team into work for the others.',
    steps: ['Someone writes what they want on the Content page.', 'It turns the message into a short list of changes.', 'A person presses Apply. Before that nothing changes.'],
    reads: 'The message, our categories and the orders that are open.', checkedBy: 'A person applies every change.', serves: { lines: ['questions'] },
    off: { stops: 'A message to the assistant gets no answer.', goesOn: 'Everything else. An order with “Ask for content” does not need it.' },
  },
  'question-maker': {
    group: 'writes', does: 'Writes questions with four options, each proven by web pages.',
    steps: ['It gets a category, a difficulty and the plan.', 'It reads web pages and writes several questions in English.', 'Our program throws out repeats and questions that break the rules.', 'When a checker sends a question back, it fixes it.'],
    reads: 'Web pages it opens while it writes, and the questions we already have.', checkedBy: 'The Fact Checker and the Quality Judge.', serves: { lines: ['questions'] },
    off: { stops: 'No new questions come from the Question Maker. Those a checker sent back wait too.', goesOn: 'Kick Off has its own writer, and the daily games have their day makers.' },
  },
  'kickoff-writer': {
    group: 'writes', does: 'Writes new questions for Kick Off, in all 12 languages.',
    steps: ['It gets one category at a time: the one with the fewest questions, or one the team asks for.', 'It writes new questions for it, each with where its answer comes from.', 'Both Answer Checkers answer them without seeing our answer.', 'Only what both answer the same goes into the game.'],
    reads: 'Web pages, and the Kick Off questions we already have.', checkedBy: 'Both Answer Checkers.', serves: { lines: ['kickoff'] },
    off: { stops: 'It writes no new questions for Kick Off.', goesOn: 'What it wrote already is still checked and goes in, and Kick Off still gets questions from the Question Maker.' },
  },
  'goal-analyst': {
    group: 'writes', does: 'Watches the clip of a famous goal and draws it for Guess the Goal.',
    steps: ['It watches the clip, up to eight pictures a second around each touch.', 'It draws who stood where, and every pass, run and shot at the second it happened.', 'Our program checks times, speeds and places, and it corrects its drawing next to the clip.', 'When the clip does not show the goal, it says so and draws nothing.'],
    reads: 'The clip of the goal, never its memory and never the web.', checkedBy: 'The Goal Checker, then a person.', serves: ['guess-the-goal'],
    off: { stops: 'No new goals are drawn from clips. Goals sent back to be drawn again wait.', goesOn: 'Goals that wait for your yes, and the goals in the game.' },
  },
  'day-builder': {
    group: 'writes', does: 'Makes the next days of daily games before they run out.',
    steps: ['Our program sees that a daily game has few days left.', 'It chooses what the next days are about, and nothing used before.', 'It writes each puzzle. Most need a web page behind every clue; What Minute? takes its minutes from match records.'],
    reads: 'Web pages, records of matches, and what was used before.', checkedBy: 'The Fact Checker, then the Translation Checker.', serves: { lines: ['days'] },
    off: { stops: 'No new days are written for its games. They end when their ready days are used up.', goesOn: 'The days that are ready, and games whose days a program makes.' },
  },
  'fact-checker': {
    group: 'checks', does: 'Looks up every fact again and does not trust the writer.',
    steps: ['It gets a question with our answer.', 'It finds web pages for every fact by itself.', 'For a question of the Question Maker our program opens the page and looks for the exact sentence.', 'The question passes, goes back to be fixed, or is thrown out.'],
    reads: 'The question, and web pages it finds by itself.', checkedBy: 'Our program opens the page: it must really say it.', serves: { lines: ['questions', 'days', 'types', 'goals'] },
    off: { stops: 'New questions of the Question Maker, new daily puzzles, new goals for Guess the Goal and new Daily challenges wait for it. None of them reaches players.', goesOn: 'Kick Off still gets the questions of its second writer, the Kick Off Writer. Two other agents check those.' },
  },
  'quality-judge': {
    group: 'checks', does: 'Decides whether a fan would enjoy the question.',
    steps: ['It reads the question the way a fan would.', 'Is it fun, clear and at the right level? Do we have it already?', 'It gives points from 0 to 10. Weak ones go back or are thrown out.'],
    reads: 'The question, its options, and the most similar ones we have.', checkedBy: TEAM, serves: { lines: ['questions'] },
    off: { stops: 'New questions of the Question Maker wait for it and do not reach players.', goesOn: 'New days, and new questions of the Kick Off Writer.' },
  },
  'answer-checker-codex': { group: 'checks', ...BLIND, checkedBy: 'The other Answer Checker, an AI of another company.', serves: { lines: ['kickoff', 'questions'] }, off: { stops: 'Nothing new goes into Kick Off: both Answer Checkers must be on. The night check of old questions, repairs and reports of players stop too.', goesOn: 'New questions still go into the other games that ask our questions.' } },
  'answer-checker-claude': { group: 'checks', ...BLIND, does: 'Answers the same questions a second time, on Claude. Both must agree.', checkedBy: 'The other Answer Checker, an AI of another company.', serves: { lines: ['kickoff', 'questions'] }, off: { stops: 'Nothing new goes into Kick Off: both Answer Checkers must be on. The night check of old questions, repairs and reports of players stop too, and new Daily challenges wait.', goesOn: 'New questions still go into the other games that ask our questions.' } },
  'show-checker': {
    group: 'checks', does: 'Checks every question of the Monday show.',
    steps: ['HQ picks the questions for the next show.', 'It checks each answer on the web, and that it is still true today.', 'It reads the Georgian text the hosts say.', 'A person approves the show.'],
    reads: 'The questions of the next show, and web pages.', checkedBy: 'A person approves every show.', serves: { lines: ['show'] },
    off: { stops: 'A new Monday show stays unchecked and is not ready for your yes.', goesOn: 'A show that is approved already.' },
  },
  'day-judge': {
    group: 'checks', does: 'Reads every new puzzle that a program made, before players get it.',
    steps: ['Our program makes the next days from checked football facts.', 'The judge reads every puzzle: is it fun, is it fair, does it look true?', 'A weak puzzle is thrown out and its day is made again.', 'Only a day that was read to the end is stored.'],
    reads: 'The puzzles of the coming days.', checkedBy: TEAM, serves: ['shared-player', 'dato-falso', 'conexiones', 'buscaminas', 'tenable', 'card-detective'],
    off: { stops: 'No new day is stored for its games: each one needs its word first.', goesOn: 'The days that are ready, and the other daily games.' },
  },
  'goal-checker': {
    group: 'checks', does: 'Puts a drawn goal next to its clip and says where the two differ.',
    steps: ['It gets the drawing and the clip.', 'It compares them moment by moment: the side, the players, the ball, the time and the finish.', 'With a fault it goes back to be drawn again, three times at most.', 'What fits goes on, and a person looks at it.'],
    reads: 'The clip and the drawing.', checkedBy: 'A person looks at every goal next to its clip.', serves: ['guess-the-goal'],
    off: { stops: 'Drawn goals wait for it and do not reach you.', goesOn: 'Goals that wait for your yes already, and the goals in the game.' },
  },
  'goal-reader': {
    group: 'checks', does: 'Watches the clip of a goal without seeing our drawing, and says what happened.',
    steps: ['It gets the clip, not our drawing.', 'It writes down the passes, places, times and the finish.', 'Our program compares that with the drawing. Any difference is drawn once more.'],
    reads: 'The clip of the goal.', checkedBy: 'Our program, and a person when the two differ.', serves: ['guess-the-goal'],
    off: { stops: 'No goal goes into the game by itself: that needs its word.', goesOn: 'Goals a person says yes to.' },
  },
  'goal-looker': {
    group: 'checks', does: 'Watches the finished animation next to the clip, the way a player sees it.',
    steps: ['It gets the animation and the clip.', 'It says what does not look like the real goal.', 'What it finds goes back to be drawn again.'],
    reads: 'The animation and the clip.', checkedBy: 'A person looks at every goal next to its clip.', serves: ['guess-the-goal'],
    off: { stops: 'No goal goes into the game by itself: that needs its word.', goesOn: 'Goals a person says yes to.' },
  },
  'refusal-reader-claude': { group: 'reads', ...REFUSALS, does: 'Reads the same refused answers a second time, on Claude. Both must agree.', checkedBy: 'The other reader, an AI of another company.', serves: TYPED, off: { stops: 'Refused answers wait for its reading, so right answers we miss are found later.', goesOn: 'The other reader, and every game.' } },
  'refusal-reader-codex': { group: 'reads', ...REFUSALS, checkedBy: 'The other reader, an AI of another company.', serves: TYPED, off: { stops: 'Refused answers wait for its reading, so right answers we miss are found later.', goesOn: 'The other reader, and every game.' } },
  'words-reader-claude': {
    group: 'reads', does: 'Reads what players write with a report, in any language, and says in one English sentence what it is about.',
    steps: ['It gets the words, without names, addresses or numbers. It has no web and no other tool.', 'It says what kind of complaint it is.', 'Our program does the rest: a refused answer goes to the check of refused answers when our own records have that refusal, a mistake to the two checkers.', 'What is not about a question is read again by the other reader.', 'Two texts of ours stand among the players’ texts. If it gets one of those wrong, nothing it said counts.'],
    reads: 'What players write with the button in the game.', checkedBy: 'The other reader, an AI of another company.', serves: 'all', off: { stops: 'Nothing: the other reader reads alone, and a person closes what is not about a question.', goesOn: 'Reports, and every game.' },
  },
  'words-reader-codex': {
    group: 'reads', does: 'Reads again what the first reader called not about a question, without knowing that.',
    steps: ['It gets one comment alone, and is not told what the other one said.', 'When both say it is not about a question, the report is closed.', 'When it sees a mistake, the mistake counts.'],
    reads: 'What players write with the button in the game.', checkedBy: 'The other reader, an AI of another company.', serves: 'all', off: { stops: 'No report is closed without a person.', goesOn: 'The first reader, and every game.' },
  },
  localizer: {
    group: 'translates', does: 'Writes each question in 11 more languages.',
    steps: ['It gets an English question that passed both checks.', 'It writes it in 11 languages, with the names fans use there.', 'Our program looks that no language, year or option is missing.'],
    reads: 'The English question.', checkedBy: 'The Translation Checker.', serves: { lines: ['questions', 'days'] },
    off: { stops: 'New questions, days and Daily challenges wait in English and do not reach players.', goesOn: 'What the Kick Off Writer and the Sky Shot builder make: they write all languages themselves.' },
  },
  'transfer-scout': {
    group: 'reads', does: 'Reads the sites that write about transfers, so a footballer counts for his new club right away.',
    steps: ['Several times a day it reads the big football sites of England, Spain, Italy, Germany, France, Turkey, Argentina, Brazil and more, and the official pages of leagues.', 'It hands in every move that is done, with the pages. Our program opens each page and looks for the footballer and the club.', 'The club, the league or two newspapers must say it. Then it goes into our football database the next morning.', 'By night it looks whether he has played for the new club. A second agent looks too, and from then on the games count him.'],
    reads: 'Transfer news on the web, never rumours, and only sites that let an AI read them.', checkedBy: 'Our program opens every page, and a second agent on another AI looks for the match he played.', serves: TYPED,
    off: { stops: 'News of transfers is not read, so a footballer counts for his new club later.', goesOn: 'The morning program still reads the lists of transfers.' },
  },
  'locale-checker': {
    group: 'translates', does: 'Reads every translation next to the English.',
    steps: ['It reads each language next to the English.', 'It looks for a wrong meaning, wrong names and words nobody uses.', 'Languages with a fault are corrected or written again.', 'Then the question goes into the game by itself.'],
    reads: 'The English question and its translations.', checkedBy: 'The team, with Good and Bad.', serves: { lines: ['questions', 'days'] },
    off: { stops: 'New translations wait for it, so new questions and days do not reach players.', goesOn: 'What the Kick Off Writer and the Sky Shot builder make: they do not pass here.' },
  },
  'quality-reader': {
    group: 'reads', does: 'Reads what players are asked today and says how good it is.',
    steps: ['Every day it gets a part of every game, about 20 things at a time, new ones first.', 'It calls each one good, so-so or weak, and says why.', 'It also says when something looks untrue.', 'It takes nothing out of a game. What looks untrue goes to the Doubt Checker.'],
    reads: 'Questions and puzzles that are in the games now.', checkedBy: 'The team, with Good and Bad.',
    serves: READ_GAMES,
    off: { stops: 'Nobody reads how good the live questions are. New rounds for friends from past days, and new Daily challenges, wait for it.', goesOn: 'Every game, and all other checks.' },
  },
  'doubt-checker-claude': {
    group: 'reads', does: 'Looks up what the Quality Reader found untrue. The first of two, on Claude.',
    steps: ['It gets the whole question or puzzle, and what looked untrue in it. Games that are not on the Play page are left out.', 'It looks it up on the web and says fine, wrong or not sure, with the pages.', 'A second AI looks it up too and is not told what the first one said. It is of another company. When that company cannot answer, a second AI of the same one may close a doubt, but nothing is changed.', 'When both say fine, the doubt is closed. When both name the same mistake, our program opens their pages. Only when it finds the right name or year there, it repairs the question or takes it out. You can undo that.', 'When that does not settle it, both are asked once more. What is still open then goes to a person.'],
    reads: 'The whole question or puzzle, and web pages.', checkedBy: 'The other Doubt Checker, an AI of another company.', serves: DOUBT_GAMES,
    off: { stops: 'What looks untrue is not looked up any more: it needs both Doubt Checkers. It stays in the games until a person decides.', goesOn: 'The Quality Reader still finds what looks untrue, and every other check goes on.' },
  },
  'doubt-checker-codex': {
    group: 'reads', does: 'Looks up the same doubt again, without knowing what the first Doubt Checker said. On GPT.',
    steps: ['It is asked when the first Doubt Checker has answered, but it is not told the answer.', 'It looks the doubt up on the web and says fine, wrong or not sure, with the pages.', 'Our program compares the two. Nothing is changed when only one says wrong, or when they do not name the same mistake.'],
    reads: 'The whole question or puzzle, and web pages.', checkedBy: 'The other Doubt Checker, an AI of another company.', serves: DOUBT_GAMES,
    off: { stops: 'What looks untrue is not looked up any more: it needs both Doubt Checkers. It stays in the games until a person decides.', goesOn: 'The Quality Reader still finds what looks untrue, and every other check goes on.' },
  },
  'answer-tester': {
    group: 'reads', does: 'Plays every game where players type, to find right answers the game refuses.',
    steps: ['Every day it gets a few coming questions of every game, without our answers.', 'It answers them from memory and from the web, in the ways players type.', 'Our program tries each answer in the game itself.', 'What the game refuses goes to a second agent on another AI.', 'What both find right, with a web page as proof, can go into the game.'],
    reads: 'The coming questions of games where players type, and web pages.', checkedBy: 'Its own checker, on another AI, and our program, which opens the page.', serves: TYPED,
    off: { stops: 'The search for right answers our games refuse stops: it needs both Answer Testers.', goesOn: 'The morning programs still add right answers.' },
  },
  'answer-tester-check': {
    group: 'reads', does: 'Checks the answers a game refused, without knowing that it did.',
    steps: ['It gets a question and an answer somebody gave.', 'It looks the answer up on the web and says right, wrong or not sure.', 'For a right one it gives a page and the exact sentence. Our program opens the page and looks for it.'],
    reads: 'Web pages.', checkedBy: 'Our program opens every page it names.', serves: TYPED,
    off: { stops: 'The search for right answers our games refuse stops: it needs both Answer Testers.', goesOn: 'The morning programs still add right answers.' },
  },
  'question-repairer': {
    group: 'repairs', does: 'Fixes questions that the checkers took out of the game.',
    steps: ['Both Answer Checkers object to a question, so it goes out.', 'It reads what they said, looks it up and writes the question right.', 'Both Answer Checkers answer the new text without seeing our answer.', 'It comes back only when both agree.'],
    reads: 'The question, what the checkers said, and web pages.', checkedBy: 'Both Answer Checkers.', serves: { lines: ['questions'] },
    off: { stops: 'Nobody repairs the wrong questions, so they stay out of the games.', goesOn: 'Wrong questions are still found and removed.' },
  },
};

/** HQ files these under Content for want of a better place; they make nothing players are asked. */
export const NOT_CONTENT = /^(investor-|comedian$)/;

export const PROGRAM_GROUPS = [
  { key: 'facts', title: 'Football database', note: 'They collect who played where, who won and who scored. Games take their answers from here.' },
  { key: 'answers', title: 'Right answers', note: 'They keep the lists of right answers full, so a right answer is not refused.' },
  { key: 'days', title: 'Day makers', note: 'They make the coming days of the daily games.' },
  { key: 'sky', title: 'Sky Shot', note: 'Its own builder writes the questions and lists every right answer.' },
  { key: 'other', title: 'Numbers, prices, clips and pages', note: 'For Kick Off, Auction, Guess the Goal and the website.' },
  { key: 'hand', title: 'Only when a person starts them', note: 'Nothing new comes from these until somebody runs them.' },
] as const satisfies readonly AgentGroup[];

/** What does not need the programs of a group: the games play on with what these made last. */
export const GOES_ON: Readonly<Record<(typeof PROGRAM_GROUPS)[number]['key'], string>> = {
  facts: 'Every game, with the last good copy of the football database.', answers: 'Every game, with the lists of right answers it has now.', days: 'The days that are ready.',
  sky: 'Sky Shot, with the questions and days that are ready.', other: 'Every game, with what is in it now.', hand: 'Every game, with what is in it now.',
};

export interface ProgramPlan {
  group: (typeof PROGRAM_GROUPS)[number]['key'];
  serves: Serves;
  /** Said here where HQ's own sentence does not stand alone. */
  does?: string;
  changes?: string;
  steps?: readonly string[];
}
const TTT = ['football-grid', 'grid-daily'];
const answers = (serves: Serves, does?: string): ProgramPlan => ({ group: 'answers', serves, does });

export const PROGRAM_PLAN: Readonly<Record<string, ProgramPlan>> = {
  'league-pages': { group: 'facts', serves: 'facts', does: 'Reads league pages in small parts during the day.' },
  'facts-watch': { group: 'facts', serves: 'facts', changes: 'The list “Is everything really running?” under Makers.' },
  'refused-answers': answers(TYPED), 'typed-answer-check': answers(TYPED), 'judge-test': answers(TYPED),
  'ttt-morning-live': answers(TTT, 'Finds right answers that are missing, builds a new checked list and switches it on. It stops itself when a right answer would get lost.'),
  'ttt-refusals': answers(TTT, 'Tells the game which clubs and countries a footballer never had, so a wrong answer is refused at once.'), 'ttt-pages': answers(TTT), 'ttt-difficulty': answers(TTT), 'footballer-matching': answers(TTT),
  'match-proof': answers(TTT, 'Copies the proof that a footballer played for a club from the football database to the live game.'),
  'report-reader': { group: 'answers', serves: 'all', does: 'Reads what players report with the button in the game, and asks the checkers about it. What players wrote goes to two readers first.' },
  'ttt-labels': answers(TTT, 'Gives each board the label easy, normal or hard that players showed it has.'),
  'kickoff-labels': { group: 'answers', serves: ['zone-match'], does: 'Corrects easy, medium and hard by how many players got a question right.' },
  'pass-chain-prod': answers(['daily-challenges'], 'Adds clubs and footballers that are proven and missing in Pass Chain, one of the Daily challenges.'),
  'transfer-watcher': {
    ...answers(TYPED, 'Reads every transfer of the season and looks whether the games count each footballer for his new club.'),
    steps: ['Every morning it reads which clubs play in which league, the lists of transfers and the news of the Transfer Scout.', 'It looks up each footballer in our database: is he there, and has he played for the new club?', 'It looks whether Tic Tac Toe counts him for the club and its league.', 'What is missing goes into the morning update of the answers. The tab Transfers shows every move.'],
  },
  'live-answer-check': answers(['football-grid', 'sky-shot', 'orshabatoba']),
  'squad-spin-lists-prod': answers(['squad-spin'], 'Adds the footballers that are missing to the answer lists. It stops itself when one night would change too much.'),
  'squad-spin-price-prod': answers(['squad-spin']),
  'shared-player-lists-prod': {
    ...answers(['shared-player'], 'Adds the footballers who played for both clubs and are missing from the lists.'),
    steps: ['Every day it takes the answer list of each pair of clubs.', 'It looks in the football database for footballers who are proven at both clubs.', 'It adds the ones that are missing. It never takes anybody out and never changes a day that has begun.', 'A night with too many changes stops and waits for a person.'],
  },
  'auction-keeper-prod': {
    ...answers(['auction'], 'Keeps the clubs of every footballer right, so he is in the right club and league pack, and brings in footballers who are missing.'),
    steps: ['Every day it looks up each footballer of Auction in our football database: where does he play now?', 'It writes his new club on the card and moves his card of today to the pack of his new league.', 'It brings in known footballers who are missing, with a rating taken from men like them. They are dealt once they have a picture.', 'What is not clear waits for a person, and a day with too many changes stops by itself.'],
  },
  'darts-days': {
    group: 'days', serves: ['darts501'], does: 'Makes the coming boards of Darts 501 from the football database.',
    steps: ['It counts games and goals for every board it could make.', 'A board where a known footballer is missing, or a number is not sure, is left out.', 'The good boards go through the same checks as a board a person makes.', 'It adds new days until 45 are ready. It never changes a day that is there.'],
  },
  'stock-alarm': { group: 'days', serves: 'daily' },
  draw: {
    group: 'days', serves: { lines: ['draw'] }, does: 'Makes each next day from checked data and keeps about a month ready.',
    steps: ['It sees which daily games need more days.', 'It draws a day from checked football data.', 'Where the puzzle comes from football facts, the Day Judge reads it first.', 'Weak puzzles are made again. Good days are stored.'],
  },
  share: {
    group: 'days', serves: { lines: ['share'] }, does: 'Takes a checked question into another game it fits too.',
    steps: ['It sees a new checked question or a day that was played.', 'It copies it into the other game.', 'When it leaves the first game, it leaves the other one too.'],
  },
  'sky-shot-builder': {
    group: 'sky', serves: ['sky-shot'], does: 'Thinks up Sky Shot questions and lists every right answer.',
    steps: ['It thinks up a question with many right answers.', 'It lists every right answer from the web.', 'Two more AI readers look at the question and the list.', 'What both approve is stored. Twice a day the good ones are copied to the live game.'],
  },
  'sky-shot-live': {
    group: 'sky', serves: ['sky-shot'], does: 'Copies approved questions to the live game, twice a day.',
    steps: ['It takes the questions the builder approved.', 'It checks each one once more.', 'The good ones go into the live game. The others wait for a person.'],
  },
  'sky-shot-learner': { group: 'sky', serves: ['sky-shot'] }, 'sky-shot-days': { group: 'sky', serves: ['sky-shot'] },
  'kickoff-numbers': { group: 'other', serves: ['zone-match'], does: 'Counts records and totals again from match data, for new Kick Off questions.' },
  'auction-values-monthly': { group: 'other', serves: ['auction'], changes: 'Footballers and prices in our test copy. A person takes them to the game.' },
  'auction-values-weekly': { group: 'other', serves: ['auction'], changes: 'Card prices in the game.' },
  'goal-video-check': { group: 'other', serves: ['guess-the-goal'] },
  'quiz-pages': { group: 'other', serves: [] },
  'old-question-line': { group: 'other', serves: ['daily-challenges'] },
  'hand-days': { group: 'hand', does: 'Check a file of ready days and store them in the game.', changes: 'Coming days of the daily games.', serves: ['buscaminas', 'tenable', 'darts501', 'conexiones', 'dato-falso', 'shared-player'] },
  'hand-pools': { group: 'hand', does: 'Load what online rooms, friend rooms and duels are played with.', changes: 'The questions of rooms and duels.', serves: ['zone-match', 'aproximado', 'duels', 'partner-games', 'darts501', 'conexiones', 'dato-falso', 'shared-player', 'tenable', 'codenames'] },
  'hand-goals': { group: 'hand', serves: ['guess-the-goal'] }, 'hand-ttt': { group: 'hand', serves: TTT }, 'hand-auction': { group: 'hand', serves: ['auction'] },
  'hand-show': { group: 'hand', serves: ['orshabatoba'] }, 'hand-translate': { group: 'hand', serves: 'all', does: 'Fill in one language in every game.', changes: 'The texts of every game.' }, 'hand-old-facts': { group: 'hand', serves: { lines: ['oldline'] } },
};
/** One that keeps the copy for tests: the live one beside it does the same for players. */
export const isTestCopy = (id: string): boolean => /-staging$/.test(id) || id === 'ttt-morning';
