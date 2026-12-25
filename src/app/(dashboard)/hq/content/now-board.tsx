'use client';

import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { formatRelative } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessFlow, HarnessFootball, HarnessMade, HarnessRefused, QuestionChecker } from '@/types';
import { cardId, doingText } from './agent-panel';
import type { Team, Worker } from './agents-team';
import { anyWorking, current, factsOf, hereNow, lowest, perSquare, restLine, stagesOf, type Current } from './board-plan';
import { noSwitch, switchDead, Toggle, type MakerActions } from './makers';
import { byDay, sumOf, weeksOf } from './refused';

// HQ → Content → Now: the way of a question as a board. Every agent stands in the box it works in, with its switch; one
// square is one question; a line between two boxes moves while somebody works at its end.

const n = (v: number) => v.toLocaleString('en-US');

function Wire({ on, way = 'right', className }: { on: Current; way?: 'right' | 'left' | 'up'; className?: string }) {
  const turn = { right: 'max-lg:rotate-90', left: 'rotate-180 max-lg:rotate-90', up: '-rotate-90 max-lg:rotate-90' }[way];
  return (
    <div aria-hidden className={cn('flex items-start justify-center max-lg:h-7 max-lg:items-center', className)}>
      <svg viewBox="0 0 32 12" className={cn('h-3 w-8 shrink-0 overflow-visible', turn)}>
        {on === 'working' && <path d="M3 6H28" className="hq-glow" />}
        <path d="M3 6H28" className="hq-wire" data-on={on} />
        <path d="M24 2l5 4-5 4" className="hq-wire" data-on={on} strokeLinecap="round" strokeLinejoin="round" />
        {on !== 'still' && <rect x="-3" y="3" width="6" height="6" rx="1.2" className="hq-carry" data-on={on} />}
      </svg>
    </div>
  );
}

const SQUARE = { way: 'bg-sky-300', live: 'bg-brand', out: 'bg-red-400' } as const;
function Squares({ count, per, tone, label }: { count: number; per: number; tone: keyof typeof SQUARE; label: string }) {
  if (count === 0) return null;
  return (
    <div role="img" aria-label={label} className="flex flex-wrap gap-[3px]">
      {Array.from({ length: Math.max(1, Math.round(count / per)) }, (_, i) => <span key={i} className={cn('h-[9px] w-[9px] rounded-[2px]', SQUARE[tone])} />)}
    </div>
  );
}

function Box({ title, aside, live, className, children }: { title: string; aside?: ReactNode; live?: boolean; className?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={cn('flex min-w-0 flex-col rounded-xl border bg-ink-2 p-3.5', live ? 'border-brand/45' : 'border-white/10', className)}>
      <header className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-2">
        <h3 className="font-display text-[15px] font-semibold text-white">{title}</h3>
        {aside && <p className="text-[12px] tabular-nums text-white/65">{aside}</p>}
      </header>
      {children}
    </section>
  );
}

export interface Switches {
  maker: MakerActions;
  agent: { busy: ReadonlySet<string>; onAgent: (a: NonNullable<Worker['agent']>, on: boolean) => void };
}

const INK: Record<Worker['state'], string> = { working: 'text-brand', failed: 'text-red-300', look: 'text-amber-300', waiting: 'text-white/60', off: 'text-white/45', unknown: 'text-white/45', hand: 'text-white/45' };
const LAMP: Record<Worker['state'], string> = { working: 'hq-live-dot', failed: 'h-2 w-2 rounded-full bg-red-400', look: 'h-2 w-2 rounded-full bg-amber-400', waiting: 'h-2 w-2 rounded-full bg-white/35', off: 'h-2 w-2 rounded-full border border-white/40', unknown: 'h-2 w-2 rounded-full border border-dashed border-white/40', hand: 'h-2 w-2 rounded-full border border-white/40' };

