'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Loader2, X } from 'lucide-react';
import { useHarnessAnswerChecks, useHarnessFlow, useHarnessMakers, useHqClock } from '@/hooks';
import { formatRelative, formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessAnswerCheck, HarnessFlow, HarnessFlowGame, HarnessFlowJob, HarnessFlowMaker, HarnessMaker } from '@/types';
import { modelName } from '../agents-ui';
import { LoadErrorState, RefreshErrorBanner } from '../hq-ui';
import { CHECK_HEALTH, foundOf } from './answer-checks';
import { stateOf, switchDead, Toggle, useMakerActions, type MakerActions } from './makers';
import { COLUMNS, layoutMap, pathOf, STEP_ROW, type Box, type Column, type Pick } from './live-map-layout';

// HQ → Content → Live map: where every game's content comes from, as one drawing with current in its wires. The
// current is real: it runs fast where an agent is working this minute, slowly where something was made in the last
// day, and not at all where nothing was.

const HEADING: Record<Column, string> = { source: 'Facts come from', input: 'What makers read', maker: 'Who makes it', store: 'Kept in', game: 'Games' };
const RUN: Record<HarnessFlowMaker['run'], string> = {
  agents: 'Agents in HQ',
  code: 'HQ code, no AI',
  outside: 'Its own server',
  person: 'Started by a person',
};
const RUN_NOTE: Record<HarnessFlowMaker['run'], string> = {
  agents: 'Its work is recorded in HQ, job by job.',
  code: 'HQ does this by itself. No AI is involved.',
  outside: 'It runs outside HQ and leaves no jobs here. When it does not report what it is doing, the only sign is the last day it stored.',
  person: 'It runs outside HQ and only when somebody starts it.',
};

/** Pure: a maker's state in a few words. */
export function makerState(m: HarnessFlowMaker, paused: boolean, now: number): string {
  if (m.state === 'working') return m.running ? `${m.running} running now` : 'Working now';
  if (m.state === 'off') return 'Switched off';
  if (paused && m.run === 'agents') return 'Paused';
  if (m.state === 'waiting') return 'Work is waiting';
  if (m.run === 'agents') return m.lastAt ? `Last run ${formatRelative(m.lastAt, now)}` : 'Nothing in the last day';
  return m.lastAt ? `Last stored ${formatRelative(m.lastAt, now)}` : m.run === 'person' ? 'Nothing recorded' : 'HQ cannot see it';
}

const daysText = (n: number) => (n === 1 ? '1 day' : `${n} days`);
const daysTone = (n: number) => (n < 14 ? 'text-red-300' : n < 30 ? 'text-amber-300' : 'text-white/50');

/** A picture older than this no longer says what is running now. It is read every 5 seconds. */
export const STALE_MS = 30_000;

/** Pure: a map that could not be refreshed, with nothing shown as running: what ran then may have ended since. */
export function asOf(flow: HarnessFlow): HarnessFlow {
  return {
    ...flow,
    now: [],
    makers: flow.makers.map((m) => (m.state === 'working' ? { ...m, state: 'today' as const, running: 0, doing: null, steps: m.steps.map((s) => ({ ...s, running: 0 })) } : m)),
    games: flow.games.map((g) => ({ ...g, working: false })),
  };
}

/** Pure: the one line at the top of the map. */
export function headline(flow: HarnessFlow, now: number, stale = false): string {
  if (stale) return `Not live: this is how it was at ${formatTbilisi(flow.at)}`;
  if (flow.now.length) return `${flow.now.length} ${flow.now.length === 1 ? 'job' : 'jobs'} running now`;
  if (flow.paused) return 'Agents are paused';
  const last = flow.recent[0];
  const outside = flow.makers.filter((m) => m.state === 'working');
  if (outside.length) return `${outside.map((m) => m.name).join(', ')} working now, outside HQ`;
  return last ? `Nothing is running this minute. Last job ${formatRelative(last.at, now)}` : 'No HQ agent job in the last day';
}

