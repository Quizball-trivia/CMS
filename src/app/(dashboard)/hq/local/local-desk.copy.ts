import type { CheckPointKey, DeskCountry, DeskGate, DeskLang, LocalGameKey, ReviewableGameKey } from './local-desk.types';

export interface RejectionReason {
  id: 'too_hard' | 'too_obvious' | 'weak_options' | 'not_local';
  label: string;
  labelKa: string;
}

/** Bad wording is none of them: that is what an edit is for. */
export const REJECTION_REASONS: readonly RejectionReason[] = [
  { id: 'too_hard', label: 'Too hard', labelKa: 'ძალიან რთულია' },
  { id: 'too_obvious', label: 'Too easy or boring', labelKa: 'ძალიან მარტივი ან მოსაწყენია' },
  { id: 'weak_options', label: 'The wrong options are too weak', labelKa: 'არასწორი პასუხები ზედმეტად აშკარაა' },
  { id: 'not_local', label: 'Not about this country', labelKa: 'ამ ქვეყანას არ ეხება' },
];

/** Only a question with options can have weak ones. */
export const reasonsFor = (game: ReviewableGameKey) => REJECTION_REASONS.filter((r) => r.id !== 'weak_options' || game === 'moneyDrop');

/** What nobody has checked yet, one plain sentence each. */
export const CHECK_OPEN: Record<CheckPointKey, Record<DeskLang, () => string>> = {
  a: { en: () => 'Source: nobody has compared the answer with a source page.', ka: () => 'წყარო: პასუხი წყაროსთან ჯერ არავის შეუდარებია.' },
  b: { en: () => 'Answer: no second person or AI has checked it.', ka: () => 'პასუხი: მეორედ ჯერ არავის გადაუმოწმებია.' },
  c: { en: () => 'Country: we have not checked that it fits this country.', ka: () => 'ქვეყანა: ჯერ არ შეგვიმოწმებია, ეხება თუ არა ამ ქვეყანას.' },
  d: { en: () => 'Repeat: we have not checked that the game does not ask it already.', ka: () => 'გამეორება: ჯერ არ შეგვიმოწმებია, უკვე ხომ არ არის თამაშში.' },
  e: { en: () => 'Difficulty: no player has tried it yet.', ka: () => 'სირთულე: მოთამაშეებს ჯერ არ უცდიათ.' },
  f: { en: () => 'Languages: not all 12 have been checked.', ka: () => 'ენები: 12-ვე ჯერ არ შეგვიმოწმებია.' },
  g: { en: () => 'Typed answers: we have not checked other ways to spell the answer.', ka: () => 'აკრეფილი პასუხი: სხვანაირად დაწერილი ვარიანტები ჯერ არ შეგვიმოწმებია.' },
};

/** What the player does in the game, for somebody who does not know it. */
export const GAME_TASK: Record<ReviewableGameKey, Record<DeskLang, string>> = {
  moneyDrop: { en: 'The player picks one answer.', ka: 'მოთამაშე ირჩევს ერთ პასუხს.' },
  careerPath: { en: 'The player names the footballer.', ka: 'მოთამაშე ასახელებს ფეხბურთელს.' },
  missingXi: { en: 'The player names who is missing.', ka: 'მოთამაშე ასახელებს, ვინ აკლია.' },
  countdown: { en: 'The player names as many as possible before time runs out.', ka: 'მოთამაშე დროის ამოწურვამდე რაც შეიძლება მეტს ასახელებს.' },
};

const POSITIONS: ReadonlyArray<readonly [RegExp, string, string]> = [
  [/\bright[- ]wing(er)?\b/i, 'Right wing', 'მარჯვენა ფლანგი'],
  [/\bleft[- ]wing(er)?\b/i, 'Left wing', 'მარცხენა ფლანგი'],
  [/\bright[- ]back\b/i, 'Right back', 'მარჯვენა მცველი'],
  [/\bleft[- ]back\b/i, 'Left back', 'მარცხენა მცველი'],
  [/\bcent(re|er)[- ]back\b/i, 'Centre back', 'ცენტრალური მცველი'],
  [/\b(striker|cent(re|er)[- ]forward)\b/i, 'Striker', 'ცენტრფორვარდი'],
  [/\bgoalkeeper\b|\bin goal\b/i, 'Goalkeeper', 'მეკარე'],
  [/\bmidfield(er)?\b/i, 'Midfielder', 'ნახევარმცველი'],
];
/** The missing place, only when the question itself names it. */
export function missingPlace(promptEn: string | undefined, lang: DeskLang): string {
  const found = POSITIONS.find(([said]) => said.test(promptEn ?? ''));
  if (!found) return lang === 'ka' ? 'ვინ აკლია?' : 'Who is missing?';
  return lang === 'ka' ? found[2] : found[1];
}

/** Short plain-language reason shown on top of a failed card and beside the disabled Good button. */
export const PLAIN_FAIL_REASONS: Record<CheckPointKey, { en: string; ka: string }> = {
  a: { en: 'No source page', ka: 'წყაროს გვერდი აკლია' },
  b: { en: 'Fact not confirmed', ka: 'ფაქტი არ არის დადასტურებული' },
  c: { en: 'Does not fit this country', ka: 'ამ ქვეყანას არ შეესაბამება' },
  d: { en: 'Repeat', ka: 'განმეორება' },
  e: { en: 'Wrong level', ka: 'სირთულე არასწორია' },
  f: { en: 'A translation is not right', ka: 'თარგმანი გასასწორებელია' },
  g: { en: 'Typed answer problem', ka: 'აკრეფილი პასუხის პრობლემა' },
};