/** One agent or program: its name opens it, its switch is beside it. */
export function Person({ w, games, now, onOpen, switches }: { w: Worker; games: HarnessFlow['games']; now: number; onOpen: (id: string) => void; switches: Switches }) {
  const { agent: a, program: m } = w;
  const on = a ? a.status === 'active' : Boolean(m?.isOn);
  const job = w.now[0];
  const ai = w.brand === 'none' ? '' : w.ai.replace(/^Claude | (Sol|Terra|Luna)$/g, '');
  return (
    <li className={cn('relative -mx-2 grid grid-cols-[0.5rem_minmax(0,1fr)_auto] items-center gap-x-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/5', w.state === 'working' && 'bg-brand/10 hover:bg-brand/15')}>
      <span className="flex"><span className={LAMP[w.state]} aria-hidden /></span>
      <button type="button" id={cardId(w.id)} onClick={() => onOpen(w.id)} className={cn('rounded text-left text-[13px] font-semibold leading-5 after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand', w.state === 'off' ? 'text-white/60' : 'text-white')}>
        {w.name.replace(/ \((Codex|Claude)\)$/, '')}
      </button>
      {(a || (m && !noSwitch(m))) && (
        <span className="relative z-[1] flex">
          <Toggle
            on={on} label={`${w.name}: ${on ? 'on' : 'off'}`} dark
            busy={a ? switches.agent.busy.has(a.slug) : switches.maker.busy.has(m!.id)} disabled={m ? switchDead(m) : false}
            onChange={(v) => (a ? switches.agent.onAgent(a, v) : switches.maker.onSwitch(m!, v))}
          />
        </span>
      )}
      <p className={cn('col-span-3 line-clamp-2 text-[12px] leading-4 [overflow-wrap:anywhere]', INK[w.state])}>
        {ai && <span className={w.instead ? 'text-amber-300' : 'text-white/50'} title={w.instead ? `In place of ${w.instead}` : undefined}>{ai}{w.instead && ' stands in'}<span aria-hidden> · </span></span>}
        {job ? `${doingText(job, games)}${w.now.length > 1 ? `, and ${w.now.length - 1} more` : ''}` : restLine(w, (iso) => formatRelative(iso, now))}
      </p>
    </li>
  );
}

const People = ({ list, ...rest }: { list: readonly Worker[] } & Omit<Parameters<typeof Person>[0], 'w'>) => <ul className="space-y-0.5">{list.map((w) => <Person key={w.id} w={w} {...rest} />)}</ul>;
const More = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="mt-auto flex w-fit items-center gap-1 rounded pt-3 text-[13px] font-medium text-white/80 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
    {children}<ArrowRight className="h-3.5 w-3.5" aria-hidden />
  </button>
);
const Big = ({ value, children, tone, over }: { value: string; children: ReactNode; tone?: 'good'; /** Above its words. */ over?: boolean }) => (
  <p className="text-[12px] leading-4 text-white/65"><b className={cn(over ? 'block' : 'mr-1.5', 'font-display text-[26px] font-semibold leading-8 tabular-nums', tone === 'good' ? 'text-brand' : 'text-white')}>{value}</b>{children}</p>
);

const THREW: Record<HarnessMade['out'][number]['by'], string> = { facts: 'wrong or without proof', quality: 'dull or not clear', languages: 'bad in a language', rule: 'a repeat or broken' };
const FACTS_SHOWN = 5;

export interface NowBoardProps {
  team: Team;
  /** Null: not here yet, or it could not be read. Its numbers are then left out, never shown as zero. */
  made: Pick<HarnessMade, 'counts' | 'line' | 'out' | 'games'> | null;
  games: HarnessFlow['games'];
  football: Pick<HarnessFootball, 'totals'> | null;
  refused: Pick<HarnessRefused, 'days'> | null;
  checker: Pick<QuestionChecker, 'total' | 'asked' | 'counts' | 'on'> | null;
  now: number;
  switches: Switches;
  onOpen: (id: string) => void;
  onPage: (page: 'football' | 'games' | 'questions' | 'refused' | 'checker', more?: Record<string, string>) => void;
}

