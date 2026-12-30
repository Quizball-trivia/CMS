import type { CheckPointKey, DeskCountry, DeskLang, LocalGameKey } from './local-desk.types';

export interface RejectionReason {
  id: 'fact_wrong' | 'too_hard' | 'too_obvious' | 'weak_options' | 'bad_wording' | 'not_local';
  label: string;
  labelKa: string;
  hardStop?: boolean;
}

export const REJECTION_REASONS: readonly RejectionReason[] = [
  { id: 'fact_wrong', label: 'This fact is wrong', labelKa: 'ეს ფაქტი არასწორია', hardStop: true },
  { id: 'too_hard', label: 'Too hard or obscure', labelKa: 'ზედმეტად რთულია ან უცნობია' },
  { id: 'too_obvious', label: 'Too obvious or boring', labelKa: 'ზედმეტად მარტივია ან მოსაწყენია' },
  { id: 'weak_options', label: 'Weak wrong options', labelKa: 'სუსტი არასწორი ვარიანტებია' },
  { id: 'bad_wording', label: 'Bad wording or Georgian', labelKa: 'ცუდი ტექსტი ან ქართულია' },
  { id: 'not_local', label: 'Not really local', labelKa: 'არ არის ადგილობრივი' },
];

export const CHECK_STATE_LABELS: Record<'passed' | 'open' | 'failed', { en: string; ka: string }> = {
  passed: { en: 'Passed', ka: 'გავლილია' },
  open: { en: 'Not checked yet', ka: 'ჯერ არ შემოწმებულა' },
  failed: { en: 'Did not pass', ka: 'ვერ გაიარა' },
};

export const HELPER_STATE_LABELS: Record<'working' | 'waiting_for_account' | 'done', { en: string; ka: string }> = {
  working: { en: 'Working', ka: 'მუშაობს' },
  waiting_for_account: { en: 'Waiting for an account', ka: 'ელოდება ანგარიშს' },
  done: { en: 'Done', ka: 'მზადაა' },
};

export const CHECK_LABELS: Record<CheckPointKey, { en: string; ka: string }> = {
  a: { en: 'Source page', ka: 'წყაროს გვერდი' },
  b: { en: 'Second reader', ka: 'მეორე წამკითხველი' },
  c: { en: 'Fits this country', ka: 'ამ ქვეყანას შეესაბამება' },
  d: { en: 'Not already in the game', ka: 'თამაშში არ მეორდება' },
  e: { en: 'Difficulty', ka: 'სირთულე' },
  f: { en: 'All 12 languages', ka: 'ყველა 12 ენა' },
  g: { en: 'Typed answers', ka: 'აკრეფილი პასუხები' },
};

/** Short plain-language reason shown on top of a failed card and beside the disabled Good button. */
export const PLAIN_FAIL_REASONS: Record<CheckPointKey, { en: string; ka: string }> = {
  a: { en: 'No source page', ka: 'წყაროს გვერდი აკლია' },
  b: { en: 'Fact not confirmed', ka: 'ფაქტი არ არის დადასტურებული' },
  c: { en: 'Wrong country', ka: 'არასწორი ქვეყანა' },
  d: { en: 'Repeat', ka: 'განმეორება' },
  e: { en: 'Level', ka: 'სირთულე' },
  f: { en: 'A language is missing', ka: 'ენა აკლია' },
  g: { en: 'Typed answer problem', ka: 'აკრეფილი პასუხის პრობლემა' },
};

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

