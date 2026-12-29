import type { CheckPointKey, DeskCountry, DeskLang, LocalDeskData, LocalGameKey, PlannedOrder, PreviewScenario } from './local-desk.types';

export interface RejectionReason {
  id: string;
  label: string;
  labelKa: string;
  hardStop?: boolean;
}

export const REJECTION_REASONS: readonly RejectionReason[] = [
  { id: 'fact_wrong', label: 'Fact is wrong (stops item at once)', labelKa: 'ფაქტი არასწორია (მაშინვე ჩერდება)', hardStop: true },
  { id: 'too_hard', label: 'Too hard or obscure', labelKa: 'ზედმეტად რთულია ან უცნობია' },
  { id: 'too_obvious', label: 'Too obvious or boring', labelKa: 'ზედმეტად მარტივია ან მოსაწყენია' },
  { id: 'weak_options', label: 'Weak wrong options', labelKa: 'სუსტი არასწორი ვარიანტებია' },
  { id: 'bad_wording', label: 'Bad wording or Georgian', labelKa: 'ცუდი ტექსტი ან ქართულია' },
  { id: 'not_local', label: 'Not really local', labelKa: 'არ არის ადგილობრივი' },
];

export const CHECK_STATE_LABELS: Record<'passed' | 'open' | 'failed', { en: string; ka: string }> = {
  passed: { en: 'Passed', ka: 'გავლილია' },
  open: { en: 'Open', ka: 'ღიაა' },
  failed: { en: 'Failed', ka: 'ჩავარდა' },
};

export const CHECK_LABELS: Record<CheckPointKey, { en: string; ka: string }> = {
  a: { en: 'Source page', ka: 'წყაროს გვერდი' },
  b: { en: 'Second AI reader', ka: 'მეორე AI წამკითხველი' },
  c: { en: 'Local & stays true', ka: 'ადგილობრივი და მყარი' },
  d: { en: 'No repeat in bank', ka: 'ბაზაში არ მეორდება' },
  e: { en: 'Right level', ka: 'სწორი სირთულე' },
  f: { en: 'All 12 languages', ka: 'ყველა 12 ენა' },
  g: { en: 'Typed answers work', ka: 'აკრეფილი პასუხები მუშაობს' },
};

export const HARD_RULES: ReadonlyArray<{ en: string; ka: string }> = [
  {
    en: 'Second reader from another AI maker (Claude writes, GPT or Gemini checks blind).',
    ka: 'მეორე წამკითხველი სხვა AI შემქმნელისგან (Claude წერს, GPT ან Gemini დამოუკიდებლად ამოწმებს).',
  },
  {
    en: 'Proof sentence checked on a real page by our code.',
    ka: 'წყაროს წინადადებას ჩვენი კოდი რეალურ გვერდზე ამოწმებს.',
  },
  {
    en: 'No repeats across the whole question bank.',
    ka: 'გამეორების შემოწმება მთელ ბაზაში.',
  },
  {
    en: 'All 12 languages present, in the right letters.',
    ka: 'ყველა 12 ენა, სწორი დამწერლობით.',
  },
  {
    en: 'Right difficulty level (real solve rate from 20+ plays, else marked as a guess).',
    ka: 'სწორი სირთულე (რეალური პროცენტი 20+ თამაშიდან, მანამდე — შეფასება).',
  },
  {
    en: 'Your "Good" never skips checks; a fact you mark wrong stops an item at once.',
    ka: 'შენი „კარგია“ შემოწმებებს არ ტოვებს; არასწორი ფაქტი ელემენტს მაშინვე აჩერებს.',
  },
  {
    en: 'Nothing goes live without the owner’s switch for that country.',
    ka: 'არაფერი გადის ლაივში ამ ქვეყნისთვის მფლობელის ჩართვის გარეშე.',
  },
];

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

