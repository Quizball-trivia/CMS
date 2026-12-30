'use client';

import { useState, type ReactNode } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Loader2, RotateCcw, Trash2, TriangleAlert, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useHarnessGameLines, useHarnessMade, useHarnessMadeTexts } from '@/hooks';
import { formatRelative, formatTbilisi, HQ_TIMEZONE } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import { questionsService } from '@/services';
import type { HarnessMade, HarnessMadeItem, HarnessMadeState, HarnessMadeStep, HarnessMadeStepKey } from '@/types';
import { EmptyState, errorMessage, LoadErrorState, Panel, RefreshErrorBanner } from '../hq-ui';
import { agentName, aiName } from './agents-team';
import { FilledGameList, FilledStrip, Loading, useOtherGames, type OtherGames } from './filled';
import { badDoes } from './mark-does';
import { MarkItem } from './marks';
import { Fold } from './fold';
import { LANGUAGES } from './plain';
import { playName } from './play';
import { kickOffWaiting, newToday, shortDay, some, takenIn, writtenIn, writtenWord } from './numbers';
import { sayMatch } from './say-match';
import { FixBadge } from './top';
import type { FixMark } from './who-fixes';

// HQ → Content: the questions and puzzles the agents wrote on a day, one line each with every step it went through. A
// click opens one: its answer, who did what on which AI, and what each said.

const n = (v: number) => v.toLocaleString('en-US');
const STEPS: ReadonlyArray<{ key: HarnessMadeStepKey; label: string; long: string }> = [
  { key: 'write', label: 'Written', long: 'Written' },
  { key: 'quality', label: 'Quality', long: 'Quality checked' },
  { key: 'facts', label: 'Facts', long: 'Facts checked' },
  { key: 'languages', label: 'Languages', long: 'Translated into 12 languages' },
  { key: 'game', label: 'In game', long: 'Live in the game' },
];
export const FILTERS: ReadonlyArray<{ key: HarnessMadeState | null; label: string }> = [
  { key: 'live', label: 'Passed' },
  { key: 'moving', label: 'On the way' },
  { key: 'out', label: 'Removed' },
  { key: 'person', label: 'Waits for a person' },
  { key: null, label: 'All' },
];

/** What one item of a game is, where it is no question. */
const ITEMS: Readonly<Record<string, readonly [string, string]>> = { pistas: ['footballer', 'footballers'], minuto: ['goal', 'goals'] };
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: HQ_TIMEZONE });

