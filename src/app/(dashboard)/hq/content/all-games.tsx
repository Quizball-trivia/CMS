'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight, Loader2, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useGoalBoards, useHarnessGameLines, useWarmHarnessGames } from '@/hooks';
import { cn } from '@/lib/utils';
import type { ContentDesk, HarnessGameLine, HarnessGameNeed } from '@/types';
import { LoadErrorState, Panel, RefreshErrorBanner } from '../hq-ui';
import { AskedList, realOrders } from './ask-content';
import { CameOut } from './came-out';
import { Fold } from './fold';
import { needRows } from './game-needs';
import { fillsWith } from './games-list';
import { fillWord, daysOf, daysStand, daysWords, inGame, n, newToday, runningOut, some, stopsEarly, type Days, type DayGame } from './numbers';
import { hiddenGames, listed, ownGames, shownGames } from './play';
import { emptyGames, unknownGames } from './stand';
import { FixBadge, PageTop } from './top';
import { isRunning, useDesk, useFillNow } from './use-desk';
import { WasRead } from './was-read';
import { whoFixes } from './who-fixes';

// HQ → Content → Games: which game runs out first. The games with a calendar stand under each other by the days they
// have left; the others draw from a library that does not run out on a day.

/** How much there is of the days a game should have, with a clear 30-day goal mark. */
export function DaysBar({ days, className }: { days: Days; className?: string }) {
  // The end of the bar is the goal: full means enough.
  const scale = days.wants;
  return (
    <span className={cn('relative block h-2.5 rounded-sm bg-slate-200/80', className)} aria-hidden>
      <span className={cn('block h-full rounded-sm', days.urgent && !days.filling ? 'bg-red-600' : days.short ? 'bg-slate-500' : 'bg-emerald-600')} style={{ width: `${Math.max(2, Math.min(100, (100 * days.left) / scale))}%` }} />
    </span>
  );
}

/** Full or short: clear status with who fills it so the owner knows whether to act. */
export function StandWord({ days }: { days: Days }) {
  const { word, more: rest } = daysStand(days);
  if (word === 'Runs out') {
    return <span className="inline-flex flex-wrap items-center gap-1.5 text-slate-700"><b className="rounded bg-red-600 px-1.5 py-0.5 text-[12px] font-semibold text-white">Runs out</b><FixBadge mark={{ owner: 'nobody', label: 'Nobody yet', note: '' }} /></span>;
  }
  if (word === 'Short' && !days.filling) {
    return <span className="inline-flex flex-wrap items-center gap-1.5 text-slate-700"><b className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[12px] font-semibold text-amber-950">Short</b><FixBadge mark={{ owner: 'nobody', label: 'Nobody yet', note: '' }} /></span>;
  }
  if (word === 'Short') {
    return <span className="text-slate-700">{fillWord(days)}</span>;
  }
  const more = stopsEarly(days) ? rest.replace(/^.*?\. /, '') : '';
  return <span className="text-slate-700">{[word, more].filter(Boolean).join(': ')}</span>;
}

/** Pure: the title over the calendars. What is short comes first, not the game with the fewest days: that one can be full. */
export function daysTitle(list: readonly DayGame[]): string {
  const out = list.filter((g) => g.days.urgent && !g.days.filling);
  if (out.length > 0) return `${listed(out.map((g) => `${g.name} (${daysWords(g.days)})`))} ${out.length === 1 ? 'runs' : 'run'} out, and nobody adds more`;
  const short = list.filter((g) => g.days.short).length;
  const fewest = Math.min(...list.map((g) => g.days.left));
  return list.length === 0 ? 'Daily games' : `Every daily game has ${fewest > 0 ? `${some(fewest, 'day')} or more ready` : 'something for today'}${short === 0 ? '' : `. ${short} of ${list.length} ${short === 1 ? 'is' : 'are'} short`}`;
}
/** Pure: the same on the page of all games. */
export function shortDays(list: readonly DayGame[], names = false): string {
  const short = list.filter((g) => g.days.short);
  if (short.length === 0) return '';
  const allAuto = short.every((g) => g.days.filling && !stopsEarly(g.days));
  if (allAuto && !names) return `${short.length} daily ${short.length === 1 ? 'game has less than 30 days ready and refills by itself' : 'games have less than 30 days ready and refill by themselves'}.`;
  return `${short.length} daily ${short.length === 1 ? 'game has' : 'games have'} less than 30 days ready${names ? `: ${listed(short.map((g) => `${g.name} (${g.days.left} left)`))}` : ''}.`;
}
/** Pure: what to know about the calendars: is there anything to do, and who is short. */
export function shortLine(list: readonly DayGame[]): string {
  const short = list.filter((g) => g.days.short);
  const says = (g: DayGame) => `${g.name} (${g.days.left} of ${g.days.wants})`;
  const stuck = short.filter((g) => !g.days.filling);
  return stuck.length > 0 ? `Nobody adds days to ${listed(stuck.map(says))}.` : '';
}
/** Pure: what a person has to do about the days, or else what is good to know. */
export function daysTodo(list: readonly DayGame[], sooner = false): { todo?: string; note?: string } {
  const alone = list.filter((g) => !g.days.filling && (g.days.short || g.days.urgent));
  return alone.length > 0 ? { todo: `add days for ${listed(alone.map((g) => g.name))}: nobody refills them automatically.` } : { note: `All daily games refill automatically.${sooner ? ' “Add days sooner” is optional.' : ' Nothing needs you here.'}` };
}

