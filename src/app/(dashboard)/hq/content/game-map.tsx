'use client';

import { Fragment, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHarnessContentDay, useHarnessContentMap } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HarnessContentGame, HarnessContentMap, HarnessDayState } from '@/types';
import { EmptyState, errorMessage, HQ_LABEL, Panel, RefreshErrorBanner, Stat } from '../hq-ui';

// The front of HQ → Content: every game on the site as a row, with what it runs on, whether its content is made in
// HQ, and its next days as a calendar. A day opens beside the table and says what players get on it.
//
// The page tracks one goal: every game's content made in HQ by agents. A game still loaded by hand says so.

const GROUPS: Array<{ key: HarnessContentGame['group']; label: string }> = [
  { key: 'match', label: 'Matches' },
  { key: 'daily', label: 'Daily: one puzzle a day for everyone' },
  { key: 'party', label: 'Party games' },
  { key: 'live', label: 'Live' },
  { key: 'solo', label: 'Solo' },
  { key: 'partner', label: 'Partners' },
];
const CHIP: Record<HarnessContentGame['group'], string> = { match: 'Matches', daily: 'Daily', party: 'Party', live: 'Live', solo: 'Solo', partner: 'Partners' };

const STATE: Record<HarnessDayState, { label: string; cell: string; mark: string }> = {
  live: { label: 'Live today', cell: 'bg-brand text-ink', mark: 'Live' },
  ready: { label: 'Ready', cell: 'bg-emerald-200 text-emerald-900', mark: '' },
  waiting: { label: 'Waits for you', cell: 'bg-sky-200 text-sky-900', mark: 'You' },
  making: { label: 'Agents are making it', cell: 'bg-amber-200 text-amber-900', mark: '…' },
  none: { label: 'Nothing yet', cell: 'bg-red-200 text-red-900', mark: '—' },
  off: { label: 'Not that day', cell: 'bg-slate-100 text-slate-500', mark: '' },
};