/** The questions of one day of one game, closed until somebody wants to read them. */
function DayRow({ items, day, open: goesOn, children }: { items: HarnessMadeItem[]; day: string; /** More of this day may come. */ open?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const first = items[0]!;
  const game = playName({ key: first.game, name: first.gameName });
  return (
    <>
      <li className={cn('relative grid items-center gap-x-3 gap-y-1.5 border-t border-slate-100 px-4 py-2.5 first:border-t-0 hover:bg-slate-50 max-xl:pr-9', COLUMNS)}>
        <time dateTime={first.at} title={formatTbilisi(first.at)} className="text-[13px] tabular-nums text-slate-500 max-xl:hidden">{clock(first.at)}</time>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-w-0 rounded text-left text-sm font-medium leading-snug text-slate-950 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand"><span className="xl:hidden">{game}: </span>{`${items.length} ${goesOn ? 'or more ' : ''}`}{ITEMS[first.game]?.[1] ?? 'questions'} for {day}</button>
        <span className="text-[13px] text-slate-600 max-xl:hidden">{game}</span>
        <span className="flex items-center gap-2 text-[13px] text-slate-800"><Check className="h-4 w-4 shrink-0 text-emerald-600 max-xl:hidden" strokeWidth={2.75} aria-hidden /><span className="text-slate-600 xl:hidden">{clock(first.at)}, <b className="font-medium text-emerald-800">all passed</b></span><span className="max-xl:hidden">All passed</span></span>
        <span className="text-[13px] text-slate-700 max-xl:hidden">On {day}</span>
        <ChevronDown className={cn('h-4 w-4 text-slate-500 transition-transform max-xl:absolute max-xl:right-3.5 max-xl:top-1/2 max-xl:-mt-2', open && 'rotate-180')} aria-hidden />
      </li>
      {open && children}
    </>
  );
}

/** Pure: how a step went, after its name. A question that waits for a person was stopped there, not removed. */
export const stepWord = (s: Pick<HarnessMadeStep, 'state'>, of: HarnessMadeState): string =>
  ({ done: '', none: '', now: ', an agent is on it now', waits: of === 'person' ? ': never finished' : ': waits for its turn', out: of === 'person' ? ': did not pass' : ': removed', next: ': not yet' })[s.state];

function StepMark({ step, passed }: { step: HarnessMadeStep; /** Through every check: it only waits for its day. */ passed?: boolean }) {
  switch (step.state) {
    case 'done': return <Check className="h-4 w-4 text-emerald-600" strokeWidth={2.75} aria-hidden />;
    case 'out': return <X className="h-4 w-4 text-red-600" strokeWidth={2.75} aria-hidden />;
    case 'now': return <span className="flex items-center gap-1.5 text-[12px] font-semibold text-emerald-700"><span className="hq-live-dot" aria-hidden />now</span>;
    case 'waits': return <span className="text-[12px] font-medium text-slate-600">{step.key === 'game' && passed ? 'ready' : step.key === 'write' || step.key === 'game' ? 'not yet' : 'waits'}</span>;
    case 'none': return <span className="text-[12px] text-slate-400" aria-hidden>–</span>;
    default: return <span className="h-1.5 w-1.5 rounded-full bg-slate-300" aria-hidden />;
  }
}
const NOW: Record<HarnessMadeStepKey, string> = { write: 'Being written now', quality: 'Its quality is being judged now', facts: 'Its facts are being checked now', languages: 'Being translated now', game: 'Going into the game now' };
const WAITS: Record<HarnessMadeStepKey, string> = { write: 'Not written yet', quality: 'Waits for the check of its quality', facts: 'Waits for the check of its facts', languages: 'Waits for its translation', game: 'Every check passed, not in the game yet' };
const FAILED: Record<HarnessMadeStepKey, string> = { write: 'Not written', quality: 'Not good enough', facts: 'Its facts did not pass', languages: 'A translation did not pass', game: 'The game did not take it' };
const OUT: Record<HarnessMadeStepKey, string> = { write: 'Removed', quality: 'Removed: not good enough', facts: 'Removed: its facts did not pass', languages: 'Removed: a translation did not pass', game: 'Removed by the game' };
/** Pure: the day players get it, when it is made for one: "Tue 19 Jan". */
const madeFor = (item?: Pick<HarnessMadeItem['item'], 'tags'>): string | undefined => item?.tags.map((t) => /^in the game of (.+)$/.exec(t)?.[1]).find(Boolean);
/** Pure: did it pass its checks, in one line: all of them, or the one that stopped it. */
export function checksSay({ state, steps }: Pick<HarnessMadeItem, 'state' | 'steps'>): string {
  if (state === 'live') return 'All passed';
  const at = steps.find((s) => s.state === 'out') ?? steps.find((s) => s.state === 'now') ?? steps.find((s) => s.state === 'waits');
  if (!at) return 'Not yet';
  if (at.state === 'out') return FAILED[at.key];
  return at.key === 'game' ? 'All passed' : (at.state === 'now' ? NOW : WAITS)[at.key];
}
/** Pure: how far one question is, in one line. */
export function rowSays({ state, steps, item }: Pick<HarnessMadeItem, 'state' | 'steps'> & { item?: Pick<HarnessMadeItem['item'], 'tags'> }): string {
  if (state === 'person') return 'Waits for a person';
  if (state === 'out') return OUT[steps.find((s) => s.state === 'out')?.key ?? 'write'];
  const at = steps.find((s) => s.state === 'now') ?? steps.find((s) => s.state === 'waits');
  // Kick Off takes a question in only after a test of its own.
  if (at?.key === 'game' && at.state === 'waits' && /without seeing our answer/.test(at.says)) return 'Waiting for final check';
  return at ? (at.state === 'now' ? NOW : WAITS)[at.key] : state === 'live' ? (madeFor(item) ? `Ready for ${madeFor(item)}` : 'In the game') : 'On its way';
}
const label = (key: HarnessMadeStepKey) => STEPS.find((s) => s.key === key)!;

/** Pure: neighbours made for one day of one game stand in one line; from three on. `more`: the list is longer than what is loaded. */
export function byDay(list: readonly HarnessMadeItem[], more = false): Array<{ from: number; items: HarnessMadeItem[]; day?: string }> {
  const runs: Array<{ from: number; items: HarnessMadeItem[]; day?: string }> = [];
  list.forEach((i, k) => {
    const day = i.state === 'live' && /^Ready for /.test(rowSays(i)) ? madeFor(i.item) : undefined;
    const last = runs.at(-1);
    if (day && last?.day === day && last.items[0]!.game === i.game) last.items.push(i);
    else runs.push({ from: k, items: [i], day });
  });
  // The last day can go on in what is not loaded yet.
  const cut = more ? runs.at(-1) : undefined;
  return runs.flatMap((r) => (r.items.length > 2 || (r === cut && r.day) ? [r] : r.items.map((i, k) => ({ from: r.from + k, items: [i] }))));
}

/** Pure: whole days a calendar day is behind today (0 for today). */
export const stuckDays = (day: string, today: string): number => Math.max(0, Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000));
/** Pure: whole days a moving item has been stuck without finishing (never counts items waiting for a person). */
export const itemStuckDays = (i: Pick<HarnessMadeItem, 'state' | 'at'>, now: number): number => {
  if (i.state !== 'moving') return 0;
  const started = Date.parse(i.at);
  return Number.isFinite(started) ? Math.max(0, Math.floor((now - started) / 86_400_000)) : 0;
};
/** Pure: older days with work that stands still, each with its own count and age, oldest first. Only where the server says how many wait for a person: without that nobody can tell stuck from waiting. */
export function stuckByAge(
  days: ReadonlyArray<{ day: string; n: number; live: number; out: number; person?: number }>,
  today: string,
): Array<{ day: string; count: number; age: number; label: string }> {
  return days
    .filter((d) => d.day < today && d.person !== undefined)
    .map((d) => ({ day: d.day, age: stuckDays(d.day, today), count: Math.max(0, d.n - d.live - d.out - (d.person ?? 0)) }))
    .filter((d) => d.count > 0 && d.age >= 1)
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((d) => ({ ...d, label: d.age === 1 ? `${n(d.count)} since yesterday` : `${n(d.count)} since ${shortDay(d.day)}` }));
}

