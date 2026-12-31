import type { IdeasMissingWhy, OrderStage } from './local-desk.types';

const REFUSED = {
  fact: { en: 'fact not confirmed', ka: 'ფაქტი არ დადასტურდა' },
  page: { en: 'no page proves it', ka: 'ვერც ერთი გვერდი ვერ ადასტურებს' },
  level: { en: 'not the level you asked for', ka: 'სხვა სირთულისაა' },
  country: { en: 'not about the country', ka: 'ამ ქვეყანაზე არ არის' },
  repeat: { en: 'asked already', ka: 'უკვე გვაქვს' },
  dull: { en: 'not interesting enough', ka: 'საინტერესო არ არის' },
  language: { en: 'a translation did not pass', ka: 'თარგმანი ვერ გავიდა' },
} as const;

export const DECLINE_REASONS = [
  { id: 'club_history', en: 'Too much club history', ka: 'კლუბის ისტორია ბევრია' },
  { id: 'wrong_timing', en: 'Not the right time', ka: 'ახლა დრო არ არის' },
  { id: 'not_local', en: 'Not local enough', ka: 'საკმარისად ადგილობრივი არ არის' },
  { id: 'wrong_level', en: 'Too hard or too easy', ka: 'ძალიან რთულია ან მარტივია' },
  { id: 'one_club', en: 'Too much of one club', ka: 'ერთი კლუბი ზედმეტად ხშირად არის' },
  { id: 'wrong_date', en: 'The date is wrong', ka: 'თარიღი არასწორია' },
] as const;

