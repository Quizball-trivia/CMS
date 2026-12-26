'use client';

import { useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Loader2, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHarnessGameItems, useHarnessGameLine, useHarnessGameLines, useHqClock, useWarmHarnessGames } from '@/hooks';
import { formatRelative, formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessGameLine, HarnessGameLineDetail, HarnessGameLines, HarnessGameRecipe, HarnessLineMaker, HarnessLineStep, HarnessLineTone, HarnessShelf, HarnessShelfGroup, HarnessShelfItem, HarnessShelfPage } from '@/types';
import { EmptyState, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../hq-ui';
import { MarkedBad, MarkItem, TeamMarks } from './marks';
import { GameSwitches } from './game-switches';
import { ItemQuality, QualityPanel } from './quality';

// HQ → Content → Live map → Each game: who makes what a game asks, whether that is running or stuck, how much it made,
// and every question by category, kind or day, with the right answer.

const n = (v: number) => v.toLocaleString('en-US');
const some = (v: number, [one, more]: [string, string]) => `${n(v)} ${v === 1 ? one : more}`;
/** Pure: "claude-opus-5-6" as "Opus 5.6", "gpt-6.1-sol" as "GPT 6.1". */
export function modelVersion(model: string): string {
  const [, family, major, minor] = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-|$)/.exec(model) ?? [];
  if (family) return `${upper(family)} ${[major, minor].filter(Boolean).join('.')}`;
  return /^gpt-[\d.]+/.exec(model)?.[0].replace('gpt-', 'GPT ') ?? model;
}
const upper = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

const TONE: Record<HarnessLineTone, { dot: string; ink: string }> = {
  working: { dot: 'bg-emerald-500 animate-pulse', ink: 'text-emerald-700' },
  ok: { dot: 'bg-emerald-500', ink: 'text-emerald-700' },
  quiet: { dot: 'bg-slate-400', ink: 'text-slate-700' },
  hand: { dot: 'border border-slate-500 bg-white', ink: 'text-slate-700' },
  short: { dot: 'bg-red-500', ink: 'text-red-700' },
  stuck: { dot: 'bg-red-500', ink: 'text-red-700' },
  off: { dot: 'bg-amber-500', ink: 'text-amber-800' },
  waste: { dot: 'bg-amber-500', ink: 'text-amber-800' },
};
const LOOK: readonly HarnessLineTone[] = ['stuck', 'short', 'waste', 'off'];
/** The server may know a state before this page does. */
const toneOf = (tone: HarnessLineTone) => TONE[tone] ?? TONE.quiet;

/** Pure: the games in the order a person should read them, and the ones that only play another game's questions named under it. */
export function gameGroups(games: readonly HarnessGameLine[]): Array<{ key: string; title: string; note: string; games: Array<HarnessGameLine & { also: HarnessGameLine[] }> }> {
  const own = games.filter((g) => !g.sameAs || !games.some((x) => x.key === g.sameAs)).map((g) => ({ ...g, also: games.filter((x) => x.sameAs === g.key) }));
  const by = (tones: readonly HarnessLineTone[]) => own.filter((g) => tones.includes(g.status.tone)).sort((a, b) => tones.indexOf(a.status.tone) - tones.indexOf(b.status.tone));
  return [
    { key: 'look', title: 'Needs a look', note: 'Stuck, switched off, running out, or made for nothing', games: by(LOOK) },
    { key: 'runs', title: 'Runs by itself', note: 'Agents or code add to it without anyone starting them', games: [...by(['working', 'ok', 'quiet']), ...own.filter((g) => !TONE[g.status.tone])] },
    { key: 'hand', title: 'Made by hand', note: 'Nothing is added until a person runs a script', games: by(['hand']) },
  ].filter((g) => g.games.length > 0);
}

type StepState = 'running' | 'stuck' | 'failing' | 'waits' | 'done' | 'off' | 'idle';
/** Pure: how one step is doing, the worst thing first. */
export function stepState(s: HarnessLineStep): StepState {
  if (s.stuck) return 'stuck';
  if (s.running > 0) return 'running';
  if (s.off) return 'off';
  if (s.failed24h > s.done24h) return 'failing';
  if (s.queued > 0) return 'waits';
  return s.done24h > 0 ? 'done' : 'idle';
}
const STEP_DOT: Record<StepState, string> = {
  running: 'bg-emerald-500 animate-pulse', stuck: 'bg-red-500', failing: 'bg-red-500', waits: 'bg-sky-500', done: 'bg-emerald-500', off: 'bg-amber-500', idle: 'bg-slate-300',
};
const RUN_BY: Record<HarnessLineMaker['run'], string> = { agents: 'HQ agents', code: 'Code, no AI', outside: 'A program outside HQ', person: 'A person starts it' };
const stepText = (s: HarnessLineStep) => (s.stuck ? 'stuck' : s.running ? `${s.running} running` : s.off ? 'switched off' : s.queued ? `${s.queued} waiting` : s.done24h ? `${n(s.done24h)} done in 24 h` : 'nothing in 24 h');