const COLUMNS = 'xl:grid-cols-[2.75rem_minmax(0,1fr)_9.5rem_13rem_11rem_1rem]';
function Row({ i, alone, now, onOpen }: { i: HarnessMadeItem; /** Only one game is in the list: its name is said above. */ alone?: boolean; now: number; onOpen: () => void }) {
  const stuck = itemStuckDays(i, now);
  const stuckText = stuck >= 1 ? `Stuck for ${some(stuck, 'day')}` : null;
  return (
    <li className={cn('relative grid items-center gap-x-3 gap-y-1.5 border-t border-slate-100 px-4 py-2.5 max-xl:pr-9 first:border-t-0 hover:bg-slate-50', COLUMNS, stuckText && 'bg-amber-50/50')}>
      <time dateTime={i.at} title={formatTbilisi(i.at)} className="text-[13px] tabular-nums text-slate-500 max-xl:hidden">{clock(i.at)}</time>
      <button type="button" onClick={onOpen} className="min-w-0 rounded text-left text-sm font-medium leading-snug text-slate-950 [overflow-wrap:anywhere] after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand xl:line-clamp-2">
        {sayMatch(i.item.title)}
      </button>
      <span className="truncate text-[13px] text-slate-600"><span className="tabular-nums xl:hidden">{clock(i.at)}, </span><span className={cn(alone && 'max-xl:hidden')}>{playName({ key: i.game, name: i.gameName })}</span><span className={cn('font-medium xl:hidden', i.state === 'out' ? 'text-red-700' : i.state === 'live' ? 'text-emerald-800' : stuckText ? 'text-amber-800' : 'text-slate-800')}>{alone ? '' : /\?$/.test(i.gameName) ? ' ' : '. '}{stuckText ?? rowSays(i)}</span></span>
      <span className={cn('flex items-center gap-2 text-[13px] max-xl:hidden', i.state === 'out' ? 'text-red-700' : stuckText ? 'font-medium text-amber-800' : 'text-slate-800')}>
        {i.state === 'out' ? <X className="h-4 w-4 shrink-0" strokeWidth={2.75} aria-hidden /> : stuckText ? <TriangleAlert className="h-4 w-4 shrink-0 text-amber-700" aria-hidden /> : checksSay(i) === 'All passed' ? <Check className="h-4 w-4 shrink-0 text-emerald-600" strokeWidth={2.75} aria-hidden /> : <span className="mx-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" aria-hidden />}{stuckText ?? checksSay(i)}
      </span>
      <span className="text-[13px] text-slate-700 max-xl:hidden">{i.state === 'live' ? rowSays(i).replace(/^Ready for /, 'On ') : i.state === 'out' ? 'Removed' : i.state === 'person' ? <FixBadge mark={{ owner: 'you', label: 'You', note: '' }} /> : stuckText ? <FixBadge mark={{ owner: 'nobody', label: 'Nobody yet', note: '' }} /> : 'Not yet'}</span>
      <ChevronRight className="h-4 w-4 text-slate-400 max-xl:absolute max-xl:right-3.5 max-xl:top-1/2 max-xl:-translate-y-1/2" aria-hidden />
    </li>
  );
}

const ROW_STATE: Record<HarnessMadeState, [string, string]> = {
  moving: ['On its way', 'bg-slate-100 text-slate-800'], live: ['In a game', 'bg-emerald-50 text-emerald-800'], out: ['Removed', 'bg-red-50 text-red-700'], person: ['Waits for a person', 'bg-amber-50 text-amber-900'],
};
const NAV = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand aria-disabled:text-slate-300 aria-disabled:hover:bg-transparent';

/** Pure: plain step title without AI/internal jargon. */
function plainStepTitle(s: HarnessMadeStep, state: HarnessMadeState, gameName: string): string {
  if (s.key === 'game' && s.state === 'waits') return `Waiting to go live in ${gameName}`;
  return `${label(s.key).long}${stepWord(s, state)}`;
}
/** Pure: plain step note without internal bank/AI-maker phrasing. */
function plainStepNote(s: HarnessMadeStep, gameName: string): string {
  if (!s.says) return '';
  if (s.key === 'game' && /without seeing our answer/i.test(s.says)) return `Will enter ${gameName} after one more automatic check.`;
  return s.says;
}

