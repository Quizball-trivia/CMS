'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { HarnessFlow, HarnessFootball, HarnessMaker, HarnessOverview, QuestionChecker } from '@/types';
import { alarmNeeds, type Alarm } from './alarm';
import { isTestCopy } from './agents-plan';
import { everybody, type Team } from './agents-team';
import { waitingIdeas } from './ideas';
import { isWaiting } from './makers';
import { n as num, some, URGENT_DAYS } from './numbers';
import type { PageKey } from './pages';
import { isShown, listed } from './play';
import { readerAlarm, seatState, stuckCount } from './plain';
import { FixBadge } from './top';
import { nameOf, needHand } from './trouble';
import { forPlayers } from './way-plan';
import { healSays } from './heal';
import { whoFixes, type FixMark } from './who-fixes';

// What only a person can settle: the first thing on Today, one line and one button each. What is broken now stands
// first and is red; what waits for a decision is not red, because nothing is wrong with it.

export interface Need { key: string; kind: 'broken' | 'again' | 'decide'; /** How many things this line stands for. */ n: number; text: string; detail: string; to: PageKey; more?: Record<string, string>; /** What the button does. */ act: string; /** Said in "decide on …". */ what?: string; /** Worker IDs represented by an aggregate broken row. */ ids?: readonly string[]; /** Each of them in words, to tell who has it. */ each?: readonly string[] }

const names = (list: ReadonlyArray<{ name: string }>) => listed([...list.slice(0, 3).map((x) => x.name), ...(list.length > 3 ? [`${list.length - 3} more`] : [])]);

export interface NeedsInput {
  data: HarnessOverview;
  /** The team with only real trouble in it: see trouble.ts. */
  team: Team;
  games: HarnessFlow['games'];
  checker: Pick<QuestionChecker, 'counts'> | null;
  /** The last test of the football database. */
  check?: HarnessFootball['check'];
  makers?: readonly HarnessMaker[];
  /** Drawn from their clips and not decided on. */
  goals?: number;
  /** Doubts about a question that two AIs could not settle. */
  doubts?: number;
  /** Refused answers waiting for a person to judge. */
  refused?: { looksRight: number; unsure: number; total: number; atLeast: boolean } | null;
  /** What the server says stands still. */
  alarms?: readonly Alarm[];
  now: number;
}

