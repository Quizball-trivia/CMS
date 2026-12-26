'use client';

import { useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useHarnessMade, useHarnessMadeTexts } from '@/hooks';
import { formatRelative, formatTbilisi, HQ_TIMEZONE } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessMade, HarnessMadeItem, HarnessMadeState, HarnessMadeStep, HarnessMadeStepKey } from '@/types';
import { EmptyState, errorMessage, LoadErrorState, Panel, RefreshErrorBanner } from '../hq-ui';
import { aiName } from './agents-team';
import { FilledGameList, FilledStrip, Loading, useOtherGames, type OtherGames } from './filled';
import { MarkItem } from './marks';
import { LANGUAGES } from './plain';
import { LanguagePicker } from './questions';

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

/** Pure: how a step went, after its name. A question that waits for a person was stopped there, not thrown out. */
export const stepWord = (s: Pick<HarnessMadeStep, 'state'>, of: HarnessMadeState): string =>
  ({ done: '', none: '', now: ', an agent is on it now', waits: of === 'person' ? ': never finished' : ': waits for its turn', out: of === 'person' ? ': did not pass' : ': thrown out', next: ': not yet' })[s.state];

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
function Row({ i, onOpen }: { i: HarnessMadeItem; onOpen: () => void }) {
  return (
    <li className={cn('relative grid items-center gap-x-3 gap-y-1.5 border-t border-slate-100 px-4 py-2.5 first:border-t-0 hover:bg-slate-50', COLUMNS)}>
      <time dateTime={i.at} title={formatTbilisi(i.at)} className="text-[13px] tabular-nums text-slate-500 max-xl:hidden">{clock(i.at)}</time>
      <button type="button" onClick={onOpen} className="min-w-0 rounded text-left text-sm font-medium leading-snug text-slate-950 [overflow-wrap:anywhere] after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand xl:line-clamp-2">
        {i.item.title}
      </button>
      <span className="truncate text-[13px] text-slate-600"><span className="tabular-nums xl:hidden">{clock(i.at)}, </span>{i.gameName}</span>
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
const NAV = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand aria-disabled:text-slate-300 aria-disabled:hover:bg-transparent';

/** One question in a window: what it asks, its answer, Good or Bad, and who did what. The arrows walk through the list. */
export function MadeWindow({ item, now, place, lang, onLang, onBack, onNext, onClose }: { item: HarnessMadeItem | null; now: number; /** "3 of 45" */ place: string; /** Kept while walking through the list, so one language can be read from end to end. */ lang: string; onLang: (lang: string) => void; onBack?: () => void; onNext?: () => void; onClose: () => void }) {
  // The last one stays drawn while the window fades out.
  const [last, setLast] = useState<HarnessMadeItem | null>(null);
  if (item && item !== last) setLast(item);
  const i = item ?? last;
  // Only questions of the bank come apart in their languages, once the translators are through.
  const inAll = i?.id.startsWith('bank:') && i.steps.some((s) => s.key === 'languages' && s.state === 'done') ? i.id.slice(5) : null;
  const { data, isLoading } = useHarnessMadeTexts(item ? inAll : null);
  const text = inAll ? data?.texts[lang] : undefined;
  const other = inAll && lang !== 'en' ? LANGUAGES.find((l) => l.code === lang)?.label : undefined;
  const { title, lines } = text ?? i?.item ?? { title: '', lines: [] };
  const boxes = lines.filter((l) => l.mark);
  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        // From the top, so the arrows stay under the hand when a longer question comes.
        className="top-10 flex max-h-[calc(100dvh-3.5rem)] translate-y-0 flex-col gap-0 overflow-hidden bg-white p-0 sm:top-[9dvh] sm:max-h-[84dvh] sm:max-w-2xl"
        onKeyDown={(e) => {
          if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
          if (e.key === 'ArrowLeft') onBack?.();
          if (e.key === 'ArrowRight') onNext?.();
        }}
      >
        {i && (
          <>
            <div className="flex items-center gap-1 border-b border-slate-200 py-2 pl-5 pr-3 sm:pl-6">
              <p className="mr-auto flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-600">
                <span className={cn('rounded px-1.5 py-0.5 text-[12px] font-semibold', ROW_STATE[i.state][1])}>{ROW_STATE[i.state][0]}</span>
                {i.gameName}
              </p>
              <button type="button" aria-label="The question before" aria-disabled={!onBack} onClick={() => onBack?.()} className={NAV}><ChevronLeft className="h-4 w-4" aria-hidden /></button>
              <span className="whitespace-nowrap text-[13px] tabular-nums text-slate-600">{place}</span>
              <button type="button" aria-label="The next question" aria-disabled={!onNext} onClick={() => onNext?.()} className={NAV}><ChevronRight className="h-4 w-4" aria-hidden /></button>
              <DialogClose aria-label="Close" className={cn(NAV, 'ml-1')}><X className="h-4 w-4" aria-hidden /></DialogClose>
            </div>
            {/* By its question: a half-written note or a scroll never moves on to the next one. */}
            <div key={i.id} className="min-h-0 overflow-y-auto overscroll-contain">
              <div className="px-5 pb-5 pt-4 sm:px-6">
                {inAll && <div className="mb-3"><LanguagePicker value={lang} onChange={onLang} /></div>}
                {i.item.tags.length > 0 && <p className="text-[13px] text-slate-600">{i.item.tags.join(' · ')}</p>}
                {other && !text && <p role="status" className="mt-1 text-[13px] text-amber-800">{isLoading ? `Loading ${other}…` : data ? `Not written in ${other}. This is the English one.` : `${other} could not be loaded. This is the English one.`}</p>}
                <div dir={text && lang === 'ar' ? 'rtl' : undefined}>
                  <DialogTitle className="mt-1 font-display text-xl font-semibold leading-snug text-slate-950 [overflow-wrap:anywhere]">{title}</DialogTitle>
                  <DialogDescription className="sr-only">What it asks and how it was made</DialogDescription>
                  {boxes.length > 0 && (
                    <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                      {boxes.map((l, k) => (
                        <li key={k} className={cn('flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[15px] leading-snug [overflow-wrap:anywhere]', l.mark === 'right' ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900' : 'border-slate-200 text-slate-800')}>
                          {l.mark === 'right' && <Check className="mt-0.5 h-4 w-4 shrink-0" aria-label="Right answer" />}
                          {l.text}
                        </li>
                      ))}
                    </ul>
                  )}
                  {lines.some((l) => !l.mark) && (
                    <ul className="mt-3 space-y-1 text-sm text-slate-800">
                      {lines.filter((l) => !l.mark).map((l, k) => <li key={k} className="[overflow-wrap:anywhere]">{l.text}</li>)}
                    </ul>
                  )}
                  {text?.note && <p className="mt-3 text-sm leading-relaxed text-slate-700 [overflow-wrap:anywhere]">{text.note}</p>}
                </div>
                {i.item.sources.length > 0 && (
                  <p className="mt-3 text-[13px] text-slate-600">
                    Proof: {i.item.sources.slice(0, 3).map((s, k) => (/^https?:\/\//.test(s) ? <a key={s} href={s} target="_blank" rel="noreferrer" className="mr-2 text-sky-700 underline underline-offset-2">page {k + 1}</a> : <span key={s} className="mr-2">{s}</span>))}
                  </p>
                )}
                {i.shelf && <div className="pt-2"><MarkItem game={i.game} shelf={i.shelf} item={i.item} maker={i.steps[0]?.who ?? ''} /></div>}
              </div>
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
                          {label(s.key).long}{stepWord(s, i.state)}
                        </p>
                        {(s.who || s.at) && <p className="text-[13px] text-slate-600">{[s.who, s.model && aiName(s.model), s.at && formatRelative(s.at, now)].filter(Boolean).join(' · ')}</p>}
                        {s.says && <p className="mt-0.5 text-[13px] leading-snug text-slate-800 [overflow-wrap:anywhere]">{s.says}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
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

/** Which game: at the head of its column on a wide screen, with the other filters on a small one. */
function GameSelect({ games, others, filter, onFilter, className }: { games: HarnessMade['games']; others: OtherGames; filter: MadeFilter; onFilter: (next: MadeFilter) => void; className?: string }) {
  const { game } = filter;
  return (
    <span className={cn('relative inline-flex min-w-0 items-center focus-within:outline-2 focus-within:outline-brand', className)}>
      <select aria-label="Game" value={game ?? ''} onChange={(e) => { const next = others.same.find((g) => g.key === e.target.value)?.as ?? (e.target.value || undefined); onFilter({ ...filter, game: next, ...([...others.filled, ...others.quiet].some((g) => g.key === next) && { state: undefined }) }); }} className="w-full min-w-0 cursor-pointer appearance-none truncate bg-transparent pr-7 outline-none">
        <option value="">Every game</option>
        {/* Chosen before the other games were read. */}
        {game && ![...games, ...others.filled, ...others.quiet].some((g) => g.key === game) && <option value={game}>{game.replaceAll('-', ' ')} (0)</option>}
        {games.length > 0 && <optgroup label="Written by agents">{games.map((g) => <option key={g.key} value={g.key}>{g.name} ({n(g.n)})</option>)}</optgroup>}
        {others.filled.length > 0 && <optgroup label="Also added that day">{others.filled.map((g) => <option key={g.key} value={g.key}>{g.name} ({n(g.n ?? 0)} {g.unit[g.n === 1 ? 0 : 1]})</option>)}</optgroup>}
        {others.quiet.length > 0 && <optgroup label="Other games">{others.quiet.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}</optgroup>}
        {others.same.length > 0 && <optgroup label="Ask another game’s questions">{others.same.map((g) => <option key={g.key} value={g.key}>{g.name}: same as {g.asName}</option>)}</optgroup>}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-slate-500" aria-hidden />
    </span>
  );
}

export function MadeFilters({ data, filter, onFilter }: { data: HarnessMade | undefined; filter: MadeFilter; onFilter: (next: MadeFilter) => void }) {
  const others = useOtherGames(data);
  // How far a question is, is known only of what the agents write.
  const steps = ![...others.filled, ...others.quiet].some((g) => g.key === filter.game);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {steps && <div role="group" aria-label="Which questions" className="flex flex-wrap gap-1.5">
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
      </div>}
      <GameSelect games={data?.games ?? []} others={others} filter={filter} onFilter={onFilter} className="h-9 rounded-lg border border-slate-200 bg-white pl-2.5 text-[13px] text-slate-900 xl:hidden" />
    </div>
  );
}

/** `most`: only the first ones, with a way to the rest (`onAll`). `onGame`: opens the page of a game. */
export function MadeList({ filter, onFilter, now, most, onAll, onGame }: { filter: MadeFilter; onFilter: (next: MadeFilter) => void; now: number; most?: number; onAll?: () => void; onGame: (game: string) => void }) {
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage, isPlaceholderData } = useHarnessMade(filter);
  const [open, setOpen] = useState<{ item: HarnessMadeItem; at: number } | null>(null);
  const [lang, setLang] = useState('en');
  const others = useOtherGames(data?.pages[0]);
  if (!data) {
    return error ? <RefreshErrorBanner>{errorMessage(error, 'The questions could not be loaded.')} <button type="button" onClick={() => void refetch()} className="font-semibold underline">Try again</button></RefreshErrorBanner>
      : <p className="flex items-center gap-2 py-6 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" /> Loading…</p>;
  }
  const items = data.pages.flatMap((p) => p.items);
  // A page read a moment later can hold a question the page before it had already.
  const list = [...new Map(items.map((i) => [i.id, i])).values()].slice(0, most);
  const total = data.pages[0]!.total;
  const { day } = data.pages[0]!;
  const today = todayInGeorgia(now);
  const byProgram = [...others.filled, ...others.quiet].find((g) => g.key === filter.game);
  // The marks of a question change under an open window, and the question itself can leave the list (a step further, a
  // filter): then the one that took its place is next.
  const at = open ? list.findIndex((i) => i.id === open.item.id) : -1;
  // Where it stands now, for when it leaves the list later.
  if (open && at >= 0 && at !== open.at) setOpen({ ...open, at });
  const shown = at >= 0 ? list[at]! : (open?.item ?? null);
  const before = at >= 0 ? at - 1 : (open?.at ?? 0) - 1;
  const after = at >= 0 ? at + 1 : (open?.at ?? 0);
  const go = (to: number) => {
    setOpen({ item: list[to]!, at: to });
    if (most === undefined && hasNextPage && !isFetchingNextPage && to > list.length - 6) void fetchNextPage();
  };
  return (
    <>
      <Panel className={cn('overflow-hidden transition-opacity', isPlaceholderData && 'opacity-60')}>
        <div className={cn('hidden items-center gap-x-3 border-b border-slate-200 px-4 py-1.5 text-[12px] font-medium text-slate-600 xl:grid', COLUMNS)}>
          <span aria-hidden>At</span><span aria-hidden>Question</span>
          <GameSelect games={data.pages[0]!.games} others={others} filter={filter} onFilter={onFilter} className={cn('-ml-2 h-7 rounded-md pl-2 hover:bg-slate-100', filter.game ? 'bg-slate-100 font-semibold text-slate-950' : 'text-slate-700')} />
          {!byProgram && STEPS.map((s) => <span key={s.key} aria-hidden className="text-center">{s.label}</span>)}
        </div>
        {byProgram ? <FilledGameList key={byProgram.key} game={byProgram.key} added={byProgram.n} when={day === today ? 'today' : `on ${dayName(day, today)}`} now={now} most={most} onGame={onGame} />
          : filter.game && !others.known && !data.pages[0]!.games.some((g) => g.key === filter.game) ? (others.error ? <LoadErrorState error={others.error} fallback="This game could not be loaded" onRetry={others.retry} /> : <Loading />)
          : list.length === 0 ? <EmptyState className="px-4 py-5">{filter.state || filter.game ? 'None like this on that day.' : 'The agents wrote nothing on that day.'}</EmptyState>
          : <ul>{list.map((i, k) => <Row key={i.id} i={i} onOpen={() => go(k)} />)}</ul>}
        {byProgram ? null : most !== undefined ? (
          total > list.length && <button type="button" onClick={onAll} className="w-full border-t border-slate-200 px-4 py-3 text-left text-sm font-medium text-slate-950 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">See all {n(total)}</button>
        ) : hasNextPage && (
          <button type="button" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()} className="flex w-full items-center gap-2 border-t border-slate-200 px-4 py-3 text-left text-sm font-medium text-slate-950 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
            {isFetchingNextPage && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}Show more, {n(total - list.length)} left
          </button>
        )}
      </Panel>
      {!filter.game && !filter.state && <FilledStrip games={others.filled} onPick={(game) => onFilter({ ...filter, game })} />}
      <MadeWindow
        item={shown} now={now} lang={lang} onLang={setLang} place={at >= 0 ? `${n(at + 1)} of ${n(most === undefined ? total : list.length)}` : ''}
        onBack={open && list[before] ? () => go(before) : undefined} onNext={open && list[after] ? () => go(after) : undefined}
        onClose={() => setOpen(null)}
      />
    </>
  );
}