function Node({ box, dim, lit, live, label, onPick, children, className }: { box: Box; dim: boolean; lit: boolean; live?: boolean; label: string; onPick: (p: Pick) => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={lit}
      onClick={(e) => {
        e.stopPropagation();
        onPick({ col: box.col, key: box.key });
      }}
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
      className={cn(
        'absolute overflow-hidden rounded-lg border bg-ink-2 text-left transition-[opacity,border-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        lit ? 'border-white' : live ? 'border-brand' : 'border-white/15 hover:border-white/45',
        live && 'hq-node-live',
        dim && 'opacity-25',
        className
      )}
    >
      {children}
    </button>
  );
}

function MakerBody({ m, paused, now }: { m: HarnessFlowMaker; paused: boolean; now: number }) {
  return (
    <>
      <span className="block px-3 pt-[7px]">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-[13px] font-semibold leading-4 text-white">{m.name}</span>
          {m.state === 'working' && <span className="hq-live-dot shrink-0" aria-hidden />}
        </span>
        <span className={cn('mt-0.5 block truncate text-[11px] leading-4', m.state === 'working' ? 'text-brand' : m.state === 'off' ? 'text-amber-300' : 'text-white/60')}>
          {makerState(m, paused, now)}
          {m.run !== 'agents' && <span className="text-white/45"> · {RUN[m.run]}</span>}
        </span>
        {m.steps.length > 0 && <span className="absolute right-3 top-[25px] text-[11px] text-white/45">{m.state === 'working' ? 'now' : '24 h'}</span>}
      </span>
      {m.steps.map((s, i) => (
        <span key={s.name} className={cn('flex items-center gap-2 px-3 text-[11px]', i === 0 && 'mt-[5px]', s.running > 0 ? 'bg-brand/20 text-white' : 'text-white/70')} style={{ height: STEP_ROW }}>
          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', s.running > 0 ? 'bg-brand' : s.failed24h > s.done24h ? 'bg-red-400' : s.done24h > 0 ? 'bg-brand/60' : 'bg-white/20')} aria-hidden />
          <span className="min-w-0 flex-1 truncate">{s.name}</span>
          <span className={cn('truncate', s.standIn ? 'text-amber-300' : 'text-white/50')}>{modelName(s.model)}</span>
          <span className="w-6 shrink-0 text-right tabular-nums text-white/80">{m.state === 'working' ? s.running || '' : s.done24h}</span>
        </span>
      ))}
    </>
  );
}

const jobText = (j: HarnessFlowJob, flow: HarnessFlow) => {
  // Some jobs give the game's name itself.
  const what = j.game ? flow.games.find((g) => g.key === j.game)?.name ?? j.game : flow.makers.find((m) => m.key === j.maker)?.name;
  return `${j.step}${what ? ` for ${what}` : ''}`;
};

