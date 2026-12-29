'use client';

import { useState, type ReactNode } from 'react';
import { ArrowRight, ChevronDown, CornerLeftUp } from 'lucide-react';
import { formatRelative } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessFlow, HarnessFootball, HarnessMade, HarnessRefused, QuestionChecker } from '@/types';
import { cardId, doingText } from './agent-panel';
import { everybody, type Team, type Worker } from './agents-team';
import { anyWorking, current, elsewhere, factsOf, hereNow, isResting, lowest, perSquare, placeOf, ranToday, restLine, stagesOf, working, type Current } from './board-plan';
import { noSwitch, switchDead, Toggle, type MakerActions } from './makers';
import { byDay, sumOf, weeksOf } from './refused';
import { jobImpact, jobsOf } from './trouble';

// HQ → Content → Now: the way of a question as a board. Every agent stands in the box it works in, with its switch; one
// square is one question; a line between two boxes moves while somebody works at its end.

const n = (v: number) => v.toLocaleString('en-US');

/** `after`: seconds behind the first one, so that one square seems to go the whole way. */
function Wire({ on, way = 'right', after = 0, className }: { on: Current; way?: 'right' | 'left' | 'up'; after?: number; className?: string }) {
  const turn = { right: 'max-xl:rotate-90', left: 'rotate-180 max-xl:rotate-90', up: '-rotate-90 max-xl:rotate-90' }[way];
  return (
    <div aria-hidden className={cn('flex items-start justify-center max-xl:h-6 max-xl:items-center xl:pt-4', className)}>
      <svg viewBox="0 0 24 12" className={cn('h-3 w-6 shrink-0 overflow-visible', turn)}>
        {on === 'working' && <path d="M2 6H20" className="hq-glow" />}
        <path d="M2 6H20" className="hq-wire" data-on={on} />
        <path d="M16 2l5 4-5 4" className="hq-wire" data-on={on} strokeLinecap="round" strokeLinejoin="round" />
        {on !== 'still' && <rect x="-3" y="3" width="6" height="6" rx="1.2" className="hq-carry" data-on={on} style={{ animationDelay: `${after}s` }} />}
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

/** On a phone a box is one line that opens. */
function Box({ title, aside, phoneOnly, live, className, children }: { title: string; aside?: string; /** The box itself says it, once it is open. */ phoneOnly?: boolean; live?: boolean; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label={title} className={cn('flex min-w-0 flex-col rounded-xl border bg-ink-2', live ? 'border-brand/45' : 'border-white/10', className)}>
      <h3 className="font-display text-[15px] font-semibold text-white">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 w-full items-center gap-2.5 rounded-xl px-3 text-left focus-visible:outline-2 focus-visible:outline-brand xl:hidden">
          <span className="min-w-0 flex-1">{title}</span>
          {live && <span className="hq-live-dot" aria-label="Working now" role="img" />}
          {aside && <span className="font-sans text-[12px] font-normal tabular-nums text-white/75">{aside}</span>}
          <ChevronDown className={cn('h-4 w-4 text-white/70 transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
        <span className="flex flex-wrap items-baseline justify-between gap-x-2 px-3 pt-3 max-xl:hidden">{title}{aside && !phoneOnly && <span className="font-sans text-[12px] font-normal tabular-nums text-white/75">{aside}</span>}</span>
      </h3>
      <div className={cn('flex flex-1 flex-col px-3 pb-3 xl:pt-2.5', !open && 'max-xl:hidden')}>{children}</div>
    </section>
  );
}

export interface Switches {
  maker: MakerActions;
  agent: { busy: ReadonlySet<string>; onAgent: (a: NonNullable<Worker['agent']>, on: boolean) => void };
}

const INK: Record<Worker['state'], string> = { working: 'text-brand-lit', failed: 'text-red-300', look: 'text-amber-300', waiting: 'text-white/70', off: 'text-white/60', unknown: 'text-white/60', hand: 'text-white/60' };
const LAMP: Record<Worker['state'], string> = { working: 'hq-live-dot', failed: 'h-2 w-2 rounded-full bg-red-400', look: 'h-2 w-2 rounded-full bg-amber-400', waiting: 'h-2 w-2 rounded-full bg-white/35', off: 'h-2 w-2 rounded-full border border-white/40', unknown: 'h-2 w-2 rounded-full border border-dashed border-white/40', hand: 'h-2 w-2 rounded-full border border-white/40' };

/** One agent or program: its name opens it, its switch is beside it. */
export function Person({ w, games, now, onOpen, switches }: { w: Worker; games: HarnessFlow['games']; now: number; onOpen: (id: string) => void; switches: Switches }) {
  const { agent: a, program: m } = w;
  const on = a ? a.status === 'active' : Boolean(m?.isOn);
  const job = w.now[0];
  const ai = w.brand === 'none' ? '' : w.ai;
  return (
    <li className={cn('relative -mx-2 grid grid-cols-[0.5rem_minmax(0,1fr)_auto] items-center gap-x-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/5', w.state === 'working' && 'bg-brand/10 hover:bg-brand/15', w.state === 'failed' && 'bg-red-500/10 hover:bg-red-500/15')}>
      <span className="flex"><span className={LAMP[w.state]} aria-hidden /></span>
      <button type="button" id={cardId(w.id)} onClick={() => onOpen(w.id)} className={cn('rounded text-left text-[13px] font-semibold leading-5 after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand', w.state === 'off' ? 'text-white/70' : 'text-white')}>
        {w.name.replace(/^Football database /, 'Database ')}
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
      <p className={cn('col-span-3 line-clamp-3 text-[12px] leading-4 [overflow-wrap:anywhere]', INK[w.state])}>
        {ai && <span className={w.instead ? 'text-amber-300' : 'text-white/65'}>{ai}{w.instead && `, in place of ${w.instead}`}<span aria-hidden> · </span></span>}
        {job ? `${doingText(job, games)}${w.now.length > 1 ? `, and ${w.now.length - 1} more` : ''}` : restLine(w, (iso) => formatRelative(iso, now))}
      </p>
    </li>
  );
}

/** Who has something to show; the rest behind one line. */
function People({ list, rest = [], more, className, ...person }: { list: readonly Worker[]; rest?: readonly Worker[]; more: (count: number) => string; className?: string } & Omit<Parameters<typeof Person>[0], 'w'>) {
  const [all, setAll] = useState(false);
  // One hidden line would only be as long as its button.
  const shown = all || rest.length === 1 ? [...list, ...rest] : list;
  return (
    <>
      <ul className={className ?? 'space-y-0.5'}>{shown.map((w) => <Person key={w.id} w={w} {...person} />)}</ul>
      {rest.length > 1 && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-1 flex w-fit items-center gap-1 rounded py-1 text-[12px] text-white/70 hover:text-white focus-visible:outline-2 focus-visible:outline-brand">{all ? 'Show fewer' : more(rest.length)}<ChevronDown className={cn('h-3.5 w-3.5 transition-transform', all && 'rotate-180')} aria-hidden /></button>}
    </>
  );
}
const split = (list: readonly Worker[], hide: (w: Worker) => boolean) => ({ list: list.filter((w) => !hide(w)), rest: list.filter(hide) });
const More = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="mt-auto flex w-fit items-center gap-1 rounded pt-3 text-[13px] font-medium text-white/80 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
    {children}<ArrowRight className="h-3.5 w-3.5" aria-hidden />
  </button>
);
const Big = ({ value, children, tone, over }: { value: string; children: ReactNode; tone?: 'good'; /** Above its words. */ over?: boolean }) => (
  <p className="text-[12px] leading-4 text-white/75"><b className={cn(over ? 'block' : 'mr-1.5', 'font-display text-[26px] font-semibold leading-8 tabular-nums', tone === 'good' ? 'text-brand' : 'text-white')}>{value}</b>{children}</p>
);

const THREW: Record<HarnessMade['out'][number]['by'], string> = { facts: 'wrong or without proof', quality: 'dull or not clear', languages: 'bad in a language', rule: 'a repeat or broken', person: 'by a person', nobody: 'no answer came', clip: 'not to be seen in its clip' };

export interface NowBoardProps {
  team: Team;
  /** Null: not here yet, or it could not be read. Its numbers are then left out, never shown as zero. */
  made: Pick<HarnessMade, 'counts' | 'line' | 'out' | 'games'> | null;
  /** Null: not known now. */
  games: HarnessFlow['games'] | null;
  football: Pick<HarnessFootball, 'totals' | 'check'> | null;
  refused: Pick<HarnessRefused, 'days'> | null;
  checker: Pick<QuestionChecker, 'total' | 'asked' | 'counts' | 'on'> | null;
  now: number;
  /** False: what everybody does this minute is not known. */
  told: boolean;
  switches: Switches;
  onOpen: (id: string) => void;
  onPage: (page: 'football' | 'games' | 'questions' | 'refused' | 'checker', more?: Record<string, string>) => void;
}

export function NowBoard({ team, made, games: known, football, refused, checker, now, told, switches, onOpen, onPage }: NowBoardProps) {
  const games = known ?? [];
  // Somebody switched a moment ago keeps the place and the part of the list it had, until the page is opened again.
  const [held, setHeld] = useState<ReadonlyMap<string, number>>(new Map());
  const [rested, setRested] = useState<ReadonlyMap<string, boolean>>(new Map());
  const hold = (id: string) => { const w = [...everybody(team.agents), ...everybody(team.programs)].find((x) => x.id === id); if (!w || held.has(id)) return; setHeld((old) => new Map(old).set(id, placeOf(w, old))); setRested((old) => new Map(old).set(id, isResting(w, now))); };
  const at = stagesOf(team, held);
  const facts = factsOf(team, held);
  const here = made ? hereNow(made.line) : null;
  const { live = 0, out = 0, all = 0 } = made?.counts ?? {};
  const per = perSquare(Math.max(here?.write ?? 0, here?.check ?? 0, here?.translate ?? 0, live, out));
  const person = {
    games, now, onOpen,
    switches: {
      maker: { ...switches.maker, onSwitch: ((m, on) => { hold(m.id); switches.maker.onSwitch(m, on); }) as MakerActions['onSwitch'] },
      agent: { ...switches.agent, onAgent: ((a, on) => { hold(a.slug); switches.agent.onAgent(a, on); }) as Switches['agent']['onAgent'] },
    },
  };
  const resting = (list: readonly Worker[]) => ({ ...split(list, (w) => rested.get(w.id) !== false && (w.state === 'off' ? rested.has(w.id) : isResting(w, now))), more: (k: number) => `${k} more are resting` });
  const liveGames = (made?.games ?? []).filter((g) => g.live > 0).sort((a, b) => b.live - a.live);
  const week = refused ? weeksOf(refused.days) : null;
  const typed = week ? { now: sumOf(week.now), before: sumOf(week.before) } : null;
  const share = (s: { right: number; judged: number }) => `${((100 * s.right) / s.judged).toFixed(1)}%`;
  const low = lowest(games, 4);
  const days = refused ? byDay(refused.days).slice(-14) : [];
  const top = Math.max(1, ...days.map((d) => (d.judged ? (100 * d.right) / d.judged : 0)));
  const repaired = at.repair.flatMap((w) => w.made).reduce((t, m) => t + m.n, 0);
  const waiting = here ? { write: `${n(here.write)} waiting`, check: `${n(here.check)} waiting`, translate: `${n(here.translate)} waiting` } : null;
  // Those at work or in trouble stand first; then the ones that ran last, as many as the box has room for.
  const factsShown = Math.max(4, facts.filter((w) => w.state === 'working' || w.state === 'failed').length);
  const rebuilt = facts.find((w) => w.id === 'career-store');
  const watchJobs = jobsOf(football?.check?.watch ?? [], team).filter((j) => j.state !== 'fine');
  const also = elsewhere(team);
  const busy = working(team);

  return (
    <>
      <div className="px-4 pb-4 sm:px-5 xl:hidden">
        <h3 className="font-display text-[15px] font-semibold text-white">Working now</h3>
        {busy.length > 0 ? <ul className="mt-1.5 space-y-0.5 px-2">{busy.map((w) => <Person key={w.id} w={w} {...person} />)}</ul> : <p className="mt-1 text-[13px] text-white/70">{told ? 'Nobody this minute.' : 'Not known now.'}</p>}
      </div>
      <div className="grid px-4 pb-5 sm:px-5 xl:grid-cols-[minmax(0,1fr)_1.5rem_minmax(0,1.08fr)_1.5rem_minmax(0,1.08fr)_1.5rem_minmax(0,1.08fr)_1.5rem_minmax(0,0.92fr)] xl:grid-rows-[auto_2.5rem_auto_auto]">
        <Box title="Football database" live={anyWorking(facts)} className="xl:col-start-1 xl:row-span-3">
          {rebuilt?.lastAt && rebuilt.state !== 'failed' && <p className="font-display text-lg font-semibold leading-6 text-white">Updated {formatRelative(rebuilt.lastAt, now)}</p>}
          {football?.totals.people ? <p className="text-[12px] leading-4 text-white/75">{n(football.totals.people)} footballers{football.totals.clubs ? `, ${n(football.totals.clubs)} clubs` : ''}</p> : null}
          {watchJobs.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {watchJobs.map((j) => {
                const impact = jobImpact(j);
                return (
                  <li key={j.id}>
                    <button type="button" onClick={() => onPage('football', { view: 'programs' })} className="block w-full rounded text-left text-[12px] leading-4 hover:underline focus-visible:outline-2 focus-visible:outline-brand">
                      <b className={cn('font-semibold', impact.needsAction ? 'text-red-300' : 'text-white')}>{impact.name}:</b>{' '}
                      <span className="text-white/80">{impact.forPlayers} {impact.action}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-2.5"><People list={facts.slice(0, factsShown)} rest={facts.slice(factsShown)} more={(k) => `${k} more programs`} {...person} /></div>
          {facts.length === 0 && <p className="text-[12px] text-white/70">Its programs are not known now.</p>}
          <More onClick={() => onPage('football')}>Clubs and gaps</More>
        </Box>

        <Wire on={current(anyWorking(facts), ranToday(facts, now))} className="xl:col-start-2 xl:row-start-1" />
        <Box title="1. Write" aside={waiting?.write} live={anyWorking(at.write)} className="xl:col-start-3 xl:row-start-1">
          {here && <Squares count={here.write} per={per} tone="way" label={`${here.write} being written`} />}
          <div className="mt-2"><People {...resting(at.write)} {...person} /></div>
        </Box>

        <Wire on={current(anyWorking(at.write), all > 0)} after={0.25} className="xl:col-start-4 xl:row-start-1" />
        <Box title="2. Check" aside={waiting?.check} live={anyWorking(at.check)} className="xl:col-start-5 xl:row-start-1">
          {here && <Squares count={here.check} per={per} tone="way" label={`${here.check} being checked`} />}
          <div className="mt-2"><People {...resting(at.check)} {...person} /></div>
          {out > 0 && (
            <button type="button" onClick={() => onPage('questions', { state: 'out' })} className="mt-auto rounded pt-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              <Squares count={out} per={per} tone="out" label={`${out} thrown out today`} />
              <span className="mt-1.5 block text-[12px] leading-4 text-white/75"><b className="font-semibold text-red-300">{n(out)} thrown out today</b>{made!.out.length > 0 && `: ${made!.out.map((o) => `${n(o.n)} ${THREW[o.by]}`).join(', ')}`}</span>
            </button>
          )}
        </Box>

        <Wire on={current(anyWorking(at.check), all > 0)} after={0.5} className="xl:col-start-6 xl:row-start-1" />
        <Box title="3. Translate" aside={waiting?.translate} live={anyWorking(at.translate)} className="xl:col-start-7 xl:row-start-1">
          {here && <Squares count={here.translate} per={per} tone="way" label={`${here.translate} being translated`} />}
          <div className="mt-2"><People {...resting(at.translate)} {...person} /></div>
          <p className="mt-auto pt-3 text-[12px] leading-4 text-white/70">From English into 11 more languages. Then it goes into the games by itself.</p>
        </Box>

        <Wire on={current(anyWorking(at.translate), live > 0)} after={0.75} className="xl:col-start-8 xl:row-start-1" />
        <Box title="In the games" aside={made ? `${n(live)} new` : undefined} phoneOnly className="xl:col-start-9 xl:row-span-3 xl:row-start-1">
          {made ? <Big value={n(live)} tone="good">new today</Big> : <p className="text-[12px] text-white/70">Today’s questions are not known now.</p>}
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
              <h4 className="mt-4 border-t border-white/10 pt-3 text-[12px] text-white/70">Runs out first</h4>
              <ul className="mt-1 space-y-1">
                {low.map((g) => (
                  <li key={g.key} className="flex items-baseline justify-between gap-2 text-[13px]">
                    <button type="button" onClick={() => onPage('games', { game: g.key })} className="min-w-0 rounded text-left leading-snug text-white hover:underline focus-visible:outline-2 focus-visible:outline-brand">{g.name}</button>
                    <span className={cn('shrink-0 tabular-nums', g.daysLeft! <= 7 ? 'font-semibold text-red-300' : g.daysLeft! <= 14 ? 'text-amber-300' : 'text-white/75')}>{g.daysLeft === 1 ? '1 day' : `${g.daysLeft} days`}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <More onClick={() => onPage('games')}>{known ? `All ${games.length} games` : 'All games'}</More>
        </Box>

        <Wire on={current(anyWorking(at.repair), repaired > 0)} way="up" className="max-xl:hidden xl:col-start-3 xl:row-start-2 xl:items-center xl:pt-0" />

        <Wire on={current(anyWorking(at.again), ranToday(at.again, now))} way="left" className="xl:col-start-8 xl:row-start-3" />
        <Box title="4. Check again, every day" live={anyWorking(at.again)} className="xl:col-start-5 xl:col-end-8 xl:row-start-3">
          <div className="grid gap-x-7 gap-y-4 sm:grid-cols-2">
            <button type="button" onClick={() => onPage('checker')} className="flex flex-col rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              <span className="block text-[13px] font-medium text-white">Old questions, asked again</span>
              {checker ? (
                <>
                  <span className="mt-2 flex h-5 overflow-hidden rounded bg-white/10" aria-hidden><span className="bg-brand/80" style={{ width: `${Math.min(100, (100 * checker.asked) / Math.max(1, checker.total))}%` }} /></span>
                  <span className="mt-1.5 block text-[12px] leading-4 text-white/75"><b className="font-semibold text-white">{n(checker.asked)} of {n(checker.total)}</b> so far, by two AIs. {n(checker.counts.off)} taken out, {n(checker.counts.repaired)} repaired and back.</span>
                </>
              ) : <span className="mt-1.5 block text-[12px] text-white/70">Not known now.</span>}
            </button>
            <button type="button" onClick={() => onPage('refused')} className="flex flex-col rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              <span className="block text-[13px] font-medium text-white">Refused answers, read again</span>
              {typed?.now.judged ? (
                <>
                  <span className="mt-2 flex h-5 items-end gap-[3px]" aria-hidden>{days.map((d) => <span key={d.day} className="flex-1 rounded-t-[2px] bg-sky-300/70" style={{ height: `${d.judged ? Math.max(8, (100 * ((100 * d.right) / d.judged)) / top) : 4}%` }} />)}</span>
                  <span className="mt-1.5 block text-[12px] leading-4 text-white/75"><b className="font-semibold text-white">{share(typed.now)} were right after all</b>{typed.before.judged > 0 && `, ${share(typed.before)} the week before`}. {n(typed.now.right)} of {n(typed.now.judged)} in {week!.days} {week!.days === 1 ? 'day' : 'days'}.</span>
                </>
              ) : <span className="mt-1.5 block text-[12px] text-white/70">Not known now.</span>}
            </button>
          </div>
          <div className="mt-2.5"><People {...resting(at.again)} className="grid items-start gap-x-7 gap-y-0.5 sm:grid-cols-2" {...person} /></div>
        </Box>

        <Wire on={current(anyWorking(at.repair), repaired > 0)} way="left" className="xl:col-start-4 xl:row-start-3" />
        <Box title="5. Repair" live={anyWorking(at.repair)} className="xl:col-start-3 xl:row-start-3">
          <p className="text-[12px] leading-4 text-white/75">What was taken out is written right, then checked again by both AIs.</p>
          <div className="mt-2"><People {...split(at.repair, () => false)} more={() => ''} {...person} /></div>
        </Box>
        <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[12px] text-white/70 xl:hidden"><CornerLeftUp className="h-3.5 w-3.5" aria-hidden />Repaired questions go back to 1. Write</p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 text-[12px] text-white/70 max-xl:hidden xl:col-span-full xl:row-start-4">
          <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            One square is {per === 1 ? 'one question' : `${per} questions`}
            {([['way', 'on its way'], ['live', 'in a game'], ['out', 'thrown out']] as const).map(([k, text]) => <span key={k} className="flex items-center gap-1.5"><span className={cn('h-[9px] w-[9px] rounded-[2px]', SQUARE[k])} aria-hidden />{text}</span>)}
          </p>
          {also.length > 0 && (
            <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[13px]">
              Also working:{' '}
              {also.map((w, i) => <button key={w.id} type="button" onClick={() => onOpen(w.id)} className="rounded font-medium text-brand-lit hover:underline focus-visible:outline-2 focus-visible:outline-brand">{w.name}{also.length === 1 && w.now[0] && `, ${w.now[0].doing.replace(/^./, (c) => c.toLowerCase())}`}{i < also.length - 1 && ','}</button>)}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