/** One question in a window: what it asks, its answer, Good/Bad/Take out, and plain history. The arrows walk through the list. */
export function MadeWindow({ item, now, place, lang, onLang, onBack, onNext, onClose }: { item: HarnessMadeItem | null; now: number; /** "3 of 45" */ place: string; /** Kept while walking through the list, so one language can be read from end to end. */ lang: string; onLang: (lang: string) => void; onBack?: () => void; onNext?: () => void; onClose: () => void }) {
  // The last one stays drawn while the window fades out.
  const [last, setLast] = useState<HarnessMadeItem | null>(null);
  if (item && item !== last) setLast(item);
  const i = item ?? last;
  const [removedMap, setRemovedMap] = useState<ReadonlyMap<string, 'published' | 'draft'>>(() => new Map());
  const [removing, setRemoving] = useState(false);
  // Only questions of the bank come apart in their languages, once the translators are through.
  const bankId = i?.id.startsWith('bank:') ? i.id.slice(5) : null;
  const inAll = bankId && i?.steps.some((s) => s.key === 'languages' && s.state === 'done') ? bankId : null;
  const { data, isLoading } = useHarnessMadeTexts(item ? inAll : null);
  const text = inAll ? data?.texts[lang] : undefined;
  const other = inAll && lang !== 'en' ? LANGUAGES.find((l) => l.code === lang)?.label : undefined;
  const { title, lines } = text ?? i?.item ?? { title: '', lines: [] };
  const boxes = lines.filter((l) => l.mark);
  const gameTitle = i ? playName({ key: i.game, name: i.gameName }) : '';
  const isRemovedHere = Boolean(bankId && removedMap.has(bankId));
  const canTakeOut = Boolean(bankId && i && i.state !== 'out');
  const takeOut = async () => {
    if (!bankId || !i || removing) return;
    setRemoving(true);
    const prev: 'published' | 'draft' = i.item.live ? 'published' : 'draft';
    try {
      await questionsService.updateStatus(bankId, { status: 'archived' });
      setRemovedMap((m) => new Map(m).set(bankId, prev));
      toast.success('Taken out of the game');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not take this question out of the game'));
    } finally {
      setRemoving(false);
    }
  };
  const undoTakeOut = async () => {
    if (!bankId || removing) return;
    const prev = removedMap.get(bankId);
    if (!prev) return;
    setRemoving(true);
    try {
      await questionsService.updateStatus(bankId, { status: prev });
      setRemovedMap((m) => { const next = new Map(m); next.delete(bankId); return next; });
      toast.success('Put back');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not put this question back'));
    } finally {
      setRemoving(false);
    }
  };
  const autoRemoves = Boolean(i && i.shelf && !badDoes({ game: i.game, shelf: i.shelf, word: i.game === 'guess-the-goal' ? 'goal' : 'question', madeBy: i.item.madeBy || '', number: !i.item.lines.some((l) => l.mark === 'wrong') }).startsWith('Bad does not'));
  const actionHelp = canTakeOut
    ? 'Good: make more like this. Bad: avoid this style. Take it out: removes it now.'
    : autoRemoves
      ? 'Good: make more like this. Bad: removes it and teaches the team.'
      : 'Good: make more like this. Bad: avoid this style.';
  const steps = i ? i.steps.filter((s) => s.state !== 'none') : [];
  const hasTechDetails = steps.some((s) => Boolean(s.who || s.model));
  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        // From the top, so the arrows stay under the hand when a longer question comes.
        className="top-3 flex max-h-[calc(100dvh-1.5rem)] translate-y-0 flex-col gap-0 overflow-hidden bg-white p-0 sm:top-[6dvh] sm:max-h-[88dvh] sm:max-w-2xl"
        onKeyDown={(e) => {
          if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
          if (e.key === 'ArrowLeft') onBack?.();
          if (e.key === 'ArrowRight') onNext?.();
        }}
      >
        {i && (
          <>
            <div className="flex shrink-0 items-center gap-1 border-b border-slate-200 py-2 pl-5 pr-3 sm:pl-6">
              <p className="mr-auto flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-600">
                <span className={cn('rounded px-1.5 py-0.5 text-[12px] font-semibold', isRemovedHere ? 'bg-red-50 text-red-700' : ROW_STATE[i.state][1])}>
                  {isRemovedHere ? 'Taken out' : i.state === 'live' && i.steps.some((s) => s.key === 'game' && s.state !== 'done') ? 'Passed, not in the game yet' : ROW_STATE[i.state][0]}
                </span>
                {gameTitle}
              </p>
              <button type="button" aria-label="The question before" aria-disabled={!onBack} onClick={() => onBack?.()} className={NAV}><ChevronLeft className="h-4 w-4" aria-hidden /></button>
              <span className="whitespace-nowrap text-[13px] tabular-nums text-slate-600">{place}</span>
              <button type="button" aria-label="The next question" aria-disabled={!onNext} onClick={() => onNext?.()} className={NAV}><ChevronRight className="h-4 w-4" aria-hidden /></button>
              <DialogClose aria-label="Close" className={cn(NAV, 'ml-1')}><X className="h-4 w-4" aria-hidden /></DialogClose>
            </div>
            {/* By its question: a half-written note or a scroll never moves on to the next one. */}
            <div key={i.id} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <div className="px-4 pb-3.5 pt-3 sm:px-6 sm:pb-4 sm:pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {i.item.tags.length > 0 && <p className="text-[13px] text-slate-600">{i.item.tags.map((t) => t.replace(/^[a-z]/, (c) => c.toUpperCase())).join(' · ')}</p>}
                  {inAll && (
                    <label className="inline-flex items-center gap-1.5 text-[13px] text-slate-600">
                      <span className="sr-only">Language</span>
                      <select
                        aria-label="Language"
                        value={lang}
                        onChange={(e) => onLang(e.target.value)}
                        className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] font-medium text-slate-900 focus-visible:outline-2 focus-visible:outline-brand"
                      >
                        {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                      </select>
                    </label>
                  )}
                </div>
                {other && !text && <p role="status" className="mt-1.5 text-[13px] text-amber-800">{isLoading ? `Loading ${other}…` : data ? `Not written in ${other}. This is the English one.` : `${other} could not be loaded. This is the English one.`}</p>}
                <div dir={text && lang === 'ar' ? 'rtl' : undefined}>
                  <DialogTitle className="mt-1 font-display text-lg font-semibold leading-snug text-slate-950 [overflow-wrap:anywhere] sm:text-xl">{sayMatch(title)}</DialogTitle>
                  <DialogDescription className="sr-only">What it asks and how it was made</DialogDescription>
                  {boxes.length > 0 && (
                    <ul className="mt-2.5 grid gap-1.5 sm:mt-3.5 sm:grid-cols-2 sm:gap-2">
                      {boxes.map((l, k) => (
                        <li key={k} className={cn('flex items-start gap-2 rounded-lg border px-3 py-1.5 text-[14px] leading-snug [overflow-wrap:anywhere] sm:py-2 sm:text-[15px]', l.mark === 'right' ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900' : 'border-slate-200 text-slate-800')}>
                          {l.mark === 'right' && <Check className="mt-0.5 h-4 w-4 shrink-0" aria-label="Right answer" />}
                          {l.text}
                        </li>
                      ))}
                    </ul>
                  )}
                  {lines.some((l) => !l.mark) && (
                    <ul className="mt-3 space-y-1 text-sm text-slate-800">
                      {lines.filter((l) => !l.mark).map((l, k) => <li key={k} className="[overflow-wrap:anywhere]">{sayMatch(l.text)}</li>)}
                    </ul>
                  )}
                  {text?.note && <p className="mt-3 text-sm leading-relaxed text-slate-700 [overflow-wrap:anywhere]">{text.note}</p>}
                </div>
                {i.item.sources.length > 0 && (
                  <p className="mt-3 text-[13px] text-slate-600">
                    Proof: {i.item.sources.slice(0, 3).map((s, k) => (/^https?:\/\//.test(s) ? <a key={s} href={s} target="_blank" rel="noreferrer" className="mr-2 text-sky-700 underline underline-offset-2">page {k + 1}</a> : <span key={s} className="mr-2">{s}</span>))}
                  </p>
                )}
                {(i.shelf || canTakeOut) && (
                  <div className="mt-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {i.shelf && <div className="[&>div]:mt-0"><MarkItem game={i.game} shelf={i.shelf} item={i.item} maker={i.steps[0]?.who ?? ''} /></div>}
                      {canTakeOut && !isRemovedHere && (
                        <button
                          type="button"
                          disabled={removing}
                          onClick={() => void takeOut()}
                          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 text-[12px] font-semibold text-red-700 hover:border-red-400 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-brand"
                        >
                          {removing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Trash2 className="h-3.5 w-3.5" aria-hidden />}
                          Take it out of the game
                        </button>
                      )}
                      {isRemovedHere && (
                        <span className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[12px] font-medium text-amber-950">
                          Taken out of the game.
                          <button type="button" disabled={removing} onClick={() => void undoTakeOut()} className="inline-flex items-center gap-1 font-semibold underline hover:text-slate-950">
                            <RotateCcw className="h-3 w-3" aria-hidden />Undo
                          </button>
                        </span>
                      )}
                    </div>
                    {i.item.marks && <p className="text-[12.5px] leading-snug text-slate-600">{actionHelp}</p>}
                  </div>
                )}
              </div>
              <section className="border-t border-slate-200 px-4 pb-5 pt-3 sm:px-6 sm:pb-6 sm:pt-4">
                <h3 className="font-display text-sm font-semibold text-slate-950">History</h3>
                <ol className="mt-2">
                  {steps.map((s, k, all) => {
                    const note = plainStepNote(s, gameTitle);
                    return (
                      <li key={s.key} className="relative flex gap-3 pb-2.5 last:pb-0 sm:pb-3">
                        {k < all.length - 1 && <span aria-hidden className="absolute bottom-0 left-3 top-6 w-px bg-slate-200" />}
                        <span className={cn('relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-white', s.state === 'done' ? 'border-emerald-300' : s.state === 'out' ? 'border-red-300' : 'border-slate-300')}>
                          {s.state === 'done' || s.state === 'out' ? <StepMark step={s} /> : <span className={s.state === 'now' ? 'hq-live-dot' : 'h-1.5 w-1.5 rounded-full bg-slate-400'} aria-hidden />}
                        </span>
                        <div className="min-w-0 text-sm">
                          <p className={cn('leading-snug', s.state === 'out' ? 'font-medium text-red-700' : s.state === 'next' ? 'text-slate-500' : 'text-slate-950')}>
                            <span className="font-medium">{plainStepTitle(s, i.state, gameTitle)}</span>
                            {s.at && <span className="ml-2 text-[12.5px] text-slate-500">{formatRelative(s.at, now)}</span>}
                          </p>
                          {note && <p className="mt-0.5 text-[13px] leading-snug text-slate-600 [overflow-wrap:anywhere]">{note}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {hasTechDetails && (
                  <details className="mt-4 border-t border-slate-100 pt-2.5 text-[12.5px] text-slate-600">
                    <summary className="cursor-pointer select-none font-medium text-slate-700 hover:text-slate-950">Details</summary>
                    <ul className="mt-2 space-y-1">
                      {steps.filter((s) => s.who || s.model).map((s) => (
                        <li key={s.key}>
                          <b className="font-medium text-slate-800">{label(s.key).label}:</b> {[s.who && agentName(s.who), s.model && aiName(s.model), s.at && formatTbilisi(s.at)].filter(Boolean).join(' · ')}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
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

/** Pure: how a day of one game, or of all, went: "117 passed, 3 removed, 2 on the way". */
export function wentSays(out: number | null | undefined, moving: number | null | undefined): string {
  return [out ? `${n(out)} removed` : '', moving ? `${n(moving)} on the way` : ''].filter(Boolean).join(', ');
}
const LINE = 'group flex min-h-13 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand';
function OverLine({ name, many, says, warning, mark, action, onOpen }: { name: string; many: string; says: string; warning?: string; mark?: FixMark; action?: { label: string; onClick: () => void }; onOpen: () => void }) {
  return (
    <li className={cn('relative flex items-center max-sm:flex-wrap', warning && 'bg-amber-50/40')}>
      <button type="button" onClick={onOpen} className={cn(LINE, 'min-w-0 flex-1')}>
        <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 sm:grid-cols-[13rem_10rem_minmax(0,1fr)]">
          <span className="text-sm font-semibold text-slate-950">{name}</span>
          <span className="text-right text-sm font-medium tabular-nums text-slate-950 sm:text-left">{many}</span>
          {(says || warning || mark) && (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] tabular-nums text-slate-600 max-sm:col-span-2">
              {says && <span>{says}</span>}
              {warning && <span className="inline-flex items-center gap-1 font-medium text-amber-800"><TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />{warning}</span>}
              {mark && <FixBadge mark={mark} />}
            </span>
          )}
        </span>
        {!action && <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />}
      </button>
      {action && (
        <div className="shrink-0 pr-4 max-sm:w-full max-sm:pb-2.5 max-sm:pl-4 max-sm:pt-0">
          <Button size="sm" variant="outline" className="h-9" onClick={action.onClick}>{action.label}</Button>
        </div>
      )}
    </li>
  );
}
/** A day, one line for each game, and under it the days before. A press opens the questions. */
export function MadeOverview({ data, today, goals, onGoals, onRetryGoals, onFilter }: { data: HarnessMade; today: string; /** Waiting goals for Guess the Goal; null when failed to load. */ goals?: number | null; onGoals?: () => void; onRetryGoals?: () => void; onFilter: (next: MadeFilter) => void }) {
  const others = useOtherGames(data);
  const kickOffLine = useHarnessGameLines().data?.games.find((g) => g.key === 'zone-match');
  const kickOffToday = data.day === today && kickOffLine ? newToday(kickOffLine).n : null;
  const day = data.day === today ? undefined : data.day;
  const days = data.days.filter((d) => d.day !== data.day);
  const stuckMap = new Map(stuckByAge(data.days, today).map((s) => [s.day, s]));
  const [older, setOlder] = useState(false);
  const shown = older ? days : days.slice(0, 6);
  const hasGoalRow = data.games.some((g) => g.key === 'guess-the-goal');
  const extraGoalRow = data.day === today && !hasGoalRow && (goals === null || (goals !== undefined && goals > 0));
  const goalAction = goals === null && onRetryGoals
    ? { label: 'Try again', onClick: onRetryGoals }
    : goals && goals > 0 && onGoals
      ? { label: goals === 1 ? 'Review 1 goal' : `Review ${n(goals)} goals`, onClick: onGoals }
      : undefined;
  const autoNames = others.filled.slice(0, 3).map((g) => playName(g));
  const autoSays = others.filled.length > 3 ? `${autoNames.join(', ')} and ${others.filled.length - 3} more` : autoNames.join(', ');
  const goalNeedsTop = data.day === today && (goals === null || (goals !== undefined && goals > 0));
  const orderedGames = goalNeedsTop
    ? [...data.games.filter((g) => g.key === 'guess-the-goal'), ...data.games.filter((g) => g.key !== 'guess-the-goal')]
    : data.games;
  return (
    <div className="space-y-6">
      <Panel className="overflow-hidden">
        {data.games.length === 0 && !extraGoalRow && others.filled.length === 0 ? <EmptyState className="px-4 py-5">The agents wrote nothing on that day.</EmptyState> : null}
        {data.games.length + Number(extraGoalRow) > 0 && (
          <ul className="divide-y divide-slate-100">
            {extraGoalRow && (
              <OverLine
                key="guess-the-goal"
                name="Guess the Goal"
                many={goals === null ? 'Could not check' : `${n(goals!)} ${goals === 1 ? 'needs' : 'need'} approval`}
                says=""
                warning={goals === null ? 'Could not check waiting goals' : undefined}
                action={goalAction}
                onOpen={() => (onGoals ? onGoals() : onFilter({ day, game: 'guess-the-goal' }))}
              />
            )}
            {orderedGames.map((g) => {
              const w = writtenIn(g);
              const isGoal = g.key === 'guess-the-goal' && data.day === today;
              const useKickOff = g.key === 'zone-match' && kickOffToday !== null;
              const kickOff = useKickOff ? kickOffWaiting(g.live, takenIn(g)) : null;
              const waits = takenIn(g)?.waits ?? 0;
              const waitsText = kickOff ? kickOff.says : waits ? `${n(waits)} not in the game yet` : '';
              const many = isGoal && goals === null
                ? 'Could not check'
                : isGoal && goals && goals > 0
                  ? `${n(goals)} ${goals === 1 ? 'needs' : 'need'} approval`
                  : useKickOff
                    ? (kickOffToday > 0 ? `${n(kickOffToday)} ${writtenWord(g.key, kickOffToday)}` : kickOff?.says ? '0 in the game' : 'none yet')
                    : (g.live > 0 ? `${n(g.live)} ${ITEMS[g.key]?.[g.live === 1 ? 0 : 1] ?? writtenWord(g.key, g.live)}` : 'none yet');
              return (
                <OverLine
                  key={g.key}
                  name={playName(g)}
                  many={many}
                  says={[wentSays(w?.out, w?.moving), waitsText].filter(Boolean).join(', ')}
                  warning={isGoal && goals === null ? 'Could not check waiting goals' : undefined}
                  action={isGoal ? goalAction : undefined}
                  onOpen={() => onFilter({ day, game: g.key })}
                />
              );
            })}
          </ul>
        )}
        {others.filled.length > 0 && (
          <div className={cn(data.games.length + Number(extraGoalRow) > 0 && 'border-t border-slate-100')}>
            <Fold flat title={`${some(others.filled.length, 'other game')} filled automatically`} says={autoSays}>
              <ul className="divide-y divide-slate-100">
                {others.filled.map((g) => <OverLine key={g.key} name={playName(g)} many={some(g.n ?? 0, g.unit[0], g.unit[1])} says="" onOpen={() => onFilter({ day, game: g.key })} />)}
              </ul>
            </Fold>
          </div>
        )}
      </Panel>
      {days.length > 0 && (
        <section aria-labelledby="other-days" className="space-y-3">
          <h3 id="other-days" className="font-display text-lg font-semibold text-slate-950">Other days</h3>
          <Panel className="overflow-hidden"><ul className="divide-y divide-slate-100">
            {shown.map((d) => {
              const stuckInfo = stuckMap.get(d.day);
              const waitingPerson = d.person ?? 0;
              const warning = stuckInfo
                ? (stuckInfo.age === 1 ? `${n(stuckInfo.count)} stuck since yesterday` : `${n(stuckInfo.count)} stuck for ${stuckInfo.age} days`)
                : undefined;
              const saysParts = [
                d.out ? `${n(d.out)} removed` : '',
                waitingPerson > 0 ? `${n(waitingPerson)} ${waitingPerson === 1 ? 'waits' : 'wait'} for a person` : '',
              ].filter(Boolean).join(', ');
              return (
                <OverLine
                  key={d.day}
                  name={dayName(d.day, today).replace('Yesterday', `Yesterday, ${shortDay(d.day)}`)}
                  many={some(d.live, 'item')}
                  says={warning ? saysParts : d.person === undefined ? saysParts : wentSays(d.out, Math.max(0, d.n - d.live - d.out - waitingPerson))}
                  warning={warning}
                  mark={stuckInfo ? { owner: 'nobody', label: 'Nobody yet', note: '' } : waitingPerson > 0 ? { owner: 'you', label: 'You', note: '' } : undefined}
                  onOpen={() => onFilter({ day: d.day === today ? undefined : d.day })}
                />
              );
            })}
            {shown.length < days.length && (
              <li>
                <button type="button" onClick={() => setOlder(true)} className={cn(LINE, 'text-sm font-medium text-slate-950')}>
                  <span>{some(days.length - shown.length, 'older day')}</span>
                  <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                </button>
              </li>
            )}
          </ul></Panel>
        </section>
      )}
    </div>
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
        {games.length > 0 && <optgroup label="Made by agents">{games.map((g) => <option key={g.key} value={g.key}>{playName(g)} ({n(g.n)})</option>)}</optgroup>}
        {others.filled.length > 0 && <optgroup label="Also added that day">{others.filled.map((g) => <option key={g.key} value={g.key}>{playName(g)} ({n(g.n ?? 0)} {g.unit[g.n === 1 ? 0 : 1]})</option>)}</optgroup>}
        {others.quiet.length > 0 && <optgroup label="Other games">{others.quiet.map((g) => <option key={g.key} value={g.key}>{playName(g)}</option>)}</optgroup>}
        {others.same.length > 0 && <optgroup label="Ask another game’s questions">{others.same.map((g) => <option key={g.key} value={g.key}>{g.name}: same as {g.asName}</option>)}</optgroup>}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-slate-500" aria-hidden />
    </span>
  );
}

export function MadeFilters({ data, filter, over = false, onFilter }: { data: HarnessMade | undefined; filter: MadeFilter; /** The overview is open: it holds all of them. */ over?: boolean; onFilter: (next: MadeFilter) => void }) {
  const others = useOtherGames(data);
  // How far a question is, is known only of what the agents write.
  const steps = ![...others.filled, ...others.quiet].some((g) => g.key === filter.game);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {steps && <div role="group" aria-label="Which questions" className="flex flex-wrap gap-1 sm:gap-1.5">
        {FILTERS.map((f) => {
          const count = data?.counts[f.key ?? 'all'];
          const on = (over ? null : filter.state ?? null) === f.key;
          // The overview already shows the ready games below, so hide All and an un-numbered Passed pill there.
          if (over && (!f.key || f.key === 'live')) return null;
          if (f.key && !on && (f.key === 'person' ? !count : count === 0)) return null;
          return (
            <button key={f.label} type="button" aria-pressed={on} onClick={() => onFilter({ ...filter, state: f.key ?? undefined })} className={cn(over ? 'h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-[12px] font-medium text-slate-800 hover:border-slate-500 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand' : 'h-9 rounded-lg border px-1.5 text-[12px] font-medium sm:px-3 sm:text-[13px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand', !over && (on ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'))}>
              {f.label}{count !== undefined && <span className={cn('ml-1 tabular-nums', !over && on ? 'text-white/75' : 'text-slate-500')}>{n(count)}</span>}
            </button>
          );
        })}
      </div>}
      {!over && <GameSelect games={data?.games ?? []} others={others} filter={filter} onFilter={onFilter} className="h-9 rounded-lg border border-slate-200 bg-white pl-2.5 text-[13px] text-slate-900 xl:hidden" />}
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
          {!byProgram && <><span aria-hidden>Checks</span><span aria-hidden>Players get it</span></>}
        </div>
        {byProgram ? <FilledGameList key={byProgram.key} game={byProgram.key} added={byProgram.n} when={day === today ? 'today' : `on ${dayName(day, today)}`} now={now} most={most} onGame={onGame} />
          : filter.game && !others.known && !data.pages[0]!.games.some((g) => g.key === filter.game) ? (others.error ? <LoadErrorState error={others.error} fallback="This game could not be loaded" onRetry={others.retry} /> : <Loading />)
          : list.length === 0 ? <EmptyState className="px-4 py-5">{filter.state || filter.game ? 'None like this on that day.' : 'The agents wrote nothing on that day.'}</EmptyState>
          : <ul>{byDay(list, list.length < total).map((r, at, all) => { const rows = r.items.map((i, k) => <Row key={i.id} i={i} alone={Boolean(filter.game)} now={now} onOpen={() => go(r.from + k)} />); return r.day ? <DayRow key={`${r.items[0]!.game}-${r.day}-${r.from}`} items={r.items} day={r.day} open={at === all.length - 1 && list.length < total}>{rows}</DayRow> : rows; })}</ul>}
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
