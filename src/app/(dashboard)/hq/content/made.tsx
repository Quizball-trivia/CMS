'use client';

import { useState } from 'react';
import { Check, ChevronRight, Loader2, X } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useHarnessMade } from '@/hooks';
import { formatRelative, formatTbilisi, HQ_TIMEZONE } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessMade, HarnessMadeItem, HarnessMadeState, HarnessMadeStep, HarnessMadeStepKey } from '@/types';
import { EmptyState, errorMessage, Panel, RefreshErrorBanner } from '../hq-ui';
import { aiName } from './agents-team';
import { MarkItem } from './marks';

// HQ → Content: the questions and puzzles the agents wrote on a day, one line each with every step it went through. A
// click opens one: its answer, who did what on which AI, and what each said.

const n = (v: number) => v.toLocaleString('en-US');
const STEPS: ReadonlyArray<{ key: HarnessMadeStepKey; label: string; long: string }> = [
  { key: 'write', label: 'Written', long: 'Written' },
  { key: 'facts', label: 'Facts', long: 'Facts checked' },
  { key: 'quality', label: 'Quality', long: 'Quality judged' },
  { key: 'languages', label: 'Languages', long: 'In 12 languages' },
  { key: 'game', label: 'In game', long: 'In the game' },
];
const STATE: Record<HarnessMadeStep['state'], string> = { done: 'done', now: 'an agent is on it now', waits: 'waits for its turn', out: 'thrown out here', next: 'later', none: 'no such step for this kind' };
export const FILTERS: ReadonlyArray<{ key: HarnessMadeState | null; label: string }> = [
  { key: null, label: 'All' },
  { key: 'moving', label: 'On its way' },
  { key: 'live', label: 'In a game' },
  { key: 'out', label: 'Thrown out' },
  { key: 'person', label: 'Waits for a person' },
];

const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: HQ_TIMEZONE });

function StepMark({ step }: { step: HarnessMadeStep }) {
  switch (step.state) {
    case 'done': return <Check className="h-4 w-4 text-emerald-600" strokeWidth={2.75} aria-hidden />;
    case 'out': return <X className="h-4 w-4 text-red-600" strokeWidth={2.75} aria-hidden />;
    case 'now': return <span className="flex items-center gap-1.5 text-[12px] font-semibold text-emerald-700"><span className="hq-live-dot" aria-hidden />now</span>;
    case 'waits': return <span className="text-[12px] font-medium text-slate-600">{step.key === 'write' ? 'not yet' : 'waits'}</span>;
    case 'none': return <span className="text-[12px] text-slate-400" aria-hidden>–</span>;
    default: return <span className="h-1.5 w-1.5 rounded-full bg-slate-300" aria-hidden />;
  }
}
const label = (key: HarnessMadeStepKey) => STEPS.find((s) => s.key === key)!;

const COLUMNS = 'xl:grid-cols-[2.75rem_minmax(0,1fr)_9.5rem_repeat(2,3.25rem)_3.25rem_4.5rem_3.25rem_1rem]';
function Row({ i, onOpen }: { i: HarnessMadeItem; onOpen: (i: HarnessMadeItem) => void }) {
  return (
    <li className={cn('relative grid items-center gap-x-3 gap-y-1.5 border-t border-slate-100 px-4 py-2.5 first:border-t-0 hover:bg-slate-50', COLUMNS)}>
      <time dateTime={i.at} title={formatTbilisi(i.at)} className="text-[13px] tabular-nums text-slate-500 max-xl:hidden">{clock(i.at)}</time>
      <button type="button" onClick={() => onOpen(i)} className="min-w-0 rounded text-left text-sm font-medium leading-snug text-slate-950 [overflow-wrap:anywhere] after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand xl:line-clamp-2">
        {i.item.title}
      </button>
      <span className="truncate text-[13px] text-slate-600"><span className="tabular-nums xl:hidden">{clock(i.at)}, </span>{i.inKickOff ? `${i.gameName} + Kick Off` : i.gameName}</span>
      <ol className="flex flex-wrap items-center gap-x-4 gap-y-1 xl:contents">
        {i.steps.map((s) => (
          <li key={s.key} title={[s.who, s.says].filter(Boolean).join(': ') || undefined} className={cn('flex items-center gap-1.5 xl:justify-center', (s.state === 'none' || s.state === 'next') && 'max-xl:hidden')}>
            <span className="text-[12px] text-slate-600 xl:sr-only">{label(s.key).label}<span className="sr-only">: {STATE[s.state]}</span></span>
            <StepMark step={s} />
          </li>
        ))}
      </ol>
      <ChevronRight className="h-4 w-4 text-slate-400 max-xl:hidden" aria-hidden />
    </li>
  );
}

