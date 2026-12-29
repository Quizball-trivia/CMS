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
  open: { en: 'Not done yet', ka: 'ჯერ არ დასრულებულა' },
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
    en: 'Second reader from another AI maker (Claude writes on Tato’s seat; GPT or Gemini checks blind).',
    ka: 'მეორე წამკითხველი სხვა AI შემქმნელისგან (Claude წერს ტატოს ანგარიშით, GPT ან Gemini დამოუკიდებლად ამოწმებს).',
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
    en: 'First 2 weeks of a country: items wait for Tato’s Good after checks a–g pass. After that they enter by themselves and Tato spot-checks. A fact marked wrong always stops an item at once.',
    ka: 'ქვეყნის პირველი 2 კვირა: შემოწმებების შემდეგ ელემენტი ტატოს „კარგია“-ს ელოდება. შემდეგ თავისით შედის და ტატო შერჩევით ამოწმებს. არასწორი ფაქტი ყოველთვის მაშინვე ჩერდება.',
  },
  {
    en: 'Nothing goes live without the owner’s switch for that country. No API keys — subscriptions only.',
    ka: 'არაფერი გადის ლაივში მფლობელის ჩართვის გარეშე. მხოლოდ გამოწერის ანგარიშები, API გასაღების გარეშე.',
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
    allCountries: 'All 8 countries',
    ownerOffAll: 'Owner switch is off for all countries — finished items wait until the owner switches a country on. Starting with Georgia and Turkey.',
    ownerOffOne: (name: string) => `Held until the owner switches ${name} on.`,
    gateWait: 'First 2 weeks: waits for Tato’s Good',
    gateSpot: 'After 2 weeks: goes in by itself, Tato spot-checks',
    needsTitle: 'What we need this week',
    makeThese: 'Make these',
    ordered: 'Ordered',
    cancel: 'Cancel',
    needsEmptyHeadline: 'Nothing needed this week.',
    needsEmptyBody: 'Every game here has enough days for now. You can still order your own idea below.',
    toLookAtButton: (n: number) => (n === 1 ? '1 to look at' : `${n} to look at`),
    toLookAtSub: 'Check finished items as the player sees them',
    toLookAtEmpty: 'Nothing waiting to look at right now.',
    openReview: 'Look at these',
    backToDesk: 'Back',
    ideaTitle: 'Your own idea',
    ideaPlaceholder: 'Any language, also Georgian — e.g. "10 easy questions about the Turkish league"',
    planIt: 'Make plan',
    planHeader: 'Plan from your agent',
    planExamples: '2 examples',
    planConfirm: 'Yes, make them',
    planChange: 'Change',
    planEditHint: 'Adjust anything below, then confirm.',
    reviewTitle: 'Look at these',
    reviewKeys: 'Keys: G Good · C Change · N Not good · Z Undo',
    reviewEmptyTitle: 'You looked at everything waiting.',
    reviewEmptyBody: 'New items will appear here after checks finish.',
    playerViewLabel: 'What the player sees',
    expectedLabel: 'Answer',
    proofLabel: 'Proof',
    allChecksPassed: 'All checks a–g passed.',
    checksAttention: 'Checks not green yet',
    btnGood: 'Good',
    btnChange: 'Change',
    btnNotGood: 'Not good',
    changePlaceholder: 'One line: what should change?',
    changeSend: 'Send',
    notGoodPick: 'Tap why (fact wrong stops the item at once):',
    undo: 'Undo',
    blockedBannerTitle: 'Blocked by automatic checks',
    blockedBannerHint: 'Cannot enter any game. Rewrite or drop it.',
    btnRewrite: 'Ask agent to rewrite',
    btnDrop: 'Drop item',
    madeClosedTitle: 'What you made',
    madeClosedSummary: (live: number, builtOff: number, checks: number) =>
      `${live} live (waits for the owner) · ${builtOff} Tic Tac Toe days built (off) · ${checks.toLocaleString('en-US')} waiting for checks`,
    madeNoLiveNote: '0 local items are live in any country yet. Tic Tac Toe’s 78 days are built in the local copy and switched off. Once the owner switches a country on, player solve rates appear here (only from 20+ plays).',
    countryGateTitle: 'Review rule per country (first 2 weeks wait for Good, then spot-check)',
    rulesClosedTitle: 'Always on — rules no button can skip',
    rulesClosedSummary: 'Second AI reader, page proof, no repeats, 12 languages, owner switch required',
    show: 'Show',
    hide: 'Hide',
    statusReadyOff: 'Built · switched off (0 live)',
    statusChecks: 'Waiting for checks',
    statusMaking: 'Ordered · making now',
    statusStuck: 'Stuck',
    ownerOff: 'Owner switch: Off',
    retryOrder: 'Retry order',
    cancelOrder: 'Cancel',
    agentOn: 'On',
    agentOff: 'Off',
    agentUsedShort: (used: number) => `${used}% used this week`,
    agentLimitBtn: (lim: number) => `Limit ${lim}%`,
    agentIdle: 'Idle — ready for your orders',
    agentPaused: 'Stopped by Tato — starts nothing new until switched on',
    agentEmpty: 'Stopped — weekly seat limit reached',
    agentWorking: (task: string) => `Working: ${task}`,
    agentLimitLabel: 'Stop agent at this share of Tato’s weekly Claude seat',
    agentScopeText: 'Works only on Tato’s lines and orders. Subscription seat only, never an API key.',
    bannerQuotaTitle: 'Your weekly Claude seat limit is full.',
    bannerQuotaBody: 'New orders wait until Monday 04:00 (Georgia time), or raise your limit above. Reviewing still works.',
    bannerStuckTitle: 'One order has been stuck for 52 minutes.',
    bannerStuckBody: 'Turkey · 10 Countdown lists is waiting on the second reader (GPT seat).',
    bannerOfflineTitle: 'You are offline.',
    bannerOfflineBody: 'Showing the last saved view. Ordering and review wait until HQ is back.',
    bannerTryAgain: 'Try again',
    bannerCheckFailedTitle: '1 item was blocked by automatic checks.',
    bannerCheckFailedBody: 'Open Look at these to rewrite or drop it. It cannot go live.',
    previewBarLabel: 'Preview state:',
    countryLabel: 'Country',
    gameLabel: 'Game',
    countLabel: 'How many',
    levelLabel: 'Difficulty',
  },
  ka: {
    pageTitle: 'ადგილობრივი კონტენტი',
    allCountries: 'ყველა 8 ქვეყანა',
    ownerOffAll: 'მფლობელის ჩამრთველი ყველა ქვეყანაში გამორთულია — გამზადებული მასალა მფლობელის ჩართვას ელოდება. პირველი ქვეყნები: საქართველო და თურქეთი.',
    ownerOffOne: (name: string) => `დაიცდის, სანამ მფლობელი ${name}-ს ჩართავს.`,
    gateWait: 'პირველი 2 კვირა: ელოდება ტატოს „კარგია“-ს',
    gateSpot: '2 კვირის შემდეგ: თავისით შედის, ტატო შერჩევით ამოწმებს',
    needsTitle: 'რა გვჭირდება ამ კვირაში',
    makeThese: 'გააკეთე ესენი',
    ordered: 'შეკვეთილია',
    cancel: 'გაუქმება',
    needsEmptyHeadline: 'ამ კვირაში დამატებით არაფერია საჭირო.',
    needsEmptyBody: 'ყველა თამაშს საკმარისი დღე აქვს. ქვემოთ მაინც შეგიძლია საკუთარი იდეის შეკვეთა.',
    toLookAtButton: (n: number) => `${n} სანახავი`,
    toLookAtSub: 'ნახე გამზადებული მასალა მოთამაშის თვალით',
    toLookAtEmpty: 'ახლა შესამოწმებელი არაფერია.',
    openReview: 'გადახედე ამათ',
    backToDesk: 'უკან',
    ideaTitle: 'შენი იდეა',
    ideaPlaceholder: 'ნებისმიერ ენაზე, მათ შორის ქართულად — მაგ. „10 მარტივი კითხვა თურქეთის ლიგაზე“',
    planIt: 'გეგმის ნახვა',
    planHeader: 'აგენტის გეგმა',
    planExamples: '2 ნიმუში',
    planConfirm: 'კი, გააკეთე',
    planChange: 'შეცვლა',
    planEditHint: 'შეასწორე პარამეტრები და დაადასტურე.',
    reviewTitle: 'გადახედე ამათ',
    reviewKeys: 'კლავიშები: G კარგია · C შეცვლა · N არ ვარგა · Z დაბრუნება',
    reviewEmptyTitle: 'ყველა გამზადებული ელემენტი ნახე.',
    reviewEmptyBody: 'ახალი მასალა შემოწმების შემდეგ აქ გამოჩნდება.',
    playerViewLabel: 'რას ხედავს მოთამაშე',
    expectedLabel: 'პასუხი',
    proofLabel: 'წყარო',
    allChecksPassed: 'ყველა შემოწმება (a–g) გავლილია.',
    checksAttention: 'შემოწმებები, რომლებიც ჯერ მწვანე არ არის',
    btnGood: 'კარგია',
    btnChange: 'შეცვლა',
    btnNotGood: 'არ ვარგა',
    changePlaceholder: 'ერთი ხაზი: რა უნდა შეიცვალოს?',
    changeSend: 'გაგზავნა',
    notGoodPick: 'აირჩიე მიზეზი (არასწორი ფაქტი მაშინვე აჩერებს):',
    undo: 'დაბრუნება',
    blockedBannerTitle: 'დაბლოკილია ავტომატური შემოწმებით',
    blockedBannerHint: 'თამაშში ვერ შევა. სთხოვე თავიდან დაწერა ან წაშალე.',
    btnRewrite: 'თავიდან დაწერა',
    btnDrop: 'წაშლა',
    madeClosedTitle: 'რა გააკეთე',
    madeClosedSummary: (live: number, builtOff: number, checks: number) =>
      `${live} ლაივში (ელოდება მფლობელს) · ${builtOff} ჯვარედინის დღე აწყობილია (გამორთული) · ${checks.toLocaleString('en-US')} შემოწმებაზე`,
    madeNoLiveNote: 'ჯერ არცერთ ქვეყანაში ადგილობრივი კონტენტი ლაივში არ არის. ჯვარედინის 78 დღე აწყობილია და გამორთულია. ჩართვის შემდეგ მოთამაშეების შედეგები გამოჩნდება (20+ თამაშიდან).',
    countryGateTitle: 'შემოწმების წესი ქვეყნების მიხედვით (პირველი 2 კვირა ელოდება „კარგია“-ს)',
    rulesClosedTitle: 'ყოველთვის ჩართულია — ვერცერთი ღილაკი ვერ გამოტოვებს',
    rulesClosedSummary: 'მეორე AI წამკითხველი, წყაროს გვერდი, გამეორებების გარეშე, 12 ენა, მფლობელის ჩართვა',
    show: 'ნახვა',
    hide: 'დამალვა',
    statusReadyOff: 'აწყობილია · გამორთულია (0 ლაივში)',
    statusChecks: 'ელოდება შემოწმებას',
    statusMaking: 'შეკვეთილია · კეთდება',
    statusStuck: 'გაჭედილია',
    ownerOff: 'მფლობელის ჩამრთველი: გამორთულია',
    retryOrder: 'თავიდან ცდა',
    cancelOrder: 'გაუქმება',
    agentOn: 'ჩართულია',
    agentOff: 'გამორთულია',
    agentUsedShort: (used: number) => `ამ კვირაში ${used}% გამოყენებულია`,
    agentLimitBtn: (lim: number) => `ლიმიტი ${lim}%`,
    agentIdle: 'მზადაა — ელოდება შენს შეკვეთებს',
    agentPaused: 'ტატომ გააჩერა — ახალს არაფერს იწყებს',
    agentEmpty: 'გაჩერებულია — კვირის ლიმიტი ამოიწურა',
    agentWorking: (task: string) => `მუშაობს: ${task}`,
    agentLimitLabel: 'აგენტი გაჩერდეს ტატოს კვირის Claude ანგარიშის ამ ზღვარზე',
    agentScopeText: 'მუშაობს მხოლოდ ტატოს ხაზებსა და შეკვეთებზე. მხოლოდ გამოწერის ანგარიში, API გასაღების გარეშე.',
    bannerQuotaTitle: 'კვირის Claude ანგარიშის ლიმიტი ამოიწურა.',
    bannerQuotaBody: 'ახალი შეკვეთები დაიცდის ორშაბათს 04:00-მდე, ან გაზარდე ლიმიტი ზემოთ. ნახვა მაინც მუშაობს.',
    bannerStuckTitle: 'ერთი შეკვეთა 52 წუთია გაჭედილია.',
    bannerStuckBody: 'თურქეთი · 10 ათვლის სია ელოდება მეორე წამკითხველს (GPT).',
    bannerOfflineTitle: 'კავშირი გაწყვეტილია.',
    bannerOfflineBody: 'ნაჩვენებია ბოლო შენახული მდგომარეობა. შეკვეთა და ნახვა დაელოდება HQ-ს.',
    bannerTryAgain: 'თავიდან ცდა',
    bannerCheckFailedTitle: '1 ელემენტი დაბლოკა ავტომატურმა შემოწმებამ.',
    bannerCheckFailedBody: 'გახსენი „გადახედე ამათ“ თავიდან დასაწერად ან წასაშლელად.',
    previewBarLabel: 'სატესტო მდგომარეობა:',
    countryLabel: 'ქვეყანა',
    gameLabel: 'თამაში',
    countLabel: 'რაოდენობა',
    levelLabel: 'სირთულე',
  },
} as const;

