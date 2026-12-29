'use client';

import { useState, type ReactNode } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ContentDesk, HarnessGameGroup, HarnessGameLine, HarnessGameLines } from '@/types';
import { LoadErrorState, Panel, Section } from '../hq-ui';
import { GameNeeds } from './game-needs';
import { AskedList, AskForContent, type AskStart } from './ask-content';
import { useDesk, useFillNow } from './use-desk';

// HQ → Content → Games: every game in one table. What it has and for how long, what fills it, and two buttons: fill it
// now, or ask for something.

const n = (v: number) => v.toLocaleString('en-US');
const some = (v: number, [one, more]: [string, string]) => `${n(v)} ${v === 1 ? one : more}`;
export const totalOf = (g: HarnessGameLine) => g.made.reduce((t, d) => t + d.n, 0);
export const todayOf = (g: HarnessGameLine) => g.made[g.made.length - 1]?.n ?? 0;

export type ListedGame = HarnessGameLine & { also: HarnessGameLine[] };
const GROUPS: ReadonlyArray<{ keys: readonly HarnessGameGroup[]; title: string }> = [
  { keys: ['daily'], title: 'Daily games' },
  { keys: ['match'], title: 'Online matches' },
  { keys: ['party', 'solo'], title: 'Friends and solo' },
  { keys: ['live', 'partner'], title: 'Live shows and partners' },
];
/** The worst first. */
const BROKEN: readonly string[] = ['stuck', 'waste', 'short', 'off'];

/** Days a game without its own filler should have. */
const HAND_DAYS = 14;
/** How many days HQ keeps ready in a game. Null: it stores none for it. Undefined: not read yet. */
type Keeps = number | null | undefined;
/** Pure: what a game's days say. `low`: fewer than HQ keeps ready, so it can be filled now. */
export function daysState(g: Pick<HarnessGameLine, 'daysLeft'>, keeps: Keeps): { low: boolean; tone: 'red' | 'amber' | 'green' } | null {
  if (g.daysLeft === null) return null;
  const low = keeps != null && g.daysLeft < keeps;
  return { low, tone: g.daysLeft < 7 ? 'red' : g.daysLeft < (keeps == null ? HAND_DAYS : keeps / 2) ? 'amber' : 'green' };
}

/** Makers whose work goes in only after a person said yes. */
const ASKS_FIRST: ReadonlySet<string> = new Set(['show', 'goals']);
/** Pure: who puts new content into a game, in one line. `alone`: nobody has to do anything. Null: not known yet. */
export function fillsWith(g: Pick<HarnessGameLine, 'makers' | 'daysLeft'>, keeps: Keeps): { alone: boolean; says: string } | null {
  const own = g.makers.filter((m) => m.run !== 'person' && !m.onlyAnswers);
  const makers = own.filter((m) => m.state !== 'off');
  const paused = own.length > 0 && makers.length === 0 && !g.makers.some((m) => m.key === 'hand');
  if (g.daysLeft !== null && keeps === undefined) return null;
  if (paused) return { alone: false, says: 'Its maker is paused' };
  // A game with no maker of its own gets its days from the server.
  if (g.daysLeft !== null) return keeps ? { alone: true, says: `Keeps ${keeps} days ready` } : { alone: false, says: 'A person loads it' };
  if (makers.some((m) => !ASKS_FIRST.has(m.key))) return { alone: true, says: 'New ones by itself' };
  if (makers.length) return { alone: true, says: 'Made automatically, you approve' };
  return { alone: false, says: g.makers.some((m) => m.onlyAnswers && m.state !== 'off') ? 'Only new right answers are added' : 'A person loads it' };
}

/** Pure: the games by kind, what needs a look first, then the ones that run out first; a game that only plays another one's questions stands under it. */
export function gameTable(games: readonly HarnessGameLine[]): Array<{ title: string; look: boolean; games: ListedGame[] }> {
  const own: ListedGame[] = games.filter((g) => !g.sameAs || !games.some((x) => x.key === g.sameAs)).map((g) => ({ ...g, also: games.filter((x) => x.sameAs === g.key) }));
  const look = own.filter((g) => BROKEN.includes(g.status.tone)).sort((a, b) => BROKEN.indexOf(a.status.tone) - BROKEN.indexOf(b.status.tone));
  const rest = own.filter((g) => !look.includes(g));
  const left = (g: HarnessGameLine) => g.daysLeft ?? Infinity;
  return [
    { title: 'Needs a look', look: true, games: look },
    ...GROUPS.map((x) => ({ title: x.title, look: false, games: rest.filter((g) => x.keys.includes(g.group)).sort((a, b) => (left(a) === left(b) ? 0 : left(a) - left(b))) })),
  ].filter((g) => g.games.length > 0);
}