/** Pure: the most pressing first. Empty: nothing to do. */
export function needsList({ data, team, games, checker, check, makers = [], goals = 0, doubts = 0, refused = null, alarms = [], now }: NeedsInput): Need[] {
  const refusedGate = check && !check.passed ? check.tests.filter((t) => !t.ok) : null;
  const waits = makers.filter((m) => isWaiting(m) && !isTestCopy(m.id)).map((m) => ({ name: nameOf(m) }));
  const low = games.filter((g) => g.daysLeft !== null && g.daysLeft < URGENT_DAYS && isShown(g.key)).sort((a, b) => a.daysLeft! - b.daysLeft!);
  // A refused build of the football database is one fault: its test, and the builder that says so itself, do not stand beside it once more.
  const broken = needHand([...everybody(team.agents), ...everybody(team.programs)].filter(forPlayers)).filter((w) => !refusedGate || !(w.id === 'facts-gate' || (w.id === 'career-store' && /\b(?:gate|refused|safety check)\b/i.test(w.failing ?? w.detail))));
  // The data server starts these again by itself: said, but not red, and nothing to do.
  const trying = [...everybody(team.agents), ...everybody(team.programs)].filter((w) => w.state === 'failed' && w.heals && forPlayers(w));
  const logins = data.accounts.filter((a) => seatState(a, now).kind === 'login');
  const stuck = stuckCount(data);
  const reader = readerAlarm(data.secondReader);
  const answered = data.asks.filter((a) => a.status === 'answered').length;
  const ideas = waitingIdeas(data.ideas, { market: 'all', withEveryone: true }).length;
  const person = checker?.counts.person ?? 0;
  const them = (v: number, one: string, many: string) => (v === 1 ? one : many);
  const refusedTotal = refused?.total ?? 0;
  const refusedCount = refusedTotal > 0 ? `${refused?.atLeast ? 'at least ' : ''}${num(refusedTotal)}` : '';
  const refusedOne = Boolean(refusedTotal === 1 && !refused?.atLeast);
  const own: Need[] = [
    ...low.map((g): Need => ({ key: `low-${g.key}`, kind: 'broken', n: 1, text: g.daysLeft === 0 ? `${g.name} has nothing after today` : `${g.name} runs out in ${some(g.daysLeft!, 'day')}`, detail: 'Players may find an empty game if no new days are added.', to: 'games', more: { game: g.key }, act: 'Review game' })),
    ...(logins.length ? [{ key: 'login', kind: 'broken' as const, n: logins.length, text: `${some(logins.length, 'AI account needs', 'AI accounts need')} a new login`, detail: names(logins.map((a) => ({ name: a.label }))), to: 'engine' as const, act: 'Review accounts' }] : []),
    ...(broken.length > 2 ? [{ key: 'broken', kind: 'broken' as const, n: broken.length, ids: broken.map((w) => w.id), each: broken.map((w) => `${w.id} ${w.name} ${w.failing ?? w.detail}`), text: `${broken.length} agents failed`, detail: names(broken), to: 'agents' as const, more: { state: 'needs' }, act: `Review ${broken.length} agents` }]
      : broken.map((w): Need => ({ key: `broken-${w.id}`, kind: 'broken', n: 1, text: `${w.name} is broken: its last try failed`, detail: w.group === 'facts' ? 'The games go on with the last good copy' : w.does.replace(/\.$/, ''), to: 'agents', more: { state: 'needs', agent: w.id }, act: 'Review why' }))),
    ...(refusedGate ? [{ key: 'gate', kind: 'broken' as const, n: 1, text: 'The safety check stopped the new football database', detail: `${refusedGate.length ? `${names(refusedGate.map((t) => ({ name: t.title })))}. ` : ''}The games keep the old copy`, to: 'football' as const, more: { view: 'programs' }, act: 'Review why' }] : []),
    ...(stuck ? [{ key: 'stuck', kind: 'broken' as const, n: 1, text: `${some(stuck, 'question was', 'questions were')} not checked`, detail: data.settings.paused ? 'The checking program broke off. HQ is paused' : 'HQ tried three times and gave up', to: 'questions' as const, more: { state: 'person' }, act: them(stuck, 'Review 1 question', `Review ${num(stuck)} questions`) }] : []),
    ...(reader ? [{ key: 'second-reader', kind: 'broken' as const, n: 1, text: 'Translations wait too long for the second reader', detail: reader, to: 'questions' as const, act: 'Review translations' }] : []),
    ...(data.show?.pack?.status === 'ready' ? [{ key: 'show', kind: 'decide' as const, n: 1, what: 'the Monday show', text: 'The Monday show is ready', detail: 'It is played only after you approve its questions', to: 'show' as const, act: 'Review show' }] : []),
    ...(answered ? [{ key: 'asks', kind: 'decide' as const, n: 1, what: `${some(answered, 'answer')} from the assistant`, text: `${some(answered, 'answer', 'answers')} from the assistant`, detail: 'It does only what you tick', to: 'orders' as const, act: them(answered, 'Review answer', 'Review answers') }] : []),
    ...(person ? [{ key: 'person', kind: 'decide' as const, n: 1, what: some(person, 'wrong question'), text: `${some(person, 'question needs', 'questions need')} your decision`, detail: `${them(person, 'It is', 'They are')} out of the games until you decide`, to: 'checker' as const, act: them(person, 'Review 1 question', `Review ${num(person)} questions`) }] : []),
    ...(goals ? [{ key: 'goals', kind: 'decide' as const, n: 1, what: some(goals, 'goal'), text: `${some(goals, 'goal needs', 'goals need')} approval`, detail: 'Approved goals go into Guess the Goal', to: 'goals' as const, act: them(goals, 'Review 1 goal', `Review ${num(goals)} goals`) }] : []),
    ...(refusedCount ? [{ key: 'refused', kind: 'decide' as const, n: 1, what: `${refusedCount} refused ${refusedTotal === 1 ? 'answer' : 'answers'}`, text: `${refusedCount.replace(/^a/, 'A')} refused ${refusedTotal === 1 ? 'answer needs' : 'answers need'} your decision`, detail: 'You say which of them were right', to: 'refused' as const, act: `Review ${refusedCount} ${refusedTotal === 1 ? 'answer' : 'answers'}` }] : []),
    ...(doubts ? [{ key: 'doubts', kind: 'decide' as const, n: 1, what: some(doubts, 'doubt'), text: `${some(doubts, 'question looks', 'questions look')} untrue`, detail: `Two AIs looked ${them(doubts, 'it', 'them')} up and could not settle it`, to: 'doubts' as const, act: them(doubts, 'Review 1 question', `Review ${num(doubts)} questions`) }] : []),
    ...(waits.length ? [{ key: 'waits', kind: 'decide' as const, n: 1, what: some(waits.length, 'new agent'), text: `${some(waits.length, 'new agent needs', 'new agents need')} approval`, detail: `${names(waits)}. ${waits.length === 1 ? 'It has never run. Read what it will change before you switch it on' : 'None has run yet. Read what they will change before you switch them on'}`, to: 'agents' as const, more: { state: 'yes' }, act: waits.length === 1 ? 'Review agent' : `Review ${num(waits.length)} agents` }] : []),
    ...(ideas ? [{ key: 'ideas', kind: 'decide' as const, n: 1, what: some(ideas, 'idea'), text: `${some(ideas, 'idea needs', 'ideas need')} a decision`, detail: 'From the agents and the team', to: 'ideas' as const, act: them(ideas, 'Review idea', 'Review ideas') }] : []),
    ...(trying.length ? [{ key: 'again', kind: 'again' as const, n: trying.length, ids: trying.map((w) => w.id), text: trying.length === 1 ? `${trying[0]!.name} failed` : `${trying.length} agents failed`, detail: trying.length === 1 ? 'Nothing to do yet' : `${listed(trying.slice(0, 3).map((w) => `${w.name} ${w.heals}`))}${trying.length > 3 ? `, and ${trying.length - 3} more` : ''}`, each: trying.map((w) => `Tries again by itself ${w.heals}.`), to: 'agents' as const, more: trying.length === 1 ? { agent: trying[0]!.id } : {}, act: trying.length === 1 ? 'See it' : 'See the agents' }] : []),
  ];
  const stands = alarmNeeds(alarms, own, new Set(games.map((g) => g.key)));
  return [...own.filter((x) => x.kind === 'broken'), ...stands, ...own.filter((x) => x.kind === 'decide'), ...own.filter((x) => x.kind === 'again')];
}
/** Pure: how many things are broken. The dot over the page and this list say the same. */
export const brokenIn = (needs: readonly Need[]): number => needs.reduce((t, x) => t + (x.kind === 'broken' ? x.n : 0), 0);