export const SCENARIO_LABELS: Record<PreviewScenario, { en: string; ka: string }> = {
  normal: { en: 'Normal', ka: 'ჩვეულებრივი' },
  empty: { en: 'Nothing to do', ka: 'ყველაფერი გაკეთებულია' },
  quota: { en: 'Account empty', ka: 'ლიმიტი ამოიწურა' },
  check_failed: { en: 'Check failed', ka: 'შემოწმება ჩავარდა' },
  stuck: { en: 'Order stuck', ka: 'შეკვეთა გაიჭედა' },
  offline: { en: 'Offline', ka: 'კავშირი გაწყდა' },
};

export const COPY = {
  en: {
    pageTitle: 'Local content',
    pageSubtitle: 'See what each country needs, order new items from your agent, and check finished work before it reaches players.',
    allCountries: 'All 8 countries',
    statWaiting: 'Waiting for checks',
    statWaitingNote: 'Checks a–g still running',
    statReady: 'Ready, switch off',
    statReadyNote: 'Waiting for owner switch',
    statLive: 'Live in games',
    statLiveNote: 'Click to see live days & results',
    statReview: 'To look at',
    statReviewNote: 'Finished items for Tato',
    needsTitle: 'What we need this week',
    needsDesc: 'At most 5 gaps chosen by HQ, most urgent first. Target is 30 local days per game.',
    makeThese: 'Make these',
    queued: 'Making now',
    cancel: 'Cancel',
    heldUntilOwner: 'Held until owner switches this country on',
    liveCountryNote: 'Country is switched on by owner',
    needsEmptyTitle: 'Nothing needed this week.',
    needsEmptyBody: 'Every game for this selection is at or above 30 days. You can still order a custom topic below.',
    ideaTitle: 'Your own idea',
    ideaDesc: 'Write in any language, including Georgian. Your agent proposes a short plan before making anything.',
    ideaPlaceholder: 'e.g. "10 easy questions about the Turkish league" or "10 მარტივი კითხვა ქართულ ფეხბურთზე"',
    planIt: 'Make plan',
    planHeader: 'Proposed plan',
    planExamples: '2 example items (preview format)',
    planQuestionLabel: 'One quick question (optional)',
    planConfirm: 'Yes, make them',
    planChange: 'Change',
    planEditHint: 'Adjust anything below or edit your sentence, then confirm.',
    reviewTitle: 'Look at these',
    reviewDesc: 'One item at a time, as the player sees it. Your Good records football approval; checks a–g still decide if it enters the game.',
    reviewLeft: (n: number) => `${n} left`,
    reviewKeys: 'Keys: G Good · C Change · N Not good · Z Undo',
    reviewEmptyTitle: 'You looked at everything waiting.',
    reviewEmptyBody: 'New finished items from your agent will appear here as soon as checks finish.',
    playerViewLabel: 'What the player sees',
    expectedLabel: 'Expected answer',
    proofLabel: 'Proof & source page',
    checksLabel: 'Automatic checks (a–g)',
    btnGood: 'Good',
    btnChange: 'Change',
    btnNotGood: 'Not good',
    changePlaceholder: 'One line: what should the agent change?',
    changeSend: 'Send change',
    notGoodPick: 'Tap why (fact wrong stops the item at once):',
    undo: 'Undo',
    blockedBannerTitle: 'Blocked by automatic checks',
    blockedBannerHint: 'This item cannot enter any game. Ask your agent to rewrite it or drop it.',
    btnRewrite: 'Ask agent to rewrite',
    btnDrop: 'Drop item',
    madeTitle: 'What you made',
    madeDesc: 'What is waiting for checks, ready, or live for players right now — and how players did with it.',
    filterAll: 'All',
    filterLive: 'Live now',
    filterChecks: 'Waiting for checks',
    filterReady: 'Ready (switch off)',
    filterOrders: 'Your orders',
    statusLive: 'In the game',
    statusReadyOff: 'Ready · owner switch off',
    statusChecks: 'Waiting for checks',
    statusMaking: 'Making now',
    statusBlocked: 'Blocked by check',
    statusStuck: 'Stuck',
    ownerOn: 'Owner switch: On',
    ownerOff: 'Owner switch: Off',
    playsFmt: (plays: number, rate: number | null) =>
      rate !== null ? `${rate}% solved (${plays} plays)` : plays > 0 ? `Under 20 plays yet (${plays})` : 'Not played yet',
    retryOrder: 'Retry order',
    cancelOrder: 'Cancel',
    agentTitle: 'Your agent',
    agentOn: 'On',
    agentOff: 'Off',
    agentIdle: 'Idle — ready for your orders',
    agentPaused: 'Paused by Tato — finishes nothing new until turned on',
    agentEmpty: 'Stopped — weekly account limit reached',
    agentWorking: (task: string) => `Working: ${task}`,
    agentAccountLabel: 'Tato’s weekly AI account',
    agentUsedOf: (used: number, cap: number) => `${used}% used (${used} of ${cap} units)`,
    agentLimitLabel: 'Limit Tato sets',
    agentScopeLabel: 'Scope',
    agentScopeText: 'Works only on Tato’s lines and orders.',
    rulesTitle: 'Always on — no button can skip',
    rulesSubtitle: 'Hard quality gates enforced by HQ on every item.',
    bannerQuotaTitle: 'Your weekly AI account limit is full.',
    bannerQuotaBody: 'New orders are paused until Monday 04:00 (Georgia time), or you can raise your limit in the agent panel. You can still review finished items.',
    bannerStuckTitle: 'One order has been stuck for 52 minutes.',
    bannerStuckBody: 'Turkey top-flight lists (Countdown) is waiting on the second reader (GPT-5). You can retry or cancel it below.',
    bannerOfflineTitle: 'You are offline.',
    bannerOfflineBody: 'Showing the last saved view from 18:30 Georgia time. Ordering and review buttons wait until HQ is reachable again.',
    bannerTryAgain: 'Try again',
    bannerCheckFailedTitle: '1 item was blocked by automatic checks.',
    bannerCheckFailedBody: 'It cannot go live. Check the red marks in "Look at these" to rewrite or drop it.',
    previewBarLabel: 'Preview state:',
    countryLabel: 'Country',
    gameLabel: 'Game',
    countLabel: 'How many',
    levelLabel: 'Difficulty',
  },
  ka: {
    pageTitle: 'ადგილობრივი კონტენტი',
    pageSubtitle: 'ნახე რა სჭირდება თითოეულ ქვეყანას, შეუკვეთე შენს აგენტს და გადაამოწმე გამზადებული მასალა.',
    allCountries: 'ყველა 8 ქვეყანა',
    statWaiting: 'ელოდება შემოწმებას',
    statWaitingNote: 'a–g შემოწმებები მიმდინარეობს',
    statReady: 'მზადაა, ჩამრთველი გამორთულია',
    statReadyNote: 'ელოდება მფლობელის ჩართვას',
    statLive: 'თამაშშია ახლა',
    statLiveNote: 'დააჭირე ლაივ დღეებისა და შედეგების სანახავად',
    statReview: 'შესამოწმებელია',
    statReviewNote: 'გამზადებული ელემენტები ტატოსთვის',
    needsTitle: 'რა გვჭირდება ამ კვირაში',
    needsDesc: 'HQ-ის მიერ შერჩეული მაქსიმუმ 5 საჭიროება, ყველაზე სასწრაფო ზემოთ. მიზანი: 30 დღე თითო თამაშში.',
    makeThese: 'გააკეთე ესენი',
    queued: 'კეთდება',
    cancel: 'გაუქმება',
    heldUntilOwner: 'დაიცდის, სანამ მფლობელი ამ ქვეყანას ჩართავს',
    liveCountryNote: 'მფლობელის ჩამრთველი ჩართულია',
    needsEmptyTitle: 'ამ კვირაში არაფერია დამატებით საჭირო.',
    needsEmptyBody: 'ყველა თამაშს 30 დღე ან მეტი აქვს. ქვემოთ მაინც შეგიძლია საკუთარი იდეის შეკვეთა.',
    ideaTitle: 'შენი იდეა',
    ideaDesc: 'დაწერე ნებისმიერ ენაზე, მათ შორის ქართულად. აგენტი ჯერ მოკლე გეგმას გაჩვენებს.',
    ideaPlaceholder: 'მაგ.: „10 მარტივი კითხვა თურქეთის ლიგაზე“ ან „10 easy questions about the Turkish league“',
    planIt: 'გეგმის ნახვა',
    planHeader: 'შემოთავაზებული გეგმა',
    planExamples: '2 საჩვენებელი ნიმუში',
    planQuestionLabel: 'ერთი მოკლე კითხვა (სურვილისამებრ)',
    planConfirm: 'კი, გააკეთე',
    planChange: 'შეცვლა',
    planEditHint: 'შეასწორე პარამეტრები ან ტექსტი და დაადასტურე.',
    reviewTitle: 'გადახედე ამათ',
    reviewDesc: 'თითო-თითოდ, როგორც მოთამაშე ხედავს. შენი „კარგია“ არ ცვლის a–g შემოწმებებს; არასწორი ფაქტი მაშინვე აჩერებს ელემენტს.',
    reviewLeft: (n: number) => `დარჩა ${n}`,
    reviewKeys: 'კლავიშები: G კარგია · C შეცვლა · N არ ვარგა · Z გაუქმება',
    reviewEmptyTitle: 'ყველა გამზადებული ელემენტი ნახე.',
    reviewEmptyBody: 'როგორც კი აგენტი ახალს დაასრულებს და შემოწმება დასრულდება, აქ გამოჩნდება.',
    playerViewLabel: 'რას ხედავს მოთამაშე',
    expectedLabel: 'სწორი პასუხი',
    proofLabel: 'წყარო და დადასტურება',
    checksLabel: 'ავტომატური შემოწმებები (a–g)',
    btnGood: 'კარგია',
    btnChange: 'შეცვლა',
    btnNotGood: 'არ ვარგა',
    changePlaceholder: 'ერთი ხაზი: რა უნდა შეცვალოს აგენტმა?',
    changeSend: 'გაგზავნა',
    notGoodPick: 'აირჩიე მიზეზი (არასწორი ფაქტი მაშინვე აჩერებს):',
    undo: 'დაბრუნება',
    blockedBannerTitle: 'დაბლოკილია ავტომატური შემოწმებით',
    blockedBannerHint: 'ეს ელემენტი თამაშში ვერ შევა. სთხოვე აგენტს თავიდან დაწერა ან წაშალე.',
    btnRewrite: 'თავიდან დაწერა',
    btnDrop: 'წაშლა',
    madeTitle: 'რა გააკეთე',
    madeDesc: 'რამდენი ელოდება შემოწმებას, რამდენია მზად და რა არის თამაშში — მოთამაშეების შედეგებთან ერთად.',
    filterAll: 'ყველა',
    filterLive: 'თამაშშია',
    filterChecks: 'შემოწმებაზეა',
    filterReady: 'მზადაა (გამორთულია)',
    filterOrders: 'შენი შეკვეთები',
    statusLive: 'თამაშშია',
    statusReadyOff: 'მზადაა · ჩამრთველი გამორთულია',
    statusChecks: 'ელოდება შემოწმებას',
    statusMaking: 'კეთდება',
    statusBlocked: 'დაბლოკილია',
    statusStuck: 'გაჭედილია',
    ownerOn: 'მფლობელის ჩამრთველი: ჩართულია',
    ownerOff: 'მფლობელის ჩამრთველი: გამორთულია',
    playsFmt: (plays: number, rate: number | null) =>
      rate !== null ? `${rate}% გამოიცნო (${plays} თამაში)` : plays > 0 ? `ჯერ 20 თამაშზე ნაკლებია (${plays})` : 'ჯერ არ უთამაშიათ',
    retryOrder: 'თავიდან ცდა',
    cancelOrder: 'გაუქმება',
    agentTitle: 'შენი აგენტი',
    agentOn: 'ჩართულია',
    agentOff: 'გამორთულია',
    agentIdle: 'მზადაა — ელოდება შენს შეკვეთებს',
    agentPaused: 'ტატომ დააპაუზა — ახალს არაფერს იწყებს',
    agentEmpty: 'გაჩერებულია — კვირის ლიმიტი ამოიწურა',
    agentWorking: (task: string) => `მუშაობს: ${task}`,
    agentAccountLabel: 'ტატოს კვირის AI ანგარიში',
    agentUsedOf: (used: number, cap: number) => `გამოყენებულია ${used}% (${used} / ${cap} ერთეული)`,
    agentLimitLabel: 'ტატოს დაყენებული ლიმიტი',
    agentScopeLabel: 'არეალი',
    agentScopeText: 'მუშაობს მხოლოდ ტატოს ხაზებსა და შეკვეთებზე.',
    rulesTitle: 'ყოველთვის ჩართულია — ვერცერთი ღილაკი ვერ გამოტოვებს',
    rulesSubtitle: 'HQ-ის მკაცრი წესები ყველა ელემენტისთვის.',
    bannerQuotaTitle: 'კვირის AI ლიმიტი ამოიწურა.',
    bannerQuotaBody: 'ახალი შეკვეთები დაპაუზებულია ორშაბათს 04:00-მდე (თბილისის დროით), ან გაზარდე ლიმიტი აგენტის პანელში. გამზადებული ელემენტების ნახვა მაინც შეგიძლია.',
    bannerStuckTitle: 'ერთი შეკვეთა 52 წუთია გაჭედილია.',
    bannerStuckBody: 'თურქეთის ლიგის სიები (ათვლა) ელოდება მეორე წამკითხველს (GPT-5). ქვემოთ შეგიძლია თავიდან ცდა ან გაუქმება.',
    bannerOfflineTitle: 'კავშირი გაწყვეტილია.',
    bannerOfflineBody: 'ნაჩვენებია ბოლო შენახული მდგომარეობა (18:30). შეკვეთა და გადაწყვეტილებები დაელოდება HQ-თან კავშირს.',
    bannerTryAgain: 'თავიდან ცდა',
    bannerCheckFailedTitle: '1 ელემენტი დაბლოკა ავტომატურმა შემოწმებამ.',
    bannerCheckFailedBody: 'თამაშში ვერ შევა. ნახე წითელი ნიშნები „გადახედე ამათ“ ბლოკში.',
    previewBarLabel: 'სატესტო მდგომარეობა:',
    countryLabel: 'ქვეყანა',
    gameLabel: 'თამაში',
    countLabel: 'რაოდენობა',
    levelLabel: 'სირთულე',
  },
} as const;