const BAR = { red: 'bg-red-500', amber: 'bg-amber-500', green: 'bg-emerald-600' } as const;
/** The bar ends at two months. */
const FULL = 60;
const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function InTheGame({ g, keeps }: { g: HarnessGameLine; keeps: Keeps }) {
  const state = daysState(g, keeps);
  if (!state) return <p className="text-[13px] text-slate-700"><b className="font-semibold tabular-nums text-slate-950">{n(g.stock)}</b> {g.unit[g.stock === 1 ? 0 : 1]}</p>;
  return (
    <div className="max-w-56">
      <p className="flex items-baseline justify-between gap-2 text-[13px]"><span className={cn('font-semibold tabular-nums', state.tone === 'red' ? 'text-red-700' : 'text-slate-950')}>{some(g.daysLeft!, ['day', 'days'])} left</span>{g.storedThrough && <span className="text-[12px] text-slate-500">to {shortDay(g.storedThrough)}</span>}</p>
      <div className="relative mt-1.5 h-2 rounded-full bg-slate-200/80" aria-hidden>
        <span className={cn('block h-full rounded-full', BAR[state.tone])} style={{ width: `${Math.max(2, Math.min(100, (100 * g.daysLeft!) / FULL))}%` }} />
        {keeps != null && keeps > 0 && keeps < FULL && <span className="absolute -inset-y-0.5 w-0.5 bg-slate-950" style={{ left: `${(100 * keeps) / FULL}%` }} />}
      </div>
    </div>
  );
}

function MiniBars({ made }: { made: HarnessGameLine['made'] }) {
  const top = Math.max(1, ...made.map((d) => d.n));
  return (
    <span className="flex h-6 w-16 shrink-0 items-end gap-[2px] border-b border-slate-300 sm:w-24" aria-hidden>
      {made.map((d) => <span key={d.day} className="min-w-0 flex-1 rounded-t-[2px] bg-sky-600" style={{ height: d.n ? `${Math.max(8, (100 * d.n) / top)}%` : 0 }} />)}
    </span>
  );
}

function FillNow({ game }: { game: Pick<HarnessGameLine, 'key' | 'name'> }) {
  const fill = useFillNow();
  return <Button size="sm" variant="outline" disabled={fill.isPending} aria-label={`Fill ${game.name} now`} onClick={() => fill.mutate(game)}>{fill.isPending && <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden />}Fill now</Button>;
}

/** The same two buttons on the page of one game. */
export function GameActions({ game }: { game: HarnessGameLine }) {
  const { data: desk, error, refetch } = useDesk();
  const [asking, setAsking] = useState(false);
  const at = desk?.games[game.key];
  if (!desk || !at) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {daysState(game, at.keeps)?.low && fillsWith(game, at.keeps)?.alone && <FillNow game={game} />}
      <Button size="sm" onClick={() => setAsking(true)}><Plus className="h-4 w-4" aria-hidden />Ask for content</Button>
      {asking && <AskForContent desk={desk} start={{ game: game.key }} onClose={() => setAsking(false)} onReadAgain={error ? () => void refetch() : undefined} />}
    </div>
  );
}

const COLUMNS = 'lg:grid-cols-[minmax(0,1fr)_14rem_11rem_12rem_10.5rem]';

