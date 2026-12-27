'use client';

import { useState } from 'react';
import { ChevronDown, Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useHqClock } from '@/hooks';
import { countryFlag } from '@/lib/hq-analytics';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { CountryGame, CountryLevel, CountryList, CountryRow, CountryView } from '@/types';
import { EmptyState, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../hq-ui';
import { against, askIn, inOrder, likingOf, ofHundred, usualChance, type RowOrder } from './countries-plan';
import { AboutCountry, Ideas } from './countries-about';
import { aboutRows, hasLocal, ideasFor, inSentence, partUnread } from './countries-local';
import { AskedList, AskForContent, type AskStart } from './ask-content';
import { useCountryAsked, useDesk } from './use-desk';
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

function CountryPicker({ list, code, onPick }: { list: CountryList; code: string; onPick: (code: string) => void }) {
  const [all, setAll] = useState(false);
  const top = Math.max(1, ...list.countries.map((c) => c.people));
  const shown = all ? list.countries : list.countries.filter((c, i) => i < 12 || c.code === code);
  return (
    <nav aria-label="Countries">
      <select aria-label="Country" value={code} onChange={(e) => onPick(e.target.value)} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base font-semibold text-slate-950 focus-visible:outline-2 focus-visible:outline-brand xl:hidden">
        {list.countries.map((c) => <option key={c.code} value={c.code}>{list.counted > 0 ? `${c.name} (${n(c.people)} people)` : c.name}</option>)}
      </select>
      <Panel className="overflow-hidden max-xl:hidden">
        <ul className="py-1.5">
          {shown.map((c) => {
            const on = c.code === code;
            return (
              <li key={c.code}>
                <button type="button" aria-current={on ? 'true' : undefined} onClick={() => onPick(c.code)} className={cn('block w-full px-3.5 py-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand', on ? 'bg-slate-950 text-white' : 'hover:bg-slate-50')}>
                  <span className="flex items-baseline justify-between gap-2 text-sm"><span className="flex min-w-0 gap-2 font-medium"><span aria-hidden>{countryFlag(c.countries.length === 1 ? c.countries[0] : null)}</span><span className="truncate">{c.name}</span></span>{list.counted > 0 && <span className={cn('text-[13px] tabular-nums', on ? 'text-white/75' : 'text-slate-600')}>{n(c.people)}</span>}</span>
                  <span className={cn('mt-1.5 block h-1 rounded-full', on ? 'bg-white/20' : 'bg-slate-100')} aria-hidden><span className={cn('block h-full rounded-full', on ? 'bg-brand' : 'bg-slate-400')} style={{ width: `${(100 * c.people) / top}%` }} /></span>
                  {(c.changed > 0 || c.orders > 0) && <span className={cn('mt-1 block text-[12px]', on ? 'text-white/75' : 'text-slate-600')}>{[c.changed > 0 && `${c.changed} changed`, c.orders > 0 && `${c.orders} ${c.orders === 1 ? 'order' : 'orders'} running`].filter(Boolean).join(', ')}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {list.countries.length > shown.length && <button type="button" onClick={() => setAll(true)} className="w-full border-t border-slate-100 px-3.5 py-2.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50">All {list.countries.length}</button>}
      </Panel>
    </nav>
  );
}

const GAMES_SHOWN = 6;
/** Whether a game that cannot be steered has something about the country in it; '' where that is not known. */
function sameOrNot(view: CountryView, game: string): string {
  if (view.code === 'other' || view.local === undefined) return '';
  const has = hasLocal(view.local, game);
  return has === null ? 'Could not be read' : has ? 'Some is about them' : 'Same for everyone';
}
function Games({ view, game, onPick }: { view: CountryView; game: string | null; onPick: (key: string) => void }) {
  const [all, setAll] = useState(false);
  const counted = view.counted > 0;
  const games = [...view.games].filter((g) => g.plays > 0 || g.steer).sort((a, b) => b.share - a.share);
  const shown = all ? games : games.filter((g, i) => i < GAMES_SHOWN || g.key === game);
  if (games.length === 0) return <EmptyState>Nobody from here has played in these days.</EmptyState>;
  return (
    <Panel className="overflow-hidden">
      <ul className="divide-y divide-slate-100">
        {shown.map((g) => {
          const on = g.key === game;
          return (
            <li key={g.key}>
              <button type="button" aria-pressed={on} onClick={() => onPick(g.key)} className={cn('grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1.5 px-4 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:grid-cols-[13rem_minmax(0,1fr)_7rem_8.5rem]', on ? 'bg-slate-100' : 'hover:bg-slate-50')}>
                <span className="min-w-0 truncate text-sm font-medium text-slate-950">{g.name}</span>
                <span className="max-sm:order-last max-sm:col-span-2">{counted && <Bar here={g.share} everyone={g.everyone} />}</span>
                <span className="text-right text-[13px] tabular-nums text-slate-600">{counted && <><b className="font-semibold text-slate-950">{ofHundred(g.share)}%</b> of plays<span className="sr-only">, everyone {ofHundred(g.everyone)}%</span></>}</span>
                <span className="text-[13px] max-sm:order-last max-sm:col-span-2 sm:text-right">{g.changed > 0 ? <span className="font-medium text-emerald-700">{g.changed} changed</span> : g.steer === 'category' ? <span className="text-sky-700">Choose what it shows</span> : <span className="text-slate-600">{sameOrNot(view, g.key)}</span>}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {games.length > shown.length && <button type="button" onClick={() => setAll(true)} className="w-full border-t border-slate-100 px-4 py-2.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">Show all {games.length} games</button>}
    </Panel>
  );
}

const LEVELS: ReadonlyArray<{ key: CountryLevel; label: string }> = [{ key: 'never', label: 'Never' }, { key: 'less', label: 'Less' }, { key: 'normal', label: 'Normal' }, { key: 'more', label: 'More' }, { key: 'most', label: 'Much more' }];
function Level({ row, onPick }: { row: CountryRow; onPick: (level: CountryLevel) => void }) {
  // The World Cup card is in every match already: it can only be shown less.
  const card = row.worldCup === 'card';
  const options = card ? LEVELS.filter((l) => l.key !== 'more' && l.key !== 'most') : LEVELS;
  return (
    <div role="group" aria-label={`How often ${row.name} is shown`} className="flex overflow-hidden rounded-lg border border-slate-300 bg-white @[34rem]:inline-flex">
      {options.map((l) => {
        const on = row.level === l.key;
        return (
          <button
            key={l.key} type="button" aria-pressed={on} onClick={() => !on && onPick(l.key)}
            className={cn('min-h-11 min-w-0 flex-auto border-l border-slate-200 px-1 py-1.5 text-[13px] font-medium leading-tight first:border-l-0 @[34rem]:min-h-9 @[34rem]:whitespace-nowrap @[34rem]:px-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand', !on ? 'text-slate-600 hover:bg-slate-50 hover:text-slate-950' : l.key === 'normal' ? 'bg-slate-200 text-slate-950' : l.key === 'more' || l.key === 'most' ? 'bg-emerald-700 text-white' : 'bg-amber-400 text-slate-950')}
          >
            {card && l.key === 'normal' ? 'Always' : l.label}
          </button>
        );
      })}
    </div>
  );
}

// By the width of the list, not of the window: the menu and the country list take their part of it first.
const GRID = '@[34rem]:grid-cols-[minmax(0,1fr)_10.5rem_3.5rem]';
const GRID_CHOOSE = '@[52rem]:grid-cols-[minmax(0,1fr)_10.5rem_3.5rem_20rem]';
function Row({ row, game, onLevel, onMake, off }: { row: CountryRow; game: CountryGame; onLevel: ((level: CountryLevel) => void) | null; onMake: (() => void) | null; off?: string }) {
  const l = likingOf(row, game);
  const how = against(l.here, l.everyone);
  return (
    <li className={cn('grid items-center gap-x-5 gap-y-2.5 px-4 py-3', GRID, onLevel && GRID_CHOOSE)}>
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-950 break-words">{row.name}</p>
        <p className="text-[13px] text-slate-600">
          {n(row.questions)} questions
          {onMake && <> · <button type="button" onClick={onMake} disabled={off !== undefined} aria-describedby={off} aria-label={`Make more questions: ${row.name}`} className="rounded font-medium text-sky-700 underline-offset-2 hover:underline disabled:pointer-events-none disabled:text-slate-400 focus-visible:outline-2 focus-visible:outline-brand">make more</button></>}
        </p>
      </div>
      <div>
        {l.here === null ? <p className="text-[13px] text-slate-500">Too few plays to say</p> : (
          <>
            <Bar here={l.here} everyone={l.everyone} tone={how === 'more' ? 'bg-emerald-600' : 'bg-sky-500'} />
            <p className="mt-1.5 text-[13px] tabular-nums text-slate-600"><b className="font-semibold text-slate-950">{ofHundred(l.here)}</b> of 100{l.everyone !== null && <>, everyone {ofHundred(l.everyone)}</>}</p>
          </>
        )}
      </div>
      <p className="text-[13px] tabular-nums text-slate-700 @[34rem]:text-right">{row.answered >= 20 ? <><span className="@[34rem]:hidden">Right answers: </span>{ofHundred(row.correct / row.answered)}%</> : <span className="hidden @[34rem]:inline" />}</p>
      {onLevel && (
        <div className="@[34rem]:col-span-3 @[52rem]:col-span-1">
          <Level row={row} onPick={onLevel} />
          {row.level !== 'normal' && <p className="mt-1 text-[12px] text-slate-600">{[row.chance !== null && `In ${ofHundred(row.chance)} of 100 matches`, row.by && `set by ${row.by}`].filter(Boolean).join(', ')}</p>}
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
  const untouched = game.rows.filter((r) => r.home === game.code && r.worldCup !== 'card' && r.level === 'normal');
  const changed = game.rows.filter((r) => r.level !== 'normal');
  const line = (list: readonly CountryRow[]) => (
    <ul className="divide-y divide-slate-100">
      {list.map((r) => <Row key={r.key} row={r} game={game} onLevel={steer ? (level) => levels.mutate({ keys: [r.key], level }) : null} onMake={onMake && r.orderable === true ? () => onMake({ game: askIn(game.key), category: { id: r.key, name: r.name } }) : null} off={off} />)}
    </ul>
  );
  const head = (title: string) => <p className={cn(HQ_LABEL, 'border-t border-slate-100 bg-slate-50 px-4 py-2')}>{title}</p>;
  const some = text || all ? rest : rest.slice(0, ROWS_SHOWN);
  return (
    <Panel className="@container overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <select aria-label="Order" value={order} onChange={(e) => setOrder(e.target.value as RowOrder)} className="h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-[13px] text-slate-900 max-sm:flex-1 focus-visible:outline-2 focus-visible:outline-brand">
          {ORDERS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a category" aria-label="Find a category" className="h-9 w-44 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-[13px] text-slate-900 placeholder:text-slate-500 max-sm:order-first max-sm:w-full focus-visible:outline-2 focus-visible:outline-brand" />
        <span className="flex items-center gap-3 text-[12px] text-slate-600 max-sm:order-last max-sm:w-full"><span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded-full bg-emerald-600" aria-hidden />more than everyone</span><span className="flex items-center gap-1.5"><span className="h-3 w-0.5 rounded-full bg-slate-900" aria-hidden />everyone</span></span>
        <span className="flex-1 max-sm:hidden" />
        {steer && untouched.length > 0 && <Button size="sm" variant="outline" onClick={() => levels.mutate({ keys: untouched.map((r) => r.key), level: 'more' })}>Show more about {place} ({untouched.length})</Button>}
        {steer && changed.length > 0 && <Button size="sm" variant="ghost" onClick={() => setAsking(true)}>All back to normal</Button>}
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
      <div aria-hidden className={cn('hidden gap-x-5 border-t border-slate-100 px-4 py-2 text-[12px] font-medium text-slate-600 @[34rem]:grid', GRID, steer && GRID_CHOOSE)}>
        <span>Category</span><span>{offers ? 'Picked when offered' : 'Share of plays'}</span><span className="text-right">Right</span>{steer && <span className="hidden @[52rem]:inline">How often {place} sees it</span>}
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

function Country({ code, days, onDays, game, onGame }: { code: string; days: Span; onDays: (d: Span) => void; game: string | null; onGame: (key: string) => void }) {
  const view = useCountry(code, days);
  const now = useHqClock(30_000).getTime();
  const [making, setMaking] = useState<AskStart | null>(null);
  const { data: desk, error: deskError, refetch: readDesk } = useDesk(false);
  const wish = useCountryAsked(code === 'other' ? null : code);
  // What is on screen from before may have changed since: not good enough to say what nobody asked for.
  const asked = wish.error ? null : wish.data?.asked;
  const v = view.data;
  const picked = v?.games.find((g) => g.key === game) ?? [...(v?.games ?? [])].filter((g) => g.steer === 'category').sort((a, b) => b.share - a.share)[0] ?? null;
  const detail = useCountryGame(code, picked?.key ?? null, days);
  // Always the longer span: a week is too few people to take an idea from.
  const kickOff = useCountryGame(code, code === 'other' ? null : 'zone-match', 28);
  if (!v) return view.error ? <LoadErrorState error={view.error} fallback="Could not load this country." onRetry={() => void view.refetch()} /> : <Loading />;
  const place = code === 'other' ? 'the other countries' : inSentence(v.name);
  const picks = kickOff.error ? undefined : kickOff.data;
  // Until the desk has answered, the buttons would come in later and move the page.
  const about = desk || deskError ? aboutRows(v, desk ? { ...desk, old: Boolean(deskError) } : null, picks, asked) : [];
  // An idea says what is missing or liked now, so nothing comes from a read that failed or is old.
  const sure = !deskError && !wish.error;
  const ideas = desk && wish.data && sure ? ideasFor(view.error && v.local ? { ...v, local: { ...v.local, old: true } } : v, desk, picks, wish.data, now) : [];
  const listed = wish.data?.asked ?? [];
  // The choices on screen may be gone by now, so no button that asks for something works until they are read again.
  const off = deskError ? 'desk-unread' : undefined;
  const readAgain = () => { void readDesk(); if (wish.error) void wish.refetch(); };
  const usual = detail.data ? usualChance(detail.data) : null;
  return (
    <div className={cn('min-w-0 space-y-7 transition-opacity', view.isPlaceholderData && 'opacity-60')}>
      {view.error && <RefreshErrorBanner />}
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-950 max-xl:sr-only">{v.name}</h2>
          <p className="text-sm text-slate-600">
            {v.counted === 0 ? 'Nobody is counted yet. The first numbers come tonight; what is shown can be set already.' : <><b className="font-semibold text-slate-950">{n(v.people)}</b> people in {v.counted < v.days ? `the ${v.counted} ${v.counted === 1 ? 'day' : 'days'} counted so far` : `${v.days} days`}, {ofHundred(v.share)} of 100 players.</>}
          </p>
        </div>
        {code !== 'other' && desk && <Button disabled={off !== undefined} aria-describedby={off} onClick={() => setMaking({ game: picked && desk.games[askIn(picked.key)]?.offer.kind ? askIn(picked.key) : 'zone-match' })}><Plus className="h-4 w-4" aria-hidden />Ask for content</Button>}
      </header>

      {deskError && <div id="desk-unread"><LoadErrorState error={null} fallback={`What can be asked for could not be read just now, so nothing can be asked for here.${wish.error && listed.length ? ` What was asked for ${place} may be old too.` : ''}`} onRetry={readAgain} /></div>}
      {v.local === null && code !== 'other' && <LoadErrorState error={null} fallback={`What each game has about ${place} could not be read just now.`} onRetry={() => void view.refetch()} />}
      {v.local && partUnread(v.local) && <LoadErrorState error={null} fallback={`Some of what the games have about ${place} could not be read just now.`} onRetry={() => void view.refetch()} />}
      {about.length > 0 && <AboutCountry place={place} rows={about} readAt={v.local?.old ? formatTbilisi(v.local.at) : null} off={off} onAsk={setMaking} />}
      {ideas.length > 0 && <Ideas ideas={ideas} note={kickOff.error ? 'What people here pick could not be read just now, so ideas from that may be missing.' : null} onAsk={setMaking} />}
      {desk && !deskError && wish.error && <LoadErrorState error={null} fallback={`What was asked for ${place} could not be read just now, so there are no ideas${listed.length ? ', and the list below may be old' : ''}.`} onRetry={() => void wish.refetch()} />}
      {desk && listed.length > 0 && <Section title={`Asked for ${place}`}><AskedList asked={listed} desk={desk} now={now} hideCountry /></Section>}

      <Section
        title="What they play" description={<>The black mark is where everyone is. Click a game to open it.</>}
        actions={(
          <div role="group" aria-label="Days" className="flex rounded-lg bg-slate-200/70 p-0.5">
            {SPANS.map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => onDays(d)} className={cn('h-8 rounded-md px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', days === d ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950')}>{d} days</button>)}
          </div>
        )}
      >
        <Games view={v} game={picked?.key ?? null} onPick={onGame} />
      </Section>

      {picked && (
        <Section
          title={`${picked.name}: what they like`}
          description={picked.steer === 'category' ? (detail.data?.offered ? `Players get ${detail.data.offered} categories before each match${usual === null ? '' : `, and each one comes up in ${ofHundred(usual)} of 100 matches`}. Choose what ${place} sees more or less of. New matches follow within two minutes.` : `Choose what ${place} sees more or less of. New games follow within two minutes.`) : picked.why}
        >
          {detail.data ? (picked.steer === 'category' || detail.data.rows.length > 0) && <GameRows key={`${code}-${picked.key}`} game={detail.data} place={place} days={days} onMake={desk ? setMaking : undefined} off={off} /> : picked.steer !== 'category' ? null : detail.error ? <LoadErrorState error={detail.error} fallback="Could not load the categories." onRetry={() => void detail.refetch()} /> : <Loading />}
        </Section>
      )}
      {making && desk && <AskForContent desk={desk} start={{ ...making, market: code }} onClose={() => setMaking(null)} onReadAgain={deskError ? readAgain : undefined} />}
    </div>
  );
}

const Loading = () => <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden /> Loading…</p>;

export function Countries({ code: asked, game, onOpen }: { /** From the address. */ code: string | null; game: string | null; onOpen: (code: string, game: string | null) => void }) {
  const [days, setDays] = useState<Span>(28);
  const list = useCountries(days);
  if (!list.data) return list.error ? <LoadErrorState error={list.error} fallback="Could not load the countries." onRetry={() => void list.refetch()} /> : <Loading />;
  const code = list.data.countries.some((c) => c.code === asked) ? asked! : list.data.countries[0]?.code;
  if (!code) return <EmptyState>There is no country to show.</EmptyState>;
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[14rem_minmax(0,1fr)]">
      <CountryPicker list={list.data} code={code} onPick={(c) => onOpen(c, game)} />
      <Country key={code} code={code} days={days} onDays={setDays} game={game} onGame={(g) => onOpen(code, g)} />
    </div>
  );
}