function Jobs({ flow, now }: { flow: HarnessFlow; now: number }) {
  // What runs, then what ran just before it.
  const jobs = [...flow.now, ...flow.recent.filter((r) => !flow.now.some((j) => j.id === r.id))].slice(0, 12);
  return (
    <div className="grid gap-x-8 gap-y-2 md:grid-cols-[14rem_1fr]">
      <div>
        <h3 className="font-display text-base font-semibold text-white">Last jobs</h3>
        <p className="mt-0.5 text-[13px] leading-snug text-white/60">Click anything on the map to see its whole path.</p>
      </div>
      {jobs.length === 0 ? (
        <p className="text-[13px] text-white/60">No agent has worked in the last 24 hours.</p>
      ) : (
        <ul className="grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2">
          {jobs.map((j, i) => (
            <li key={j.id} className={cn('flex min-w-0 items-baseline gap-2', i > 3 && 'max-sm:hidden')}>
              <span className={cn('h-1.5 w-1.5 shrink-0 -translate-y-px rounded-full', j.status === 'running' ? 'bg-brand' : j.status === 'failed' ? 'bg-red-400' : 'bg-white/35')} aria-hidden />
              <span className="min-w-0 truncate text-white/90">{jobText(j, flow)}</span>
              <span className="shrink-0 text-white/50">
                {j.status === 'failed' && 'failed '}
                {j.status === 'running' ? (j.model ? modelName(j.model) : '') : formatRelative(j.at, now)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function GameFacts({ flow, game, onPick }: { flow: HarnessFlow; game: HarnessFlowGame; onPick: (p: Pick) => void }) {
  const chip = (col: Column, key: string, name: string) => (
    <button key={key} type="button" onClick={() => onPick({ col, key })} className="rounded-md border border-white/20 px-2 py-0.5 text-[13px] text-white hover:border-white/60">
      {name}
    </button>
  );
  const store = flow.stores.find((s) => s.key === game.store);
  return (
    <div className="space-y-2">
      {game.routes.map((r) => {
        const maker = flow.makers.find((m) => m.key === r.maker);
        return (
          <div key={r.maker} className="flex flex-wrap items-center gap-1.5">
            {r.reads.map((i) => chip('input', i, flow.inputs.find((x) => x.key === i)?.name ?? i))}
            <ArrowRight className="h-3.5 w-3.5 text-white/50" aria-label="then" />
            {chip('maker', r.maker, maker?.name ?? r.maker)}
            <ArrowRight className="h-3.5 w-3.5 text-white/50" aria-label="then" />
            {chip('store', game.store, store?.name ?? game.store)}
          </div>
        );
      })}
      <p className="text-[13px] text-white/70">
        {game.daysLeft === null
          ? 'It draws from a shared set, so there is no last day.'
          : <><b className={game.daysLeft < 30 ? daysTone(game.daysLeft) : 'text-white'}>{daysText(game.daysLeft)} left</b>{game.storedThrough && ` (stored through ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${game.storedThrough}T00:00:00Z`))})`}.</>}
        {game.lastStoredAt && ` Last day added ${formatTbilisi(game.lastStoredAt)}.`}
        {game.lastChangedAt && game.lastChangedAt !== game.lastStoredAt && ` Last change ${formatTbilisi(game.lastChangedAt)}.`}
      </p>
    </div>
  );
}

function MakerFacts({ m, now }: { m: HarnessFlowMaker; now: number }) {
  if (!m.steps.length) {
    return (
      <p className="text-[13px] leading-relaxed text-white/70">
        {m.doing && <b className="mb-1 block text-white">{m.doing}</b>}
        {RUN_NOTE[m.run]}
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-left text-[13px]">
        <thead className="text-white/50">
          <tr>{['Step', 'Agent', 'AI model', 'Now', 'Done, 24 h', 'Failed', 'Last'].map((h) => <th key={h} className="pr-4 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="tabular-nums text-white/90">
          {m.steps.map((s) => (
            <tr key={s.name}>
              <td className="py-0.5 pr-4">{s.name}</td>
              <td className="pr-4">{s.agentName}</td>
              <td className={cn('pr-4', (s.standIn || s.off) && 'text-amber-300')}>{modelName(s.model)}{s.off ? ' (switched off)' : s.standIn && ' (not the one set)'}</td>
              <td className="pr-4">{s.running || (s.queued ? `${s.queued} waiting` : '–')}</td>
              <td className="pr-4">{s.done24h}</td>
              <td className={cn('pr-4', s.failed24h > 0 && 'text-red-300')}>{s.failed24h}</td>
              <td>{s.lastAt ? formatRelative(s.lastAt, now) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ON_INK = { good: 'text-white/60', bad: 'text-red-300', warn: 'text-amber-300', quiet: 'text-white/45', live: 'text-brand' } as const;

/** How a game judges answers, for the box that is open. A box can hold several games (the daily challenges). */
function Judging({ checks, onCheck }: { checks: HarnessAnswerCheck[]; onCheck: (id: string) => void }) {
  return (
    <p className="text-[13px] leading-relaxed text-white/70">
      <b className="text-white">Answers:</b>{' '}
      {checks.map((c, i) => (
        <span key={c.id}>
          {i > 0 && ', '}
          <button type="button" onClick={() => onCheck(c.id)} className="underline decoration-white/30 underline-offset-2 hover:text-white">
            {checks.length > 1 && `${c.name}: `}
            {CHECK_HEALTH[c.health].label.toLowerCase()}
          </button>
        </span>
      ))}
      {checks.length === 1 && `. ${foundOf(checks[0])}.`}
    </p>
  );
}

/** The timers and loops behind one box of the map, each with its switch. */
function Behind({ makers, now, actions }: { makers: HarnessMaker[]; now: number; actions: MakerActions }) {
  return (
    <ul className="grid gap-x-8 gap-y-1.5 text-[13px] lg:grid-cols-2">
      {makers.map((m) => {
        const s = stateOf(m, now);
        return (
          <li key={m.id} className="flex min-w-0 items-center gap-2.5" title={m.what}>
            {m.control === 'none' ? <span className="w-9 shrink-0" aria-hidden /> : <Toggle on={m.isOn} busy={actions.busy.has(m.id)} disabled={switchDead(m)} label={`${m.name}: ${m.isOn ? 'on' : 'off'}`} onChange={(on) => actions.onSwitch(m, on)} />}
            <span className="min-w-0 truncate text-white/90">{m.name}</span>
            <span className={cn('ml-auto shrink-0', ON_INK[s.tone])}>{s.text}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Details({ flow, pick, games, now, onPick, makers, actions, checks, onCheck }: { checks: HarnessAnswerCheck[]; onCheck: (id: string) => void; flow: HarnessFlow; pick: Pick; games: HarnessFlowGame[]; now: number; onPick: (p: Pick | null) => void; makers: HarnessMaker[]; actions: MakerActions }) {
  const game = pick.col === 'game' ? flow.games.find((g) => g.key === pick.key) : undefined;
  const maker = pick.col === 'maker' ? flow.makers.find((m) => m.key === pick.key) : undefined;
  const list = pick.col === 'source' ? flow.sources : pick.col === 'input' ? flow.inputs : flow.stores;
  const thing = game ? { name: game.name, what: game.content } : (maker ?? list.find((x) => x.key === pick.key));
  if (!thing) return null;
  const behind = pick.col === 'maker' || pick.col === 'input' ? makers.filter((m) => m.on === pick.key) : [];
  return (
    <div className="grid gap-x-8 gap-y-3 pr-8 md:grid-cols-[17rem_1fr]">
      <div>
        <div className="text-[12px] text-white/50">{HEADING[pick.col]}</div>
        <h3 className="font-display text-lg font-semibold leading-tight text-white">{thing.name}</h3>
        <p className="mt-1 text-[13px] leading-snug text-white/70">{thing.what}</p>
      </div>
      <div className="min-w-0 space-y-2">
        {game && <GameFacts flow={flow} game={game} onPick={onPick} />}
        {game && checks.some((c) => c.boxes.includes(game.key)) && <Judging checks={checks.filter((c) => c.boxes.includes(game.key))} onCheck={onCheck} />}
        {maker && (maker.steps.length > 0 || behind.length === 0) && <MakerFacts m={maker} now={now} />}
        {behind.length > 0 && <Behind makers={behind} now={now} actions={actions} />}
        {!game && (
          <p className="text-[13px] leading-relaxed text-white/70">
            <b className="text-white">{games.length === 1 ? '1 game' : `${games.length} games`}:</b> {games.map((g) => g.name).join(', ')}
          </p>
        )}
      </div>
    </div>
  );
}

const LEGEND = [
  { on: 'working', text: 'Running now', hand: false },
  { on: 'today', text: 'Ran in the last day', hand: false },
  { on: 'still', text: 'Nothing in the last day', hand: false },
  { on: 'still', text: 'Started by a person', hand: true },
] as const;

const NO_ACTIONS: MakerActions = { busy: new Set(), onSwitch: () => undefined, onRun: () => undefined };

export function MapView({ flow: read, now, stale = false, makers = [], actions = NO_ACTIONS, checks = [], onCheck = () => undefined, bare = false }: { /** Inside a dark panel that already says who works. */ bare?: boolean; checks?: HarnessAnswerCheck[]; onCheck?: (id: string) => void; flow: HarnessFlow; now: number; stale?: boolean; makers?: HarnessMaker[]; actions?: MakerActions }) {
  const flow = useMemo(() => (stale ? asOf(read) : read), [read, stale]);
  const root = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(1240);
  const [pick, setPick] = useState<Pick | null>(null);
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const map = useMemo(() => layoutMap(flow, width), [flow, width]);
  const path = useMemo(() => (pick ? pathOf(flow, pick) : null), [flow, pick]);
  const same = (p: Pick) => pick?.col === p.col && pick.key === p.key;
  const toggle = (p: Pick) => setPick(same(p) ? null : p);
  // Closing takes the panel's own buttons away: the keyboard goes back to the box that was open.
  const close = () => {
    root.current?.querySelector<HTMLElement>('[data-map] [aria-pressed="true"]')?.focus({ preventScroll: true });
    setPick(null);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Only when the keyboard is in the map: Escape elsewhere must not pull it here.
      if (root.current?.contains(document.activeElement)) root.current.querySelector<HTMLElement>('[data-map] [aria-pressed="true"]')?.focus({ preventScroll: true });
      setPick(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const props = (b: Box, name: string, state = '') => ({ box: b, label: state ? `${name}, ${state}` : name, dim: Boolean(path && !path.boxes.has(`${b.col}:${b.key}`)), lit: same(b), onPick: toggle });

  return (
    <section ref={root} className={bare ? undefined : 'hq-flow'} aria-label="Live map">
      <div className={cn('flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5', bare ? 'pb-4' : 'py-4')}>
        {!bare && (
          <p className="flex items-center gap-2.5 text-sm font-semibold text-white" aria-live="polite">
            <span className={flow.now.length || flow.makers.some((m) => m.state === 'working') ? 'hq-live-dot' : 'h-2 w-2 rounded-full bg-white/35'} aria-hidden />
            {headline(flow, now, stale)}
          </p>
        )}
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-white/70">
          {LEGEND.map((l) => (
            <li key={l.text} className="flex items-center gap-2">
              <svg width="34" height="8" aria-hidden>
                <path d="M0 4H34" className="hq-wire" data-on={l.on} data-kind={l.hand ? 'hand' : undefined} />
                {l.on !== 'still' && <path d="M0 4H34" className="hq-spark" data-on={l.on} />}
              </svg>
              {l.text}
            </li>
          ))}
          <li className="flex items-center gap-2">
            <span className="font-medium text-amber-300">AI</span> Ran on another model than set
          </li>
        </ul>
      </div>

      <div className="sticky top-14 z-[5] max-h-[45vh] overflow-y-auto border-y border-white/10 bg-ink/95 px-5 py-3.5 backdrop-blur md:top-0 md:h-[13rem] md:max-h-none">
        {pick && path ? (
          <>
            <button type="button" onClick={close} aria-label="Close" className="absolute right-3 top-3 rounded-md p-1.5 text-white/60 hover:bg-white/10 hover:text-white">
              <X className="h-4 w-4" />
            </button>
            <Details flow={flow} pick={pick} games={flow.games.filter((g) => path.boxes.has(`game:${g.key}`))} now={now} onPick={setPick} makers={makers} actions={actions} checks={checks} onCheck={onCheck} />
          </>
        ) : (
          <Jobs flow={flow} now={now} />
        )}
      </div>

      <div ref={measure} className="overflow-x-auto">
        <div data-map className="relative" style={{ width: map.width, height: map.height }} onClick={() => setPick(null)}>
          {COLUMNS.map((c) => (
            <h3 key={c} className="absolute top-3 text-[12px] font-semibold text-white/75" style={{ left: map.columns[c].x, width: map.columns[c].w }}>
              {HEADING[c]}
            </h3>
          ))}
          <svg width={map.width} height={map.height} className="pointer-events-none absolute inset-0" aria-hidden>
            {map.wires.map((w) => {
              const off = path && !path.wires.has(w.id);
              return (
                <g key={w.id} style={{ opacity: off ? 0.15 : 1 }}>
                  {w.on === 'working' && !off && <path d={w.d} className="hq-glow" />}
                  <path d={w.d} className="hq-wire" data-on={w.on} data-kind={w.hand ? 'hand' : undefined} style={path && !off ? { stroke: '#e8edf3' } : undefined} />
                  {w.on !== 'still' && !off && <path d={w.d} className="hq-spark" data-on={w.on} />}
                </g>
              );
            })}
          </svg>
          {map.boxes.map((b) => {
            if (b.col === 'maker') {
              const m = flow.makers.find((x) => x.key === b.key)!;
              return (
                <Node key={`m${b.key}`} {...props(b, m.name, makerState(m, flow.paused, now))} live={m.state === 'working'} className={cn(m.run === 'person' && 'border-dashed')}>
                  <MakerBody m={m} paused={flow.paused} now={now} />
                </Node>
              );
            }
            if (b.col === 'game') {
              const g = flow.games.find((x) => x.key === b.key)!;
              return (
                <Node key={`g${b.key}`} {...props(b, g.name, g.state === 'paused' ? 'paused' : g.working ? 'being made now' : g.daysLeft === null ? '' : `${daysText(g.daysLeft)} left`)} live={g.working} className="rounded-md">
                  <span className="flex h-full items-center gap-2 px-2.5 text-[12px]">
                    <span className={cn('min-w-0 flex-1 truncate', g.state === 'paused' ? 'text-white/45' : 'text-white/90')}>{g.name}</span>
                    {g.state === 'paused' ? <span className="text-white/45">paused</span> : g.daysLeft !== null && <span className={cn('shrink-0 tabular-nums', daysTone(g.daysLeft))}>{daysText(g.daysLeft)}</span>}
                  </span>
                </Node>
              );
            }
            const thing = (b.col === 'source' ? flow.sources : b.col === 'input' ? flow.inputs : flow.stores).find((x) => x.key === b.key)!;
            return (
              <Node key={`${b.col}${b.key}`} {...props(b, thing.name)} className={cn(b.col === 'input' && 'bg-ink-3', b.col === 'store' && 'bg-ink-3')}>
                <span className="flex h-full items-center px-3 text-[13px] font-medium leading-4 text-white">{thing.name}</span>
              </Node>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function LiveMap({ onCheck, bare }: { onCheck?: (id: string) => void; bare?: boolean }) {
  const { data, error, refetch, dataUpdatedAt } = useHarnessFlow();
  // The map stands without them: a list that did not load only leaves the switches out.
  const makers = useHarnessMakers().data?.makers;
  const checks = useHarnessAnswerChecks().data?.games;
  const { dialog, ...actions } = useMakerActions();
  const clock = useHqClock(5_000).getTime();
  if (!data) {
    return error ? (
      <LoadErrorState error={error} fallback="Could not load the live map" onRetry={() => void refetch()} />
    ) : (
      <div className="flex items-center gap-2 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );
  }
  // The clock ticks slower than answers come: a job that ended a second ago is not in the future.
  const now = Math.max(clock, dataUpdatedAt);
  const stale = Boolean(error) || clock - dataUpdatedAt > STALE_MS;
  return (
    <>
      {error && <RefreshErrorBanner />}
      <MapView flow={data} now={now} stale={stale} makers={makers} actions={actions} checks={checks} onCheck={onCheck} bare={bare} />
      {dialog}
    </>
  );
}