const OPEN = 'rounded text-left text-sm font-semibold text-slate-950 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand';
const HEAD = 'hidden gap-x-5 border-b border-slate-200 px-4 py-2 text-[13px] font-medium text-slate-600 lg:grid';

/** What came in today, in the game's own unit. On a phone it stands on Today and on the game's own page. */
function NewToday({ g }: { g: HarnessGameLine }) {
  const v = newToday(g).n;
  return <span className={cn('text-[13px] tabular-nums max-lg:hidden', v ? 'text-slate-950' : 'text-slate-600')}>{v ? some(v, g.unit[0], g.unit[1]) : 'none'}</span>;
}

type Listed = HarnessGameLine & { also: HarnessGameLine[] };
/** Pure: the games of the list; one that asks another game's questions stands under that game. */
export function listOf(games: readonly HarnessGameLine[]): Listed[] {
  const shown = shownGames(games);
  return shown.filter((g) => !g.sameAs || !shown.some((x) => x.key === g.sameAs)).map((g) => ({ ...g, also: shown.filter((x) => x.sameAs === g.key) }));
}

function Fill({ game }: { game: Pick<HarnessGameLine, 'key' | 'name'> }) {
  const fill = useFillNow();
  return <Button size="sm" variant="outline" className="relative z-10 h-9" disabled={fill.isPending} aria-label={`Add days to ${game.name} sooner`} onClick={() => fill.mutate(game)}>{fill.isPending && <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden />}Add days sooner</Button>;
}

/** The same top over the calendars of Games and of Days ready. */
export function DaysTop({ id, list, known, about, all, goals = 0, onGoals }: { /** Goals that wait for a yes. */ goals?: number; onGoals?: () => void; id: string; /** How many games there are, for the page about all of them. */ all?: number; list: readonly DayGame[]; /** False: who adds days is not loaded yet. */ known: boolean; about: string }) {
  const lone = list.some((g) => g.days.urgent && !g.days.filling);
  const stuckShort = list.some((g) => g.days.short && !g.days.filling);
  const anyShort = list.some((g) => g.days.short || g.days.urgent);
  const tone = lone ? 'bad' : !known ? 'off' : stuckShort ? 'soon' : !anyShort && goals === 0 ? 'good' : 'none';
  const shortTail = shortDays(list);
  const title = !known
    ? 'Daily games'
    : all && !lone
      ? [`${all} games are live.`, shortTail].filter(Boolean).join(' ')
      : [{ text: `${daysTitle(list)}.`, bad: lone }];
  const todoProps = goals > 0 && !lone
    ? { todo: `${some(goals, 'goal needs', 'goals need')} approval for Guess the Goal.` }
    : known
      ? daysTodo(list, !all && list.some((g) => g.days.short && g.days.filling && !stopsEarly(g.days)))
      : {};
  return (
    <PageTop
      id={id}
      tone={tone}
      title={title}
      about={about}
      act={goals > 0 && !lone && onGoals ? { label: goals === 1 ? 'Review 1 goal' : `Review ${goals} goals`, onClick: onGoals } : undefined}
      {...todoProps}
    >
      {known && lone && <div className="mt-1.5"><FixBadge mark={whoFixes(daysTitle(list))} /></div>}
      {known && shortLine(list) && <p className="mt-1 max-w-4xl text-sm leading-snug text-slate-700">{shortLine(list)}</p>}
    </PageTop>
  );
}

