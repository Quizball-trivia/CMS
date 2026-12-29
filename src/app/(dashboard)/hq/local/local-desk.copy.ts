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
    ownerOffOne: (name: string) => `${name} is not live yet — items stay off until the owner switches ${name} on.`,
    leftToday: (left: number, done: number) => `${left} left to look at · ${done} done today`,
    loadingCountry: 'Loading country…',
    reviewEmptyTitle: 'Nothing left to look at for this country.',
    reviewEmptyBody: 'Pick another country above, or open What we need below.',
    playerViewLabel: 'What the player sees',
    expectedLabel: 'Answer',
    proofLabel: 'Proof',
    allChecksPassed: 'All automatic checks a–g passed.',
    checksAttention: 'Checks not green yet',
    blockedBannerTitle: 'Failed an automatic check — cannot be marked Good',
    blockedBannerHint: 'You can still mark "This fact is wrong", pick another reason, or leave a Change note for the team.',
    btnGood: 'Good',
    btnChange: 'Change',
    btnNotGood: 'Not good',
    btnFactWrong: 'This fact is wrong',
    changePlaceholder: 'One line for the team: what should change?',
    changeSend: 'Save note',
    notGoodPick: 'Pick a reason:',
    factWrongNote: 'Removes the item from all local lists and sends a report to the check line if it is live for everybody.',
    reviewKeys: 'Keys: G Good · C Change · N Not good · Z Undo',
    saving: 'Saving…',
    undo: 'Undo',
    undoing: 'Undoing…',
    savedGood: 'Saved: marked Good.',
    savedChange: 'Note saved for the team.',
    savedFactWrongLive: 'Removed from all local lists and reported to the check line.',
    savedFactWrongLocal: 'Removed from all local lists.',
    savedNotGood: (reason: string) => `Saved: refused (${reason}).`,
    saveFailed: 'Could not save decision — nothing was changed. Try again.',
    undoDone: 'Undone — item restored.',
    undoFailed: 'Could not undo decision — try again.',
    needsTitle: 'What we need',
    needsEmpty: 'No shortages right now for this country.',
    makeBatch: (n: number, unit: string) => `Make ${n} ${unit}`,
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
    ideaNoSeat: 'Your agent has no AI account yet',
    ideaNoSeatHint: 'When the owner connects an AI seat in HQ, your agent will answer here with a plan, 2 examples and at most one question.',
    ideaConfirm: 'Yes, make them',
    ideaCancel: 'Cancel',
    ideaExamples: '2 examples',
    madeTitle: 'What is made',
    madeSummary: (live: number, builtOff: number, open: number, failed: number) =>
      `${live} live · ${builtOff} built & switched off · ${open} open checks · ${failed} failed`,
    agentNoAccount: 'Your agent has no AI account yet',
    show: 'Show',
    hide: 'Hide',
  },
  ka: {
    pageTitle: 'ადგილობრივი კონტენტი',
    ownerOffOne: (name: string) => `${name} ჯერ ლაივში არ არის — ჩართავს მხოლოდ მფლობელი.`,
    leftToday: (left: number, done: number) => `დარჩა ${left} · დღეს გაკეთებული: ${done}`,
    loadingCountry: 'ქვეყნის ჩატვირთვა…',
    reviewEmptyTitle: 'ამ ქვეყანაში სანახავი აღარ დარჩა.',
    reviewEmptyBody: 'აირჩიე სხვა ქვეყანა ზემოთ, ან გახსენი „რა გვჭირდება“ ქვემოთ.',
    playerViewLabel: 'რას ხედავს მოთამაშე',
    expectedLabel: 'პასუხი',
    proofLabel: 'წყარო',
    allChecksPassed: 'ყველა ავტომატური შემოწმება (a–g) გავლილია.',
    checksAttention: 'შემოწმებები, რომლებიც ჯერ მწვანე არ არის',
    blockedBannerTitle: 'ავტომატური შემოწმება ჩავარდა — „კარგია“ დაბლოკილია',
    blockedBannerHint: 'შეგიძლია მონიშნო „ეს ფაქტი არასწორია“, სხვა მიზეზი, ან დაუტოვო შენიშვნა გუნდს.',
    btnGood: 'კარგია',
    btnChange: 'შეცვლა',
    btnNotGood: 'არ ვარგა',
    btnFactWrong: 'ეს ფაქტი არასწორია',
    changePlaceholder: 'ერთი ხაზი გუნდისთვის: რა უნდა შეიცვალოს?',
    changeSend: 'შენახვა',
    notGoodPick: 'აირჩიე მიზეზი:',
    factWrongNote: 'ამოიღებს ყველა ადგილობრივი სიიდან და თუ საერთო თამაშშია, გაგზავნის შემოწმების ხაზში.',
    reviewKeys: 'კლავიშები: G კარგია · C შეცვლა · N არ ვარგა · Z დაბრუნება',
    saving: 'ინახება…',
    undo: 'დაბრუნება',
    undoing: 'ბრუნდება…',
    savedGood: 'შენახულია: კარგია.',
    savedChange: 'შენიშვნა შენახულია გუნდისთვის.',
    savedFactWrongLive: 'ამოღებულია ყველა ადგილობრივი სიიდან და გაგზავნილია შემოწმების ხაზში.',
    savedFactWrongLocal: 'ამოღებულია ყველა ადგილობრივი სიიდან.',
    savedNotGood: (reason: string) => `შენახულია: უარყოფილია (${reason}).`,
    saveFailed: 'ვერ შეინახა — არაფერი შეცვლილა. სცადე თავიდან.',
    undoDone: 'გაუქმდა — ელემენტი დაბრუნდა.',
    undoFailed: 'დაბრუნება ვერ მოხერხდა — სცადე თავიდან.',
    needsTitle: 'რა გვჭირდება',
    needsEmpty: 'ამ ქვეყანაში დეფიციტი ახლა არ არის.',
    makeBatch: (n: number, unit: string) => `შეკვეთა: ${n} ${unit}`,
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
    ideaNoSeat: 'შენს აგენტს AI ანგარიში ჯერ არ აქვს',
    ideaNoSeatHint: 'როცა მფლობელი HQ-ში AI ანგარიშს მიაბამს, აგენტი აქ გეგმით, 2 ნიმუშითა და მაქსიმუმ ერთი კითხვით გიპასუხებს.',
    ideaConfirm: 'კი, გააკეთე',
    ideaCancel: 'გაუქმება',
    ideaExamples: '2 ნიმუში',
    madeTitle: 'რა არის გაკეთებული',
    madeSummary: (live: number, builtOff: number, open: number, failed: number) =>
      `${live} ლაივში · ${builtOff} აწყობილია (გამორთული) · ${open} ღია შემოწმება · ${failed} ჩავარდა`,
    agentNoAccount: 'შენს აგენტს AI ანგარიში ჯერ არ აქვს',
    show: 'ნახვა',
    hide: 'დამალვა',
  },
} as const;

export function countryName(c: DeskCountry, lang: DeskLang): string {
  return lang === 'ka' ? c.nameKa : c.name;
}