/** The country check also asks whether the answer can still change: that is another reason than the country. */
const STILL_GROWS = /can still grow|"as of" a date/i;
export const failReason = (ck: { key: CheckPointKey; detail: string }, lang: DeskLang): string =>
  ck.key === 'c' && STILL_GROWS.test(ck.detail) ? (lang === 'ka' ? 'პასუხი შეიძლება შეიცვალოს' : 'The answer can still change') : PLAIN_FAIL_REASONS[ck.key][lang];

export const GAME_LABELS: Record<LocalGameKey, { en: string; ka: string; unitEn: string; unitKa: string }> = {
  missingXi: { en: 'Missing XI', ka: 'გამოტოვებული XI', unitEn: 'line-ups', unitKa: 'შემადგენლობა' },
  countdown: { en: 'Countdown', ka: 'ათვლა', unitEn: 'lists', unitKa: 'სია' },
  careerPath: { en: 'Career Path', ka: 'კარიერის გზა', unitEn: 'careers', unitKa: 'კარიერა' },
  moneyDrop: { en: 'Money Drop', ka: 'ფულის წვეთი', unitEn: 'questions', unitKa: 'კითხვა' },
  ticTacToe: { en: 'Tic Tac Toe', ka: 'ჯვარედინი', unitEn: 'boards', unitKa: 'დაფა' },
};

export const LEVEL_LABELS: Record<'easy' | 'medium' | 'hard' | 'mixed', { en: string; ka: string }> = {
  easy: { en: 'Easy', ka: 'მარტივი' },
  medium: { en: 'Medium', ka: 'საშუალო' },
  hard: { en: 'Hard', ka: 'რთული' },
  mixed: { en: 'Easy & medium', ka: 'მარტივი და საშუალო' },
};

/** „საქართველოსთვის“, „თურქეთისთვის“, „არგენტინისთვის“. */
const forKa = (name: string) => `${name.replace(/ა$/, 'ი')}სთვის`;

