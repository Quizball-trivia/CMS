'use client';

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, ChevronDown, Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useHqClock } from '@/hooks';
import { countryFlag } from '@/lib/hq-analytics';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { CountryGame, CountryLevel, CountryList, CountryRow, CountryView } from '@/types';
import { EmptyState, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../hq-ui';
import { against, askIn, inOrder, likingOf, ofHundred, usualChance, type RowOrder } from './countries-plan';
import { AboutCountry, IdeaList } from './countries-about';
import { aboutRows, hasLocal, ideasFor, inSentence, partUnread } from './countries-local';
import { AskedList, AskForContent, realOrders, type AskStart } from './ask-content';
import { useCountryAsked, useDesk } from './use-desk';
import { PageTop } from './top';
import { isShown, listed as names, playName } from './play';
import { goTo, Part, useScrolled } from './countries-parts';
import { useCountries, useCountry, useCountryGame, useCountryLevels } from './use-countries';

// HQ → Content → Countries: pick a country, see what each game has about it, have more made, and show its players more or
// less of a category.

const n = (v: number) => v.toLocaleString('en-US');
const SPANS = [7, 28] as const;
type Span = (typeof SPANS)[number];

/** A bar for here, of 100, and a mark where everybody is. */
function Bar({ here, everyone, tone = 'bg-sky-500' }: { here: number; everyone: number | null; tone?: string }) {
  const at = (v: number) => `${Math.min(100, 100 * v)}%`;
  return (
    <span className="relative block h-2 rounded-full bg-slate-100" aria-hidden>
      <span className={cn('absolute inset-y-0 left-0 rounded-full', tone)} style={{ width: at(here) }} />
      {everyone !== null && <span className="absolute -inset-y-1 w-0.5 rounded-full bg-slate-900" style={{ left: at(everyone) }} />}
    </span>
  );
}

const needsSays = (v: number) => `${v} ${v === 1 ? 'game needs' : 'games need'} content`;
type RailStatus = { label: string; tone: 'good' | 'warn' | 'quiet' };
/** Every country, one line each; the list scrolls by itself. */
function CountryRail({ list, code, statuses, onPick }: { list: CountryList; code: string; statuses: ReadonlyMap<string, RailStatus>; onPick: (code: string) => void }) {
  const box = useRef<HTMLUListElement>(null);
  // The chosen one stays in view, also when the list gets shorter. Only the list moves, never the page.
  useEffect(() => {
    const ul = box.current;
    if (!ul) return;
    const show = () => {
      const li = ul.querySelector<HTMLElement>('[aria-current]')?.parentElement;
      if (!li) return;
      if (li.offsetTop < ul.scrollTop) ul.scrollTop = li.offsetTop;
      else if (li.offsetTop + li.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = li.offsetTop + li.offsetHeight - ul.clientHeight;
    };
    show();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(show);
    watch.observe(ul);
    return () => watch.disconnect();
  }, [code]);
  return (
    <Panel className="flex min-h-0 flex-col overflow-hidden">
      <nav aria-label="Countries" className="flex min-h-0 flex-col">
        <p className="border-b border-slate-100 px-3 pb-1.5 pt-2.5 text-[12px] text-slate-600">{list.counted > 0 ? 'Countries and regions, most players first' : 'Country'}</p>
        <ul ref={box} className="relative min-h-0 overflow-y-auto overscroll-contain">
          {list.countries.map((c) => {
            const on = c.code === code;
            const st = statuses.get(c.code) ?? (c.missing !== undefined ? (c.missing > 0 ? { label: needsSays(c.missing), tone: 'warn' as const } : c.making && c.making > 0 ? { label: 'Waiting', tone: 'warn' as const } : { label: 'All games ready', tone: 'good' as const }) : null);
            const stTone = st ? (on ? (st.tone === 'good' ? 'text-emerald-300' : st.tone === 'warn' ? 'text-amber-300' : 'text-white/75') : (st.tone === 'good' ? 'text-emerald-700' : st.tone === 'warn' ? 'text-orange-600' : 'text-slate-600')) : '';
            return (
              <li key={c.code}>
                <button type="button" aria-current={on ? 'true' : undefined} onClick={() => onPick(c.code)} className={cn('relative block w-full px-3 py-[5px] text-left text-[13px] leading-5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand', on ? 'bg-slate-950 text-white' : 'text-slate-900 hover:bg-slate-50')}>
                  <span className="flex items-baseline gap-2">
                    <span aria-hidden>{countryFlag(c.countries.length === 1 ? c.countries[0] : null)}</span>
                    <span className="min-w-0 flex-1 font-medium">{c.name}</span>
                  </span>
                  {(st || c.changed > 0 || c.orders > 0) && (
                    <span className={cn('block pl-7 text-[11px] font-medium leading-4', st ? stTone : on ? 'text-white/75' : 'text-slate-600')}>
                      {[st?.label, c.changed > 0 && `${c.changed} changed`, c.orders > 0 && `${c.orders} ${c.orders === 1 ? 'order' : 'orders'} running`].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </Panel>
  );
}

const GAMES_SHOWN = 6;
/** Whether a game that cannot be steered has something about the country in it; '' where that is not known. */
function sameOrNot(view: CountryView, game: string): string {
  if (view.code === 'other' || view.local === undefined) return '';
  const has = hasLocal(view.local, game);
  return has === null ? 'Could not be read' : has ? 'Partly about them' : 'Same for everyone';
}
function Games({ view, game, onPick }: { view: CountryView; game: string | null; onPick: (key: string) => void }) {
  const [all, setAll] = useState(false);
  const counted = view.counted > 0;
  const games = [...view.games].filter((g) => (g.plays > 0 || g.steer) && isShown(g.key)).sort((a, b) => b.share - a.share);
  const shown = all ? games : games.filter((g, i) => i < GAMES_SHOWN || g.key === game);
  if (games.length === 0) return <EmptyState>Nobody from here has played in these days.</EmptyState>;
  return (
    <Panel className="overflow-hidden">
      <ul className="divide-y divide-slate-100">
        {shown.map((g) => {
          const on = g.key === game;
          return (
            <li key={g.key}>
              <button type="button" aria-pressed={on} onClick={() => onPick(g.key)} className={cn('grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 px-4 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:grid-cols-[13rem_minmax(0,1fr)_7rem_8.5rem] sm:py-2 lg:grid-cols-[16rem_minmax(0,1fr)_6rem_8.5rem]', on ? 'bg-slate-100' : 'hover:bg-slate-50')}>
                <span className="min-w-0 text-sm font-medium text-slate-950">{gameName(g)}</span>
                <span className="max-sm:order-1">{counted && <Bar here={g.share} everyone={g.everyone} />}</span>
                <span className="text-right text-[13px] tabular-nums text-slate-600">{counted && <><b className="font-semibold text-slate-950">{ofHundred(g.share)}%</b> of plays<span className="sr-only">, everyone {ofHundred(g.everyone)}%</span></>}</span>
                <span className="text-right text-[13px] max-sm:order-2">{g.changed > 0 ? <span className="font-medium text-emerald-700">{g.changed} changed</span> : g.steer === 'category' ? <span className="text-sky-700">Choose what it shows</span> : <span className="text-slate-600">{sameOrNot(view, g.key)}</span>}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {games.length > shown.length && <button type="button" onClick={() => setAll(true)} className="w-full border-t border-slate-100 px-4 py-2.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">Show all of them</button>}
    </Panel>
  );
}

const LEVELS: ReadonlyArray<{ key: CountryLevel; label: string }> = [{ key: 'never', label: 'Never' }, { key: 'less', label: 'Less' }, { key: 'normal', label: 'Normal' }, { key: 'more', label: 'More' }, { key: 'most', label: 'Much more' }];
function Level({ row, onPick }: { row: CountryRow; onPick: (level: CountryLevel) => void }) {
  // The World Cup card is in every match already: it can only be shown less.
  const card = row.worldCup === 'card';
  const options = card ? LEVELS.filter((l) => l.key !== 'more' && l.key !== 'most') : LEVELS;
  return (
    <div role="group" aria-label={`How often ${row.name} is shown`} className="flex overflow-hidden rounded-lg border border-slate-300 bg-white">
      {options.map((l) => {
        const on = row.level === l.key;
        return (
          <button
            key={l.key} type="button" aria-pressed={on} onClick={() => !on && onPick(l.key)}
            className={cn('min-h-10 min-w-0 flex-auto whitespace-nowrap border-l border-slate-200 px-1 text-[13px] font-medium first:border-l-0 @[44rem]:min-h-8 @[44rem]:text-[12px] @[60rem]:text-[13px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand', !on ? 'text-slate-600 hover:bg-slate-50 hover:text-slate-950' : l.key === 'normal' ? 'bg-slate-200 text-slate-950' : l.key === 'more' || l.key === 'most' ? 'bg-emerald-700 text-white' : 'bg-amber-400 text-slate-950')}
          >
            {card && l.key === 'normal' ? 'Always' : l.label}
          </button>
        );
      })}
    </div>
  );
}

// By the width of the list, not of the window: the menu and the country list take their part of it first.
const GRID = '@[44rem]:grid-cols-[minmax(0,1fr)_2.75rem_1.75rem_7rem_3.5rem_2.5rem] @[44rem]:gap-x-2.5 @[60rem]:gap-x-5';
const GRID_CHOOSE = '@[44rem]:grid-cols-[minmax(0,1fr)_2.75rem_1.75rem_5.25rem_3.5rem_2.5rem_16rem] @[60rem]:grid-cols-[minmax(0,1fr)_2.75rem_1.75rem_10rem_3.5rem_2.5rem_20rem]';
/** A word that the head of the table says where there is one. */
const Said = ({ children }: { children: string }) => <span className="@[44rem]:sr-only">{children}</span>;
function Row({ row, game, scale, onLevel, onMake, off }: { row: CountryRow; game: CountryGame; /** The share that fills the bar. */ scale: number; onLevel: ((level: CountryLevel) => void) | null; onMake: (() => void) | null; off?: string }) {
  const [open, setOpen] = useState(false);
  const l = likingOf(row, game);
  const how = against(l.here, l.everyone);
  const set = row.level === 'normal' ? '' : [row.chance !== null && `In ${ofHundred(row.chance)} of 100 matches`, row.by && `set by ${row.by}`].filter(Boolean).join(', ');
  return (
    <li className={cn('relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2.5 text-[13px] tabular-nums text-slate-600 @[44rem]:py-1.5', GRID, onLevel && GRID_CHOOSE)}>
      <p className="min-w-0 text-sm font-medium leading-5 text-slate-950 [overflow-wrap:anywhere]">{row.name}</p>
      <button type="button" aria-expanded={open} aria-label={`Open ${row.name}`} onClick={() => setOpen(!open)} className="flex min-h-7 items-center gap-3 after:absolute after:inset-x-0 after:top-0 after:h-12 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand @[44rem]:hidden">
        <span>{row.level !== 'normal' ? <b className="font-semibold text-slate-950">{LEVELS.find((x) => x.key === row.level)!.label}</b> : l.here === null ? 'too few plays' : `${ofHundred(l.here)}% of plays`}</span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-500 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {onMake && (
        <button type="button" onClick={onMake} disabled={off !== undefined} aria-describedby={off} aria-label={`Make more questions: ${row.name}`} title="Make more questions" className={cn(!open && '@max-[44rem]:hidden', "flex min-h-10 items-center justify-center gap-1 rounded-md px-1 font-medium text-sky-700 hover:bg-sky-50 disabled:pointer-events-none disabled:text-slate-400 @[44rem]:col-start-3 @[44rem]:row-start-1 @[44rem]:min-h-7 focus-visible:outline-2 focus-visible:outline-brand @max-[44rem]:order-last @max-[44rem]:col-span-2 @max-[44rem]:mt-2 @max-[44rem]:border @max-[44rem]:border-slate-300")}>
          <Plus className="h-4 w-4" aria-hidden /><span className="@[44rem]:hidden">Make more questions about it</span>
        </button>
      )}
      {/* One line of words where it is narrow, a cell each where there is room. */}
      <div className={cn('col-span-2 @[44rem]:contents', open ? '@max-[44rem]:pt-2.5' : '@max-[44rem]:hidden')}>
        <span className="@[44rem]:col-start-2 @[44rem]:row-start-1 @[44rem]:text-right">{n(row.questions)}<Said>{' questions · '}</Said></span>
        {l.here === null ? <span className="@[44rem]:col-span-2 @[44rem]:col-start-4 @[44rem]:row-start-1">Too few plays to say</span> : (
          <>
            <span className="@[44rem]:col-start-4 @[44rem]:row-start-1 @[44rem]:grid @[44rem]:grid-cols-[minmax(0,1fr)_2.25rem] @[44rem]:items-center @[44rem]:gap-2">
              <span className="hidden @[44rem]:block"><Bar here={l.here / scale} everyone={l.everyone === null ? null : l.everyone / scale} tone={how === 'more' ? 'bg-emerald-600' : 'bg-sky-500'} /></span>
              <span className="@[44rem]:text-right"><b className={cn('font-semibold', how === 'more' ? 'text-emerald-700' : 'text-slate-950')}>{ofHundred(l.here)}%</b></span>
            </span>
            {l.everyone !== null && <span className="@[44rem]:col-start-5 @[44rem]:row-start-1 @[44rem]:text-right"><Said>, everyone </Said>{ofHundred(l.everyone)}%</span>}
          </>
        )}
        {row.answered >= 20 && <span className="@[44rem]:col-start-6 @[44rem]:row-start-1 @[44rem]:text-right"><Said> · </Said>{ofHundred(row.correct / row.answered)}%<Said> right</Said></span>}
      </div>
      {onLevel && (
        <div className={cn(!open && '@max-[44rem]:hidden', "col-span-2 mt-2 @[44rem]:col-span-1 @[44rem]:col-start-7 @[44rem]:row-start-1 @[44rem]:mt-0")}>
          <Level row={row} onPick={onLevel} />
          {set && <p className="mt-1 text-[12px]">{set}</p>}
        </div>
      )}
    </li>
  );
}

const ORDERS: ReadonlyArray<{ key: RowOrder; label: string }> = [{ key: 'liked', label: 'Liked most' }, { key: 'played', label: 'Played most' }, { key: 'wrong', label: 'Most wrong answers' }, { key: 'questions', label: 'Fewest questions' }];
const ROWS_SHOWN = 12;
export function GameRows({ game, place, days, onMake, off }: { game: CountryGame; place: string; days: Span; onMake?: (start: AskStart) => void; /** Set while nothing can be asked for: the id of the reason on the page. */ off?: string }) {
  const [order, setOrder] = useState<RowOrder>('liked');
  const [search, setSearch] = useState('');
  const [all, setAll] = useState(false);
  const [asking, setAsking] = useState(false);
  const levels = useCountryLevels(game.code, game.key, days);
  const steer = game.steer === 'category';
  const text = search.trim().toLowerCase();
  const rows = inOrder(game, order).filter((r) => r.name.toLowerCase().includes(text));
  const cards = rows.filter((r) => r.worldCup !== 'part');
  const own = cards.filter((r) => r.home === game.code);
  const rest = cards.filter((r) => r.home !== game.code);
  const parts = rows.filter((r) => r.worldCup === 'part');
  const offers = game.rows.some((r) => r.offered > 0);
  // A share of all plays is small for each of forty categories: the largest one fills the bar.
  const scale = offers ? 1 : Math.max(0.01, ...game.rows.flatMap((r) => { const l = likingOf(r, game); return [l.here ?? 0, l.everyone ?? 0]; }));
  const untouched = game.rows.filter((r) => r.home === game.code && r.worldCup !== 'card' && r.level === 'normal');
  const changed = game.rows.filter((r) => r.level !== 'normal');
  const line = (list: readonly CountryRow[]) => (
    <ul className="divide-y divide-slate-100">
      {list.map((r) => <Row key={r.key} row={r} game={game} scale={scale} onLevel={steer ? (level) => levels.mutate({ keys: [r.key], level }) : null} onMake={onMake && r.orderable === true ? () => onMake({ game: askIn(game.key), category: { id: r.key, name: r.name } }) : null} off={off} />)}
    </ul>
  );
  const head = (title: string) => <p className={cn(HQ_LABEL, 'border-t border-slate-100 bg-slate-50 px-4 py-2')}>{title}</p>;
  const some = text || all ? rest : rest.slice(0, ROWS_SHOWN);
  return (
    // Clipped, not hidden: the head of the table stays on screen, which it cannot do inside a box that scrolls.
    <Panel className="@container overflow-clip">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <select aria-label="Order" value={order} onChange={(e) => setOrder(e.target.value as RowOrder)} className="h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-[13px] text-slate-900 max-sm:flex-1 focus-visible:outline-2 focus-visible:outline-brand">
          {ORDERS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a category" aria-label="Find a category" className="h-10 w-44 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-[13px] text-slate-900 placeholder:text-slate-500 max-sm:order-first max-sm:w-full focus-visible:outline-2 focus-visible:outline-brand" />
        <span className="hidden items-center gap-3 text-[12px] text-slate-600 @[44rem]:flex"><span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded-full bg-emerald-600" aria-hidden />more than everyone</span><span className="flex items-center gap-1.5"><span className="h-3 w-0.5 rounded-full bg-slate-900" aria-hidden />everyone</span>{onMake && <span className="flex items-center gap-1"><Plus className="h-3.5 w-3.5 text-sky-700" aria-hidden />make more</span>}</span>
        <p className="order-last w-full text-[13px] text-slate-600 @[44rem]:hidden">Press one to show it more or less{offers ? '. The number: how often it is picked here when it is offered.' : '.'}</p>
        {steer && (untouched.length > 0 || changed.length > 0) && <div className="ml-auto flex flex-wrap justify-end gap-2 max-sm:w-full max-sm:justify-start max-sm:[&>button]:h-10">
          {untouched.length > 0 && <Button size="sm" variant="outline" onClick={() => levels.mutate({ keys: untouched.map((r) => r.key), level: 'more' })}>Show more about {place} ({untouched.length})</Button>}
          {changed.length > 0 && <Button size="sm" variant="ghost" onClick={() => setAsking(true)}>All back to normal</Button>}
        </div>}
        <Dialog open={asking} onOpenChange={setAsking}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Back to normal for {place}?</DialogTitle>
              <DialogDescription>{changed.length === 1 ? `${changed[0]!.name} goes` : `All ${changed.length} changed categories go`} back to the normal chance in {game.name}. What was set before is not kept.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAsking(false)}>Keep them</Button>
              <Button onClick={() => { setAsking(false); levels.mutate({ keys: changed.map((r) => r.key), level: 'normal' }); }}>Back to normal</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      <div aria-hidden className={cn('sticky top-(--stays) z-[1] hidden items-end border-y border-slate-100 bg-white px-4 py-2 text-[12px] font-medium leading-4 text-slate-600 @[44rem]:grid', GRID, steer && GRID_CHOOSE)}>
        <span>Category</span><span className="col-span-2">Questions</span><span className="text-right">{offers ? 'Picked here' : 'Played here'}</span><span className="text-right">Everyone</span><span className="text-right">Right</span>{steer && <span>How often {place} sees it</span>}
      </div>
      {own.length > 0 && <>{head(`About ${place}`)}{line(own)}</>}
      {rest.length > 0 && <>{own.length > 0 && head('Everything else')}{line(some)}</>}
      {rows.length === 0 && <p className="border-t border-slate-100 px-4 py-4 text-sm text-slate-600">{text ? 'No category has that name.' : 'Nothing is counted here yet.'}</p>}
      {rest.length > some.length && <button type="button" onClick={() => setAll(true)} className="w-full border-t border-slate-100 px-4 py-2.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">Show all {rest.length}</button>}
      {parts.length > 0 && (
        <details className="group border-t border-slate-200" open={text !== '' || undefined}>
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium text-slate-900 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />Inside the World Cup card ({parts.length})
          </summary>
          {line(parts)}
        </details>
      )}
    </Panel>
  );
}

/** The quizzes that share one set of categories, by the names players know. */
const gameName = (g: { key: string; name: string }): string => (g.key === 'quiz' ? 'Party quiz' : playName(g));
const WHERE = { have: 'country-has', play: 'country-plays', like: 'country-likes' } as const;
const BACK = 'inline-flex min-h-9 items-center gap-1.5 rounded text-[13px] font-medium text-slate-700 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-brand';

function Country({ askAbove, list, code, days, onDays, game, onGame, onCountry }: { askAbove: boolean; list: CountryList; code: string; days: Span; onDays: (d: Span) => void; game: string | null; onGame: (key: string) => void; onCountry: (code: string) => void }) {
  const view = useCountry(code, days);
  const now = useHqClock(30_000).getTime();
  const top = useRef<HTMLDivElement>(null);
  const [opened, setMaking] = useState<(AskStart & { market: string }) | null>(null);
  // Another country closes the window for good: it must not come back with the browser's own back and forward.
  if (opened && opened.market !== code) setMaking(null);
  const making = opened?.market === code ? opened : null;
  const onAsk = (start: AskStart) => setMaking({ ...start, market: code });
  const { data: desk, error: deskError, refetch: readDesk } = useDesk(false);
  const wish = useCountryAsked(code === 'other' ? null : code);
  const v = view.data;
  // An older server has no such list, so there is nothing that could not be read.
  const older = v !== undefined && v.local === undefined;
  // What is on screen from before may have changed since: not good enough to say what nobody asked for.
  const asked = wish.error ? (older ? undefined : null) : wish.data?.asked;
  const picked = v?.games.find((g) => g.key === game) ?? [...(v?.games ?? [])].filter((g) => g.steer === 'category').sort((a, b) => b.share - a.share)[0] ?? null;
  const detail = useCountryGame(code, picked?.key ?? null, days);
  // Always the longer span: a week is too few people to take an idea from.
  const kickOff = useCountryGame(code, code === 'other' ? null : 'zone-match', 28);
  // The same read as the one of the game that is open: its own message has the Retry.
  const saidBelow = picked?.key === 'zone-match' && days === 28 && !detail.data;
  const name = v?.name ?? list.countries.find((c) => c.code === code)!.name;
  const place = code === 'other' ? 'the other countries' : inSentence(name);
  const picks = kickOff.error ? undefined : kickOff.data;
  // Until the desk has answered, the buttons would come in later and move the page.
  const about = v && (desk || deskError) ? aboutRows(v, desk ? { ...desk, old: Boolean(deskError) } : null, picks, asked) : [];
  const namesOf = (much: string) => about.filter((r) => r.much === much).map((r) => r.name);
  const [unread, uncounted] = [namesOf('unread'), namesOf('unknown')];
  const dark = [...unread, ...uncounted];
  // An idea says what is missing or liked now, so nothing comes from a read that failed or is old.
  const sure = !deskError && !wish.error;
  const ideas = v && desk && wish.data && sure ? ideasFor(view.error && v.local ? { ...v, local: { ...v.local, old: true } } : v, desk, picks, wish.data, now) : [];
  // Only what is about the country itself belongs to its games; the rest stands with the categories its people play.
  const own = ideas.filter((i) => !i.ask.category || i.ask.about?.includes(place));
  const others = picked?.key === 'zone-match' ? ideas.filter((i) => !own.includes(i)) : [];
  const listed = realOrders(wish.data?.asked ?? []);
  // The choices on screen may be gone by now, so no button that asks for something works until they are read again.
  const off = deskError ? 'desk-unread' : undefined;
  const readAgain = () => { void readDesk(); if (wish.error) void wish.refetch(); };
  const usual = detail.data ? usualChance(detail.data) : null;
  // What people play is one press away; without anything to say about the games it is all there is.
  const [chosen, setChosen] = useState<{ part: string; from: string } | null>(null);
  const asking = Boolean(v?.local) && !desk && !deskError;
  const main = about.length > 0 || asking;
  const here = chosen?.part === WHERE.like && picked ? WHERE.like : chosen || !main ? WHERE.play : WHERE.have;
  const show = (part: string | null) => { setChosen(part === null ? null : { part, from: here }); if (top.current && top.current.getBoundingClientRect().top < 0) goTo(top.current, 'auto'); };
  // Party quiz stands for all quizzes that share one set of categories.
  const steerable = (row: string) => v?.games.find((g) => g.key === (row === 'party-quiz' ? 'quiz' : row) && g.steer === 'category');
  const steered = new Set(about.map((r) => r.key).filter(steerable));
  const back = (to: string | null) => (to === null ? main : true) && <button type="button" onClick={() => show(to)} className={BACK}><ArrowLeft className="h-4 w-4" aria-hidden />{to === null ? `What our games have about ${place}` : `What people in ${place} play`}</button>;
  const queryClient = useQueryClient();
  const scrolled = useScrolled();
  const railStatuses = new Map<string, RailStatus>();
  for (const [, cached] of queryClient.getQueriesData<CountryView>({ queryKey: ['harness', 'countries'] })) {
    // Without the list of what each game can have, nobody knows that a country is fine.
    if (!desk || deskError || !cached?.code || !cached.local || cached.code === 'other') continue;
    const rows = aboutRows(cached, desk ? { ...desk, old: Boolean(deskError) } : null, undefined, undefined);
    const bareHere = rows.filter((r) => r.much === 'nothing' && !(r.key === 'daily-challenges' && rows.some((x) => x.key === 'party-quiz' && x.much === 'nothing'))).length;
    const begunHere = rows.filter((r) => r.much === 'making').length;
    railStatuses.set(cached.code, bareHere > 0 ? { label: needsSays(bareHere), tone: 'warn' } : rows.some((r) => r.much === 'unread') ? { label: 'Not all could be read', tone: 'warn' } : begunHere > 0 ? { label: 'Waiting', tone: 'warn' } : { label: 'All games ready', tone: 'good' });
  }
  const visibleBare = about.filter((r) => r.much === 'nothing' && !(r.key === 'daily-challenges' && about.some((x) => x.key === 'party-quiz' && x.much === 'nothing'))).length;
  // Counted by the lines on screen, as in the list of countries: two games that share their questions are one line.
  const begun = about.filter((r) => r.much === 'making').length;
  const ready = about.filter((r) => r.much === 'good' || r.much === 'little').length;
  const countedRows = ready + begun + visibleBare + unread.length;
  // Another country starts at its top, wherever the last one was left.
  const pick = (next: string) => { onCountry(next); if (top.current && top.current.getBoundingClientRect().top < 0) goTo(top.current, 'auto'); };
  return (
    <div ref={top} data-stays className="grid items-start gap-x-5 [--stays:8rem] md:[--stays:calc(var(--env-bar,0px)+4.5rem)] xl:[--stays:calc(var(--env-bar,0px)+4rem)] scroll-mt-18 md:scroll-mt-[calc(var(--env-bar,0px)+1rem)] xl:-mb-20 xl:grid-cols-[12.5rem_minmax(0,1fr)]">
      <aside className={cn('sticky top-[calc(var(--env-bar,0px)+1rem)] flex flex-col gap-3 max-xl:hidden', scrolled ? 'max-h-[calc(100dvh-var(--env-bar,0px)-2rem)]' : 'max-h-[calc(100dvh-var(--env-bar,0px)-9.5rem)]')}>
        <CountryRail list={list} code={code} statuses={railStatuses} onPick={pick} />
      </aside>
      {/* The empty end of the page is in here, so the side does not have to give way to it. */}
      <div className="min-w-0 xl:pb-20">
        <header className="sticky top-14 z-[5] -mx-4 -mt-4 mb-1 border-b border-slate-200 bg-[#f4f5f7] px-4 py-3 md:top-[var(--env-bar,0px)] md:-mx-6 md:px-6 xl:-mx-2 xl:px-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="min-w-0 truncate font-display text-2xl font-semibold text-slate-950 max-xl:sr-only">{name}</h2>
            <select aria-label="Country" value={code} onChange={(e) => pick(e.target.value)} className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base font-semibold text-slate-950 focus-visible:outline-2 focus-visible:outline-brand md:max-w-md xl:hidden">
              {list.countries.map((c) => {
                const st = railStatuses.get(c.code)?.label ?? (c.missing !== undefined ? (c.missing > 0 ? needsSays(c.missing) : c.making && c.making > 0 ? 'Waiting' : 'All games ready') : '');
                return <option key={c.code} value={c.code}>{st ? `${c.name} · ${st}` : c.name}</option>;
              })}
            </select>
            {!askAbove && v && code !== 'other' && desk && <Button aria-label="Ask for content" className="max-xl:h-11" disabled={off !== undefined} aria-describedby={off} onClick={() => onAsk({ game: picked && desk.games[askIn(picked.key)]?.offer.kind ? askIn(picked.key) : 'zone-match' })}><Plus className="h-4 w-4" aria-hidden /><span>Ask<span className="max-sm:sr-only"> for content</span></span></Button>}
          </div>
        </header>
        {!v ? <div className="pt-4">{view.error ? <LoadErrorState error={view.error} fallback="Could not load this country." onRetry={() => void view.refetch()} /> : <Loading />}</div> : (
          <div key={code} className={cn('space-y-7 pt-3 transition-opacity [&_:is(a,button,input,select,summary)]:scroll-mt-[calc(var(--stays)+3rem)]', view.isPlaceholderData && 'opacity-60')}>
            {view.error && <RefreshErrorBanner />}
            {askAbove && here === WHERE.have && about.length > 0 && (
              <PageTop
                tone={Boolean(v.local && partUnread(v.local)) || Boolean(deskError) || Boolean(wish.error) ? 'soon' : visibleBare + begun === 0 && dark.length === 0 ? 'good' : 'none'}
                title={ready === countedRows && dark.length === 0 ? `All ${countedRows} games ready.` : `${ready} of ${countedRows} games ready.`}
                about={[visibleBare > 0 ? `${visibleBare} ${visibleBare === 1 ? 'needs' : 'need'} content.` : '', begun > 0 ? `${begun} ${begun === 1 ? 'has' : 'have'} new questions waiting to go live.` : '', unread.length > 0 ? `Could not read ${names(unread)}.` : '', uncounted.length > 0 ? `Not counted: ${names(uncounted)}.` : ''].filter(Boolean).join(' ')}
              />
            )}

            {deskError && <div id="desk-unread"><LoadErrorState error={null} fallback="What can be asked for could not be read just now, so nothing can be asked for here." onRetry={readAgain} /></div>}
            {v.local === null && code !== 'other' && <LoadErrorState error={null} fallback={`What each game has about ${place} could not be read just now.`} onRetry={() => void view.refetch()} />}
            {v.local && partUnread(v.local) && <LoadErrorState error={null} fallback={`Some of what the games have about ${place} could not be read just now.`} onRetry={() => void view.refetch()} />}
            {kickOff.error && !saidBelow && <LoadErrorState error={null} fallback="What people here pick could not be read just now, so ideas from that may be missing." onRetry={() => void kickOff.refetch()} />}
            {desk && !deskError && wish.error && !listed.length && !older && <LoadErrorState error={null} fallback={`What was asked for ${place} could not be read just now, so there are no ideas.`} onRetry={() => void wish.refetch()} />}
            {(main || listed.length > 0) && (
              <Part id={WHERE.have} here={here}>
                <div className="space-y-7">
                  {asking ? <Loading /> : <AboutCountry place={place} rows={about} ideas={own} readAt={v.local?.old ? formatTbilisi(v.local.at) : null} off={off} onAsk={onAsk} steered={steered} onSteer={(row) => { onGame(steerable(row)!.key); show(WHERE.like); }} />}
                  {desk && listed.length > 0 && <Section title={`Asked for ${place}`}>{wish.error && <LoadErrorState error={null} fallback="This list could not be read just now and may be old, so there are no ideas." onRetry={() => void wish.refetch()} />}<AskedList asked={listed} desk={desk} now={now} hideCountry /></Section>}
                  <button type="button" onClick={() => show(WHERE.play)} className="inline-flex min-h-11 items-center gap-1.5 rounded text-sm font-medium text-slate-950 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">What people in {place} play<ArrowRight className="h-4 w-4" aria-hidden /></button>
                </div>
              </Part>
            )}

            <Part id={WHERE.play} here={here}>
              {back(null)}
              <Section
                title={`What people in ${place} play`} description={<>{v.counted === 0 ? 'Nobody is counted yet. The first numbers come tonight; what is shown can be set already.' : <><b className="font-semibold text-slate-950">{n(v.people)}</b> people in {v.counted < v.days ? `the ${v.counted} ${v.counted === 1 ? 'day' : 'days'} counted so far` : `${v.days} days`}, {ofHundred(v.share)} of every 100 players. This number includes guests.</>} The black line is the average of all countries. Press a game to read more about it.</>}
                actions={(
                  <div role="group" aria-label="Days" className="flex rounded-lg bg-slate-200/70 p-0.5">
                    {SPANS.map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => onDays(d)} className={cn('h-10 rounded-md px-3 text-[13px] font-medium sm:h-8 focus-visible:outline-2 focus-visible:outline-brand', days === d ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950')}>{d} days</button>)}
                  </div>
                )}
              >
                <Games view={v} game={picked?.key ?? null} onPick={(key) => { onGame(key); show(WHERE.like); }} />
              </Section>
            </Part>

            {picked && (
              <Part id={WHERE.like} here={here}>
                {back(chosen?.from === WHERE.have ? null : WHERE.play)}
                <Section
                  title={`${gameName(picked)}: categories they like`}
                  description={picked.steer === 'category' ? (detail.data?.offered ? `Players get ${detail.data.offered} categories before each match${usual === null ? '' : `, and each one comes up in ${ofHundred(usual)} of 100 matches`}. Choose what ${place} sees more or less of. New matches follow within two minutes.` : `Choose what ${place} sees more or less of. New rounds follow within two minutes.`) : picked.why}
                >
                  {others.length > 0 && <div className="mb-3 space-y-2"><p className="text-sm font-semibold text-slate-950">Worth asking for</p><IdeaList ideas={others} onAsk={onAsk} /></div>}
                  {detail.data ? (picked.steer === 'category' || detail.data.rows.length > 0) && <GameRows key={`${code}-${picked.key}`} game={detail.data} place={place} days={days} onMake={desk ? onAsk : undefined} off={off} /> : picked.steer !== 'category' ? null : detail.error ? <LoadErrorState error={detail.error} fallback="Could not load the categories." onRetry={() => void detail.refetch()} /> : <Loading />}
                </Section>
              </Part>
            )}
          </div>
        )}
      </div>
      {making && desk && <AskForContent desk={desk} start={making} onClose={() => setMaking(null)} onReadAgain={deskError ? readAgain : undefined} />}
    </div>
  );
}

const Loading = () => <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden /> Loading…</p>;

export function Countries({ code: asked, game, onOpen, askAbove = false }: { /** The page has the button to ask with already. */ askAbove?: boolean; /** From the address. */ code: string | null; game: string | null; onOpen: (code: string, game: string | null) => void }) {
  const [days, setDays] = useState<Span>(28);
  const list = useCountries(days);
  if (!list.data) return list.error ? <LoadErrorState error={list.error} fallback="Could not load the countries." onRetry={() => void list.refetch()} /> : <Loading />;
  const code = list.data.countries.some((c) => c.code === asked) ? asked! : list.data.countries[0]?.code;
  if (!code) return <EmptyState>There is no country to show.</EmptyState>;
  return <Country askAbove={askAbove} list={list.data} code={code} days={days} onDays={setDays} game={game} onGame={(g) => onOpen(code, g)} onCountry={(c) => onOpen(c, game)} />;
}