export function countryName(c: DeskCountry, lang: DeskLang): string {
  return lang === 'ka' ? c.nameKa : c.name;
}

const COUNTRY_HINTS: Array<{ code: string; pattern: RegExp }> = [
  { code: 'tr', pattern: /turk|süper lig|super lig|istanbul|galatasaray|fenerbah|besiktas|beşiktaş|trabzon|თურქ/i },
  { code: 'ge', pattern: /georg|tbilisi|erovnuli|dinamo|batumi|საქართველ|ქართ|თბილის|დინამო|ეროვნულ/i },
  { code: 'es', pattern: /spain|spanish|la liga|madrid|barca|barcelona|sevilla|ესპან/i },
  { code: 'it', pattern: /ital|serie a|milan|juve|roma|napoli|იტალ/i },
  { code: 'uk', pattern: /\buk\b|england|english|premier league|scotland|ბრიტან|ინგლის|პრემიერ/i },
  { code: 'fr', pattern: /franc|french|ligue 1|paris|lyon|marseille|საფრანგ|ფრანგ/i },
  { code: 'de', pattern: /german|bundesliga|bayern|dortmund|გერმან|ბუნდეს/i },
  { code: 'br', pattern: /brazil|brasileir|flamengo|palmeiras|santos|ბრაზილ/i },
];