export const COPY = {
  en: {
    pageTitle: 'Local questions',
    yesDoes: 'A question you approve goes to players in that country.',
    ownerOffOne: (name: string) => `${name} is not switched on yet. Approved questions wait until it is.`,
    leftToday: (left: number, done: number) => `${left} to check · ${done} done today`,
    guess: 'our guess',
    tabManage: 'Manage',
    pageLang: 'Page language',
    questionLang: 'Question language',
    tabOpen: (n: number) => `To check (${n})`,
    tabFailed: (n: number) => `Failed our checks (${n})`,
    allGames: 'All games',
    loadingCountry: 'Loading country…',
    reviewEmptyTitle: (name: string) => `Nothing left to check for ${name}.`,
    reviewEmptyBody: 'Choose another country above.',
    gameEmptyTitle: (game: string, name: string) => `Nothing left in ${game} for ${name}.`,
    gameEmptyBody: 'Choose another game or country above.',
    failedEmptyTitle: (name: string) => `No failed questions left for ${name}.`,
    failedEmptyBody: 'Go back to “To check”, or choose another country.',
    expectedLabel: 'Expected answer',
    expectedAll: (n: number) => `Expected answers (${n})`,
    elevenTask: 'The player names all eleven.',
    elevenAsk: (team: string) => `Name the eleven who started for ${team}`,
    proofTitle: 'Proof',
    noProof: 'What we have',
    seeProof: 'See the proof and its source',
    notNamed: (missing: string, more: number) => `Our proof does not show: ${missing}${more ? ` and ${more} more` : ''}.`,
    sourceOpen: 'Our source check is not finished.',
    sourceFailed: 'Our source check did not confirm this.',
    lookUp: 'Look it up before you approve.',
    searchWeb: 'Search the web',
    lineUpWords: 'starting line-up',
    openSource: (title: string) => `Open the source: ${title}`,
    minuteNote: (said: string, minute: string) => `${said} means minute ${minute} of the match.`,
    proofLabel: 'Source', saidLabel: 'The writer says, with this page',
    topicLabel: 'Local topic',
    sourceCheckLabel: 'Source check',
    ownRecordsLabel: 'Match records',
    ownRecordsMeta: 'From our match records, no public page',
    noSourceLinkYet: 'No source link yet',
    checkNote: 'Note from our check, no source link',
    loading: 'Loading local content…',
    deskOff: 'This page is switched off in HQ.',
    noAccess: 'Your access to this page is not active. Ask an admin if you think this is a mistake.',
    loadFailed: 'The questions could not be loaded.',
    refreshFailed: 'The newest list could not be loaded. The buttons are off until it is here.',
    tryAgain: 'Try again',
    alreadyDone: 'This question was decided on or changed meanwhile, so nothing new was saved.',
    allChecksPassed: 'Our automatic checks passed.',
    onlyLevelOpen: 'Our automatic checks passed. The difficulty is only our guess.',
    checksAttention: 'Not checked yet',
    dismissLabel: 'Dismiss',
    gameFilterLabel: 'Game',
    blockedBannerTitle: (reason: string) => `Failed our checks: ${reason}`,
    blockedBannerFallback: 'one of our checks said no',
    blockedBannerHint: 'It is blocked from this country’s local questions. You can leave it. If an edit would fix it, ask for one.',
    btnGood: 'Approve',
    btnNotGood: 'Reject',
    forCountry: (name: string) => `for ${name}`,
    btnChange: 'Ask for an edit',
    btnFactWrong: 'Wrong fact: remove in every country',
    changeTitle: 'What should the team change?',
    changeHint: 'The question leaves your list. If the fact is wrong, do not ask for an edit: use “Wrong fact” below.',
    changePlaceholder: 'For example: make the question shorter',
    changeSend: 'Send to the team',
    notGoodPick: (name: string) => `Why reject it for ${name}?`,
    notGoodHint: 'Would better wording fix it?',
    notGoodEdit: 'Ask for an edit instead',
    cancel: 'Cancel',
    factWrongTitle: 'Remove this question in every country?',
    factWrongBody: (name: string) => `It leaves the lists of all countries, not only ${name}, and the team sees that the fact is wrong. You can undo this decision.`,
    factWrongYes: 'Yes, remove in every country',
    factWrongSent: 'This fact is wrong',
    factWrongWhat: 'What is wrong? (you can leave this empty)',
    reviewKeys: (approve: boolean) => `Keys: ${approve ? 'A approve · ' : ''}E ask for an edit · R reject · Z undo · ← → look through`,
    saving: 'Saving…',
    undo: 'Undo last decision',
    undoing: 'Undoing…',
    savedGood: (game: string, name: string) => `The ${game} question is approved for ${name}.`,
    savedChange: (game: string) => `The ${game} question went to the team for an edit.`,
    savedFactWrongLive: (game: string) => `The ${game} question is removed in every country and will be checked again.`,
    savedFactWrongLocal: (game: string) => `The ${game} question is removed in every country. The team was told.`,
    savedNotGood: (game: string, name: string, reason: string) => `The ${game} question is rejected for ${name}: ${reason.toLowerCase()}.`,
    saveFailed: 'We do not know whether this was saved. If the question is still here, decide again.',
    undoFailed: 'The decision could not be undone. Try again.',
    madeTitle: 'All countries together',
    madeHere: (name: string) => `${name}, game by game`,
    madeNone: 'Nothing is made for this country yet.',
    madeQuestions: 'Questions',
    madeWords: { live: 'days live', off: 'days ready, but switched off', open: 'questions not fully checked', failed: 'questions that failed our checks' },
    show: 'Show',
    hide: 'Hide',
  },
  ka: {
    pageTitle: 'ადგილობრივი კითხვები',
    yesDoes: 'დამტკიცებულ კითხვას ამ ქვეყნის მოთამაშეები მიიღებენ.',
    ownerOffOne: (name: string) => `${name} ჯერ არ არის ჩართული. დამტკიცებული კითხვები ჩართვას დაელოდება.`,
    leftToday: (left: number, done: number) => `დარჩა ${left} · დღეს უკვე: ${done}`,
    guess: 'ჩვენი ვარაუდით',
    tabManage: 'მართვა',
    pageLang: 'გვერდის ენა',
    questionLang: 'კითხვის ენა',
    tabOpen: (n: number) => `შესამოწმებელი (${n})`,
    tabFailed: (n: number) => `შემოწმება ვერ გაიარა (${n})`,
    allGames: 'ყველა თამაში',
    loadingCountry: 'ქვეყნის ჩატვირთვა…',
    reviewEmptyTitle: (name: string) => `${name}: შესამოწმებელი აღარაფერია.`,
    reviewEmptyBody: 'აირჩიე სხვა ქვეყანა ზემოთ.',
    gameEmptyTitle: (game: string, name: string) => `${name}, „${game}“: აღარაფერი დარჩა.`,
    gameEmptyBody: 'აირჩიე სხვა თამაში ან ქვეყანა ზემოთ.',
    failedEmptyTitle: (name: string) => `${name}: ჩაჭრილი კითხვები აღარ დარჩა.`,
    failedEmptyBody: 'დაბრუნდი „შესამოწმებელზე“ ან აირჩიე სხვა ქვეყანა.',
    expectedLabel: 'ჩვენი პასუხი',
    expectedAll: (n: number) => `ჩვენი პასუხები (${n})`,
    elevenTask: 'მოთამაშე თერთმეტივეს ასახელებს.',
    elevenAsk: (team: string) => `დაასახელე სასტარტო თერთმეტეული: ${team}`,
    proofTitle: 'დადასტურება (წყაროს სიტყვები უცვლელად)',
    noProof: 'რა გვაქვს',
    seeProof: 'დადასტურებისა და წყაროს ნახვა',
    notNamed: (missing: string, more: number) => `ჩვენს წყაროში არ ჩანს: ${missing}${more ? ` და კიდევ ${more}` : ''}.`,
    sourceOpen: 'წყაროს შემოწმება არ დასრულებულა.',
    sourceFailed: 'წყარომ ეს ვერ დაადასტურა.',
    lookUp: 'დამტკიცებამდე თავად გადაამოწმე.',
    searchWeb: 'ინტერნეტში მოძებნა',
    lineUpWords: 'starting line-up',
    openSource: (title: string) => `წყაროს ნახვა: ${title}`,
    minuteNote: (said: string, minute: string) => `${said} არის მატჩის წუთი: ${minute}.`,
    proofLabel: 'წყარო', saidLabel: 'ავტორი ამბობს და ამ გვერდს ასახელებს',
    topicLabel: 'ადგილობრივი თემა',
    sourceCheckLabel: 'წყაროს შემოწმება',
    ownRecordsLabel: 'მატჩის ჩანაწერები',
    ownRecordsMeta: 'ჩვენი მატჩის ჩანაწერებიდან, საჯარო გვერდი არ არის',
    noSourceLinkYet: 'წყაროს ბმული ჯერ არ არის',
    checkNote: 'ჩვენი შემოწმების შენიშვნა, წყაროს ბმული არ არის',
    loading: 'იტვირთება…',
    deskOff: 'ეს გვერდი HQ-ში გამორთულია.',
    noAccess: 'ამ გვერდზე წვდომა აქტიური არ არის. თუ ეს შეცდომაა, მიმართე ადმინს.',
    loadFailed: 'კითხვები ვერ ჩაიტვირთა.',
    refreshFailed: 'ახალი სია ვერ ჩაიტვირთა. ღილაკები გამორთულია, სანამ ჩაიტვირთება.',
    tryAgain: 'სცადე თავიდან',
    alreadyDone: 'ეს კითხვა ამასობაში გადაწყდა ან შეიცვალა, ამიტომ ახალი არაფერი შენახულა.',
    allChecksPassed: 'ავტომატური შემოწმება გაიარა.',
    onlyLevelOpen: 'ავტომატური შემოწმება გაიარა. სირთულე მხოლოდ ჩვენი ვარაუდია.',
    checksAttention: 'ჯერ არ შემოწმებულა',
    dismissLabel: 'დახურვა',
    gameFilterLabel: 'თამაში',
    blockedBannerTitle: (reason: string) => `შემოწმება ვერ გაიარა: ${reason}`,
    blockedBannerFallback: 'ერთ-ერთმა შემოწმებამ დაიწუნა',
    blockedBannerHint: 'ამ ქვეყნის ადგილობრივ კითხვებში დაბლოკილია. შეგიძლია ასე დატოვო. თუ შესწორება უშველის, მოითხოვე.',
    btnGood: 'დამტკიცება',
    btnNotGood: 'დაწუნება',
    forCountry: forKa,
    btnChange: 'შესწორების მოთხოვნა',
    btnFactWrong: 'ფაქტი არასწორია: ამოღება ყველა ქვეყნიდან',
    changeTitle: 'რა უნდა შეასწოროს გუნდმა?',
    changeHint: 'კითხვა შენი სიიდან გავა. თუ ფაქტია არასწორი, შესწორებას ნუ მოითხოვ: გამოიყენე ღილაკი „ფაქტი არასწორია“ ქვემოთ.',
    changePlaceholder: 'მაგალითად: კითხვა უფრო მოკლე იყოს',
    changeSend: 'გუნდისთვის გაგზავნა',
    notGoodPick: (name: string) => `რატომ იწუნებ? (${name})`,
    notGoodHint: 'უკეთესი ტექსტი უშველის?',
    notGoodEdit: 'სჯობს შესწორება მოითხოვო',
    cancel: 'გაუქმება',
    factWrongTitle: 'ამოვიღოთ ეს კითხვა ყველა ქვეყნიდან?',
    factWrongBody: (name: string) => `კითხვა ყველა ქვეყნის სიიდან ამოვა (${name} მხოლოდ ერთ-ერთია) და გუნდი დაინახავს, რომ ფაქტი არასწორია. ამ გადაწყვეტილების გაუქმება შეგიძლია.`,
    factWrongYes: 'დიახ, ამოღება ყველა ქვეყნიდან',
    factWrongSent: 'ეს ფაქტი არასწორია',
    factWrongWhat: 'რა არის არასწორი? (შეგიძლია ცარიელი დატოვო)',
    reviewKeys: (approve: boolean) => `კლავიშები: ${approve ? 'A დამტკიცება · ' : ''}E შესწორება · R დაწუნება · Z გაუქმება · ← → გადახედვა`,
    saving: 'ინახება…',
    undo: 'ბოლო ნაბიჯის გაუქმება',
    undoing: 'უქმდება…',
    savedGood: (game: string, name: string) => `„${game}“: კითხვა დამტკიცდა ${forKa(name)}.`,
    savedChange: (game: string) => `„${game}“: კითხვა გუნდს გაეგზავნა შესასწორებლად.`,
    savedFactWrongLive: (game: string) => `„${game}“: კითხვა ამოღებულია ყველა ქვეყნიდან და ხელახლა შემოწმდება.`,
    savedFactWrongLocal: (game: string) => `„${game}“: კითხვა ამოღებულია ყველა ქვეყნიდან. გუნდმა იცის.`,
    savedNotGood: (game: string, name: string, reason: string) => `„${game}“: კითხვა დაწუნებულია ${forKa(name)}: ${reason}.`,
    saveFailed: 'არ ვიცით, შეინახა თუ არა. თუ კითხვა ისევ აქ არის, აირჩიე თავიდან.',
    undoFailed: 'გადაწყვეტილება ვერ გაუქმდა. სცადე თავიდან.',
    madeTitle: 'ყველა ქვეყანა ერთად',
    madeHere: (name: string) => `${name}, თამაშების მიხედვით`,
    madeNone: 'ამ ქვეყნისთვის ჯერ არაფერია გაკეთებული.',
    madeQuestions: 'კითხვები',
    madeWords: { live: 'დღე ჩართულია', off: 'დღე მზადაა, მაგრამ გამორთულია', open: 'კითხვა ბოლომდე არ შემოწმებულა', failed: 'კითხვამ შემოწმება ვერ გაიარა' },
    show: 'ნახვა',
    hide: 'დამალვა',
  },
} as const;