export const ORDERS_COPY = {
  en: {
    tabCheck: 'Questions to check', tabOrders: 'Ideas and orders',
    ideasTitle: 'Ideas for you', ideasWait: 'An idea waits for your yes: nothing is made before it.', ideasNone: 'No new ideas now. New ones come each morning.', whyNow: 'Why now', examples: 'Two examples, not checked yet', clubs: (names: string) => `About: ${names}`, campaign: 'Campaign', campaignSpan: (n: number, days: number) => `${n} questions over ${days} days`, eventOn: (day: string) => `The day: ${day}`, page: 'Page that says it', secondPage: 'Second page',
    planTitle: 'Its days', campaignSays: 'A question comes first on its own day, and never before it. After that it is a question like any other. A day runs from 04:00 to 04:00, Georgian time.', campaignLate: 'It would begin too soon now.', campaignRoom: 'Not enough questions are left tonight for all of it.',
    campaignsTitle: 'Campaigns', campaignReady: (ready: number, wanted: number) => `${ready} of ${wanted} questions ready`, stop: 'Stop all of it', stopSays: 'Questions that are not written yet will not be made. Those that are ready may come on any day.', stopSure: 'Yes, stop it', stopNo: 'Keep it', stopped: 'Stopped',  fromDay: (day: string) => `From an earlier morning: ${day}`, missingTitle: 'No new ideas came this morning for:',
    missing: { no_worker: 'the AI helper that makes them is not running', accounts: 'the AI accounts are used up', login: 'an AI account has to be logged in again', shut: 'HQ is paused or used all its AI runs of today', tries: 'it was tried, and nothing good came', waiting: 'they are still being made', none: 'nothing good came for this country' } satisfies Record<IdeasMissingWhy, string>,
    kickOff: 'Kick Off topic', topicBack: 'It was there before and was switched off. Its old questions go through today\'s checks.', topicNew: 'A new topic.', topicYes: (questions: number) => `A yes has it filled: ${questions} questions with four options, and number questions from our football facts. This takes some days. Then it opens by itself, for players there only.`,
    topicAccepted: 'Begun. Below you see how far it is.', topicsTitle: 'Kick Off topics', topicFar: (q: number, needQ: number, n: number, needN: number) => `${q} of ${needQ} questions, ${n} of ${needN} number questions`, topicState: { filling: 'Being filled. It opens by itself when it is full.', open: 'Open for players', stopped: 'Stopped. It will not open.', short: 'Not enough number questions passed the checks. It will not open.' }, topicStop: 'Stop', topicStopSays: 'Nothing new is begun for it. What an AI is writing right now is still finished, but players never see it. This cannot be taken back.', germanyAustria: 'Germany and Austria',
    questions: (n: number) => (n === 1 ? '1 question' : `${n} questions`),
    accept: 'Accept', change: 'Change', decline: 'Decline',  acceptChanged: 'Order it like this',
    accepted: 'Ordered. The questions come to "Questions to check" when they have passed every check.', declined: 'Declined. This idea will not come back.', whyDeclined: 'Why? It helps with the next ideas.', thanks: 'Thank you, noted.',
    orderTitle: 'Order questions', country: 'Country', game: 'Game', count: 'How many', level: 'How hard', topic: 'About what?', topicHint: 'For example: the Georgian league in the 1990s', topicSays: 'The AI searches the web for these words.',
    note: 'Anything to add, if you like', noteHint: 'For example: nothing about penalties, please', noteSays: 'The AI reads this together with the subject.', searches: (topic: string) => `The web will be searched for: ${topic}`,
    orderButton: (n: number) => (n === 1 ? 'Order 1 question' : `Order ${n} questions`), have: (have: number, target: number) => `There are ${have} now, ${target} are needed.`,
    limit: (used: number, max: number, each: number) => `Ordered tonight: ${used} of ${max}. At most ${each} for one country.`, limitReached: 'Tonight\'s limit for this country is reached.',
    helperOff: 'Nothing can be ordered now: the helper is not running.', failed: 'This was not saved. Try again.', unsure: 'No answer came, so we do not know yet whether this was saved.', onItsWay: 'An order you sent has not arrived yet. It may still be on its way, perhaps from another tab. Look again in a minute.', askAgain: 'Look again', giveUp: 'Give this order up', someOrder: 'An order', saved: 'It was saved after all.', notSaved: 'It was given up: nothing will come of it any more. You can order again.', readAgain: 'No answer came. The page was read again: if what you pressed is not there, press again. Nothing is done twice.', gone: 'This has changed meanwhile. Look at the list below.',
    ordersTitle: 'Orders', ordersNone: 'Nothing was ordered in the last two weeks.', by: (name: string) => `by ${name}`, cancel: 'Cancel', noTopic: 'any topic',
    stage: (stage: OrderStage, ready: number, wanted: number) => ({
      waiting: 'Waiting for its turn', making: 'Being made', done: `Ready: ${ready} of ${wanted}`, short: `Ready: ${ready} of ${wanted}. The others did not pass a check.`, nothing: 'None passed the checks', trouble: `Stopped. Ready: ${ready} of ${wanted}`, cancelled: 'Cancelled',
    })[stage], soFar: (ready: number, wanted: number) => `${ready} of ${wanted} ready`,
    endedBy: { fault: 'Something went wrong on our side. This says nothing about the questions.', waited: 'Nobody was free to do it for two days.' },
    waitsFor: { account: 'The AI accounts are used up or busy.', login: 'It could not be confirmed that the AI login is our subscription, so nothing was started.', drafts: 'New questions are kept back as drafts just now. This one comes by itself when that ends.' },
    takenBack: (n: number) => `Cancelled: ${n}. The others were written already.`,
    broken: (n: number) => `Could not be finished: ${n}. Not a fault of the questions.`,
    refused: (list: string) => `Thrown away: ${list}`, fromOrder: (topic: string) => `From an order${topic ? `: ${topic}` : ''}`,
    unseen: 'Players see none of this until the owner switches the country on.',
  },
  ka: {
    tabCheck: 'შესამოწმებელი კითხვები', tabOrders: 'იდეები და შეკვეთები',
    ideasTitle: 'იდეები შენთვის', ideasWait: 'იდეა შენს თანხმობას ელოდება: მანამდე არაფერი მზადდება.', ideasNone: 'ახალი იდეები ახლა არ არის. ახლები ყოველ დილით მოდის.', whyNow: 'რატომ ახლა', examples: 'ორი მაგალითი, ჯერ შეუმოწმებელი', clubs: (names: string) => `კლუბები: ${names}`, campaign: 'კამპანია', campaignSpan: (n: number, days: number) => `${n} კითხვა ${days} დღეზე`, eventOn: (day: string) => `მთავარი დღე: ${day}`, page: 'წყარო', secondPage: 'მეორე წყარო',
    planTitle: 'დღეები', campaignSays: 'კითხვა თავის დღეს პირველი მოდის და მანამდე არასდროს. შემდეგ ჩვეულებრივი კითხვაა. დღე იწყება და მთავრდება 04:00 საათზე, საქართველოს დროით.', campaignLate: 'ახლა უკვე გვიანია: ძალიან მალე იწყება.', campaignRoom: 'ამაღამ ამდენი კითხვის ადგილი აღარ არის.',
    campaignsTitle: 'კამპანიები', campaignReady: (ready: number, wanted: number) => `მზადაა ${ready} კითხვა ${wanted}-დან`, stop: 'მთლიანად შეჩერება', stopSays: 'კითხვები, რომლებიც ჯერ არ დაწერილა, აღარ მომზადდება. მზა კითხვები ნებისმიერ დღეს შეიძლება მოვიდეს.', stopSure: 'დიახ, შეაჩერე', stopNo: 'დატოვე', stopped: 'შეჩერებულია',  fromDay: (day: string) => `წინა დილის იდეა: ${day}`, missingTitle: 'ამ დილით ახალი იდეები არ მოვიდა:',
    missing: { no_worker: 'AI დამხმარე, რომელიც მათ ამზადებს, გათიშულია', accounts: 'AI ანგარიშები ამოიწურა', login: 'ერთ-ერთ AI ანგარიშში თავიდან უნდა შევიდნენ', shut: 'HQ შეჩერებულია ან დღევანდელი AI ლიმიტი ამოიწურა', tries: 'ვცადეთ, მაგრამ კარგი არაფერი გამოვიდა', waiting: 'ჯერ კიდევ მზადდება', none: 'ამ ქვეყნისთვის კარგი არაფერი გამოვიდა' } satisfies Record<IdeasMissingWhy, string>,
    kickOff: 'Kick Off-ის თემა', topicBack: 'ადრე იყო და გამოვრთეთ. ძველი კითხვები დღევანდელ შემოწმებებს გაივლის.', topicNew: 'ახალი თემა.', topicYes: (questions: number) => `თუ დაეთანხმები, თემა შეივსება: ${questions} კითხვა ოთხი პასუხით და რიცხვითი კითხვები ჩვენი საფეხბურთო მონაცემებიდან. ამას რამდენიმე დღე სჭირდება. შემდეგ თავისით გაიხსნება, მხოლოდ ამ ქვეყნის მოთამაშეებისთვის.`,
    topicAccepted: 'დაიწყო. ქვემოთ ხედავ, რამდენია მზად.', topicsTitle: 'Kick Off-ის თემები', topicFar: (q: number, needQ: number, n: number, needN: number) => `${q} კითხვა ${needQ}-დან, ${n} რიცხვითი კითხვა ${needN}-დან`, topicState: { filling: 'ივსება. როცა შეივსება, თავისით გაიხსნება.', open: 'მოთამაშეებისთვის გახსნილია', stopped: 'შეჩერებულია. აღარ გაიხსნება.', short: 'რიცხვითმა კითხვებმა საკმარისი რაოდენობით ვერ გაიარა შემოწმება. აღარ გაიხსნება.' }, topicStop: 'შეჩერება', topicStopSays: 'ახალი აღარაფერი დაიწყება. რასაც AI ახლა წერს, დასრულდება, მაგრამ მოთამაშეები ვერ ნახავენ. ამის უკან დაბრუნება შეუძლებელია.', germanyAustria: 'გერმანია და ავსტრია',
    questions: (n: number) => `${n} კითხვა`,
    accept: 'მიღება', change: 'შეცვლა', decline: 'უარყოფა',  acceptChanged: 'ასე შეუკვეთე',
    accepted: 'შეკვეთილია. კითხვები „შესამოწმებელ კითხვებში“ მოვა, როცა ყველა შემოწმებას გაივლის.', declined: 'უარყოფილია. ეს იდეა აღარ დაბრუნდება.', whyDeclined: 'რატომ? შემდეგ იდეებს ეს დაეხმარება.', thanks: 'მადლობა, ჩანიშნულია.',
    orderTitle: 'კითხვების შეკვეთა', country: 'ქვეყანა', game: 'თამაში', count: 'რამდენი', level: 'რა სირთულის', topic: 'რაზე?', topicHint: 'მაგალითად: საქართველოს ლიგა 1990-იანებში', topicSays: 'AI ამ სიტყვებით ინტერნეტში ეძებს.',
    note: 'კიდევ რამეს ხომ არ დაამატებ?', noteHint: 'მაგალითად: პენალტებზე არაფერი, გთხოვ', noteSays: 'AI ამას თემასთან ერთად კითხულობს.', searches: (topic: string) => `ინტერნეტში მოიძებნება: ${topic}`,
    orderButton: (n: number) => `შეუკვეთე ${n} კითხვა`, have: (have: number, target: number) => `ახლა ${have} გვაქვს, საჭიროა ${target}.`,
    limit: (used: number, max: number, each: number) => `ამაღამ შეკვეთილია: ${used} / ${max}. ერთ ქვეყანაზე არაუმეტეს ${each}.`, limitReached: 'ამ ქვეყნის ლიმიტი ამაღამ ამოიწურა.',
    helperOff: 'ახლა ვერაფერს შეუკვეთავ: დამხმარე გათიშულია.', failed: 'ეს არ შენახულა. სცადე თავიდან.', unsure: 'პასუხი არ მოვიდა, ამიტომ ჯერ არ ვიცით, შეინახა თუ არა.', onItsWay: 'შენი გაგზავნილი შეკვეთა ჯერ არ მოსულა. შეიძლება ჯერ კიდევ გზაშია, იქნებ სხვა ჩანართიდან. ერთ წუთში ისევ შეამოწმე.', askAgain: 'შეამოწმე თავიდან', giveUp: 'ამ შეკვეთაზე უარის თქმა', someOrder: 'შეკვეთა', saved: 'მაინც შენახულია.', notSaved: 'შეკვეთა გაუქმებულია და აღარ შეინახება. შეგიძლია თავიდან შეუკვეთო.', readAgain: 'პასუხი არ მოვიდა. გვერდი თავიდან წავიკითხეთ: თუ შენი არჩევანი არ ჩანს, დააჭირე თავიდან. ორჯერ არაფერი შესრულდება.', gone: 'ამასობაში ეს შეიცვალა. ნახე სია ქვემოთ.',
    ordersTitle: 'შეკვეთები', ordersNone: 'ბოლო ორ კვირაში არაფერი შეკვეთილა.', by: (name: string) => `შეუკვეთა: ${name}`, cancel: 'გაუქმება', noTopic: 'ნებისმიერი თემა',
    stage: (stage: OrderStage, ready: number, wanted: number) => ({
      waiting: 'რიგს ელოდება', making: 'მზადდება', done: `მზადაა: ${ready} / ${wanted}`, short: `მზადაა: ${ready} / ${wanted}. დანარჩენმა შემოწმება ვერ გაიარა.`, nothing: 'შემოწმება ვერც ერთმა ვერ გაიარა', trouble: `შეჩერდა. მზადაა: ${ready} / ${wanted}`, cancelled: 'გაუქმებულია',
    })[stage], soFar: (ready: number, wanted: number) => `მზადაა ${ready} / ${wanted}`,
    endedBy: { fault: 'ჩვენს მხარეს რაღაც შეფერხდა. კითხვების ბრალი არ არის.', waited: 'ორი დღე თავისუფალი არავინ იყო.' },
    waitsFor: { account: 'AI ანგარიშები ამოიწურა ან დაკავებულია.', login: 'ვერ დადასტურდა, რომ AI შესვლა ჩვენი გამოწერაა, ამიტომ არაფერი დაწყებულა.', drafts: 'ახალი კითხვები ახლა მონახაზებად ინახება. როცა ეს დასრულდება, კითხვა თავისით მოვა.' },
    takenBack: (n: number) => `გაუქმებულია: ${n}. დანარჩენი უკვე დაწერილი იყო.`,
    broken: (n: number) => `ვერ დასრულდა: ${n}. კითხვების ბრალი არ არის.`,
    refused: (list: string) => `გადაგდებულია: ${list}`, fromOrder: (topic: string) => `შეკვეთიდან${topic ? `: ${topic}` : ''}`,
    unseen: 'მოთამაშეები ამას ვერ ხედავენ, სანამ მფლობელი ქვეყანას არ ჩართავს.',
  },
} as const;

/** "2 fact not confirmed, 1 asked already" */
export const refusedList = (refused: Record<string, number>, lang: 'en' | 'ka'): string =>
  Object.entries(refused).flatMap(([why, n]) => (why in REFUSED ? [`${n} ${REFUSED[why as keyof typeof REFUSED][lang]}`] : [])).join(', ');

const KNOWN = new Set<string | undefined>([undefined, 'questions', 'campaign', 'topic']);
/** The ideas this page can show: a newer server may know kinds that an open tab does not. */
export const knownIdeas = <T extends { kind?: string }>(ideas: readonly T[] | undefined): T[] => (ideas ?? []).filter((i) => KNOWN.has(i.kind));