const GAME_HINTS: Array<{ game: LocalGameKey; pattern: RegExp }> = [
  { game: 'missingXi', pattern: /missing xi|line-?up|starting xi|eleven|შემადგენლობ/i },
  { game: 'careerPath', pattern: /career|path|კარიერ/i },
  { game: 'countdown', pattern: /countdown|list|lists|ათვლ|სია|სიებ/i },
  { game: 'ticTacToe', pattern: /tic tac|grid|board|ჯვარედინ|დაფ/i },
  { game: 'moneyDrop', pattern: /money drop|question|trivia|კითხვ/i },
];

/** Pure: turns Tato's free-text prompt (English, Georgian, or any language) into a concise agent plan. */
export function parseIdeaPrompt(raw: string, data: LocalDeskData, activeCountry: string): PlannedOrder {
  const prompt = raw.trim();
  const matchedCountry = COUNTRY_HINTS.find((h) => h.pattern.test(prompt))?.code
    ?? (activeCountry !== 'all' ? activeCountry : 'ge');
  const matchedGame = GAME_HINTS.find((h) => h.pattern.test(prompt))?.game ?? 'moneyDrop';

  const countMatch = prompt.match(/\b(\d{1,2})\b/);
  const parsedCount = countMatch ? Number(countMatch[1]) : 10;
  const count = Math.max(3, Math.min(30, parsedCount));

  let level: PlannedOrder['level'] = 'mixed';
  if (/\beasy\b|მარტივ/i.test(prompt)) level = 'easy';
  else if (/\bhard\b|რთულ/i.test(prompt)) level = 'hard';
  else if (/\bmedium\b|საშუალო/i.test(prompt)) level = 'medium';

  const byCountry = data.planExamples[matchedCountry] ?? data.planExamples.default ?? {};
  const examples = byCountry[matchedGame] ?? byCountry.moneyDrop ?? data.planExamples.default?.moneyDrop ?? [];

  const needsGameClarification = !GAME_HINTS.some((h) => h.pattern.test(prompt)) || /question|კითხვ/i.test(prompt);
  const question = needsGameClarification
    ? {
        text: 'Where should these questions appear?',
        textKa: 'რომელ თამაშში ჩაჯდეს ეს კითხვები?',
        options: [
          { id: 'moneyDrop', label: 'Daily Money Drop (1 of 5 local)', labelKa: 'ყოველდღიური Money Drop (5-დან 1)' },
          { id: 'countdown', label: 'Daily Countdown (dated lists)', labelKa: 'ყოველდღიური ათვლა (თარიღიანი სია)' },
        ],
      }
    : {
        text: 'Focus on recent seasons (2010–2026) or all-time classics?',
        textKa: 'ბოლო სეზონებზე (2010–2026) თუ ყველა დროის კლასიკაზე?',
        options: [
          { id: 'recent', label: 'Mostly 2010–2026', labelKa: 'უმეტესად 2010–2026' },
          { id: 'all_time', label: 'All-time classics', labelKa: 'ყველა დროის კლასიკა' },
        ],
      };

  const estUnits = Math.max(2, Math.round(count * (matchedGame === 'missingXi' || matchedGame === 'careerPath' ? 0.3 : 0.6)));

  return {
    prompt,
    countryCode: matchedCountry,
    game: matchedGame,
    count,
    level,
    examples: examples.slice(0, 2),
    question,
    selectedOption: question.options[0]?.id ?? null,
    estUnits,
  };
}