/**
 * The words that are others where a question goes live by our checks alone (the gate 'spot_check'): nothing waits for a yes there,
 * and an editor takes out what is wrong.
 */
const LIVE_COPY = {
  en: {
    yesDoes: 'What passes our checks goes live. Take out what is wrong.',
    ownerOffOne: (name: string) => `${name} is not switched on yet. Players get these questions once it is.`,
    tabOpen: (n: number) => `New to you (${n})`,
    reviewEmptyTitle: (name: string) => `You have looked at every question for ${name}.`,
    reviewEmptyBody: 'Nothing waits for you here. New questions come by themselves when they have passed our checks.',
    failedEmptyBody: 'Go back to “New to you”, or choose another country.',
    lookUp: 'Look it up. If it is wrong, take it out.',
    btnGood: 'Fine, next',
    btnNotGood: 'Take out',
    changeHint: 'Players do not get the question until it is changed, has passed our checks again and somebody brings it back. If the fact is wrong, do not ask for an edit: use “Wrong fact” below.',
    notGoodPick: (name: string) => `Why take it out for ${name}?`,
    reviewKeys: (approve: boolean) => `Keys: ${approve ? 'A fine, next · ' : ''}E ask for an edit · R take out · Z undo · ← → look through`,
    savedGood: (game: string, name: string) => `The ${game} question stays in for ${name}.`,
    savedChange: (game: string) => `The ${game} question is out. It waits under “Taken out” until somebody brings it back.`,
    savedNotGood: (game: string, name: string, reason: string) => `The ${game} question is taken out for ${name}: ${reason.toLowerCase()}.`,
  },
  ka: {
    yesDoes: 'რაც შემოწმებას გაივლის, თავისით ირთვება. ამოიღე, რაც არასწორია.',
    ownerOffOne: (name: string) => `${name} ჯერ არ არის ჩართული. მოთამაშეები ამ კითხვებს ჩართვის შემდეგ მიიღებენ.`,
    tabOpen: (n: number) => `ახალი (${n})`,
    reviewEmptyTitle: (name: string) => `${name}: ყველა კითხვა ნანახი გაქვს.`,
    reviewEmptyBody: 'აქ არაფერი გელოდება. ახალი კითხვები თავისით მოვა, როცა შემოწმებას გაივლის.',
    failedEmptyBody: 'დაბრუნდი სიაში „ახალი“ ან აირჩიე სხვა ქვეყანა.',
    lookUp: 'თავად გადაამოწმე. თუ არასწორია, ამოიღე.',
    btnGood: 'კარგია, შემდეგი',
    btnNotGood: 'ამოღება',
    changeHint: 'მოთამაშეები კითხვას ვერ მიიღებენ, სანამ შესწორდება, შემოწმებას თავიდან გაივლის და ვინმე დააბრუნებს. თუ ფაქტია არასწორი, შესწორებას ნუ მოითხოვ: გამოიყენე ღილაკი „ფაქტი არასწორია“ ქვემოთ.',
    notGoodPick: (name: string) => `რატომ იღებ? (${name})`,
    reviewKeys: (approve: boolean) => `კლავიშები: ${approve ? 'A კარგია, შემდეგი · ' : ''}E შესწორება · R ამოღება · Z გაუქმება · ← → გადახედვა`,
    savedGood: (game: string, name: string) => `„${game}“: კითხვა რჩება (${name}).`,
    savedChange: (game: string) => `„${game}“: კითხვა ამოღებულია და დაბრუნებას სიაში „ამოღებული“ ელოდება.`,
    savedNotGood: (game: string, name: string, reason: string) => `„${game}“: კითხვა ამოღებულია ${forKa(name)}: ${reason}.`,
  },
} as const satisfies Record<DeskLang, Partial<Record<keyof typeof COPY.en, unknown>>>;