const ROW_STATE: Record<HarnessMadeState, [string, string]> = {
  moving: ['On its way', 'bg-slate-100 text-slate-800'], live: ['In a game', 'bg-emerald-50 text-emerald-800'], out: ['Thrown out', 'bg-red-50 text-red-700'], person: ['Waits for a person', 'bg-amber-50 text-amber-900'],
};
export function MadeSheet({ item, now, onClose }: { item: HarnessMadeItem | null; now: number; onClose: () => void }) {
  // The last one stays drawn while the sheet slides out.
  const [last, setLast] = useState<HarnessMadeItem | null>(null);
  if (item && item !== last) setLast(item);
  const i = item ?? last;
  return (
    <Sheet open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto bg-white p-0 data-[state=closed]:duration-150 data-[state=open]:duration-200 motion-reduce:data-[state=closed]:animate-none motion-reduce:data-[state=open]:animate-none sm:max-w-xl">
        {i && (
          <>
            <header className="px-5 pb-5 pt-5 sm:px-6">
              <p className="flex flex-wrap items-center gap-2 pr-8 text-[13px] text-slate-600">
                <span className={cn('rounded px-1.5 py-0.5 text-[12px] font-semibold', ROW_STATE[i.state][1])}>{ROW_STATE[i.state][0]}</span>
                {[i.gameName, ...i.item.tags].join(' · ')}
              </p>
              <SheetTitle className="mt-2 font-display text-xl font-semibold leading-snug text-slate-950 [overflow-wrap:anywhere]">{i.item.title}</SheetTitle>
              <SheetDescription className="sr-only">What it asks and how it was made</SheetDescription>
              <ul className="mt-3 space-y-1 text-sm">
                {i.item.lines.map((l, k) => (
                  <li key={k} className={cn('flex items-start gap-2 [overflow-wrap:anywhere]', l.mark === 'right' ? 'font-semibold text-emerald-800' : l.mark === 'wrong' ? 'text-slate-600' : 'text-slate-800')}>
                    {l.mark === 'right' ? <Check className="mt-0.5 h-4 w-4 shrink-0" aria-label="Right answer" /> : l.mark === 'wrong' ? <span className="w-4 shrink-0" /> : null}
                    {l.text}
                  </li>
                ))}
              </ul>
              {i.item.sources.length > 0 && (
                <p className="mt-3 text-[13px] text-slate-600">
                  Proof: {i.item.sources.slice(0, 3).map((s, k) => (/^https?:\/\//.test(s) ? <a key={s} href={s} target="_blank" rel="noreferrer" className="mr-2 text-sky-700 underline underline-offset-2">page {k + 1}</a> : <span key={s} className="mr-2">{s}</span>))}
                </p>
              )}
              {i.shelf && <MarkItem game={i.game} shelf={i.shelf} item={i.item} maker={i.steps[0]?.who ?? ''} />}
            </header>
            <section className="border-t border-slate-200 px-5 py-5 sm:px-6">
              <h3 className="font-display text-base font-semibold text-slate-950">How it was made</h3>
              <ol className="mt-3">
                {i.steps.filter((s) => s.state !== 'none').map((s, k, all) => (
                  <li key={s.key} className="relative flex gap-3 pb-4 last:pb-0">
                    {k < all.length - 1 && <span aria-hidden className="absolute bottom-0 left-3 top-6 w-px bg-slate-200" />}
                    <span className={cn('relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-white', s.state === 'done' ? 'border-emerald-300' : s.state === 'out' ? 'border-red-300' : 'border-slate-300')}>
                      {s.state === 'done' || s.state === 'out' ? <StepMark step={s} /> : <span className={s.state === 'now' ? 'hq-live-dot' : 'h-1.5 w-1.5 rounded-full bg-slate-400'} aria-hidden />}
                    </span>
                    <div className="min-w-0 text-sm">
                      <p className={cn('font-medium', s.state === 'out' ? 'text-red-700' : s.state === 'next' ? 'text-slate-500' : 'text-slate-950')}>
                        {label(s.key).long}{s.state === 'now' ? ', an agent is on it now' : s.state === 'waits' ? ': waits for its turn' : s.state === 'out' ? ': thrown out' : s.state === 'next' ? ': not yet' : ''}
                      </p>
                      {(s.who || s.at) && <p className="text-[13px] text-slate-600">{[s.who, s.model && aiName(s.model), s.at && formatRelative(s.at, now)].filter(Boolean).join(' · ')}</p>}
                      {s.says && <p className="mt-0.5 text-[13px] leading-snug text-slate-800 [overflow-wrap:anywhere]">{s.says}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Pure: a day as a person says it. */
export function dayName(day: string, today: string): string {
  const back = Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000);
  if (back === 0) return 'Today';
  if (back === 1) return 'Yesterday';
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}
export const todayInGeorgia = (now: number): string => new Date(now + 4 * 3_600_000).toISOString().slice(0, 10);

const dayPart = (day: string, part: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { ...part, timeZone: 'UTC' });
/** Two weeks as columns (one on a phone); a click on one shows its questions. */
export function DayBars({ days, day, today, onDay }: { days: HarnessMade['days']; day: string; today: string; onDay: (day: string) => void }) {
  const all = Array.from({ length: 14 }, (_, i) => new Date(Date.parse(today) - (13 - i) * 86_400_000).toISOString().slice(0, 10)).map((d) => days.find((x) => x.day === d) ?? { day: d, n: 0, live: 0, out: 0 });
  const top = Math.max(1, ...all.map((d) => d.n));
  return (
    <ol className="flex h-32 items-stretch gap-1.5" aria-label="Questions by day">
      {all.map((d, i) => {
        const on = d.day === day;
        return (
          <li key={d.day} className={cn('min-w-0 flex-1', i < 7 && 'max-sm:hidden')}>
            <button type="button" aria-pressed={on} onClick={() => onDay(d.day)} aria-label={`${dayName(d.day, today)}: ${d.n} written, ${d.live} in a game, ${d.out} thrown out`} className={cn('flex h-full w-full flex-col justify-end rounded-md px-1 pb-1 pt-1 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand', on && 'bg-slate-100')}>
              <span className={cn('mb-1 text-center text-[12px] tabular-nums', on ? 'font-semibold text-slate-950' : d.n ? 'text-slate-600' : 'text-slate-400')}>{n(d.n)}</span>
              <span className="mx-auto flex w-full max-w-8 flex-col gap-[2px] overflow-hidden rounded-t" style={{ height: `${(62 * d.n) / top}%` }} aria-hidden>
                <span className="bg-red-400" style={{ flexGrow: d.out }} />
                <span className="bg-sky-400" style={{ flexGrow: Math.max(0, d.n - d.live - d.out) }} />
                <span className="bg-emerald-600" style={{ flexGrow: d.live }} />
              </span>
              <span className={cn('mt-1 truncate text-center text-[11px]', on ? 'font-semibold text-slate-950' : 'text-slate-500')}>{d.day === today ? 'Today' : <><span className="sm:hidden">{dayPart(d.day, { weekday: 'short' })}</span><span className="max-sm:hidden">{dayPart(d.day, { day: 'numeric', month: 'short' })}</span></>}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export interface MadeFilter { day?: string; state?: HarnessMadeState; game?: string }

export function MadeFilters({ data, filter, onFilter }: { data: HarnessMade | undefined; filter: MadeFilter; onFilter: (next: MadeFilter) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Which questions" className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => {
          const count = data?.counts[f.key ?? 'all'];
          const on = (filter.state ?? null) === f.key;
          if (f.key === 'person' && !count && !on) return null;
          return (
            <button key={f.label} type="button" aria-pressed={on} onClick={() => onFilter({ ...filter, state: f.key ?? undefined })} className={cn('h-9 rounded-lg border px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand', on ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400')}>
              {f.label}{count !== undefined && <span className={cn('ml-1.5 tabular-nums', on ? 'text-white/75' : 'text-slate-500')}>{n(count)}</span>}
            </button>
          );
        })}
      </div>
      <select aria-label="Game" value={filter.game ?? ''} onChange={(e) => onFilter({ ...filter, game: e.target.value || undefined })} className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-900 focus-visible:outline-2 focus-visible:outline-brand">
        <option value="">Every game</option>
        {(data?.games ?? []).map((g) => <option key={g.key} value={g.key}>{g.name} ({n(g.n)})</option>)}
      </select>
    </div>
  );
}

/** `most`: only the first ones, with a way to the rest (`onAll`). */
export function MadeList({ filter, now, most, onAll }: { filter: MadeFilter; now: number; most?: number; onAll?: () => void }) {
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage, isPlaceholderData } = useHarnessMade(filter);
  const [open, setOpen] = useState<HarnessMadeItem | null>(null);
  if (!data) {
    return error ? <RefreshErrorBanner>{errorMessage(error, 'The questions could not be loaded.')} <button type="button" onClick={() => void refetch()} className="font-semibold underline">Try again</button></RefreshErrorBanner>
      : <p className="flex items-center gap-2 py-6 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" /> Loading…</p>;
  }
  const items = data.pages.flatMap((p) => p.items);
  // A page read a moment later can hold a question the page before it had already.
  const list = [...new Map(items.map((i) => [i.id, i])).values()].slice(0, most);
  const total = data.pages[0]!.total;
  // The marks of a question change under an open sheet.
  const shown = open && (items.find((i) => i.id === open.id) ?? open);
  return (
    <>
      <Panel className={cn('overflow-hidden transition-opacity', isPlaceholderData && 'opacity-60')}>
        {list.length === 0 ? <EmptyState className="px-4 py-5">{filter.state || filter.game ? 'None like this on that day.' : 'The agents wrote nothing on that day.'}</EmptyState> : (
          <>
            <div aria-hidden className={cn('hidden gap-x-3 border-b border-slate-200 px-4 py-2 text-[12px] font-medium text-slate-600 xl:grid', COLUMNS)}>
              <span>At</span><span>Question</span><span>Game</span>{STEPS.map((s) => <span key={s.key} className="text-center">{s.label}</span>)}
            </div>
            <ul>{list.map((i) => <Row key={i.id} i={i} onOpen={setOpen} />)}</ul>
          </>
        )}
        {most !== undefined ? (
          total > list.length && <button type="button" onClick={onAll} className="w-full border-t border-slate-200 px-4 py-3 text-left text-sm font-medium text-slate-950 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">See all {n(total)}</button>
        ) : hasNextPage && (
          <button type="button" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()} className="flex w-full items-center gap-2 border-t border-slate-200 px-4 py-3 text-left text-sm font-medium text-slate-950 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
            {isFetchingNextPage && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}Show more, {n(total - list.length)} left
          </button>
        )}
      </Panel>
      <MadeSheet item={shown} now={now} onClose={() => setOpen(null)} />
    </>
  );
}