const CALENDAR = 'lg:grid-cols-[minmax(7.75rem,3fr)_minmax(5rem,3fr)_9rem_14rem_5rem_1rem]';
/** The games with a calendar, what runs out first on top. */
export function Calendars({ games, desk, few = false, onOpen, onPoint }: { games: readonly HarnessGameLine[]; desk?: ContentDesk; /** Only those short of days; the others behind one line. */ few?: boolean; onOpen: (game: string) => void; onPoint?: (game: string) => void }) {
  const [all, setAll] = useState(!few);
  const lines = new Map(listOf(games).map((g) => [g.key, g]));
  const every = runningOut([...lines.values()], desk);
  const full = every.filter((g) => !g.days.short && !g.days.urgent);
  const list = all ? every : every.filter((g) => !full.includes(g));
  return (
    <Panel className="overflow-hidden">
      <div className={cn(HEAD, CALENDAR, list.length === 0 && 'lg:hidden')} aria-hidden><span>Daily game</span><span>Days ready · 30-day goal</span><span>Ready until</span><span>Status</span><span>New today</span><span /></div>
      {list.length > 0 && <p className="border-b border-slate-100 px-4 py-1.5 text-[12px] font-medium text-slate-500 lg:hidden">Daily games · goal: 30 days</p>}
      <ol>
        {list.map(({ key, name, days }) => {
          const g = lines.get(key)!;
          const mobileStatus = days.urgent && !days.filling
            ? 'Runs out · Nobody yet'
            : days.short && !days.filling
              ? 'Short · Nobody yet'
              : days.short
                ? fillWord(days)
                : '';
          return (
            <li key={key} onPointerEnter={() => onPoint?.(key)} onFocus={() => onPoint?.(key)} className={cn('relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 border-b border-slate-100 px-4 py-2 min-h-12 last:border-b-0 hover:bg-slate-50', CALENDAR)}>
              <button type="button" onClick={() => onOpen(key)} className={OPEN}>{name}</button>
              <DaysBar days={days} className="max-lg:order-last max-lg:col-span-2 max-lg:h-1.5" />
              <span className="text-[13px] tabular-nums text-slate-600 max-lg:text-right">{days.left < 14 && !days.urgent && <TriangleAlert className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-amber-700" role="img" aria-label="Less than 14 days left:" />}<b className={cn('text-sm font-semibold', days.urgent && !days.filling ? 'text-red-700' : 'text-slate-950')}>{daysWords(days)}</b>{days.to && `, to ${days.to}`}<ChevronRight className="ml-1 inline h-4 w-4 align-[-3px] text-slate-400 lg:hidden" aria-hidden /></span>
              <span className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-700 max-lg:col-span-2 max-lg:justify-end', (few || !(days.short && days.filling && !stopsEarly(days))) && 'max-lg:hidden')}><span className="max-lg:hidden">{desk ? <StandWord days={days} /> : '…'}</span>{!few && days.short && days.filling && !stopsEarly(days) && <Fill game={g} />}</span>
              {mobileStatus && <span className={cn('text-[13px] leading-snug max-lg:col-span-2 lg:hidden', days.urgent && !days.filling ? 'font-medium text-red-700' : 'text-slate-600')}>{mobileStatus}</span>}
              <NewToday g={g} />
              <ChevronRight className="h-4 w-4 text-slate-400 max-lg:hidden" aria-hidden />
            </li>
          );
        })}
      </ol>
      {few && full.length > 0 && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="flex min-h-12 w-full items-center gap-3 border-t border-slate-200 px-4 py-2.5 text-left text-sm text-slate-700 first:border-t-0 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
          <span className="min-w-0 flex-1"><b className="font-semibold text-slate-950">{some(full.length, 'daily game')} {full.length === 1 ? 'has' : 'have'} enough:</b> {some(Math.min(...full.map((g) => g.days.left)), 'day')} or more ready.</span>
          <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-500 transition-transform', all && 'rotate-180')} aria-hidden />
        </button>
      )}
    </Panel>
  );
}

