import { isShown } from './play';
import type { AskedContent, ContentDesk, CountryAsked, CountryCategory, CountryGame, CountryLocal, CountryRow, CountryView } from '@/types';
import type { AskStart } from './ask-content';
import { likingOf, ofHundred } from './countries-plan';

// HQ → Content → Countries, the first two parts of the page: what each game has about the country, and what to ask for
// next. Plain rules over numbers the page has already; no AI. Pure; countries-about.tsx draws it.

const n = (v: number) => v.toLocaleString('en-US');
const some = (v: number, one: string, more = `${one}s`) => `${n(v)} ${v === 1 ? one : more}`;
const listed = (names: readonly string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Pure: a country, or a group of them, as it stands in a sentence. */
export const inSentence = (name: string): string => (/^(Rest of|Arab|United|USA|Netherlands|Nordic)\b/.test(name) ? `the ${name.replace(/^Rest/, 'rest')}` : name);

/** `unread`: it could not be read, so nothing is said about it. `making`: there are questions, but players cannot get them yet. */
export type Much = 'good' | 'little' | 'making' | 'nothing' | 'unknown' | 'unread';
export interface AboutRow {
  key: string;
  name: string;
  /** How many games stand in this line. */
  games: number;
  much: Much;
  /** The line while it is closed. */
  short: string;
  says: string;
  /** More lines: what is missing, or where it is not used. */
  also: string[];
  /** Its categories, by name with their questions. */
  has: Array<{ name: string; questions: number | null }>;
  ask: AskStart | null;
  /** What the button says. */
  button: string;
  /** Where a person can change it, when it cannot be asked for. */
  link: { href: string; label: string } | null;
}
/** `old`: it could not be read again since, so what it says is left may be gone. */
type Desk = Pick<ContentDesk, 'games'> & { old?: boolean };
type Asked = readonly AskedContent[];

/** From this many days of a month on, a daily game has enough about a country. */
const GOOD_DAYS = 3;
const GOOD_BOARDS = 20;
const GOOD_QUESTIONS = 100;
const GOOD_PACK = 100;
const muchOf = (v: number, good: number): Much => (v >= good ? 'good' : v > 0 ? 'little' : 'nothing');
const UNREAD = 'This could not be read just now.';

/** Pure: how many days about the country can still be asked for. Null: as many as wanted. Undefined: none, or not known. */
function leftFor(desk: Desk | null, game: string, code: string): number | null | undefined {
  const offer = desk?.games[game]?.offer;
  return offer?.kind === 'days' ? offer.markets?.find((m) => m.market === code)?.left : undefined;
}

/** Pure: why no day of a game can be asked for: HQ does not store its days now. Null: that is not so, or not known. */
function daysOff(desk: Desk | null, game: string): string | null {
  const offer = desk && !desk.old ? desk.games[game]?.offer : undefined;
  return offer && offer.kind === null ? offer.says : null;
}

/** Pure: why categories are not in Kick Off, one sentence for all that lack the same. */
export function whyClosed(closed: readonly CountryCategory[]): string[] {
  const groups = new Map<string, CountryCategory[]>();
  for (const c of closed) {
    const { checked, questions, numbers, picture, names } = c.needs;
    const key = JSON.stringify([checked, questions, numbers, picture, names]);
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  return [...groups.values()].map((group) => {
    const { checked, questions, numbers, picture, names } = group[0]!.needs;
    const one = group.length === 1;
    const needs = [
      questions > 0 && `${checked ? '' : 'at least '}${some(questions, 'more question')}`,
      numbers > 0 && `${some(numbers, 'question')} with a number as the answer`,
      picture && 'a picture',
      names && 'a name in every language',
    ].filter((x): x is string => x !== false);
    const who = listed(group.map((c) => `${c.name} (${some(c.state === 'filling' ? c.questions : c.bank, 'question')})`));
    const lacks = [needs.length > 0 && `${one ? 'It needs' : 'Each needs'} ${listed(needs)}.`, !checked && `${one ? 'Its' : 'Their'} questions still have to pass the checks of Kick Off.`];
    return [`${who}: not open yet.`, ...lacks.filter((x) => x !== false)].join(' ');
  });
}

/** Under this many offers, or answers, here a share is chance and no idea is taken from it. */
const FLOOR = 100;
/** Pure: the categories that people here pick more than others do, the clearest first. The World Cup card is in every match, so it says nothing. */
export function likedMore(game: Pick<CountryGame, 'rows'> | undefined): Array<{ row: CountryRow; here: number; everyone: number }> {
  if (!game) return [];
  return game.rows.filter((r) => !r.worldCup && r.level !== 'never' && r.offered >= FLOOR)
    .flatMap((row) => { const l = likingOf(row, game); return l.here !== null && l.everyone !== null && l.here - l.everyone >= 0.05 ? [{ row, here: l.here, everyone: l.everyone }] : []; })
    .sort((a, b) => b.here - b.everyone - (a.here - a.everyone));
}

let nations: Set<string> | undefined;
/** Pure: is this category a national team? */
export function isNation(name: string): boolean {
  if (!nations) {
    const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
    const abc = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
    nations = new Set(['England', 'Scotland', 'Wales', 'Northern Ireland', ...abc.flatMap((a) => abc.flatMap((b) => names.of(a + b) ?? []))]);
  }
  return nations.has(name.replace(/ National Team$/, ''));
}

/** Pure: whether footballers of any country can be asked for in it: not in one about another country, a national team or the World Cup. */
const forAnybody = (r: Pick<CountryRow, 'name' | 'home' | 'worldCup'>) => !r.home && !r.worldCup && !isNation(r.name);

type Size = Pick<CountryLocal, 'countries' | 'teams'>;
/** Pure: all its football in one line of an order; a group of countries has several leagues. */
export const footballOf = (place: string, { countries, teams }: Size): string => (countries > 1
  ? `Football in ${place}: their clubs, leagues and national teams` : `Football in ${place}: its clubs, its league and its national team${teams > 1 ? 's' : ''}`);
const localIn = (place: string, category: string) => `${category}: footballers and clubs from ${place}, their big matches and records`;
const newIn = (category: string) => `${category}: what is not asked yet`;

/** Pure: what a new order for questions starts with. A country without a category of its own that takes orders borrows one its people like, or else the one they pick most. */
function questionsFor(game: string, place: string, size: Size, own: boolean, kickOff: CountryGame | undefined): AskStart {
  if (own) return { game, about: footballOf(place, size) };
  // What Kick Off takes, the quiz games take too (the server's own test holds that).
  const fits = (r: CountryRow) => r.orderable === true && forAnybody(r);
  const picked = (r: CountryRow) => likingOf(r, kickOff!).here ?? 0;
  const liked = likedMore(kickOff).find((l) => fits(l.row))?.row ?? kickOff?.rows.filter((r) => fits(r) && r.level !== 'never' && picked(r) > 0).sort((a, b) => picked(b) - picked(a))[0];
  return liked ? { game, about: localIn(place, liked.name), category: { id: liked.key, name: liked.name } } : { game, about: `Footballers and clubs from ${place}, their big matches and records` };
}

/** Pure: whether a game has something about the country in it. Null: it could not be read. Undefined: the same for everyone by its nature, or the server does not say. */
export function hasLocal(local: CountryView['local'], game: string): boolean | null | undefined {
  const of: Record<string, (l: CountryLocal) => boolean> = {
    'football-grid': (l) => l.boards > 0, 'grid-daily': (l) => l.ahead['grid-daily'] > 0, auction: (l) => l.packs.length > 0,
    tenable: (l) => l.ahead.tenable > 0, 'football-race': (l) => l.ahead['football-race'] > 0, 'shared-player': (l) => l.ahead['shared-player'] > 0,
  };
  const has = of[game];
  if (!has || local === undefined) return undefined;
  // An old read can still say what there is, not that there is nothing.
  return local && (has(local) || (local.old ? null : false));
}

const QUIZZES = ([['free-kicks', 'Free Kicks'], ['party-quiz', 'Party quiz'], ['daily-challenges', 'Daily challenges']] as const).filter(([key]) => isShown(key));
/** Pure: whether a part of it could not be read. */
export const partUnread = (local: CountryLocal): boolean => !local.categories || QUIZZES.some(([key]) => !local.quiz?.[key]);
/** Pure: one quiz game, by what it can deal itself. One the server says nothing about counts as not read. */
function quizRow(local: CountryLocal, place: string, game: (typeof QUIZZES)[number][0]): Pick<AboutRow, 'much' | 'short' | 'says' | 'has'> {
  const list = local.quiz?.[game];
  if (!list) return { much: 'unread', short: UNREAD, says: UNREAD, has: [] };
  const sum = list.reduce((t, c) => t + c.questions, 0);
  return { much: muchOf(sum, GOOD_QUESTIONS), short: sum ? some(sum, 'question') : 'Nothing yet', says: sum ? `${some(sum, 'question')} about ${place}.` : `Nothing about ${place} yet.`, has: list.map((c) => ({ name: c.name, questions: null })) };
}

/** Days and footballers asked for: the server sends no more than this for one country. */
const MOST_ASKED = 200;
/** The lines that speak of several games. */
const TOGETHER: Readonly<Record<string, readonly string[]>> = { 'football-grid': ['football-grid', 'grid-daily'], 'party-quiz': ['quiz'] };

/** Pure: what there is about a country in each game it could have something in, the most played game first. `desk` null: not read, so nothing is offered. `asked` null: not read; undefined: not yet. */
export function aboutRows(view: CountryView, desk: Desk | null, kickOff: CountryGame | undefined, asked: Asked | null | undefined): AboutRow[] {
  const local = view.local;
  if (!local) return [];
  const place = inSentence(view.name);
  const [their, several] = [local.countries > 1 ? 'their' : 'its', local.teams > 1];
  const can = (game: string) => Boolean(desk?.games[game]?.offer.kind);
  // As the Ask window calls it.
  const called = (game: string, plain: string) => desk?.games[game]?.name ?? plain;
  const row = (r: Partial<AboutRow> & Pick<AboutRow, 'key' | 'name' | 'much' | 'short' | 'says'>): AboutRow => ({ games: 1, also: [], has: [], ask: null, button: '', link: null, ...r });
  const questions = { button: 'Ask for questions' };
  const next = `of the next ${local.days} days`;
  const nothing = `Nothing in the next ${local.days} days.`;
  const daily = (game: 'tenable' | 'football-race' | 'shared-player', name: string, on: (days: number) => string, none: string, stock: (left: number) => string): AboutRow => {
    const left = leftFor(desk, game, view.code);
    const days = local.ahead[game];
    const off = daysOff(desk, game);
    // Only a read that is fresh knows that nothing is left.
    const noneLeft = left === undefined && off === null && Boolean(desk?.games[game]) && !desk?.old;
    return row({
      key: game, name: called(game, name), much: muchOf(days, GOOD_DAYS), short: days ? `On ${days} ${next}` : `Not in the next ${local.days} days`, says: days ? on(days) : noneLeft ? none : nothing,
      also: off !== null ? [off] : left == null || desk?.old ? [] : [stock(left)], ask: left === undefined ? null : { game, amount: 1 }, button: 'Ask for days',
    });
  };

  const open = local.categories?.filter((c) => c.state === 'open') ?? [];
  const closed = local.categories?.filter((c) => c.state !== 'open') ?? [];
  const all = open.reduce((t, c) => t + c.questions, 0);
  const waiting = closed.reduce((t, c) => t + (c.state === 'filling' ? c.questions : c.bank), 0);
  const takes = (order: 'kick-off' | 'quiz') => local.categories?.some((c) => c.takes?.[order]) ?? false;
  const kickOffAsk = questionsFor('zone-match', place, local, takes('kick-off'), kickOff);
  const boards = leftFor(desk, 'grid-daily', view.code);
  const gridDays = local.ahead['grid-daily'];
  const gridOff = daysOff(desk, 'grid-daily');
  const people = asked?.filter((a) => a.game === 'pistas' && a.status !== 'cancelled') ?? [];
  const [wanted, ready] = [people.reduce((t, a) => t + a.wanted, 0), people.reduce((t, a) => t + a.ready, 0)];
  // The server sends orders for questions apart from the others, and stops at the newest of those.
  const cut = (asked?.filter((a) => a.kind !== 'questions').length ?? 0) >= MOST_ASKED;

  const each = QUIZZES.map(([key, name]) => ({ key: key as string, name: name as string, more: [] as string[], ...quizRow(local, place, key) }));
  const quizzes = each.every((x) => x.much === 'nothing') && each[0]?.key === 'party-quiz' ? [{ ...each[0], more: each.slice(1).map((x) => x.name) }] : each;
  const rows: AboutRow[] = [
    row({
      key: 'zone-match', name: called('zone-match', 'Kick Off'), much: !local.categories ? 'unread' : open.length ? muchOf(all, GOOD_QUESTIONS) : waiting > 0 ? 'making' : 'nothing', has: open,
      short: !local.categories ? UNREAD : open.length ? `${some(open.length, 'category', 'categories')}, ${some(all, 'question')}` : waiting > 0 ? `${some(waiting, 'question')} written, not in the game yet` : 'Nothing yet',
      says: !local.categories ? UNREAD : open.length ? `${some(open.length, 'category', 'categories')} about ${place}, ${some(all, 'question')}.`
        : `No category about ${place} is in the game.${can('zone-match') && !takes('kick-off') ? ` New questions can go into another one${kickOffAsk.category ? `, like ${kickOffAsk.category.name}` : ''}.` : ''}`,
      also: whyClosed(closed), ask: local.categories && can('zone-match') ? kickOffAsk : null, ...questions,
    }),
    row({
      key: 'football-grid', name: called('football-grid', 'Tic Tac Toe'), much: local.boards === 0 && gridDays > 0 ? 'little' : muchOf(local.boards, GOOD_BOARDS),
      short: local.boards || gridDays ? `${some(local.boards, 'board')}, ${gridDays ? some(gridDays, 'daily puzzle') : 'no daily puzzle'}` : 'Nothing yet',
      says: local.boards ? `${some(local.boards, 'board')} about ${place} can be played now. Players choose them alone or with friends; online matches do not use them yet.` : `No board about ${place} can be played now.`,
      also: local.boards || gridDays ? [`Daily puzzle: ${gridDays ? `on ${gridDays} ${next}` : `none in the next ${local.days} days`}${boards && !desk?.old ? `, ${some(boards, 'board')} can be used` : ''}.${gridOff !== null ? ` ${gridOff}` : ''}`] : [],
      ask: boards === undefined ? null : { game: 'grid-daily', amount: 1 }, button: 'Ask for days',
    }),
    row({
      key: 'auction', name: called('auction', 'Auction'), much: muchOf(local.packs.reduce((t, p) => t + p.footballers, 0), GOOD_PACK),
      short: local.packs.length ? `${some(local.packs.reduce((t, p) => t + p.footballers, 0), 'footballer')}${local.packs.length > 1 ? ` in ${local.packs.length} packs` : ''}` : 'Nothing yet',
      says: local.packs.length ? `${listed(local.packs.map((p) => `“${p.name}”, ${some(p.footballers, 'footballer')}`))}. One of the packs that can come up when everybody at the table is from ${place}${local.packs.some((p) => p.languages) ? ` or plays in ${their} language` : ''}.` : `No pack kept for ${place}.`,
      link: { href: '/auction/packs', label: 'Open the packs' },
    }),
    daily('shared-player', 'Played for Both', (d) => `A club from ${place} comes up on ${d} ${next}.`, `${nothing} Nothing about ${place} can be made for this game yet.`, (l) => `${some(l, 'more day')} can be made.`),
    daily('tenable', 'Top 10', (d) => `A list about ${place} on ${d} ${next}.`, `${nothing} No list about ${place} is left to use.`, (l) => `${some(l, 'more list')} can be used.`),
    daily('football-race', 'Horserace', (d) => `${several ? `One of ${their} national teams` : 'Its national team'} runs on ${d} ${next}.`, `${nothing} Nothing about ${place} can be made for this game yet.`, (l) => `${some(l, 'more day')} can be made.`),
    row({
      key: 'pistas', name: called('pistas', 'Who Am I?'), much: 'unknown', short: people.length ? `${n(wanted)} asked for, ${n(ready)} ready` : 'HQ does not count the countries here', says: 'HQ does not count from which country its footballers are.',
      also: asked === null ? ['What was asked for could not be read just now.'] : people.length ? [`Asked for ${place} in the last 90 days${cut ? ` (newest ${MOST_ASKED} requests)` : ''}: ${some(wanted, 'footballer')}, ${n(ready)} ready.`] : [],
      ask: can('pistas') ? { game: 'pistas', about: `Well-known footballers from ${place}`, amount: 5 } : null, button: 'Ask for footballers',
    }),
    // One order fills them all, so while none has anything they are one line.
    ...quizzes.map(({ key, name, more, ...what }) => row({
      key, name: listed([name, ...more]), games: 1 + more.length, ...what,
      ask: key === 'party-quiz' && local.categories && can('party-quiz') ? questionsFor('party-quiz', place, local, takes('quiz'), kickOff) : null, ...questions,
      ...(key !== 'party-quiz' && { also: ['What is asked for Party quiz goes in here too.'] }),
    })),
  ];
  // A line for several games stands where the most played of them does.
  const played = (key: string) => Math.max(0, ...view.games.filter((g) => (TOGETHER[key] ?? [key]).includes(g.key)).map((g) => g.share));
  return rows.sort((a, b) => played(b.key) - played(a.key));
}

export interface Idea { key: string; game: string; title: string; why: string; ask: AskStart; button: string }
const MOST_IDEAS = 6;
const MANY_WRONG = 0.55;
/** What was asked for this lately is no news. */
const RESTS_MS = 14 * 86_400_000;

/** Pure: up to six things worth asking for, each from a plain rule; one of each kind first. `asked`: everything asked for this country; `peopleLately`: footballers were among it in the last two weeks. */
export function ideasFor(view: CountryView, desk: Desk, kickOff: CountryGame | undefined, { asked, peopleLately }: CountryAsked, now: number): Idea[] {
  if (!view.local) return [];
  const place = inSentence(view.name);
  const lately = asked.filter((a) => a.status !== 'cancelled' && now - Date.parse(a.at) < RESTS_MS);
  const isAsked = (game: string, category?: string) => lately.some((a) => a.game === game && (category === undefined || a.category === category));
  const canAsk = view.local.categories !== null && Boolean(desk.games['zone-match']?.offer.kind);
  const kickOffName = desk.games['zone-match']?.name ?? 'Kick Off';
  const rows = canAsk && kickOff ? kickOff.rows.filter((r) => r.orderable === true && r.level !== 'never' && !isAsked('zone-match', r.name)) : [];
  const about = (r: CountryRow, over: Partial<AskStart>): AskStart => ({ game: 'zone-match', category: { id: r.key, name: r.name }, amount: 20, ...over });

  const more = (r: CountryRow) => {
    const theirs = forAnybody(r);
    return { title: theirs ? `${r.name}, with footballers from ${place}` : `More for ${r.name}`, ask: about(r, { about: theirs ? localIn(place, r.name) : newIn(r.name) }) };
  };
  const liked = likedMore({ rows }).map(({ row, here, everyone }): Idea => ({
    ...more(row), key: `liked-${row.key}`, game: kickOffName, button: 'Ask for 20 questions',
    why: `People here pick ${row.name} ${ofHundred(here)} of 100 times. Everywhere it is ${ofHundred(everyone)}.`,
  }));

  const stock = (canAsk && kickOff ? kickOff.rows : []).filter((r) => r.worldCup !== 'card').map((r) => r.questions).sort((a, b) => a - b);
  const middle = stock[Math.floor(stock.length / 2)] ?? 0;
  const picks = (r: CountryRow) => likingOf(r, { rows }).here ?? 0;
  const few = rows.filter((r) => r.worldCup !== 'card' && r.questions <= middle * 0.8 && (r.home === view.code || forAnybody(r)))
    .sort((a, b) => Number(b.home === view.code) - Number(a.home === view.code) || picks(b) - picks(a) || a.questions - b.questions).map((r): Idea => ({
      ...more(r), key: `few-${r.key}`, game: kickOffName, button: 'Ask for 20 questions',
      why: `${r.name} has only ${some(r.questions, 'question')}. A usual category has ${n(middle)}.`,
    }));

  const wrong = (r: Pick<CountryRow, 'answered' | 'correct'>) => (r.answered >= FLOOR ? 1 - r.correct / r.answered : null);
  const hard = rows.flatMap((r): Array<{ r: CountryRow; here: number; everyone: number }> => {
    const [here, everyone] = [wrong(r), wrong(r.everyone)];
    return here !== null && everyone !== null && here >= MANY_WRONG && here - everyone >= 0.08 ? [{ r, here, everyone }] : [];
  }).sort((a, b) => b.here - b.everyone - (a.here - a.everyone)).map(({ r, here, everyone }): Idea => ({
    key: `hard-${r.key}`, game: kickOffName, title: `Easier questions in the category “${r.name}”`, why: `People in ${place} get ${ofHundred(here)} of 100 wrong. Everywhere it is ${ofHundred(everyone)}.`,
    ask: about(r, { about: `${r.name}: famous players and big matches everybody knows`, difficulty: 'easy' }), button: 'Ask for 20 easy ones',
  }));

  const table = aboutRows(view, desk, kickOff, asked);
  const days = table.flatMap((r): Idea[] => {
    // An old read does not say what is missing now.
    if (view.local!.old || r.ask?.game === undefined || r.button !== 'Ask for days' || isAsked(r.ask.game)) return [];
    const ahead = view.local!.ahead[r.ask.game as keyof typeof view.local.ahead];
    if (ahead > 0) return [];
    const grid = r.key === 'football-grid';
    return [{ key: `day-${r.key}`, game: desk.games[r.ask.game]?.name ?? r.name, title: `A daily puzzle about ${place}`, why: `There is none in the next ${view.local!.days} days.${r.also.length && !grid ? ` ${r.also.join(' ')}` : ''}`, ask: r.ask, button: 'Ask for 1 puzzle' }];
  });

  const who = table.find((r) => r.key === 'pistas' && r.ask);
  const people: Idea[] = who && !peopleLately ? [{ key: 'people', game: who.name, title: `Footballers from ${place}`, why: `Nobody asked for footballers from ${place} in the last two weeks.`, ask: who.ask!, button: 'Ask for 5 footballers' }] : [];

  const kinds = [liked, days, few, hard, people];
  const out: Idea[] = [];
  const used = new Set<string>();
  for (let turn = 0; out.length < MOST_IDEAS && kinds.some((k) => k.length > turn); turn += 1) {
    for (const kind of kinds) {
      const idea = kind[turn];
      // One category comes once, whatever speaks for it.
      const key = idea && (idea.ask.category?.id ?? idea.key);
      if (idea && key && !used.has(key) && out.length < MOST_IDEAS) { used.add(key); out.push(idea); }
    }
  }
  return out;
}