/** The lists of what is live and what was taken out, in every country. */
export const LIST_WORDS = {
  en: {
    tabLive: (n: number) => `Live (${n})`,
    tabOut: (n: number) => `Taken out (${n})`,
    liveNoneTitle: (name: string) => `No question for ${name} is approved yet.`,
    liveNoneBody: 'What you or another editor approves comes here. It can be taken out here too.',
    outNoneTitle: (name: string) => `Nothing is taken out for ${name}.`,
    outNoneBody: 'What you or another editor takes out, or wants changed, comes here. It can be brought back.',
    saidNo: (by: string) => `Taken out by ${by}.`,
    wished: (by: string) => `${by} asked for a change. Until somebody brings it back, players do not get it.`,
    since: 'The question was changed after that.',
    bringBack: 'Bring it back',
    lookThrough: 'Look through this list',
    textIsNew: 'The text of this question was changed just now. This is the new one: read it again.',
    undoneElsewhere: 'Undone. The question is not in this list now.',
    previous: 'Previous',
    next: 'Next',
    place: (n: number, total: number) => `${n} of ${total}`,
    stillOut: (game: string) => `Somebody said no to the ${game} question while you were looking. It stays out. Read why first.`,
    broughtBack: (game: string, live: boolean) => (live ? `The ${game} question is back. Players may get it once it has passed our checks.` : `The ${game} question is back in the list to check.`),
  },
  ka: {
    tabLive: (n: number) => `ჩართული (${n})`,
    tabOut: (n: number) => `ამოღებული (${n})`,
    liveNoneTitle: (name: string) => `${name}: ჯერ არც ერთი კითხვა არ არის დამტკიცებული.`,
    liveNoneBody: 'აქ მოვა ის, რასაც შენ ან სხვა რედაქტორი დაამტკიცებს. აქედანვე შეგიძლია ამოიღო.',
    outNoneTitle: (name: string) => `${name}: ამოღებული არაფერია.`,
    outNoneBody: 'აქ მოვა ის, რასაც შენ ან სხვა რედაქტორი ამოიღებს ან შესასწორებლად გაგზავნის. დაბრუნებაც აქედან შეიძლება.',
    saidNo: (by: string) => `ამოიღო: ${by}.`,
    wished: (by: string) => `შესწორება მოითხოვა: ${by}. სანამ ვინმე დააბრუნებს, მოთამაშეები ვერ მიიღებენ.`,
    since: 'ამის შემდეგ კითხვა შეიცვალა.',
    bringBack: 'დაბრუნება',
    lookThrough: 'სიის გადახედვა',
    textIsNew: 'ამ კითხვის ტექსტი ახლახან შეიცვალა. ეს ახალი ტექსტია: თავიდან წაიკითხე.',
    undoneElsewhere: 'გაუქმდა. ეს კითხვა ახლა ამ სიაში არ არის.',
    previous: 'წინა',
    next: 'შემდეგი',
    place: (n: number, total: number) => `${n} / ${total}`,
    stillOut: (game: string) => `„${game}“: სანამ უყურებდი, კითხვა კიდევ ვიღაცამ ამოიღო. ის ამოღებული რჩება. ჯერ წაიკითხე, რატომ.`,
    broughtBack: (game: string, live: boolean) => (live ? `„${game}“: კითხვა დაბრუნდა. მოთამაშეები მიიღებენ, როცა შემოწმება გავლილი აქვს.` : `„${game}“: კითხვა დაბრუნდა შესამოწმებელ სიაში.`),
  },
} as const;