const at = (day: string) => new Date(`${day}T00:00:00Z`);
const weekday = (day: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(at(day));
const dayOfMonth = (day: string) => at(day).getUTCDate();
export const longDay = (day: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(at(day));
const daysApart = (from: string, to: string) => Math.round((at(to).getTime() - at(from).getTime()) / 86_400_000);

/** Pure: when a day is, said from today. */
export function fromToday(today: string, day: string): string {
  const n = daysApart(today, day);
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;
}

/** Pure: how much a game has left, and how worried to be. A weekly show and a pool are never "short". */
export function leftOf(g: HarnessContentGame): { text: string; tone: 'bad' | 'warn' | 'good' | 'quiet' } {
  if (!g.calendar) return { text: 'pool', tone: 'quiet' };
  if (g.group === 'live') {
    const next = g.calendar.cells.find((c) => c.state !== 'off');
    return next ? { text: `Next: ${STATE[next.state].label.toLowerCase()}`, tone: next.state === 'none' ? 'bad' : next.state === 'waiting' ? 'warn' : 'good' } : { text: 'No show soon', tone: 'quiet' };
  }
  const n = g.calendar.daysLeft;
  return { text: n === 1 ? '1 day' : `${n} days`, tone: n < 14 ? 'bad' : n < 30 ? 'warn' : 'good' };
}

/** Pure: games with a calendar that have under two weeks of days left. */
export const runningShort = (m: HarnessContentMap) => m.games.filter((g) => g.calendar && g.group !== 'live' && g.calendar.daysLeft < 14);

const TONE = { bad: 'text-red-700', warn: 'text-amber-700', good: 'text-emerald-700', quiet: 'text-slate-500' } as const;

function MadePill({ madeIn }: { madeIn: HarnessContentGame['madeIn'] }) {
  return (
    <span className={cn('inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold', madeIn === 'hq' ? 'bg-brand-soft text-brand-deep' : 'bg-amber-100 text-amber-900')}>
      {madeIn === 'hq' ? 'In HQ' : 'Coming to HQ'}
    </span>
  );
}

interface Picked {
  game: string;
  day: string;
}

function DayPanel({ map, picked, onOpenTab }: { map: HarnessContentMap; picked: Picked | null; onOpenTab: (tab: 'runway' | 'show') => void }) {
  const game = picked ? map.games.find((g) => g.key === picked.game) : undefined;
  const cell = game?.calendar?.cells.find((c) => c.day === picked?.day);
  const isShow = game?.group === 'live';
  const readable = Boolean(game && cell && !isShow && cell.state !== 'off');
  const day = useHarnessContentDay(readable ? game!.key : null, readable ? cell!.day : null, readable ? cell!.state : null);
  if (!game || !cell) {
    return (
      <Panel as="section" aria-label="The day you picked" className="space-y-2 px-5 py-5">
        <div className={HQ_LABEL}>A day</div>
        <p className="text-sm text-slate-600">Pick a day in the table to see what players get on it.</p>
      </Panel>
    );
  }
  const s = STATE[cell.state];
  return (
    <Panel as="section" aria-label="The day you picked" className="space-y-3 px-5 py-5">
      <div className={HQ_LABEL}>
        {longDay(cell.day)} · {fromToday(map.today, cell.day)}
      </div>
      <h3 className="font-display text-xl font-semibold text-slate-950">{game.name}</h3>
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', s.cell)}>{s.label}</span>
        <MadePill madeIn={game.madeIn} />
      </div>
      {cell.state === 'off' ? (
        <p className="text-sm text-slate-700">{isShow ? 'The show is on Mondays.' : 'The game’s calendar ends before this day.'}</p>
      ) : isShow ? (
        <>
          <p className="text-sm text-slate-700">
            {cell.state === 'waiting'
              ? 'The pack is made and checked. It is used only after someone approves it.'
              : cell.state === 'making'
                ? 'The pack is being checked.'
                : cell.state === 'none'
                  ? 'No pack has been made for this show yet.'
                  : 'The pack is approved and loaded for the show.'}
          </p>
          <Button size="sm" onClick={() => onOpenTab('show')}>
            Open the Monday show
          </Button>
        </>
      ) : day.isLoading ? (
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Reading the day…
        </p>
      ) : day.error ? (
        <p className="text-sm text-red-700">{errorMessage(day.error, 'Could not read this day')}</p>
      ) : day.data && !day.data.stored ? (
        <p className="text-sm text-slate-700">
          {cell.state === 'making' ? 'Agents are writing and checking this day now.' : 'Nothing is stored for this day yet. Players get no new board that day until one is stored.'}
        </p>
      ) : day.data ? (
        <>
          <div>
            <div className={HQ_LABEL}>What players get{day.data.number ? ` · day ${day.data.number.toLocaleString('en-US')}` : ''}</div>
            {day.data.title && <p className="mt-1.5 text-[15px] font-semibold text-slate-950">{day.data.title}</p>}
            <ol className="mt-1.5 list-decimal space-y-0.5 pl-5 text-sm leading-relaxed text-slate-700">
              {day.data.items.map((item, i) => (
                <li key={`${i}-${item}`}>{item}</li>
              ))}
            </ol>
          </div>
          <p className="text-[13px] text-slate-600">
            {day.data.languages.length > 0 ? `Written in ${day.data.languages.length} languages: ${day.data.languages.join(', ')}.` : 'This day has no text of its own to translate.'}
          </p>
        </>
      ) : null}
      {game.madeIn === 'hq' && game.group === 'daily' && (
        <Button size="sm" variant="outline" onClick={() => onOpenTab('runway')}>
          Open the Day Builder
        </Button>
      )}
      <div className="border-t border-slate-100 pt-3 text-[13px] leading-relaxed text-slate-600">
        <p>
          <b className="text-slate-800">Runs on:</b> {game.content}.
        </p>
        <p>
          <b className="text-slate-800">Made by:</b> {game.how}.
        </p>
        {game.shares.length > 0 && (
          <p>
            <b className="text-slate-800">Shares with:</b> {game.shares.join(', ')}.
          </p>
        )}
      </div>
    </Panel>
  );
}

export function GameMap({ onOpenTab }: { onOpenTab: (tab: 'runway' | 'show') => void }) {
  const [span, setSpan] = useState<14 | 30>(14);
  const [kind, setKind] = useState<HarnessContentGame['group'] | 'all'>('all');
  const [picked, setPicked] = useState<Picked | null>(null);
  const q = useHarnessContentMap(span);
  const map = q.data;
  if (!map) {
    return q.error ? (
      <EmptyState>{errorMessage(q.error, 'Could not load the games and their days')}</EmptyState>
    ) : (
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading the games and their days…
      </p>
    );
  }
  const short = runningShort(map);
  const byHand = map.games.length - map.madeInHq;
  const kinds = GROUPS.filter((g) => map.games.some((x) => x.group === g.key));
  const shown = GROUPS.filter((g) => kind === 'all' || kind === g.key)
    .map((g) => ({ ...g, games: map.games.filter((x) => x.group === g.key) }))
    .filter((g) => g.games.length > 0);
  const columns = map.days.length + 3;

  return (
    <div className="space-y-5">
      {/* A failed refresh keeps the last picture on screen; say so, so nobody acts on old days. */}
      {q.error && <RefreshErrorBanner />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Panel>
          <Stat label="Made in HQ" value={`${map.madeInHq} of ${map.games.length}`} hint={byHand === 0 ? 'every game' : `${byHand} still loaded by hand`} />
          <div className="mx-4 mb-3 h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden>
            <div className="h-full rounded-full bg-brand" style={{ width: `${Math.round((map.madeInHq / Math.max(1, map.games.length)) * 100)}%` }} />
          </div>
        </Panel>
        <Panel>
          <Stat
            label="Running short"
            value={short.length}
            tone={short.length > 0 ? 'attention' : 'good'}
            hint={short.length > 0 ? short.map((g) => `${g.name} (${g.calendar!.daysLeft})`).join(', ') : 'every daily game has two weeks or more'}
          />
        </Panel>
        <Panel>
          <Stat label="Games on the site" value={map.games.length} hint="beta included, retired left out" />
        </Panel>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Kind of game" className="flex flex-wrap gap-1.5">
          {[{ key: 'all' as const, label: 'All games' }, ...kinds.map((k) => ({ key: k.key, label: CHIP[k.key] }))].map((k) => (
            <button
              key={k.key}
              type="button"
              aria-pressed={kind === k.key}
              onClick={() => setKind(k.key)}
              className={cn('min-h-10 rounded-full border px-3.5 text-sm font-semibold transition-colors', kind === k.key ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400')}
            >
              {k.label}
            </button>
          ))}
        </div>
        <div role="group" aria-label="How many days" className="flex gap-1.5">
          {([14, 30] as const).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={span === n}
              onClick={() => setSpan(n)}
              className={cn('min-h-10 rounded-lg border px-3 text-sm font-semibold', span === n ? 'border-brand-deep bg-brand-soft text-brand-deep' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400')}
            >
              {n} days
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <Panel className="min-w-0 flex-[999_1_640px] overflow-x-auto">
          <table className="w-full border-separate border-spacing-x-0.5 border-spacing-y-1 p-2">
            <thead>
              <tr>
                <th scope="col" className={cn(HQ_LABEL, 'px-2.5 py-1.5 text-left')}>
                  Game
                </th>
                <th scope="col" className={cn(HQ_LABEL, 'px-2 py-1.5 text-left')}>
                  Made
                </th>
                {map.days.map((d) => (
                  <th key={d} scope="col" className={cn('px-0.5 py-1.5 text-center text-[10.5px] font-semibold leading-tight', d === map.today ? 'text-brand-deep' : 'text-slate-600')}>
                    {weekday(d)}
                    <br />
                    {dayOfMonth(d)}
                  </th>
                ))}
                <th scope="col" className={cn(HQ_LABEL, 'px-2.5 py-1.5 text-right')}>
                  Left
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((group) => (
                <Fragment key={group.key}>
                  <tr>
                    <th scope="colgroup" colSpan={columns} className="px-2.5 pb-0.5 pt-3 text-left text-[11.5px] font-semibold uppercase tracking-[0.08em] text-slate-700">
                      {group.label}
                    </th>
                  </tr>
                  {group.games.map((g) => {
                    const left = leftOf(g);
                    return (
                      <tr key={g.key}>
                        <th scope="row" className="whitespace-nowrap px-2.5 py-1 text-left align-middle font-normal">
                          <span className="text-sm font-semibold text-slate-950">{g.name}</span>
                          {g.ranked && <span className="ml-1.5 rounded-full bg-slate-950 px-2 py-0.5 text-[10.5px] font-semibold text-white">Ranked</span>}
                          {g.state === 'beta' && <span className="ml-1.5 rounded-full bg-violet-100 px-2 py-0.5 text-[10.5px] font-semibold text-violet-800">Beta</span>}
                          {g.state === 'paused' && <span className="ml-1.5 rounded-full bg-slate-200 px-2 py-0.5 text-[10.5px] font-semibold text-slate-700">Paused</span>}
                          <span className="block max-w-[15rem] truncate text-xs text-slate-600" title={g.content}>
                            {g.content}
                          </span>
                        </th>
                        <td className="px-2 py-1 align-middle">
                          <MadePill madeIn={g.madeIn} />
                        </td>
                        {g.calendar ? (
                          g.calendar.cells.map((c) => {
                            const on = picked?.game === g.key && picked.day === c.day;
                            return (
                              <td key={c.day} className="p-0">
                                <button
                                  type="button"
                                  aria-pressed={on}
                                  aria-label={`${g.name}, ${longDay(c.day)}: ${STATE[c.state].label}`}
                                  onClick={() => setPicked({ game: g.key, day: c.day })}
                                  className={cn('block h-10 w-full min-w-[26px] rounded-md border-2 text-[10.5px] font-semibold', STATE[c.state].cell, on ? 'border-slate-950' : 'border-transparent hover:border-slate-400')}
                                >
                                  {map.days.length > 14 && c.state !== 'live' ? '' : STATE[c.state].mark}
                                </button>
                              </td>
                            );
                          })
                        ) : (
                          <td colSpan={map.days.length} className="px-0.5 py-0">
                            <div className="flex h-10 items-center rounded-md bg-slate-100 px-3 text-[12.5px] text-slate-600">{g.pool}</div>
                          </td>
                        )}
                        <td className={cn('whitespace-nowrap px-2.5 py-1 text-right align-middle text-[13px] font-semibold tabular-nums', TONE[left.tone])}>{left.text}</td>
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 px-4 pb-4 pt-1 text-[12.5px] text-slate-700">
            {(Object.keys(STATE) as HarnessDayState[]).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <i aria-hidden className={cn('inline-block h-3.5 w-3.5 rounded', STATE[k].cell)} />
                {STATE[k].label}
              </span>
            ))}
          </div>
        </Panel>

        <div className="min-w-0 flex-[1_1_300px] lg:sticky lg:top-4">
          <DayPanel map={map} picked={picked} onOpenTab={onOpenTab} />
        </div>
      </div>
      <p className="text-[13px] text-slate-600">A day starts at midnight in Buenos Aires, when every daily game turns over.</p>
    </div>
  );
}