/** Pure: what a person has to do, by name. Null: nothing. */
export function todoSays(needs: readonly Need[]): string | null {
  const [broken, what] = [brokenIn(needs), needs.flatMap((x) => (x.kind === 'decide' ? x.what ?? [] : []))];
  const does = [broken > 0 && `look at ${some(broken, 'broken thing')}`, what.length > 0 && `decide on ${listed(what)}`].filter(Boolean);
  return does.length > 0 ? `${does.join(', then ')}.` : null;
}

/** Pure: how many decisions wait. */
export const decisionsIn = (needs: readonly Need[]): number => needs.filter((x) => x.kind === 'decide').length;

/** Pure: who has it in hand. A decision is always for a person; so is a login. */
const marksOf = (x: Need, now?: number): FixMark[] => (x.kind === 'decide' ? [{ owner: 'you', label: 'You', note: '' }] : (x.each ?? [`${x.key} ${x.text} ${x.detail}`]).map((says) => whoFixes(says, now, x.key === 'login' ? 'you' : 'nobody')));
/** Pure: one mark for the line. Of several faults the one nobody has counts. */
const markOf = (x: Need, now?: number): FixMark => {
  if (x.kind === 'again') return { owner: 'again', label: 'Tries again by itself', note: x.n === 1 ? healSays(x.each?.[0]) ?? '' : '' };
  const marks = marksOf(x, now);
  const open = marks.find((m) => m.owner !== 'fixing');
  const fixing = marks.filter((m) => m.owner === 'fixing').length;
  return open && fixing > 0 ? { ...open, note: `${fixing} of ${marks.length} are being fixed` } : open ?? marks[0]!;
};
/** Pure: how many of the broken things are with the team, or with a person. */
export const ownedBy = (needs: readonly Need[], owner: 'fixing' | 'you', now?: number): number => needs.reduce((t, x) => t + (x.kind !== 'broken' ? 0 : x.each ? marksOf(x, now).filter((m) => m.owner === owner).length : marksOf(x, now)[0]!.owner === owner ? x.n : 0), 0);