/** Said only where questions go live by our checks. */
export const LIVE_WORDS = {
  en: {
    tabCheck: 'Questions',
    /** `on`: the owner has switched the country on, so players really get them. */
    count: (total: number, seen: number, on: boolean) => `${total} ${on ? 'live after' : 'passed'} our checks · you looked at ${seen}`,
    tabSeen: (n: number) => `Looked at (${n})`,
    noneTitle: (name: string) => `No question for ${name} has passed our checks yet.`,
    seenNoneTitle: 'You have not looked at a question here yet.',
    seenNoneBody: 'The questions you call fine come here. You can still take them out.',
    held: (n: number) => `${n} more ${n === 1 ? 'is' : 'are'} not live: a check is not finished, it was changed, or there is a doubt.`,
    heldShow: 'Show why', heldBack: 'Back to the live ones',
    heldWhy: { said: 'Not live: a check did not confirm it.', doubt: 'Not live: somebody doubts it. We are looking into it.', checkers: 'Not live: its words were changed. It waits for our two checkers.', changed: 'Not live: it was changed, and the new text is not checked yet.', unfinished: 'Not live: our checks are not finished yet.' },
    unread: { clue: 'The clue, which nobody has checked since:', facts: 'The facts, which nobody has checked since:' },
    readHint: 'If you have read all of this and it is right, players can get the question again. Your name stands behind it.',
    readIt: 'I read it, it is right',
    readDone: (game: string, live: boolean) => (live ? `The ${game} question is live again. You read it and said it is right.` : `Saved: you read the ${game} question. It is not live yet.`),
    heldNoneTitle: (name: string) => `Nothing is held back for ${name}.`,
    accepted: 'Ordered. The questions go live by themselves when they have passed every check.',
  },
  ka: {
    tabCheck: 'კითხვები',
    count: (total: number, seen: number, on: boolean) => `${on ? 'შემოწმებულია და ჩართულია' : 'შემოწმება გაიარა'}: ${total} · შენ ნახე: ${seen}`,
    tabSeen: (n: number) => `ნანახი (${n})`,
    noneTitle: (name: string) => `${name}: შემოწმება ჯერ არც ერთ კითხვას არ გაუვლია.`,
    seenNoneTitle: 'აქ ჯერ არც ერთი კითხვა არ გინახავს.',
    seenNoneBody: 'აქ მოვა კითხვები, რომლებზეც იტყვი, რომ კარგია. მათი ამოღება მერეც შეგიძლია.',
    held: (n: number) => `კიდევ ${n} ჩართული არ არის: შემოწმება არ დასრულებულა, კითხვა შეიცვალა ან ეჭვია.`,
    heldShow: 'რატომ?', heldBack: 'ჩართულებზე დაბრუნება',
    heldWhy: { said: 'ჩართული არ არის: შემოწმებამ ვერ დაადასტურა.', doubt: 'ჩართული არ არის: ვიღაცას ეჭვი აქვს. ვამოწმებთ.', checkers: 'ჩართული არ არის: ტექსტი შეიცვალა. ელოდება ჩვენს ორ შემმოწმებელს.', changed: 'ჩართული არ არის: შეიცვალა და ახალი ტექსტი ჯერ არ შემოწმებულა.', unfinished: 'ჩართული არ არის: შემოწმება ჯერ არ დასრულებულა.' },
    unread: { clue: 'მინიშნება, რომელიც ჯერ არავის შეუმოწმებია:', facts: 'ფაქტები, რომლებიც ჯერ არავის შეუმოწმებია:' },
    readHint: 'თუ ეს ყველაფერი წაიკითხე და სწორია, მოთამაშეები კითხვას ისევ მიიღებენ. შემოწმება შენი სახელით ჩაიწერება.',
    readIt: 'წავიკითხე, სწორია',
    readDone: (game: string, live: boolean) => (live ? `„${game}“: კითხვა ისევ ჩართულია. შენ წაიკითხე და თქვი, რომ სწორია.` : `„${game}“: შენახულია, რომ წაიკითხე. კითხვა ჯერ ჩართული არ არის.`),
    heldNoneTitle: (name: string) => `${name}: შეჩერებული არაფერია.`,
    accepted: 'შეკვეთილია. კითხვები თავისით ჩაირთვება, როცა ყველა შემოწმებას გაივლის.',
  },
} as const;