/** The steps as a row of joined dots, for a line of the list. */
function Chain({ maker }: { maker: HarnessLineMaker }) {
  const models = [...new Set(maker.steps.map((s) => modelVersion(s.model)))];
  return (
    <div className="min-w-0">
      <p className={cn('truncate text-[13px]', maker.state === 'off' ? 'text-slate-500' : 'text-slate-900')}>{maker.name}{maker.state === 'off' && ' (off)'}</p>
      {maker.steps.length > 0 ? (
        <ol className="mt-1 flex items-center" aria-label={`Steps of the ${maker.name}`}>
          {maker.steps.map((s, i) => (
            <li key={s.name} className="flex items-center" title={`${s.name}, ${s.agentName}: ${stepText(s)}`}>
              {i > 0 && <span className="h-px w-4 bg-slate-300" aria-hidden />}
              <span className={cn('h-2 w-2 rounded-full', maker.state === 'off' ? 'bg-slate-300' : STEP_DOT[stepState(s)])} aria-hidden />
              <span className="sr-only">{s.name}: {stepText(s)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="truncate text-[12px] text-slate-500">{RUN_BY[maker.run]}</p>
      )}
      {models.length > 0 && <p className="mt-1 truncate text-[12px] text-slate-500">{models.join(', ')}</p>}
    </div>
  );
}

function MiniBars({ made }: { made: HarnessGameLine['made'] }) {
  const top = Math.max(1, ...made.map((d) => d.n));
  return (
    <span className="flex h-8 w-full max-w-36 items-end gap-[2px] border-b border-slate-300" aria-hidden>
      {made.map((d) => <span key={d.day} className="min-w-0 flex-1 rounded-t-[2px] bg-sky-600" style={{ height: d.n ? `${Math.max(8, (100 * d.n) / top)}%` : 0 }} />)}
    </span>
  );
}

const COLUMNS = 'xl:grid-cols-[11rem_minmax(0,1fr)_10rem_9.5rem_6.5rem]';
const totalOf = (g: HarnessGameLine) => g.made.reduce((t, d) => t + d.n, 0);

const todayOf = (g: HarnessGameLine) => g.made[g.made.length - 1]?.n ?? 0;

export function GameListView({ data, onOpen, onPoint }: { data: HarnessGameLines; onOpen: (game: string) => void; onPoint?: (game: string) => void }) {
  return (
    <div className="space-y-8">
      {gameGroups(data.games).map((group) => (
        <Section key={group.key} title={group.title} count={group.games.length} countTone={group.key === 'look' ? 'attention' : 'neutral'} description={group.note}>
          <Panel className="overflow-hidden">
              <div className={cn('hidden gap-x-5 border-b border-slate-200 px-4 py-2 text-[13px] font-medium text-slate-600 xl:grid', COLUMNS)} aria-hidden>
                <span>Game</span><span>How it is doing</span><span>Made by</span><span>New in 14 days</span><span className="text-right">In the game</span>
              </div>
              <ul>
                {group.games.map((g) => (
                  <li key={g.key} onPointerEnter={() => onPoint?.(g.key)} onFocus={() => onPoint?.(g.key)} className={cn('relative grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-5 gap-y-1.5 border-b border-slate-100 px-4 py-3 last:border-b-0 hover:bg-slate-50', COLUMNS)}>
                    <div className="min-w-0">
                      <button type="button" onClick={() => onOpen(g.key)} className="rounded text-left text-sm font-semibold text-slate-950 after:absolute after:inset-0 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">{g.name}</button>
                      {g.also.length > 0 && (
                        <p className="text-[12px] leading-snug text-slate-500">
                          Same questions also in {g.also.map((x, i) => <span key={x.key}>{i > 0 && ', '}<button type="button" onClick={() => onOpen(x.key)} className="relative z-10 rounded text-left underline decoration-slate-300 underline-offset-2 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-brand">{x.name}</button></span>)}
                        </p>
                      )}
                    </div>
                    <div className="min-w-0 text-[13px] max-xl:col-span-2 max-xl:row-start-2">
                      <p className={cn('flex items-center gap-2 font-semibold', toneOf(g.status.tone).ink)}><span className={cn('h-2 w-2 shrink-0 rounded-full', toneOf(g.status.tone).dot)} aria-hidden />{g.status.label}</p>
                      <p className="mt-0.5 leading-snug text-slate-600">{g.status.says}</p>
                    </div>
                    <div className="space-y-2 max-xl:col-span-2">{g.makers.filter((m, _i, all) => m.run !== 'person' || all.length === 1).map((m) => <Chain key={m.key} maker={m} />)}</div>
                    <div className="max-xl:col-span-2 max-xl:flex max-xl:items-end max-xl:gap-3">
                      <MiniBars made={g.made} />
                      <p className="mt-1 whitespace-nowrap text-[12px] tabular-nums text-slate-600">{totalOf(g) ? <span className="max-xl:hidden">{n(totalOf(g))}</span> : 'Nothing new'}{totalOf(g) > 0 && <span className="xl:hidden">{some(totalOf(g), g.unit)} in 14 days</span>}{todayOf(g) > 0 && <span className="font-semibold text-slate-950">, {n(todayOf(g))} today</span>}</p>
                    </div>
                    <div className="text-right text-[13px] tabular-nums max-xl:col-start-2 max-xl:row-start-1">
                      {g.daysLeft !== null ? (
                        <><p className={cn('font-semibold', g.status.tone === 'short' ? 'text-red-700' : 'text-slate-950')}>{some(g.daysLeft, ['day', 'days'])}</p><p className="text-[12px] text-slate-600">ready</p></>
                      ) : (
                        <><p className="font-semibold text-slate-950">{n(g.stock)}</p><p className="text-[12px] text-slate-600">{g.stock === 1 ? g.unit[0] : g.unit[1]}</p></>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
          </Panel>
        </Section>
      ))}
    </div>
  );
}

// ── one game ──

function Wire({ state }: { state: 'live' | 'today' | 'still' | 'broken' }) {
  const stroke = state === 'broken' ? { stroke: '#f87171' } : undefined;
  return (
    <svg viewBox="0 0 28 4" preserveAspectRatio="none" className="h-1 w-5 shrink-0 self-center max-lg:mx-auto max-lg:h-5 max-lg:w-1 max-lg:self-auto" aria-hidden>
      <path d="M0 2H28" className="hq-wire" data-on={state === 'live' ? 'working' : state === 'today' ? 'today' : 'still'} data-kind={state === 'still' || state === 'broken' ? 'hand' : undefined} style={stroke} vectorEffect="non-scaling-stroke" />
      {(state === 'live' || state === 'today') && <path d="M0 2H28" className="hq-spark" data-on={state === 'live' ? 'working' : 'today'} vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

const BOX = 'min-w-0 rounded-lg border bg-ink-2 px-3 py-2.5 lg:flex-1';
function StepBox({ step, off }: { step: HarnessLineStep; off: boolean }) {
  const state = off ? 'off' : stepState(step);
  const line: Record<StepState, string> = {
    running: 'border-brand hq-node-live', stuck: 'border-red-400', failing: 'border-red-400/70', waits: 'border-white/25', done: 'border-white/25', off: 'border-dashed border-white/20', idle: 'border-white/15',
  };
  const ink: Record<StepState, string> = { running: 'text-brand', stuck: 'text-red-300', failing: 'text-red-300', waits: 'text-white', done: 'text-white/80', off: 'text-amber-300', idle: 'text-white/50' };
  return (
    <li className={cn(BOX, line[state])}>
      <p className="truncate text-sm font-semibold text-white">{step.name}</p>
      <p className="truncate text-[12px] text-white/70" title={step.agentName}>{step.agentName}</p>
      <p className={cn('truncate text-[12px]', step.standIn ? 'text-amber-300' : 'text-white/50')} title={step.standIn ? 'Stands in for the AI it is set to' : undefined}>{modelVersion(step.model)}{step.standIn && ', standing in'}</p>
      <p className={cn('mt-1.5 truncate text-[13px] font-medium tabular-nums', ink[state])}>{state === 'stuck' ? `${step.queued} stuck` : off ? 'off' : stepText(step)}</p>
      {step.failed24h > 0 && <p className="truncate text-[12px] tabular-nums text-red-300">{step.failed24h} failed</p>}
    </li>
  );
}

function Lane({ maker, game, now }: { maker: HarnessLineMaker; game: HarnessGameLine; now: number }) {
  const off = maker.state === 'off';
  const states = maker.steps.map(stepState);
  const wire = (i: number): 'live' | 'today' | 'still' | 'broken' => {
    if (off) return 'still';
    if (states[i] === 'stuck') return 'broken';
    if (states[i] === 'running') return 'live';
    return maker.steps[i].done24h > 0 ? 'today' : 'still';
  };
  const last = maker.steps.length ? (off || !maker.steps[maker.steps.length - 1].done24h ? 'still' : 'today') : maker.state === 'working' ? 'live' : maker.state === 'today' ? 'today' : 'still';
  return (
    <div>
      <p className="mb-2 text-[13px] text-white/70"><b className="font-semibold text-white">{maker.name}</b>{off ? ', switched off' : ''}. {maker.what}</p>
      <ol className="flex flex-col lg:flex-row" aria-label={maker.name}>
        <li className={cn(BOX, 'border-white/15 lg:flex-none lg:basis-36')}>
          <p className="text-sm font-semibold text-white">Reads</p>
          {maker.reads.map((r) => <p key={r} className="text-[12px] leading-snug text-white/70">{r}</p>)}
        </li>
        {maker.steps.map((s, i) => [<Wire key={`w${s.name}`} state={wire(i)} />, <StepBox key={s.name} step={s} off={off} />])}
        {maker.steps.length === 0 && [
          <Wire key="w" state={last} />,
          <li key="box" className={cn(BOX, maker.state === 'working' ? 'hq-node-live border-brand' : maker.run === 'person' || off ? 'border-dashed border-white/30' : 'border-white/25')}>
            <p className="text-sm font-semibold text-white">{maker.run === 'person' ? 'A person runs a script' : maker.name}</p>
            <p className="text-[12px] text-white/70">{RUN_BY[maker.run]}</p>
            <p className={cn('mt-1.5 text-[13px]', maker.state === 'working' ? 'text-brand' : 'text-white/80')}>{maker.doing ?? (maker.lastAt ? `Last added ${formatRelative(maker.lastAt, now)}` : 'No sign of its last run')}</p>
          </li>,
        ]}
        <Wire state={last} />
        <li className={cn(BOX, 'border-white/15 lg:flex-none lg:basis-36')}>
          <p className="truncate text-sm font-semibold text-white">In the game</p>
          <p className="font-display text-xl font-semibold leading-tight tabular-nums text-white">{n(game.daysLeft ?? game.stock)}</p>
          <p className="text-[12px] text-white/70">{game.daysLeft !== null ? 'days ready after today' : game.unit[game.stock === 1 ? 0 : 1]}</p>
        </li>
      </ol>
    </div>
  );
}

const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
function MadeChart({ game }: { game: HarnessGameLine }) {
  const [at, setAt] = useState<number | null>(null);
  const rows = game.made;
  const top = Math.max(1, ...rows.map((r) => r.n));
  const shown = at === null ? null : rows[at];
  return (
    <div>
      <p className="text-[13px] tabular-nums text-slate-600" aria-live="polite">
        {shown ? <><span className="font-semibold text-slate-950">{dayLabel(shown.day)}:</span> {some(shown.n, game.unit)}</> : <><span className="font-semibold text-slate-950">{some(totalOf(game), game.unit)}</span> in 14 days{game.byAgents !== null && totalOf(game) > 0 && `, ${n(Math.min(game.byAgents, totalOf(game)))} of them by the agents`}. <span className="font-semibold text-slate-950">{n(todayOf(game))}</span> today</>}
      </p>
      <div className="mt-3 grid grid-cols-[2.5rem_1fr] gap-x-2">
        <div className="flex h-32 flex-col justify-between text-right text-[12px] tabular-nums leading-none text-slate-500"><span>{n(top)}</span><span>0</span></div>
        <div className="relative h-32 border-b border-slate-300">
          <span className="absolute inset-x-0 top-0 border-t border-slate-100" aria-hidden />
          <ol className="relative flex h-full items-stretch gap-[2px]" aria-label="New on each day" onMouseLeave={() => setAt(null)}>
            {rows.map((r, i) => (
              <li key={r.day} className="flex min-w-0 flex-1" onMouseEnter={() => setAt(i)}>
                <button type="button" onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)} aria-label={`${dayLabel(r.day)}: ${some(r.n, game.unit)}`} className="flex h-full w-full items-end justify-center focus-visible:outline-2 focus-visible:outline-brand">
                  <span className={cn('w-full max-w-8 rounded-t', at === i ? 'bg-sky-800' : 'bg-sky-600')} style={{ height: r.n ? `${Math.max(2, (100 * r.n) / top)}%` : 0 }} />
                </button>
              </li>
            ))}
          </ol>
        </div>
        <span />
        <div className="mt-1.5 flex justify-between text-[12px] text-slate-500"><span>{dayLabel(rows[0].day)}</span><span>Today</span></div>
      </div>
    </div>
  );
}

const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
export function ItemCard({ item, children }: { item: HarnessShelfItem; children?: ReactNode }) {
  const choices = item.lines.some((l) => l.mark === 'wrong');
  return (
    <li className="border-b border-slate-100 px-4 py-3.5 last:border-b-0">
      <p className="text-sm font-semibold leading-snug text-slate-950">{item.title}</p>
      {item.lines.length > 0 && (
        <ul className={cn('mt-1.5 text-[13px] leading-snug', choices ? 'grid gap-x-6 gap-y-1 sm:grid-cols-2' : 'space-y-1')}>
          {item.lines.map((l, i) => (
            <li key={i} className={cn('flex items-start gap-1.5', l.mark === 'right' ? 'text-emerald-800' : 'text-slate-600', l.mark === 'right' && choices && 'font-semibold')}>
              {l.mark === 'right' ? <Check className="mt-px h-3.5 w-3.5 shrink-0" aria-label="Right" /> : choices && <span className="mt-px w-3.5 shrink-0" aria-hidden />}
              <span className="min-w-0 break-words">{l.text}</span>
            </li>
          ))}
        </ul>
      )}
      {item.note && <p className="mt-1.5 text-[13px] leading-snug text-amber-800">{item.note}</p>}
      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-slate-500">
        {[...item.tags, item.madeBy, item.madeAt && formatTbilisi(item.madeAt)].filter(Boolean).map((t, i) => <span key={i}>{t}</span>)}
        {item.missing.length > 0 && <span className="text-amber-800">Not written in {item.missing.join(', ')}</span>}
        {item.sources.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer" className="text-sky-700 underline decoration-sky-300 underline-offset-2 hover:decoration-sky-700">{host(u)}</a>)}
      </p>
      {item.quality && <ItemQuality quality={item.quality} />}
      {children}
    </li>
  );
}

const FIELD = 'h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand';
function Find({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="relative block">
      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" aria-hidden />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} className={FIELD} />
    </label>
  );
}

const groupNote = (g: HarnessShelfGroup) => [g.note, g.split.map((s) => `${n(s.n)} ${s.name}`).join(', '), g.fresh > 0 && g.live + g.off > 1 ? `${n(g.fresh)} new in 14 days` : ''].filter(Boolean).join('. ');
const isCalendar = (shelf: HarnessShelf) => shelf.key === 'days' || shelf.key === 'show';
/** What the AI editor said: one question can stand in two of its groups, so the groups are not added up. */
const isJudged = (shelf: HarnessShelf) => shelf.key === 'judged';
/** Pure: what is opened first: today for a calendar, what looks wrong for the editor's word, else everything, the newest first. */
export const firstGroup = (shelf: HarnessShelf): string => (isCalendar(shelf) ? (shelf.groups.find((g) => g.note === 'Today') ?? shelf.groups[0])?.key ?? '' : isJudged(shelf) ? shelf.groups[0]?.key ?? '' : '');
const sizeOf = (shelf: HarnessShelf) => shelf.groups.filter((g) => !isJudged(shelf) || g.key !== 'doubt').reduce((t, g) => t + g.live + g.off, 0);

function Shelf({ game, maker, shelf, first, open: opened }: { game: string; /** Who makes it, for an item that does not say. */ maker: string; shelf: HarnessShelf; first?: { group: string; page: HarnessShelfPage; at: string }; /** The group to start with. */ open?: string }) {
  const warm = useWarmHarnessGames();
  const [group, setGroup] = useState(() => (opened && shelf.groups.some((g) => g.key === opened) ? opened : firstGroup(shelf)));
  const [find, setFind] = useState('');
  const [text, setText] = useState('');
  const q = text.trim().length >= 3 ? text.trim() : undefined;
  const items = useHarnessGameItems(game, shelf.key, { group: group || undefined, q }, first && !q && first.group === group ? first : undefined);
  const calendar = isCalendar(shelf);
  const groups = shelf.groups.filter((g) => g.name.toLowerCase().includes(find.trim().toLowerCase()));
  const open = shelf.groups.find((g) => g.key === group);
  const pages = items.data?.pages ?? [];
  const list = pages.flatMap((p) => p.items);
  const total = pages[0]?.total ?? 0;
  const all = sizeOf(shelf);
  const row = (key: string, name: string, count: number, note: string) => (
    <li key={key || 'all'}>
      <button type="button" aria-pressed={group === key} onPointerEnter={() => warm.items(game, shelf.key, key)} onClick={() => setGroup(key)} className={cn('flex w-full items-start gap-3 px-3 py-2 text-left text-[13px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand', group === key ? 'bg-slate-950 text-white' : 'text-slate-900 hover:bg-slate-50')}>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{name}</span>
          {note && <span className={cn('block text-[12px] leading-snug', group === key ? 'text-white/70' : 'text-slate-500')}>{note}</span>}
        </span>
        {!calendar && <span className="shrink-0 tabular-nums">{n(count)}</span>}
      </button>
    </li>
  );
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <Panel className="overflow-hidden lg:sticky lg:top-4">
        {shelf.groups.length > 12 && <div className="border-b border-slate-100 p-2"><Find value={find} onChange={setFind} label={`Find a ${shelf.group[0]}`} /></div>}
        <ul className="max-h-[34rem] overflow-y-auto max-lg:max-h-64" aria-label={upper(shelf.group[1])}>
          {!calendar && !isJudged(shelf) && !find && shelf.groups.length > 1 && row('', `All ${n(shelf.groups.length)} ${shelf.group[1]}`, all, '')}
          {groups.map((g) => row(g.key, upper(g.name), g.live + g.off, groupNote(g)))}
          {groups.length === 0 && <li className="px-3 py-4 text-[13px] text-slate-600">No {shelf.group[0]} with that name.</li>}
        </ul>
      </Panel>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h3 className="font-display text-base font-semibold text-slate-950">{open ? upper(open.name) : `All ${shelf.item[1]}`}</h3>
          {pages.length > 0 && <span className="text-[13px] tabular-nums text-slate-600">{some(total, shelf.item)}</span>}
          <div className="ml-auto flex items-center gap-3">
            {shelf.href && <Link href={shelf.href} className="whitespace-nowrap text-[13px] font-medium text-sky-700 hover:underline">Open its own page</Link>}
            {shelf.search && <div className="w-60"><Find value={text} onChange={setText} label={`Search in the ${shelf.item[1]}`} /></div>}
          </div>
        </div>
        {items.isPending ? (
          <Panel className="flex items-center gap-2 px-4 py-6 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</Panel>
        ) : items.isError && list.length === 0 ? (
          <LoadErrorState error={items.error} fallback="These could not be loaded" onRetry={() => void items.refetch()} />
        ) : list.length === 0 ? (
          <EmptyState>{q ? `Nothing with “${q}”.` : 'Nothing here.'}</EmptyState>
        ) : (
          <Panel><ul>{list.map((i) => <ItemCard key={`${i.shelf ?? ''}:${i.id}`} item={i}><MarkItem game={game} shelf={i.shelf ?? shelf.key} item={i} maker={maker} /></ItemCard>)}</ul></Panel>
        )}
        {items.isError && list.length > 0 && <RefreshErrorBanner />}
        {items.hasNextPage && <Button variant="outline" size="sm" disabled={items.isFetchingNextPage} onClick={() => void items.fetchNextPage()}>{items.isFetchingNextPage && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Show more ({n(total - list.length)} left)</Button>}
      </div>
    </div>
  );
}

const WISH: Record<'more' | 'same' | 'less' | 'never', { text: string; bar: string; ink: string }> = {
  more: { text: 'Make more', bar: 'bg-sky-600', ink: 'text-emerald-700' },
  same: { text: 'About right', bar: 'bg-sky-600', ink: 'text-slate-600' },
  less: { text: 'Make fewer', bar: 'bg-slate-400', ink: 'text-amber-800' },
  never: { text: 'Never', bar: 'bg-red-400', ink: 'text-red-700' },
};
function Mix({ mix }: { mix: NonNullable<HarnessGameRecipe['mix']> }) {
  // The kinds without a wish (four options) are far more than the rest: said in words, so the bars compare like with like.
  const plain = mix.rows.filter((r) => !r.wish);
  const rows = mix.rows.filter((r) => r.wish);
  const top = Math.max(1, ...rows.map((r) => r.n));
  return (
    <Panel className="p-4">
      <h3 className="text-sm font-semibold text-slate-950">{mix.title}</h3>
      <p className="mt-1 text-[13px] text-slate-700">{[...plain.map((r) => `${n(r.n)} ${r.name.toLowerCase()}`), `${n(rows.reduce((t, r) => t + r.n, 0))} number questions`].join(', ')}</p>
      <ul className="mt-3 space-y-1.5">
        {rows.map((r) => (
          <li key={r.name} className="grid grid-cols-[minmax(0,13.5rem)_minmax(0,1fr)_2.75rem_5.25rem] items-center gap-x-3 text-[13px] max-sm:grid-cols-[minmax(0,1fr)_2.75rem_5.25rem]">
            <span className="truncate text-slate-900" title={r.name}>{r.name}</span>
            <span className="h-1.5 rounded-full bg-slate-100 max-sm:hidden" aria-hidden><span className={cn('block h-full rounded-full', WISH[r.wish!].bar)} style={{ width: `${r.n ? Math.max(1, (100 * r.n) / top) : 0}%` }} /></span>
            <span className="text-right tabular-nums text-slate-900">{n(r.n)}</span>
            <span className={cn('text-[12px]', WISH[r.wish!].ink)}>{WISH[r.wish!].text}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** What each step is told to do, which kinds of questions there are, and the rules they follow. */
export function HowMade({ makers, recipe }: { makers: readonly HarnessLineMaker[]; recipe: HarnessGameRecipe | null }) {
  const told = makers.filter((m) => m.steps.some((s) => s.does));
  if (told.length === 0 && !recipe?.rules && !recipe?.mix) return null;
  return (
    <Section title="How it is made" description="What every step is told to do, and what makes a question good enough">
      <div className="grid items-start gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="space-y-4">
        {told.map((m) => (
          <Panel key={m.key} className="p-4">
            <h3 className="text-sm font-semibold text-slate-950">{m.name}</h3>
            <ol className="mt-3 space-y-3">
              {m.steps.map((s, i) => (
                <li key={s.name} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 text-[13px]">
                  <span className="font-semibold tabular-nums text-slate-500">{i + 1}</span>
                  <div><p className="text-slate-950"><b className="font-semibold">{s.name}</b> <span className="text-slate-500">{s.agentName}, {modelVersion(s.model)}</span></p><p className="mt-0.5 leading-snug text-slate-700">{s.does}</p></div>
                </li>
              ))}
            </ol>
          </Panel>
        ))}
        {recipe?.mix && <Mix mix={recipe.mix} />}
        </div>
        {recipe?.rules && (
          <Panel className="p-4">
            <h3 className="text-sm font-semibold text-slate-950">What a question must be</h3>
            {!recipe.rulesOn && <p className="mt-1 text-[13px] text-amber-800">These rules are ready but not switched on: the questions below were made before them.</p>}
            <ul className="mt-3 space-y-1.5 text-[13px] leading-snug text-slate-800">
              {recipe.rules.good.map((r) => <li key={r} className="flex gap-2"><Check className="mt-px h-3.5 w-3.5 shrink-0 text-emerald-700" aria-label="Yes" /><span>{r}</span></li>)}
              {recipe.rules.never.map((r) => <li key={r} className="flex gap-2"><X className="mt-px h-3.5 w-3.5 shrink-0 text-red-700" aria-label="Never" /><span>{r}</span></li>)}
            </ul>
          </Panel>
        )}
      </div>
    </Section>
  );
}

export function GameLineView({ game, now, onBack, waiting = false }: { game: HarnessGameLineDetail; now: number; onBack: () => void; /** Its questions are still on their way. */ waiting?: boolean }) {
  const [shelf, setShelf] = useState(game.shelves[0]?.key);
  /** Opened from above the list; `asked` counts, so the same button works again after another group was picked. */
  const [group, setGroup] = useState<{ key: string; asked: number }>();
  const made = useRef<HTMLDivElement>(null);
  const judged = game.shelves.find(isJudged);
  const openSaid = (key: string) => { setShelf(judged!.key); setGroup((g) => ({ key, asked: (g?.asked ?? 0) + 1 })); made.current?.scrollIntoView({ block: 'start' }); };
  const shown = game.shelves.find((s) => s.key === shelf) ?? game.shelves[0];
  const stuck = game.makers.flatMap((m) => m.steps.filter((s) => s.stuck).map((s) => ({ step: s.name, why: s.stuck })));
  return (
    <div className="space-y-8">
      <div>
        <button type="button" onClick={onBack} className="flex items-center gap-1.5 rounded text-[13px] font-medium text-slate-600 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"><ArrowLeft className="h-4 w-4" aria-hidden /> All games</button>
        <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-slate-950">{game.name}</h2>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
          <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', toneOf(game.status.tone).dot)} aria-hidden />
          <span className={cn('font-semibold', toneOf(game.status.tone).ink)}>{game.status.label}</span>
          <span className="text-slate-700">{game.status.says}</span>
        </p>
      </div>

      <section className="hq-flow space-y-6 px-5 py-5" aria-label="Who makes it">
        {game.makers.map((m) => <Lane key={m.key} maker={m} game={game} now={now} />)}
        {stuck.length > 0 && (
          <ul className="space-y-1 border-t border-white/10 pt-4 text-[13px] leading-relaxed text-white/85">
            {stuck.map((s) => <li key={s.step}><b className="font-semibold text-red-300">{s.step} is stuck.</b> {s.why}</li>)}
          </ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr] [&>*]:min-w-0">
        <Section title="Made each day"><Panel className="p-4"><MadeChart game={game} /></Panel></Section>
        <Section title="Failed in the last 24 hours" count={game.problems.reduce((t, p) => t + p.n, 0)} countTone="attention">
          <Panel>
            {game.problems.length === 0 ? <p className="px-4 py-4 text-sm text-slate-600">{waiting ? 'Loading…' : game.makers.some((m) => m.steps.length) ? 'Nothing failed.' : game.makers.every((m) => m.run === 'person') ? 'Nothing here runs by itself, so nothing can fail.' : 'No failure was reported.'}</p> : (
              <ul className="divide-y divide-slate-100">
                {game.problems.map((p) => (
                  <li key={`${p.step}${p.agentName}${p.why}`} className="flex gap-3 px-4 py-2.5 text-[13px]">
                    <span className="w-8 shrink-0 text-right font-semibold tabular-nums text-red-700">{p.n}×</span>
                    <span className="min-w-0"><span className="font-semibold text-slate-950">{p.step}, {p.agentName}.</span> <span className="text-slate-700">{p.why}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </Section>
      </div>

      {game.quality !== undefined && (game.quality || game.qualityRead) && <QualityPanel quality={game.quality} unit={game.unit} now={now} onOpen={judged && openSaid} />}
      {!waiting && <GameSwitches game={game.key} />}
      <HowMade makers={game.makers} recipe={game.recipe} />
      {!waiting && <TeamMarks game={game.key} />}

      {waiting && !shown && <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading what has been made…</p>}
      {shown && (
        <div ref={made} className="scroll-mt-4">
        <Section title="What has been made" description={game.how || undefined}>
          {game.shelves.length > 1 && (
            <div role="group" aria-label="What to look at" className="flex flex-wrap gap-1.5">
              {game.shelves.map((s) => (
                <button key={s.key} type="button" aria-pressed={shown.key === s.key} onClick={() => { setShelf(s.key); setGroup(undefined); }} className={cn('h-9 rounded-lg border px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', shown.key === s.key ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400')}>
                  {s.title} <span className="ml-1 tabular-nums opacity-70">{n(sizeOf(s))}</span>
                </button>
              ))}
            </div>
          )}
          <Shelf key={`${shown.key}:${group?.asked ?? ''}`} open={group?.key} game={game.key} maker={game.makers.map((m) => m.name).join(', ')} shelf={shown} first={game.first?.shelf === shown.key ? { ...game.first, at: game.at } : undefined} />
        </Section>
        </div>
      )}
    </div>
  );
}

const Loading = () => <div className="flex justify-center py-20"><Loader2 className="h-5 w-5 animate-spin text-slate-400" aria-label="Loading" /></div>;

function OneGame({ game, onBack }: { game: string; onBack: () => void }) {
  const { data, error, refetch, isPlaceholderData } = useHarnessGameLine(game);
  const now = useHqClock();
  if (!data) return error ? <LoadErrorState error={error} fallback="This game could not be loaded" onRetry={() => void refetch()} /> : <Loading />;
  return <>{error && <RefreshErrorBanner className="mb-4" />}<GameLineView game={data} now={now.getTime()} onBack={onBack} waiting={isPlaceholderData} /></>;
}

function AllGames({ onOpen }: { onOpen: (game: string) => void }) {
  const { data, error, refetch } = useHarnessGameLines();
  const warm = useWarmHarnessGames();
  if (!data) return error ? <LoadErrorState error={error} fallback="The games could not be loaded" onRetry={() => void refetch()} /> : <Loading />;
  return <>{error && <RefreshErrorBanner className="mb-4" />}<MarkedBad names={new Map(data.games.map((g) => [g.key, g.name]))} onOpen={onOpen} /><GameListView data={data} onOpen={onOpen} onPoint={warm.game} /></>;
}

export function EachGame({ game, onGame }: { game: string | null; onGame: (game: string | null) => void }) {
  return game ? <OneGame key={game} game={game} onBack={() => onGame(null)} /> : <AllGames onOpen={onGame} />;
}