export function NowBoard({ team, made, games, football, refused, checker, now, switches, onOpen, onPage }: NowBoardProps) {
  const at = stagesOf(team);
  const facts = factsOf(team);
  const here = made ? hereNow(made.line) : null;
  const { live = 0, out = 0, all = 0 } = made?.counts ?? {};
  const per = perSquare(Math.max(here?.write ?? 0, here?.check ?? 0, here?.translate ?? 0, live, out));
  const people = { games, now, onOpen, switches };
  const liveGames = (made?.games ?? []).filter((g) => g.live > 0).sort((a, b) => b.live - a.live);
  const week = refused ? weeksOf(refused.days) : null;
  const typed = week ? { now: sumOf(week.now), before: sumOf(week.before) } : null;
  const share = (s: { right: number; judged: number }) => `${((100 * s.right) / s.judged).toFixed(1)}%`;
  const low = lowest(games, 5);
  const days = refused ? byDay(refused.days).slice(-14) : [];
  const top = Math.max(1, ...days.map((d) => (d.judged ? (100 * d.right) / d.judged : 0)));
  const repaired = at.repair.flatMap((w) => w.made).reduce((t, m) => t + m.n, 0);
  const waiting = here ? { write: `${n(here.write)} here now`, check: `${n(here.check)} here now`, translate: `${n(here.translate)} here now` } : null;

  return (
    <div className="grid px-4 pb-5 sm:px-5 lg:grid-cols-[minmax(0,1fr)_2rem_minmax(0,1.08fr)_2rem_minmax(0,1.08fr)_2rem_minmax(0,1.08fr)_2rem_minmax(0,0.92fr)] lg:grid-rows-[auto_2.5rem_auto]">
      <Box title="Football database" live={anyWorking(facts)} className="lg:col-start-1 lg:row-span-3">
        {football?.totals.people ? <Big over value={n(football.totals.people)}>footballers{football.totals.clubs ? `, ${n(football.totals.clubs)} clubs` : ''}</Big> : null}
        <div className="mt-2.5"><People list={facts.slice(0, FACTS_SHOWN)} {...people} /></div>
        {facts.length === 0 && <p className="text-[12px] text-white/60">Its programs are not known now.</p>}
        <More onClick={() => onPage('football', { view: 'programs' })}>{facts.length > FACTS_SHOWN ? `All ${facts.length} programs` : 'What is missing'}</More>
      </Box>

      <Wire on={current(anyWorking(at.write), all > 0)} className="lg:col-start-2 lg:row-start-1 lg:pt-4" />
      <Box title="1. Write" aside={waiting?.write} live={anyWorking(at.write)} className="lg:col-start-3 lg:row-start-1">
        {here && <Squares count={here.write} per={per} tone="way" label={`${here.write} being written`} />}
        <div className="mt-2"><People list={at.write} {...people} /></div>
      </Box>

      <Wire on={current(anyWorking(at.check), all > 0)} className="lg:col-start-4 lg:row-start-1 lg:pt-4" />
      <Box title="2. Check" aside={waiting?.check} live={anyWorking(at.check)} className="lg:col-start-5 lg:row-start-1">
        {here && <Squares count={here.check} per={per} tone="way" label={`${here.check} being checked`} />}
        <div className="mt-2"><People list={at.check} {...people} /></div>
        {out > 0 && (
          <button type="button" onClick={() => onPage('questions', { state: 'out' })} className="mt-auto rounded pt-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            <Squares count={out} per={per} tone="out" label={`${out} thrown out today`} />
            <span className="mt-1.5 block text-[12px] leading-4 text-white/65"><b className="font-semibold text-red-300">{n(out)} thrown out today</b>{made!.out.length > 0 && `: ${made!.out.slice(0, 3).map((o) => `${n(o.n)} ${THREW[o.by]}`).join(', ')}`}</span>
          </button>
        )}
      </Box>

      <Wire on={current(anyWorking(at.translate), all > 0)} className="lg:col-start-6 lg:row-start-1 lg:pt-4" />
      <Box title="3. Translate" aside={waiting?.translate} live={anyWorking(at.translate)} className="lg:col-start-7 lg:row-start-1">
        {here && <Squares count={here.translate} per={per} tone="way" label={`${here.translate} being translated`} />}
        <div className="mt-2"><People list={at.translate} {...people} /></div>
        <p className="mt-auto pt-3 text-[12px] leading-4 text-white/60">From English into 11 more languages. Then it goes into the games by itself.</p>
      </Box>

      <Wire on={current((here?.translate ?? 0) > 0 && anyWorking(at.translate), live > 0)} className="lg:col-start-8 lg:row-start-1 lg:pt-4" />
      <Box title="In the games" className="lg:col-start-9 lg:row-span-3 lg:row-start-1">
        {made ? <Big value={n(live)} tone="good">new today</Big> : <p className="text-[12px] text-white/60">Today’s questions are not known now.</p>}
        <ul className="mt-2.5 space-y-2.5">
          {liveGames.slice(0, 5).map((g) => (
            <li key={g.key}>
              <button type="button" onClick={() => onPage('games', { game: g.key })} className="block w-full rounded text-left hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                <span className="mb-1 flex justify-between gap-2 text-[13px] text-white"><span className="min-w-0 truncate font-medium">{g.name}</span><span className="tabular-nums text-white/70">{n(g.live)}</span></span>
                <Squares count={g.live} per={per} tone="live" label={`${g.live} new in ${g.name}`} />
              </button>
            </li>
          ))}
        </ul>
        {low.length > 0 && (
          <>
            <h4 className="mt-4 border-t border-white/10 pt-3 text-[12px] text-white/60">Runs out first</h4>
            <ul className="mt-1 space-y-1">
              {low.map((g) => (
                <li key={g.key} className="flex justify-between gap-2 text-[13px]">
                  <button type="button" onClick={() => onPage('games', { game: g.key })} className="min-w-0 truncate rounded text-left text-white hover:underline focus-visible:outline-2 focus-visible:outline-brand">{g.name}</button>
                  <span className={cn('shrink-0 tabular-nums', g.daysLeft! <= 7 ? 'font-semibold text-red-300' : g.daysLeft! <= 14 ? 'text-amber-300' : 'text-white/70')}>{g.daysLeft === 1 ? '1 day' : `${g.daysLeft} days`}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <More onClick={() => onPage('games')}>All {games.length} games</More>
      </Box>

      <Wire on={current(anyWorking(at.repair), repaired > 0)} way="up" className="max-lg:hidden lg:col-start-3 lg:row-start-2 lg:items-center" />
      <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px] text-white/60 max-lg:order-last max-lg:mt-4 lg:col-start-5 lg:col-end-8 lg:row-start-2 lg:justify-end">
        One square is {per === 1 ? 'one question' : `${per} questions`}
        {([['way', 'on its way'], ['live', 'in a game'], ['out', 'thrown out']] as const).map(([k, text]) => <span key={k} className="flex items-center gap-1.5"><span className={cn('h-[9px] w-[9px] rounded-[2px]', SQUARE[k])} aria-hidden />{text}</span>)}
      </p>

      <Wire on={current(anyWorking(at.again), true)} way="left" className="lg:col-start-8 lg:row-start-3 lg:pt-4" />
      <Box title="4. Check again, every day" live={anyWorking(at.again)} className="lg:col-start-5 lg:col-end-8 lg:row-start-3">
        <div className="grid gap-x-7 gap-y-4 sm:grid-cols-2">
          <button type="button" onClick={() => onPage('checker')} className="flex flex-col rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            <span className="block text-[13px] font-medium text-white">Old questions, asked again</span>
            {checker ? (
              <>
                <span className="mt-2 flex h-5 overflow-hidden rounded bg-white/10" aria-hidden><span className="bg-brand/80" style={{ width: `${Math.min(100, (100 * checker.asked) / Math.max(1, checker.total))}%` }} /></span>
                <span className="mt-1.5 block text-[12px] leading-4 text-white/65"><b className="font-semibold text-white">{n(checker.asked)} of {n(checker.total)}</b> so far, by two AIs. {n(checker.counts.off)} taken out, {n(checker.counts.repaired)} repaired and back.</span>
              </>
            ) : <span className="mt-1.5 block text-[12px] text-white/60">Not known now.</span>}
          </button>
          <button type="button" onClick={() => onPage('refused')} className="flex flex-col rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            <span className="block text-[13px] font-medium text-white">Refused answers, read again</span>
            {typed?.now.judged ? (
              <>
                <span className="mt-2 flex h-5 items-end gap-[3px]" aria-hidden>{days.map((d) => <span key={d.day} className="flex-1 rounded-t-[2px] bg-sky-300/70" style={{ height: `${d.judged ? Math.max(8, (100 * ((100 * d.right) / d.judged)) / top) : 4}%` }} />)}</span>
                <span className="mt-1.5 block text-[12px] leading-4 text-white/65"><b className="font-semibold text-white">{share(typed.now)} were right after all</b>{typed.before.judged > 0 && `, ${share(typed.before)} the week before`}. {n(typed.now.right)} of {n(typed.now.judged)} in {week!.days} {week!.days === 1 ? 'day' : 'days'}.</span>
              </>
            ) : <span className="mt-1.5 block text-[12px] text-white/60">Not known now.</span>}
          </button>
        </div>
        <ul className="mt-2.5 grid gap-x-7 gap-y-0.5 sm:grid-cols-2">{at.again.map((w) => <Person key={w.id} w={w} {...people} />)}</ul>
      </Box>

      <Wire on={current(anyWorking(at.repair), repaired > 0)} way="left" className="lg:col-start-4 lg:row-start-3 lg:pt-4" />
      <Box title="5. Repair" live={anyWorking(at.repair)} className="lg:col-start-3 lg:row-start-3">
        <p className="text-[12px] leading-4 text-white/65">What was taken out is written right, then checked again by both AIs.</p>
        <div className="mt-2"><People list={at.repair} {...people} /></div>
      </Box>
    </div>
  );
}