type Widened<T> = T extends string ? string : T extends (...args: infer A) => unknown ? (...args: A) => string : { [K in keyof T]: Widened<T[K]> };
export type DeskWords = Widened<typeof COPY.en>;
/** The page's words for a country with this gate. */
export const wordsFor = (lang: DeskLang, gate: DeskGate | undefined): DeskWords => (gate === 'spot_check' ? { ...COPY[lang], ...LIVE_COPY[lang] } : COPY[lang]);

/** Countries that the server knows by their code alone. */
const NAMES: Record<string, { en: string; ka: string; flag: string }> = {
  ar: { en: 'Argentina', ka: 'არგენტინა', flag: '🇦🇷' }, pt: { en: 'Portugal', ka: 'პორტუგალია', flag: '🇵🇹' }, nl: { en: 'Netherlands', ka: 'ნიდერლანდები', flag: '🇳🇱' }, be: { en: 'Belgium', ka: 'ბელგია', flag: '🇧🇪' }, us: { en: 'USA', ka: 'აშშ', flag: '🇺🇸' },
};
const onlyCode = (c: DeskCountry, name: string) => name.toLowerCase() === c.code && NAMES[c.code];
export function countryName(c: DeskCountry, lang: DeskLang): string {
  const name = lang === 'ka' ? c.nameKa : c.name;
  return (onlyCode(c, name) || null)?.[lang] ?? name;
}
export const countryFlag = (c: DeskCountry): string => (onlyCode(c, c.name) || null)?.flag ?? c.flag;

/** The country inside a sentence. */
export const nameInText = (name: string, lang: DeskLang) => (lang === 'en' && ['UK', 'USA', 'Netherlands'].includes(name) ? `the ${name}` : name);

/** Not every browser knows them. */
const MONTHS_KA = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი'];
/** Dates like 1998-05-02 as people write them. */
export const plainDates = (text: string, lang: DeskLang): string =>
  text.replace(/\b((?:18|19|20)\d\d)-(\d\d)-(\d\d)\b/g, (all, y, m, d) => {
    const day = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    if (!(Number(m) >= 1 && Number(m) <= 12 && day.getUTCDate() === Number(d))) return all;
    return lang === 'ka' ? `${Number(d)} ${MONTHS_KA[Number(m) - 1]} ${y}` : day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  });