const FIRST = 4;
export function Needs({ needs, known, old = false, now, onPage, onRetry }: { /** Everything came in once, and some of it could not be read again. */ old?: boolean; /** Reads again what could not be loaded. */ onRetry?: () => void; needs: readonly Need[]; /** False: something this is told from could not be loaded. */ known: boolean; now?: number; onPage: (page: PageKey, more?: Record<string, string>) => void }) {
  const [all, setAll] = useState(false);
  const [broken, decide] = [brokenIn(needs), decisionsIn(needs)];
  const rest = needs.length - FIRST;
  return (
    <section aria-labelledby="needs-you" className="hq-card overflow-hidden">
      <h2 id="needs-you" tabIndex={-1} className="sr-only">What waits, and what is broken{needs.length > 0 ? `: ${broken + decide}` : ''}{broken > 0 && decide > 0 ? ` ${broken} broken, ${some(decide, 'decision')}` : ''}</h2>
      {!known && needs.length > 0 && <p className="flex flex-wrap items-center gap-x-3 border-b border-slate-100 px-4 py-2 text-[13px] text-slate-700">{old ? 'Some of this could not be read again and may be old.' : 'Some information could not be loaded, so there may be more.'} {onRetry && <button type="button" onClick={onRetry} className="min-h-8 rounded font-medium text-slate-950 underline decoration-slate-400 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-brand">Try again</button>}</p>}
      {needs.length === 0 && <p className="px-4 py-3 text-sm text-slate-700">{known ? 'Nothing today. Everything goes on without you.' : 'Not everything could be loaded, so something may be missing here.'}{!known && onRetry && <> <button type="button" onClick={onRetry} className="min-h-8 rounded font-medium text-slate-950 underline decoration-slate-400 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-brand">Try again</button></>}</p>}
      <ul className="divide-y divide-slate-100">
        {(all || rest < 2 ? needs : needs.slice(0, FIRST)).map((x) => (
          <li key={x.key} className={cn('flex items-center gap-x-4 gap-y-2 px-4 py-3 max-sm:flex-col max-sm:items-stretch', x.kind === 'broken' && 'bg-red-50/60')}>
            <div className="min-w-0 flex-1 text-sm leading-snug text-slate-950">
              <p>{x.kind === 'broken' && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-red-600" role="img" aria-label="Broken" />}{x.kind === 'again' && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-orange-500" role="img" aria-label="Tries again" />}<b className="font-semibold">{x.text}</b><span className="block text-[13px] text-slate-700">{x.detail}</span></p>
              {/* Under "What you have to do" only the exceptions are said: somebody else has it already. */}
              {markOf(x, now).owner !== 'you' && <FixBadge mark={markOf(x, now)} className="mt-1" />}
            </div>
            <Button size="sm" variant="outline" className="h-9 shrink-0 max-sm:w-full" onClick={() => onPage(x.to, x.more)}>{x.act}</Button>
          </li>
        ))}
      </ul>
      {rest > 1 && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="flex min-h-11 w-full items-center gap-1.5 border-t border-slate-100 px-4 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">{all ? 'Show fewer' : `${rest} more`}<ChevronDown className={cn('h-4 w-4 transition-transform', all && 'rotate-180')} aria-hidden /></button>}
    </section>
  );
}