export const COPY = {
  en: {
    pageTitle: 'Local content',
    ownerOffOne: (name: string) => `Local questions for ${name} are not switched on for players. Only the owner can do that.`,
    leftToday: (left: number, done: number) => `${left} left to look at · ${done} done today`,
    tabOpen: (n: number) => `To look at (${n})`,
    tabFailed: (n: number) => `Did not pass a check (${n})`,
    allGames: (n: number) => `All games (${n})`,
    loadingCountry: 'Loading country…',
    reviewEmptyTitle: 'Nothing left to look at for this country.',
    reviewEmptyBody: 'Pick another country or game above.',
    failedEmptyTitle: 'No failed items for this country.',
    failedEmptyBody: 'Switch back to To look at above, or pick another country.',
    playerViewLabel: 'What the player sees',
    expectedLabel: 'Answer',
    proofLabel: 'Proof',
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
    refreshFailed: 'Your last decision is saved, but the next question could not be loaded.',
    tryAgain: 'Try again',
    alreadyDone: 'Somebody has decided on this question already. The list is loaded again.',
    allChecksPassed: 'All automatic checks passed.',
    checksAttention: 'Still to check',
    helperStatusLabel: 'Helper',
    dismissLabel: 'Dismiss',
    gameFilterLabel: 'Game',
    blockedBannerTitle: (reason: string) => `Did not pass a check: ${reason}`,
    blockedBannerFallback: 'Did not pass a check',
    blockedBannerHint: 'Good is off. You can mark "This fact is wrong", pick another reason, or leave a Change note for the team.',
    goodOffReason: (reason: string) => `Good is off: ${reason}`,
    btnGood: 'Good',
    btnChange: 'Change',
    btnNotGood: 'Not good',
    btnFactWrong: 'This fact is wrong',
    changePlaceholder: 'One line for the team: what should change?',
    changeSend: 'Save note',
    notGoodPick: 'Pick a reason:',
    factWrongNote: 'Takes the question out of the local lists of every country. The team sees why.',
    reviewKeys: 'Keys: G Good · C Change · N Not good · Z Undo',
    saving: 'Saving…',
    undo: 'Undo',
    undoing: 'Undoing…',
    savedGood: 'Saved: marked Good.',
    savedChange: 'Note saved for the team.',
    savedFactWrongLive: 'Taken out of all local lists. The live question is checked again too.',
    savedFactWrongLocal: 'Taken out of all local lists and written down for the team.',
    savedNotGood: (reason: string) => `Saved: refused (${reason}).`,
    saveFailed: 'Could not save decision — nothing was changed. Try again.',
    undoDone: 'Undone — item restored.',
    undoFailed: 'Could not undo decision — try again.',
    loadingNextPage: 'Loading next cards…',
    needsTitle: 'What we need',
    needsEmpty: 'No shortages right now for this country.',
    makeBatch: (n: number, unit: string) => `Make ${n} ${unit}`,
    orderedPairLimit: (used: number, max: number) => `Ordered for tonight (${used}/${max})`,
    orderedNightLimit: "Tonight's limit reached",
    cannotStartFromHq: 'Cannot start from HQ yet',
    nightlyCapLine: (used: number, max: number, perPair: number) =>
      `Tonight's limit: ${used} of ${max} ordered (max ${perPair} per game & country).`,
    ordersTitle: 'Orders',
    cancelOrder: 'Cancel',
    orderStateQueued: 'Queued',
    orderStateRunning: 'Running',
    orderStateDone: 'Done',
    orderStateCancelled: 'Cancelled',
    orderCreated: (name: string) => `Order saved: ${name}.`,
    orderCancelled: 'Order cancelled.',
    orderFailed: 'Could not save order.',
    ideaTitle: 'My own idea',
    ideaPlaceholder: 'Any language, also Georgian — e.g. "5 easy questions about the Turkish league"',
    ideaSubmit: 'Make plan',
    ideaNoSeat: 'Waiting for an account',
    ideaNoSeatHint: 'When an account is free, the helper will answer here with a plan and 2 examples.',
    ideaConfirm: 'Yes, make them',
    ideaCancel: 'Cancel',
    ideaExamples: '2 examples',
    madeTitle: 'What is made',
    madeSummary: (live: number, builtOff: number, open: number, failed: number) =>
      `${live} live · ${builtOff} built & switched off · ${open} open questions · ${failed} failed`,
    agentNoAccount: 'Waiting for an account',
    usageNotKnown: 'not known',
    show: 'Show',
    hide: 'Hide',
  },
  ka: {
    pageTitle: 'ადგილობრივი კონტენტი',
    ownerOffOne: (name: string) => `${name}: ადგილობრივი კითხვები მოთამაშეებისთვის ჯერ ჩართული არ არის. ჩართვა მხოლოდ მფლობელს შეუძლია.`,
    leftToday: (left: number, done: number) => `დარჩა ${left} · დღეს გაკეთებული: ${done}`,
    tabOpen: (n: number) => `სანახავი (${n})`,
    tabFailed: (n: number) => `შემოწმება ვერ გაიარა (${n})`,
    allGames: (n: number) => `ყველა თამაში (${n})`,
    loadingCountry: 'ქვეყნის ჩატვირთვა…',
    reviewEmptyTitle: 'ამ ქვეყანაში სანახავი აღარ დარჩა.',
    reviewEmptyBody: 'აირჩიე სხვა ქვეყანა ან თამაში ზემოთ.',
    failedEmptyTitle: 'ამ ქვეყანაში ჩავარდნილი ელემენტები არ არის.',
    failedEmptyBody: 'დაბრუნდი „სანახავი“-ზე ზემოთ ან აირჩიე სხვა ქვეყანა.',
    playerViewLabel: 'რას ხედავს მოთამაშე',
    expectedLabel: 'პასუხი',
    proofLabel: 'წყარო',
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
    refreshFailed: 'შენი ბოლო გადაწყვეტილება შენახულია, მაგრამ შემდეგი კითხვა ვერ ჩაიტვირთა.',
    tryAgain: 'სცადე თავიდან',
    alreadyDone: 'ამ კითხვაზე გადაწყვეტილება უკვე მიღებულია. სია თავიდან ჩაიტვირთა.',
    allChecksPassed: 'ყველა ავტომატური შემოწმება გავლილია.',
    checksAttention: 'ჯერ კიდევ შესამოწმებელია',
    helperStatusLabel: 'დამხმარე',
    dismissLabel: 'დახურვა',
    gameFilterLabel: 'თამაში',
    blockedBannerTitle: (reason: string) => `შემოწმება ვერ გაიარა: ${reason}`,
    blockedBannerFallback: 'შემოწმება ვერ გაიარა',
    blockedBannerHint: '„კარგია“ გამორთულია. შეგიძლია მონიშნო „ეს ფაქტი არასწორია“, სხვა მიზეზი, ან დაუტოვო შენიშვნა გუნდს.',
    goodOffReason: (reason: string) => `გამორთულია: ${reason}`,
    btnGood: 'კარგია',
    btnChange: 'შეცვლა',
    btnNotGood: 'არ ვარგა',
    btnFactWrong: 'ეს ფაქტი არასწორია',
    changePlaceholder: 'ერთი ხაზი გუნდისთვის: რა უნდა შეიცვალოს?',
    changeSend: 'შენახვა',
    notGoodPick: 'აირჩიე მიზეზი:',
    factWrongNote: 'კითხვა ამოვა ყველა ქვეყნის ადგილობრივი სიიდან. გუნდი დაინახავს, რატომ.',
    reviewKeys: 'კლავიშები: G კარგია · C შეცვლა · N არ ვარგა · Z დაბრუნება',
    saving: 'ინახება…',
    undo: 'დაბრუნება',
    undoing: 'ბრუნდება…',
    savedGood: 'შენახულია: კარგია.',
    savedChange: 'შენიშვნა შენახულია გუნდისთვის.',
    savedFactWrongLive: 'ამოღებულია ყველა ადგილობრივი სიიდან. საერთო თამაშის კითხვაც თავიდან შემოწმდება.',
    savedFactWrongLocal: 'ამოღებულია ყველა ადგილობრივი სიიდან და ჩაწერილია გუნდისთვის.',
    savedNotGood: (reason: string) => `შენახულია: უარყოფილია (${reason}).`,
    saveFailed: 'ვერ შეინახა — არაფერი შეცვლილა. სცადე თავიდან.',
    undoDone: 'გაუქმდა — ელემენტი დაბრუნდა.',
    undoFailed: 'დაბრუნება ვერ მოხერხდა — სცადე თავიდან.',
    loadingNextPage: 'შემდეგი ბარათების ჩატვირთვა…',
    needsTitle: 'რა გვჭირდება',
    needsEmpty: 'ამ ქვეყანაში დეფიციტი ახლა არ არის.',
    makeBatch: (n: number, unit: string) => `შეკვეთა: ${n} ${unit}`,
    orderedPairLimit: (used: number, max: number) => `დღეს შეკვეთილია (${used}/${max})`,
    orderedNightLimit: 'ღამის ლიმიტი ამოიწურა',
    cannotStartFromHq: 'HQ-დან ჯერ ვერ იწყება',
    nightlyCapLine: (used: number, max: number, perPair: number) =>
      `ღამის ლიმიტი: ${used} / ${max} შეკვეთილია (მაქს. ${perPair} თამაშსა და ქვეყანაზე).`,
    ordersTitle: 'შეკვეთები',
    cancelOrder: 'გაუქმება',
    orderStateQueued: 'რიგშია',
    orderStateRunning: 'მუშაობს',
    orderStateDone: 'მზადაა',
    orderStateCancelled: 'გაუქმებულია',
    orderCreated: (name: string) => `შეკვეთა შენახულია: ${name}.`,
    orderCancelled: 'შეკვეთა გაუქმდა.',
    orderFailed: 'შეკვეთა ვერ შეინახა.',
    ideaTitle: 'ჩემი იდეა',
    ideaPlaceholder: 'ნებისმიერ ენაზე, მათ შორის ქართულად — მაგ. „5 მარტივი კითხვა თურქეთის ლიგაზე“',
    ideaSubmit: 'გეგმის ნახვა',
    ideaNoSeat: 'ელოდება ანგარიშს',
    ideaNoSeatHint: 'როცა ანგარიში თავისუფალი იქნება, დამხმარე აქ გეგმით და 2 ნიმუშით გიპასუხებს.',
    ideaConfirm: 'კი, გააკეთე',
    ideaCancel: 'გაუქმება',
    ideaExamples: '2 ნიმუში',
    madeTitle: 'რა არის გაკეთებული',
    madeSummary: (live: number, builtOff: number, open: number, failed: number) =>
      `${live} ლაივში · ${builtOff} აწყობილია (გამორთული) · ${open} ღია კითხვა · ${failed} ჩავარდნილი`,
    agentNoAccount: 'ელოდება ანგარიშს',
    usageNotKnown: 'უცნობია',
    show: 'ნახვა',
    hide: 'დამალვა',
  },
} as const;

export function countryName(c: DeskCountry, lang: DeskLang): string {
  return lang === 'ka' ? c.nameKa : c.name;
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
  return trimmed;
}

/** Pure: words of the page itself, not a remark of our own check about it. */
export const isQuote = (text: string): boolean => text.trim().length > 0 && !/^(a sentence of a page|his career table|the starting eleven|checked|verified|local (tag|check)|page \d|see )/i.test(text.trim());

/** Formats the proof/topic strip honestly so unlinked local tags are never presented as a source proof or leaked in English into Georgian. */
export function formatProofBox(
  proof: { quote: string; sourceTitle: string; sourceUrl: string },
  lang: DeskLang,
): { label: string; text: string; meta: string; url: string } {
  const t = COPY[lang];
  if (proof.sourceUrl) {
    return {
      // A linked page without words from it is only a source, no proof yet.
      label: isQuote(proof.quote) ? t.proofLabel : t.sourceCheckLabel,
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
