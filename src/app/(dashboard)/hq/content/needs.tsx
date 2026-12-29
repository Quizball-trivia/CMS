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
import { whoFixes } from './who-fixes';

// What only a person can settle: the first thing on Today, one line and one button each. What is broken now stands
// first and is red; what waits for a decision is not red, because nothing is wrong with it.

export interface Need { key: string; kind: 'broken' | 'decide'; /** How many things this line stands for. */ n: number; text: string; detail: string; to: PageKey; more?: Record<string, string>; /** What the button does. */ act: string; /** Said in "decide on …". */ what?: string; /** Worker IDs represented by an aggregate broken row. */ ids?: readonly string[] }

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
  refused?: { looksRight: number; unsure: number; total: number; capped: boolean } | null;
  /** What the server says stands still. */
  alarms?: readonly Alarm[];
  now: number;
}

/** Pure: the most pressing first. Empty: nothing to do. */
export function needsList({ data, team, games, checker, check, makers = [], goals = 0, doubts = 0, refused = null, alarms = [], now }: NeedsInput): Need[] {
  const refusedGate = check && !check.passed ? check.tests.filter((t) => !t.ok) : null;
  const waits = makers.filter((m) => isWaiting(m) && !isTestCopy(m.id)).map((m) => ({ name: nameOf(m) }));
  const low = games.filter((g) => g.daysLeft !== null && g.daysLeft < URGENT_DAYS && isShown(g.key)).sort((a, b) => a.daysLeft! - b.daysLeft!);
  const broken = needHand([...everybody(team.agents), ...everybody(team.programs)].filter(forPlayers));
  const logins = data.accounts.filter((a) => seatState(a, now).kind === 'login');
  const stuck = stuckCount(data);
  const reader = readerAlarm(data.secondReader);
  const answered = data.asks.filter((a) => a.status === 'answered').length;
  const ideas = waitingIdeas(data.ideas, { market: 'all', withEveryone: true }).length;
  const person = checker?.counts.person ?? 0;
  const them = (v: number, one: string, many: string) => (v === 1 ? one : many);
  const refusedCount = refused && refused.looksRight > 0 ? `${num(refused.looksRight)}${refused.capped ? '+' : ''}` : '';
  const refusedOne = Boolean(refused && refused.looksRight === 1 && !refused.capped);
  const own: Need[] = [
    ...low.map((g): Need => ({ key: `low-${g.key}`, kind: 'broken', n: 1, text: g.daysLeft === 0 ? `${g.name} has nothing after today` : `${g.name} runs out in ${some(g.daysLeft!, 'day')}`, detail: 'After that players find an empty game', to: 'games', more: { game: g.key }, act: 'Open the game' })),
    ...(logins.length ? [{ key: 'login', kind: 'broken' as const, n: logins.length, text: `${some(logins.length, 'AI account needs', 'AI accounts need')} a new login`, detail: names(logins.map((a) => ({ name: a.label }))), to: 'engine' as const, act: 'Open the accounts' }] : []),
    ...(broken.length > 2 ? [{ key: 'broken', kind: 'broken' as const, n: broken.length, ids: broken.map((w) => w.id), text: `${broken.length} agents and programs failed`, detail: names(broken), to: 'agents' as const, more: { state: 'needs' }, act: `See the ${broken.length}` }]
      : broken.map((w): Need => ({ key: `broken-${w.id}`, kind: 'broken', n: 1, text: `${w.name} is broken: its last try failed`, detail: w.group === 'facts' ? 'The games go on with the last good copy' : w.does.replace(/\.$/, ''), to: 'agents', more: { state: 'needs', agent: w.id }, act: 'See why' }))),
    ...(refusedGate ? [{ key: 'gate', kind: 'broken' as const, n: 1, text: 'The safety check stopped the new football database', detail: `${refusedGate.length ? `${names(refusedGate.map((t) => ({ name: t.title })))}. ` : ''}The games keep the old copy`, to: 'football' as const, more: { view: 'programs' }, act: 'See why' }] : []),
    ...(stuck ? [{ key: 'stuck', kind: 'broken' as const, n: 1, text: `${some(stuck, 'question was', 'questions were')} not checked`, detail: data.settings.paused ? 'The checking program broke off. HQ is paused' : 'HQ tried three times and gave up', to: 'questions' as const, more: { state: 'person' }, act: them(stuck, 'Open it', `Open the ${num(stuck)}`) }] : []),
    ...(reader ? [{ key: 'second-reader', kind: 'broken' as const, n: 1, text: 'Translations wait too long for the second reader', detail: reader, to: 'questions' as const, act: 'Open them' }] : []),
    ...(data.show?.pack?.status === 'ready' ? [{ key: 'show', kind: 'decide' as const, n: 1, what: 'the Monday show', text: 'The Monday show is ready', detail: 'It is played only after you approve its questions', to: 'show' as const, act: 'Read and approve' }] : []),
    ...(answered ? [{ key: 'asks', kind: 'decide' as const, n: 1, what: `${some(answered, 'answer')} from the assistant`, text: `${some(answered, 'answer', 'answers')} from the assistant`, detail: 'It does only what you tick', to: 'orders' as const, act: them(answered, 'Read the answer', 'Read the answers') }] : []),
    ...(person ? [{ key: 'person', kind: 'decide' as const, n: 1, what: some(person, 'wrong question'), text: `${some(person, 'wrong question', 'wrong questions')} could not be repaired`, detail: `${them(person, 'It is', 'They are')} out of the games. You decide what goes back`, to: 'checker' as const, act: them(person, 'Read it', `Read the ${num(person)}`) }] : []),
    ...(goals ? [{ key: 'goals', kind: 'decide' as const, n: 1, what: some(goals, 'goal'), text: `${some(goals, 'goal waits', 'goals wait')} for your yes`, detail: 'Yes puts a goal into Guess the Goal', to: 'goals' as const, act: them(goals, 'Watch it', `Watch the ${num(goals)}`) }] : []),
    ...(refusedCount ? [{ key: 'refused', kind: 'decide' as const, n: 1, what: `${refusedCount} refused ${refusedOne ? 'answer' : 'answers'}`, text: `${refusedCount} refused ${refusedOne ? 'answer waits' : 'answers wait'} for your yes`, detail: 'They look right. Your yes lets them in with the next nightly run', to: 'refused' as const, act: 'See the answers' }] : []),
    ...(doubts ? [{ key: 'doubts', kind: 'decide' as const, n: 1, what: some(doubts, 'doubt'), text: `${some(doubts, 'question looks', 'questions look')} untrue`, detail: `Two AIs looked ${them(doubts, 'it', 'them')} up and could not settle it`, to: 'doubts' as const, act: them(doubts, 'Read it', `Read the ${num(doubts)}`) }] : []),
    ...(waits.length ? [{ key: 'waits', kind: 'decide' as const, n: 1, what: some(waits.length, 'new automatic helper'), text: `${some(waits.length, 'new automatic helper waits', 'new automatic helpers wait')} for your yes`, detail: `${names(waits)}. Ready to turn on, has not run yet`, to: 'agents' as const, more: { state: 'yes' }, act: 'Read what it does' }] : []),
    ...(ideas ? [{ key: 'ideas', kind: 'decide' as const, n: 1, what: some(ideas, 'idea'), text: `${some(ideas, 'idea waits', 'ideas wait')} for a yes or no`, detail: 'From the agents and the team', to: 'ideas' as const, act: them(ideas, 'Read it', 'Read the ideas') }] : []),
  ];
  const stands = alarmNeeds(alarms, own, new Set(games.map((g) => g.key)));
  return [...own.filter((x) => x.kind === 'broken'), ...stands, ...own.filter((x) => x.kind === 'decide')];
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

const FIRST = 4;
export function Needs({ needs, known, now, onPage }: { needs: readonly Need[]; /** False: something this is told from could not be loaded. */ known: boolean; now?: number; onPage: (page: PageKey, more?: Record<string, string>) => void }) {
  const [all, setAll] = useState(false);
  const [broken, decide] = [brokenIn(needs), decisionsIn(needs)];
  const rest = needs.length - FIRST;
  const markOf = (x: Need) => (x.kind === 'decide' ? { owner: 'you' as const, label: 'You' as const, note: '' } : whoFixes(`${x.key} ${x.text} ${x.detail}`, now, x.key === 'login' ? 'you' : 'nobody'));
  return (
    <section aria-labelledby="needs-you" className="hq-card overflow-hidden">
      <h2 id="needs-you" tabIndex={-1} className="scroll-mt-20 focus:outline-none border-b border-slate-200 px-4 py-2.5 font-display text-base font-semibold text-slate-950">What you have to do{needs.length > 0 && <><span className="sr-only">: </span><span className="ml-2 inline-block min-w-5 rounded-full bg-red-600 px-1.5 text-center font-sans text-[12px] font-semibold leading-5 tabular-nums text-white">{broken + decide}</span></>}{broken > 0 && decide > 0 && <span className="font-sans text-[13px] font-medium text-slate-600"> {broken} broken, {some(decide, 'decision')}</span>}</h2>
      {needs.length === 0 && <p className="px-4 py-3 text-sm text-slate-700">{known ? 'Nothing today. Everything goes on without you.' : 'Not everything could be loaded, so something may be missing here.'}</p>}
      <ul className="divide-y divide-slate-100">
        {(all || rest < 2 ? needs : needs.slice(0, FIRST)).map((x) => (
          <li key={x.key} className={cn('flex items-center gap-x-4 gap-y-2 px-4 py-2.5 max-sm:flex-wrap', x.kind === 'broken' && 'bg-red-50/60')}>
            <div className="min-w-0 flex-1 text-sm leading-snug text-slate-950">
              <p>{x.kind === 'broken' && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-red-600" role="img" aria-label="Broken" />}<b className="font-semibold">{x.text}</b><span className="block text-[13px] text-slate-700">{x.detail}</span></p>
              {/* Under "What you have to do" only the exceptions are said: somebody else has it already. */}
              {markOf(x).owner !== 'you' && <FixBadge mark={markOf(x)} className="mt-1" />}
            </div>
            <Button size="sm" variant="outline" className="h-9 shrink-0" onClick={() => onPage(x.to, x.more)}>{x.act}</Button>
          </li>
        ))}
      </ul>
      {rest > 1 && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="flex min-h-11 w-full items-center gap-1.5 border-t border-slate-100 px-4 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">{all ? 'Show fewer' : `${rest} more`}<ChevronDown className={cn('h-4 w-4 transition-transform', all && 'rotate-180')} aria-hidden /></button>}
      {!known && needs.length > 0 && <p className="border-t border-slate-100 px-4 py-2 text-[13px] text-slate-600">Not everything could be loaded: there may be more.</p>}
    </section>
  );
}