function Row({ g, desk, onOpen, onPoint, onAsk }: { g: ListedGame; desk?: ContentDesk; onOpen: (game: string) => void; onPoint?: (game: string) => void; onAsk: (game: string) => void }) {
  const at = desk?.games[g.key];
  const keeps = at?.keeps;
  const fills = fillsWith(g, keeps);
  const broken = BROKEN.includes(g.status.tone);
  const canAsk = [g, ...g.also].find((x) => desk?.games[x.key]?.offer.kind);
  return (
    <li onPointerEnter={() => onPoint?.(g.key)} onFocus={() => onPoint?.(g.key)} className={cn('relative grid grid-cols-2 items-center gap-x-6 gap-y-3 border-b border-slate-100 px-4 py-3 last:border-b-0 hover:bg-slate-50', COLUMNS)}>
      <div className="min-w-0 max-lg:col-span-2">
        <button type="button" onClick={() => onOpen(g.key)} className="rounded text-left text-sm font-semibold text-slate-950 after:absolute after:inset-0 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">{g.name}</button>
        {broken && <p className="text-[13px] leading-snug text-red-700"><b className="font-semibold">{g.status.label}.</b> {g.status.says}</p>}
        {g.also.length > 0 && (
          <p className="text-[12px] leading-snug text-slate-500">
            Same questions also in {g.also.map((x, i) => <span key={x.key}>{i > 0 && ', '}<button type="button" onClick={() => onOpen(x.key)} className="relative z-10 rounded text-left underline decoration-slate-300 underline-offset-2 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-brand">{x.name}</button></span>)}
          </p>
        )}
      </div>
      <div className="max-lg:col-span-2"><InTheGame g={g} keeps={keeps} /></div>
      <p className="flex items-center gap-2 text-[13px] text-slate-700">
        <span className={cn('h-2 w-2 shrink-0 rounded-full', broken ? 'bg-red-500' : !fills ? 'bg-slate-200' : fills.alone ? 'bg-emerald-500' : 'border border-slate-500 bg-white')} aria-hidden />{fills?.says ?? '…'}
      </p>
      <div className="flex items-end gap-2.5">
        <MiniBars made={g.made} />
        <p className="whitespace-nowrap text-[12px] leading-tight tabular-nums text-slate-600">{totalOf(g) > 0 ? <b className="block text-[13px] font-semibold text-slate-950">{n(totalOf(g))}</b> : 'none'}<span className="lg:sr-only"> in 14 days</span>{totalOf(g) > 0 && <span className="block">{todayOf(g) > 0 ? `${n(todayOf(g))} today` : 'none today'}</span>}</p>
      </div>
      <div className="relative z-10 flex gap-2 max-lg:col-span-2 lg:justify-end">
        {daysState(g, keeps)?.low && fills?.alone && <FillNow game={g} />}
        {canAsk && <Button size="sm" variant="outline" onClick={() => onAsk(canAsk.key)} aria-label={`Ask for content in ${canAsk.name}`}>Ask for content</Button>}
      </div>
    </li>
  );
}

/** `children` stand under what needs a look, above all the other games. */
export function GameListView({ data, desk, onOpen, onPoint, onAsk = () => undefined, children }: { data: HarnessGameLines; desk?: ContentDesk; onOpen: (game: string) => void; onPoint?: (game: string) => void; onAsk?: (game: string) => void; children?: ReactNode }) {
  const table = gameTable(data.games);
  const group = (g: (typeof table)[number]) => (
    <Section key={g.title} title={g.title} count={g.games.length} countTone={g.look ? 'attention' : 'neutral'}>
      <Panel className="overflow-hidden">
        <div className={cn('hidden gap-x-6 border-b border-slate-200 px-4 py-2 text-[13px] font-medium text-slate-600 lg:grid', COLUMNS)} aria-hidden>
          <span>Game</span><span>In the game</span><span>Who fills it</span><span>New in 14 days</span><span />
        </div>
        <ul>{g.games.map((x) => <Row key={x.key} g={x} desk={desk} onOpen={onOpen} onPoint={onPoint} onAsk={onAsk} />)}</ul>
      </Panel>
    </Section>
  );
  return (
    <div className="space-y-8">
      {table.filter((g) => g.look).map(group)}
      {children}
      {table.filter((g) => !g.look).map(group)}
    </div>
  );
}

/** The table with its button on top, what was asked for, and the window to ask in. */
export function GamesDesk({ data, now, onOpen, onPoint }: { data: HarnessGameLines; now: number; onOpen: (game: string) => void; onPoint?: (game: string) => void }) {
  const { data: desk, error, refetch } = useDesk();
  const [asking, setAsking] = useState<AskStart | null>(null);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="max-w-2xl text-sm text-slate-700">Every game, how long its content lasts and who fills it. Press a game to read its questions. The black mark is how many days HQ keeps ready by itself.</p>
        {desk && <Button onClick={() => setAsking({})}><Plus className="h-4 w-4" aria-hidden />Ask for content</Button>}
      </div>
      {!desk && error && <LoadErrorState error={error} fallback="Who fills each game and what was asked for could not be loaded." onRetry={() => void refetch()} />}
      <GameListView data={data} desk={desk} onOpen={onOpen} onPoint={onPoint} onAsk={(game) => setAsking({ game })}>
        {desk && desk.asked.length > 0 && <Section title="What we asked for"><AskedList asked={desk.asked} desk={desk} now={now} /></Section>}
      </GameListView>
      <GameNeeds games={data.games} onOpen={onOpen} />
      {asking && desk && <AskForContent desk={desk} start={asking} onClose={() => setAsking(null)} onReadAgain={error ? () => void refetch() : undefined} />}
    </div>
  );
}
