'use client';

import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import type { HarnessFlow, HarnessFootball, HarnessMaker, HarnessOverview, QuestionChecker } from '@/types';
import { everybody, type Team } from './agents-team';
import { waitingIdeas } from './ideas';
import { isWaiting } from './makers';
import type { PageKey } from './pages';
import { readerAlarm, seatState, stuckCount } from './plain';

// What only a person can settle, behind one button on Now.

export interface Need { key: string; text: string; detail: string; to: PageKey; more?: Record<string, string> }
const some = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const names = (list: ReadonlyArray<{ name: string }>) => list.slice(0, 3).map((x) => x.name).join(', ') + (list.length > 3 ? ` and ${list.length - 3} more` : '');
/** Days of content at which a person should start to worry. */
const LOW_DAYS = 7;

/** Pure: the most pressing first. Empty: nothing to do. */
export function needsList({ data, team, games, checker, check, makers = [], goals = 0, now }: { data: HarnessOverview; team: Team; games: HarnessFlow['games']; checker: Pick<QuestionChecker, 'counts'> | null; /** The last test of the football database, and what the watchman saw of its jobs. */ check?: HarnessFootball['check']; makers?: readonly HarnessMaker[]; /** Drawn from their clips and not decided on. */ goals?: number; now: number }): Need[] {
  const watch = check?.watch ?? [];
  const refused = check && !check.passed ? check.tests.filter((t) => !t.ok) : null;
  const waits = makers.filter(isWaiting);
  const low = games.filter((g) => g.daysLeft !== null && g.daysLeft <= LOW_DAYS).sort((a, b) => a.daysLeft! - b.daysLeft!);
  // An AI account at its limit comes back by itself.
  const agents = everybody(team.agents).filter((w) => w.state === 'failed' && !/\blimit\b/i.test(w.failing ?? ''));
  const empty = watch.filter((w) => !w.ok);
  // The watchman looks at the database's programs more closely than their own last words do.
  const programs = everybody(team.programs).filter((w) => (w.state === 'failed' || w.state === 'look') && !(watch.length && w.group === 'facts'));
  const logins = data.accounts.filter((a) => seatState(a, now).kind === 'login');
  const stuck = stuckCount(data);
  const reader = readerAlarm(data.secondReader);
  const answered = data.asks.filter((a) => a.status === 'answered').length;
  const ideas = waitingIdeas(data.ideas, { market: 'all', withEveryone: true }).length;
  const person = checker?.counts.person ?? 0;
  return [
    ...low.map((g): Need => ({ key: `low-${g.key}`, text: `${g.name} runs out of content`, detail: g.daysLeft === 0 ? 'Today is the last day' : `${some(g.daysLeft!, 'day', 'days')} left`, to: 'games', more: { game: g.key } })),
    ...(logins.length ? [{ key: 'login', text: `${some(logins.length, 'AI account needs', 'AI accounts need')} a new login`, detail: names(logins.map((a) => ({ name: a.label }))), to: 'engine' as const }] : []),
    ...(agents.length > 2 ? [{ key: 'agents', text: `${agents.length} agents stopped`, detail: names(agents), to: 'agents' as const }] : agents.map((w): Need => ({ key: `agent-${w.id}`, text: `${w.name} stopped`, detail: w.failing ?? w.detail, to: 'now', more: { agent: w.id } }))),
    ...(refused ? [{ key: 'gate', text: 'The safety check stopped the new football database', detail: refused.length ? names(refused.map((t) => ({ name: t.title }))) : 'The games keep the old copy', to: 'football' as const, more: { view: 'programs' } }] : []),
    ...(empty.length ? [{ key: 'empty', text: `${some(empty.length, 'database job', 'database jobs')} brought nothing new`, detail: names(empty.map((w) => ({ name: w.title }))), to: 'football' as const, more: { view: 'programs' } }] : []),
    ...(programs.length ? [{ key: 'programs', text: `${some(programs.length, 'program', 'programs')} failed or brought nothing`, detail: names(programs), to: 'makers' as const }] : []),
    ...(data.show?.pack?.status === 'ready' ? [{ key: 'show', text: 'The Monday show is ready to approve', detail: 'Read its questions and approve them', to: 'show' as const }] : []),
    ...(answered ? [{ key: 'asks', text: `${some(answered, 'answer', 'answers')} from the assistant ${answered === 1 ? 'waits' : 'wait'} for your yes`, detail: 'Tick what to do and apply it', to: 'orders' as const }] : []),
    ...(stuck ? [{ key: 'stuck', text: `${some(stuck, 'question was', 'questions were')} not checked`, detail: data.settings.paused ? 'The checking program broke off. HQ is paused' : 'HQ tries up to three times, then a person decides', to: 'questions' as const, more: { state: 'person' } }] : []),
    ...(reader ? [{ key: 'second-reader', text: 'Translations wait too long for the second reader', detail: reader, to: 'questions' as const }] : []),
    ...(person ? [{ key: 'person', text: `${some(person, 'old question', 'old questions')} could not be repaired`, detail: 'Taken out of the games. A person has to look', to: 'checker' as const }] : []),
    ...(goals ? [{ key: 'goals', text: `${some(goals, 'goal waits', 'goals wait')} for your yes`, detail: 'Guess the Goal: the clip and the drawing side by side', to: 'goals' as const }] : []),
    ...(waits.length ? [{ key: 'waits', text: `${some(waits.length, 'built job waits', 'built jobs wait')} for your yes`, detail: names(waits), to: 'makers' as const }] : []),
    ...(ideas ? [{ key: 'ideas', text: `${some(ideas, 'idea waits', 'ideas wait')} for a yes or no`, detail: 'From the agents and the team', to: 'ideas' as const }] : []),
  ];
}

export function NeedsButton({ needs, known, onPage }: { needs: readonly Need[]; /** False: something this is told from could not be loaded. */ known: boolean; onPage: (page: PageKey, more?: Record<string, string>) => void }) {
  const [open, setOpen] = useState(false);
  if (needs.length === 0) return <p className="text-[13px] text-white/75">{known ? 'Nothing needs you.' : 'Not everything is known now.'}</p>;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="h-9 rounded-lg bg-amber-300 px-3.5 text-[13px] font-semibold text-ink hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300">
        {some(needs.length, 'thing needs you', 'things need you')}
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full gap-0 overflow-y-auto bg-white p-0 data-[state=closed]:duration-150 data-[state=open]:duration-200 motion-reduce:data-[state=closed]:animate-none motion-reduce:data-[state=open]:animate-none sm:max-w-md">
          <header className="px-5 pb-4 pt-5">
            <SheetTitle className="font-display text-xl font-semibold text-slate-950">Needs you</SheetTitle>
            <SheetDescription className="mt-1 text-sm text-slate-600">{known ? 'Everything else runs without a person.' : 'Not everything could be loaded: there may be more.'}</SheetDescription>
          </header>
          <ul className="divide-y divide-slate-100 border-y border-slate-200">
            {needs.map((x) => (
              <li key={x.key}>
                <button type="button" onClick={() => { setOpen(false); onPage(x.to, x.more); }} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-950">{x.text}</span>
                    <span className="block text-[13px] text-slate-600">{x.detail}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
    </>
  );
}