const KA_DATIVE: Record<string, string> = {
  ge: 'საქართველოს',
  tr: 'თურქეთს',
  es: 'ესპანეთს',
  it: 'იტალიას',
  uk: 'დიდ ბრიტანეთს',
  fr: 'საფრანგეთს',
  de: 'გერმანიას',
  br: 'ბრაზილიას',
};

export function countryNameDativeKa(code: string, fallback: string): string {
  return KA_DATIVE[code] ?? `${fallback}-ს`;
}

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

  const isScript = matchedGame === 'missingXi' || matchedGame === 'careerPath';
  const readyTime = isScript ? 'Ready in about 15 min (script)' : 'Ready tomorrow morning';
  const readyTimeKa = isScript ? 'მზად იქნება ~15 წუთში (სკრიპტი)' : 'მზად იქნება ხვალ დილით';

  const byCountry = data.planExamples?.[matchedCountry] ?? data.planExamples?.default ?? {};
  const examples = byCountry[matchedGame] ?? byCountry.moneyDrop ?? data.planExamples?.default?.moneyDrop ?? [];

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

  const estPct = Math.max(1, Math.round(count * (isScript ? 0.15 : 0.45)));

  return {
    prompt,
    countryCode: matchedCountry,
    game: matchedGame,
    count,
    level,
    readyTime,
    readyTimeKa,
    examples: examples.slice(0, 2),
    question,
    selectedOption: question.options[0]?.id ?? null,
    estPct,
  };
}