/** Minutes in a source's words, like 78' or 90+2'. */
export function minutesIn(text: string): Array<{ said: string; minute: string }> {
  const seen = new Map<string, string>();
  for (const m of text.matchAll(/(?<![\d.])(\d{1,3}(?:\+\d{1,2})?)['’′](?![\p{L}\d])/gu)) {
    if (Number.parseInt(m[1]!, 10) <= 120) seen.set(m[0], m[1]!);
  }
  return [...seen].map(([said, minute]) => ({ said, minute }));
}

/** Formats an automatic check detail cleanly: drops generic duplicates like "Not done yet" and localizes common phrases in Georgian. */
export function formatCheckDetail(
  detail: string | null | undefined,
  state: 'passed' | 'open' | 'failed',
  lang: DeskLang,
): string | null {
  const trimmed = (detail ?? '').trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (
    (state === 'open' && (lower === 'not done yet' || lower === 'not done')) ||
    (state === 'passed' && lower === 'passed') ||
    (state === 'failed' && lower === 'failed')
  ) {
    return null;
  }
  const put = (words: Record<DeskLang, string>) => words[lang];
  const about = /^(\d+) other questions? (?:is|are) about this (footballer|line-up)$/i.exec(trimmed);
  const level = /^(\d+)% of (\d+) players right, but called (easy|medium|hard)$/i.exec(trimmed);
  if (STILL_GROWS.test(trimmed)) return put({ en: 'The list can still grow. It needs a date: “as of …”.', ka: 'სია შეიძლება კიდევ გაიზარდოს. საჭიროა თარიღი.' });
  if (about) return put({ en: trimmed, ka: about[2] === 'footballer' ? `ამ ფეხბურთელზე კიდევ ${about[1]} კითხვაა` : `ამ შემადგენლობაზე კიდევ ${about[1]} კითხვაა` });
  if (level) return put({ en: `${level[1]}% of ${level[2]} players got it right, but we called it ${level[3]}`, ka: `სწორად უპასუხა ${level[2]} მოთამაშის ${level[1]}%-მა, ჩვენ კი „${LEVEL_LABELS[level[3] as 'easy'].ka}“ დავარქვით` });
  if (/^second reader: unsure$/i.test(trimmed)) return put({ en: 'The second reader was not sure', ka: 'მეორე წამკითხველი დარწმუნებული არ იყო' });
  if (/^(ka|ru|el|ar|tr|es|pt|de|fr|it|id|en): \S/.test(trimmed)) return put({ en: `Not in the letters of that language: ${trimmed}`, ka: `ამ ენის ასოებით არ წერია: ${trimmed}` });
  const notShown = /^the page supports it, but one thing is not in the quote:\s*/i;
  if (notShown.test(trimmed)) return put({ en: `The page does not show this: ${trimmed.replace(notShown, '')}`, ka: `გვერდზე ეს არ ჩანს (ინგლისურად): ${trimmed.replace(notShown, '')}` });
  if (lang === 'en') {
    if (lower.includes('under 20 plays') || lower.includes('is a guess')) {
      return 'not tested by players yet';
    }
    return trimmed;
  }
  if (lower.startsWith('almost the same question:')) {
    return `თითქმის იგივე კითხვა: ${trimmed.slice('almost the same question:'.length).trim()}`;
  }
  if (lower.startsWith('almost the same list:')) {
    return `თითქმის იგივე სია: ${trimmed.slice('almost the same list:'.length).trim()}`;
  }
  if (lower.includes('under 20 plays') || lower.includes('is a guess')) {
    return 'მოთამაშეებზე ჯერ არ გამოცდილა';
  }
  if (lower === 'a sentence of a page, found there by code') {
    return 'წყაროს გვერდის ციტატა (კოდით ნაპოვნი)';
  }
  if (lower === 'his career table, every club') {
    return 'ფეხბურთელის კარიერის ცხრილი, ყველა კლუბი';
  }
  if (lower === 'the starting eleven of that very match') {
    return 'ამ მატჩის ძირითადი თერთმეტეული';
  }
  // Written by a check, in English only.
  return state === 'passed' ? trimmed : `შენიშვნა ინგლისურად: ${trimmed}`;
}

/** Formats the proof/topic strip honestly so unlinked local tags are never presented as a source proof or leaked in English into Georgian. */
export function formatProofBox(
  proof: { quote: string; sourceTitle: string; sourceUrl: string; said?: boolean },
  lang: DeskLang,
): { label: string; text: string; meta: string; url: string } {
  const t = COPY[lang];
  if (proof.sourceUrl) {
    return {
      label: proof.said ? t.saidLabel : t.proofLabel,
      text: proof.quote,
      meta: proof.sourceTitle,
      url: proof.sourceUrl,
    };
  }
  const titleLower = proof.sourceTitle.toLowerCase();
  const isOwnRecords = titleLower.includes('from our match records') || proof.quote.trim().toLowerCase().startsWith('from our match records');
  if (isOwnRecords) {
    return {
      label: t.ownRecordsLabel,
      // The page says where it comes from in its own language: the English words at the start go.
      text: proof.quote.replace(/^\s*from our match records(, no public page)?\s*[—–:.-]*\s*/i, '') || t.ownRecordsMeta,
      meta: t.ownRecordsMeta,
      url: '',
    };
  }
  const isLocalTag = titleLower.startsWith('local tag');
  const quoteLower = proof.quote.trim().toLowerCase();
  const localizedQuote =
    lang === 'ka' && quoteLower === 'the starting eleven of that very match'
      ? 'ამ მატჩის ძირითადი თერთმეტეული'
      : lang === 'ka' && quoteLower === 'his career table, every club'
        ? 'ფეხბურთელის კარიერის ცხრილი, ყველა კლუბი'
        : proof.quote;
  if (isLocalTag) {
    return {
      label: t.topicLabel,
      text: localizedQuote,
      meta: t.noSourceLinkYet,
      url: '',
    };
  }
  return {
    label: t.sourceCheckLabel,
    text: localizedQuote,
    meta: t.checkNote,
    url: '',
  };
}