const LIBRARY = 'lg:grid-cols-[minmax(11rem,4fr)_minmax(12rem,3fr)_minmax(11rem,3fr)_8rem_1rem]';
function Libraries({ games, desk, onOpen, onPoint }: { games: readonly Listed[]; desk?: ContentDesk; onOpen: (game: string) => void; onPoint?: (game: string) => void }) {
  return (
    <Panel className="overflow-hidden">
      <div className={cn(HEAD, LIBRARY)} aria-hidden><span>Game</span><span>In the game</span><span>How it refills</span><span>New today</span><span /></div>
      <ul>
        {games.map((g) => {
          const { live } = inGame(g);
          return (
            <li key={g.key} onPointerEnter={() => onPoint?.(g.key)} onFocus={() => onPoint?.(g.key)} className={cn('relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 border-b border-slate-100 px-4 py-2.5 last:border-b-0 hover:bg-slate-50', LIBRARY)}>
              <span className="min-w-0">
                <button type="button" onClick={() => onOpen(g.key)} className={OPEN}>{g.name}</button>
                {g.also.length > 0 && <span className="block text-[13px] leading-snug text-slate-600">Also in {listed(g.also.map((x) => x.name))}</span>}
                {g.key === 'daily-challenges' && g.also.length === 0 && <span className="block text-[13px] leading-snug text-slate-600">Uses a question pool, so it never runs out</span>}
              </span>
              <span className="text-[13px] tabular-nums text-slate-600 max-lg:text-right"><b className="text-sm font-semibold text-slate-950">{live === null ? 'Not counted yet' : `${n(live)} ${g.unit[live === 1 ? 0 : 1]}`}</b><ChevronRight className="ml-1 inline h-4 w-4 align-[-3px] text-slate-400 lg:hidden" aria-hidden /></span>
              <span className="text-[13px] text-slate-700 max-lg:hidden">{fillsWith(g, desk?.games[g.key]?.keeps ?? null)?.says}</span>
              <NewToday g={g} />
              <ChevronRight className="h-4 w-4 text-slate-400 max-lg:hidden" aria-hidden />
              <span className="col-span-2 text-[13px] leading-snug text-slate-600 lg:hidden">{[newToday(g).n > 0 && newToday(g).says + ' today', fillsWith(g, desk?.games[g.key]?.keeps ?? null)?.says].filter(Boolean).join(' · ')}</span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

const LACKS: ReadonlyArray<{ key: HarnessGameNeed['key']; name: string }> = [
  { key: 'made', name: 'New content comes only from a person' }, { key: 'checked', name: 'New content is not checked by an agent first' }, { key: 'answers', name: 'Refused answers are not read again, or not all of them' },
];
/** Pure: what games still lack, and in which ones. The report button is not here: it is in every game on the web. */
export function lacking(games: readonly HarnessGameLine[]): Array<{ name: string; games: string[] }> {
  const rows = needRows(games);
  return LACKS.map((x) => ({ name: x.name, games: rows.filter((g) => g.needs?.some((l) => l.key === x.key && l.state === 'missing')).map((g) => g.name) })).filter((x) => x.games.length > 0);
}

export function AllGames({ now, onOpen, onGoals }: { now: number; onOpen: (game: string) => void; /** To the goals that wait for a yes. */ onGoals?: () => void }) {
  const goals = useGoalBoards().data?.cards.filter((c) => c.state === 'waiting').length ?? 0;
  const { data, error, refetch } = useHarnessGameLines();
  const { data: desk, error: deskError, refetch: again } = useDesk();
  const warm = useWarmHarnessGames();
  if (!data) return error ? <LoadErrorState error={error} fallback="The games could not be loaded" onRetry={() => void refetch()} /> : <p className="flex min-h-[60vh] items-start gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />Loading…</p>;
  const games = listOf(data.games);
  const lacks = lacking(games);
  const asked = realOrders(desk?.asked ?? []);
  const off = hiddenGames(data.games);
  const point = (key: string) => warm.game?.(key);
  return (
    <div className="space-y-8">
      {error && <RefreshErrorBanner />}
      {deskError && !desk && <LoadErrorState error={deskError} fallback="Who fills each game and what was asked for could not be loaded." onRetry={() => void again()} />}
      <section aria-labelledby="runs-out" className="space-y-3">
        <DaysTop id="runs-out" list={runningOut(games, desk)} known={Boolean(desk)} goals={goals} onGoals={onGoals} all={emptyGames(games).length === 0 && unknownGames(games).length === 0 && ownGames(shownGames(games)).length > 0 ? ownGames(shownGames(games)).length : undefined} about="" />
        <Calendars few games={games} desk={desk} onOpen={onOpen} onPoint={point} />
      </section>
      <section aria-labelledby="libraries" className="space-y-3">
        <h2 id="libraries" className="font-display text-lg font-semibold text-slate-950">Games without a daily calendar</h2>
        <Libraries games={games.filter((g) => daysOf(g, desk) === null)} desk={desk} onOpen={onOpen} onPoint={point} />
      </section>
      <Panel className="overflow-hidden">
        {desk && asked.length > 0 && <Fold title="What we asked for" says={`${some(asked.length, 'order')}, ${asked.filter(isRunning).length === 0 ? 'all finished' : `${asked.filter(isRunning).length} not finished yet`}`}><AskedList asked={asked} desk={desk} now={now} /></Fold>}
        {lacks.length > 0 && (
          <Fold title={some(lacks.length, 'known gap', 'known gaps')} says="Nothing for you to do today">
            <dl className="space-y-2.5 text-sm">{lacks.map((x) => <div key={x.name}><dt className="font-semibold text-slate-950">{x.name}</dt><dd className="text-slate-700">{listed(x.games)}</dd></div>)}</dl>
          </Fold>
        )}
        <CameOut />
        <WasRead />
        {off.length > 0 && (
          <Fold title={`${n(off.length)} more ${off.length === 1 ? 'game' : 'games'}, hidden from players`} says="Not finished, or switched off">
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">{off.map((g) => <button key={g.key} type="button" onClick={() => onOpen(g.key)} className="min-h-9 rounded text-slate-950 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-brand">{g.name}</button>)}</p>
          </Fold>
        )}
      </Panel>
    </div>
  );
}
