'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, ChevronRight, Loader2, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHarnessFootball, useHarnessFootballClub, useHarnessFootballPeople, useHqClock } from '@/hooks';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessFootball, HarnessFootballClub, HarnessFootballClubDetail, HarnessFootballFault, HarnessFootballFixes, HarnessFootballPeople, HarnessFootballPerson, HarnessFootballPlayer, HarnessFootballTest } from '@/types';
import { EmptyState, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section, Spark, Stat } from '../hq-ui';
import { BEHIND, jobImpact, lastNight, lookedAt, missingAnswers, newsOf, plainWords, previousCount, sortFaults, titleOf, toCompare, type Job } from './faults';
import { Fold } from './fold';
import { some } from './numbers';
import { listed } from './play';
import { FixBadge, ToneMark } from './top';
import { whoFixes } from './who-fixes';

// HQ → Content → Live map → Football database: what we know about every club, footballer by footballer, and what is
// missing or wrong. A copy the database sends every night.

const n = (v: number) => v.toLocaleString('en-US');
const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const GAME: Record<string, string> = { ttt: 'Tic Tac Toe', pass_chain: 'Pass Chain', auction: 'Auction', squad_spin: 'Squad Spin' };
const SOURCE: Record<string, string> = {
  wikipedia: 'Wikipedia',
  wikidata: 'A public fact list',
  tm_season: 'Transfermarkt squads',
  tm_match: 'Match reports',
  tm_lineup: 'Match reports',
  tm_match_or_lineup: 'Match reports',
  checked: 'Checked by us',
};
const FLAG: Record<string, string> = {
  no_game_id: 'The games do not know this player',
  second_record: 'Hidden under a second copy of the club',
  wikidata_only: 'Only one site says so',
  maybe_b_team: 'Perhaps only the B team',
  no_games: 'No league game',
};
/** What a gap is called, and the fault it comes from. */
const ISSUE: Record<string, { label: string; say: (count: number) => string; fault: string }> = {
  stored_twice: { label: 'Stored twice', say: (c) => `The club is stored twice: ${n(c)} footballers are hidden under the second copy`, fault: 'clubs_stored_twice' },
  players_without_game_id: { label: 'Players the games do not know', say: (c) => `The games do not know ${n(c)} of its footballers`, fault: 'players_not_in_game_list' },
  thin_2026_27_squad: { label: 'Thin squad this season', say: (c) => `This season's squad has only ${n(c)} footballers`, fault: 'current_season_thin' },
  seasons_missing: { label: 'Seasons nearly empty', say: (c) => `${n(c)} top-flight ${c === 1 ? 'season has' : 'seasons have'} fewer than 11 footballers`, fault: 'seasons_missing' },
  nationality_missing: { label: 'Nationality missing', say: (c) => `Nationality is missing for ${n(c)} footballers`, fault: 'nationality_missing' },
  wikidata_only_links: { label: 'Weak proof', say: (c) => `For ${n(c)} footballers only one site says they played here`, fault: 'wikidata_only_links' },
  b_team_mixed_in: { label: 'B team mixed in', say: (c) => `${n(c)} footballers may have played only for the B team`, fault: 'b_team_as_first_team' },
  wrong_wikidata_link: { label: 'Wrong Wikidata page', say: () => 'The club is linked to the page of another club', fault: 'clubs_stored_twice' },
};
const HEALTH: Record<HarnessFootballClub['health'], { label: string; dot: string }> = {
  red: { label: 'Big gaps', dot: 'bg-red-500' },
  yellow: { label: 'Some gaps', dot: 'bg-amber-500' },
  green: { label: 'Good', dot: 'bg-emerald-500' },
  grey: { label: 'Small club', dot: 'bg-slate-300' },
};
const FIELD = 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export interface ClubFilter { text: string; country: string; show: string; sort: 'players' | 'name' | 'now' }
/** Pure: the clubs a filter leaves, in order. `show` is a health ("red") or a gap ("stored_twice"). */
export function filterClubs(clubs: readonly HarnessFootballClub[], f: ClubFilter): HarnessFootballClub[] {
  const text = plain(f.text.trim());
  const left = clubs.filter((c) => (!text || plain(c.name).includes(text)) && (!f.country || c.country === f.country) && (!f.show || (f.show in HEALTH ? c.health === f.show : c.issues.some((i) => i.code === f.show))));
  const gap = (c: HarnessFootballClub) => c.issues.find((i) => i.code === f.show)?.n ?? 0;
  if (f.sort === 'name') return left.sort((a, b) => a.name.localeCompare(b.name));
  if (f.sort === 'now') return left.sort((a, b) => (a.current ?? Infinity) - (b.current ?? Infinity) || b.players - a.players);
  // Asked for one gap: the club with the most of it comes first.
  return f.show in ISSUE && f.show !== 'thin_2026_27_squad' ? left.sort((a, b) => gap(b) - gap(a) || b.players - a.players) : left;
}

/** Pure: how often each value occurs, most often first. */
export function tally<T>(rows: readonly T[], of: (row: T) => string | null): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const key = of(r);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Pure: years as a person writes them. */
export function yearsOf(from: number | null, to: number | null, current: boolean): string {
  if (from === null && to === null) return current ? 'now' : '';
  if (current) return `${from ?? '?'} to now`;
  if (from === null || to === null || from === to) return String(from ?? to);
  return `${from} to ${to}`;
}

function Decades({ decades, tall = false }: { decades: Record<string, number>; tall?: boolean }) {
  const keys = Object.keys(decades).map(Number).sort((a, b) => a - b);
  if (!keys.length) return null;
  const all = Array.from({ length: (keys[keys.length - 1] - keys[0]) / 10 + 1 }, (_, i) => keys[0] + i * 10);
  const max = Math.max(...all.map((d) => decades[d] ?? 0));
  if (!tall) {
    return (
      <span className="flex h-6 items-end gap-[2px]" aria-hidden>
        {all.slice(-14).map((d) => (
          <span key={d} className="w-1 rounded-t-[1px] bg-sky-600/70" style={{ height: `${Math.max(4, ((decades[d] ?? 0) / max) * 100)}%` }} />
        ))}
      </span>
    );
  }
  return (
    <ol className="flex items-end gap-[2px]" aria-label="Footballers by decade">
      {all.map((d) => {
        const v = decades[d] ?? 0;
        return (
          <li key={d} className="group flex min-w-0 flex-1 flex-col items-center" title={`${d}s: ${n(v)} footballers`}>
            <span className="text-[12px] tabular-nums text-slate-600 max-md:hidden">{v || ''}</span>
            <span className="flex h-28 w-full items-end justify-center">
              <span className="w-full max-w-6 rounded-t bg-sky-600 transition-colors group-hover:bg-sky-800" style={{ height: v ? `${Math.max(2, (v / max) * 100)}%` : '1px' }} />
            </span>
            <span className={cn('mt-1.5 text-[12px] tabular-nums text-slate-500', all.length > 8 && (d / 10) % 2 && 'invisible')}>{d}s</span>
          </li>
        );
      })}
    </ol>
  );
}

function Bars({ rows, total }: { rows: Array<[string, number]>; total: number }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <ul className="space-y-1.5">
      {rows.map(([label, v]) => (
        <li key={label} className="grid grid-cols-[9.5rem_1fr_auto] items-center gap-3 text-[13px]" title={`${label}: ${n(v)} of ${n(total)}`}>
          <span className="truncate text-slate-700">{label}</span>
          <span className="h-2">
            <span className="block h-full rounded-r bg-sky-600" style={{ width: `${Math.max(0.5, (v / max) * 100)}%` }} />
          </span>
          <span className="w-12 text-right tabular-nums text-slate-900">{n(v)}</span>
        </li>
      ))}
    </ul>
  );
}

export function FaultRow({ f, counted, clubs, next, now, onClubs }: { f: HarnessFootballFault; counted: boolean; clubs: number; /** In the copy that waits to go in: said only when it is worse. */ next?: number; now?: number; onClubs: (() => void) | null }) {
  const [open, setOpen] = useState(false);
  const done = f.status === 'fixed';
  const prev = previousCount(f);
  const wasText = prev ? (prev.isDayBefore ? `was ${n(prev.count)}` : `was ${n(prev.count)} on ${dayLabel(prev.day)}`) : null;
  const fixMark = !done ? whoFixes(`${f.id} ${titleOf(f)}`, now) : null;
  return (
    <div className="border-b border-slate-100 last:border-b-0">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-x-4 px-4 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
        <span className="w-28 shrink-0 text-right tabular-nums">
          <span className="block font-display text-lg font-semibold leading-6 text-slate-950">{n(f.count)}</span>
          {wasText && <span className="block text-[12px] text-slate-600">{wasText}</span>}
          {next !== undefined && next > f.count && <span className="block text-[12px] text-amber-800">{n(next)} in the next copy</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn('block text-sm font-semibold', done ? 'text-slate-500' : 'text-slate-950')}>{titleOf(f)}</span>
          <span className="block text-[13px] leading-snug text-slate-600">{counted ? plainWords(f.hurts) : `Not looked at since ${formatTbilisi(f.checkedAt)}`}</span>
          {fixMark && <FixBadge mark={fixMark} className="mt-1" />}
        </span>
        {done && <span className="shrink-0 text-[13px] text-emerald-700">Repaired</span>}
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="space-y-3 pb-4 pl-[8.5rem] pr-4 text-[13px] leading-relaxed max-sm:pl-4">
          <dl className="max-w-3xl space-y-1 [&>div]:grid [&>div]:grid-cols-[7.5rem_1fr] [&>div]:gap-3 [&_dt]:text-slate-500 [&_dd]:text-slate-800">
            <div><dt>Why it happens</dt><dd>{plainWords(f.cause)}</dd></div>
            <div><dt>Players meet</dt><dd>{plainWords(f.hurts)}</dd></div>
            <div><dt>When repaired</dt><dd>{done ? 'Already repaired' : f.status === 'fixing' ? 'The repair is ready, not switched on' : f.status === 'accepted' ? 'Left as it is' : f.priority === 1 ? 'First' : f.priority === 2 ? 'After the first ones' : 'Later'}</dd></div>
            {prev && <div><dt>{prev.isDayBefore ? 'Day before' : 'Earlier'}</dt><dd>{n(f.count)} now, {wasText}</dd></div>}
            {next !== undefined && next > f.count && <div><dt>Next copy</dt><dd>{n(next)}: more than now. It is tested before the games use it</dd></div>}
            <div><dt>How it is fixed</dt><dd>{plainWords(f.fix)}</dd></div>
            {(f.history?.length ?? 0) > 1 && (
              <div>
                <dt>Day by day</dt>
                <dd>
                  <Spark values={f.history!.map((d) => d.count)} className="max-w-60" />
                  {n(f.history![0].count)} on {dayLabel(f.history![0].day)}, {n(f.history!.at(-1)!.count)} on {dayLabel(f.history!.at(-1)!.day)}
                </dd>
              </div>
            )}
            {f.examples.length > 0 && <div><dt>For example</dt><dd>{f.examples.join(' · ')}</dd></div>}
          </dl>
          {onClubs && clubs > 0 && <Button size="sm" variant="outline" onClick={onClubs}>Show the {n(clubs)} clubs</Button>}
        </div>
      )}
    </div>
  );
}

/** Pure: would Tic Tac Toe take him for this club? */
export function verdictOf(c: HarnessFootballPerson['clubs'][number]): { label: string; tone: string } {
  if (c.usedIn.includes('ttt')) return { label: 'Accepted', tone: 'text-emerald-700' };
  return c.asked ? { label: 'Not in the list', tone: 'text-red-700' } : { label: 'Club not asked', tone: 'text-slate-500' };
}

/** Pure: do our games know this footballer? In one sentence. */
export function personSays(p: Pick<HarnessFootballPerson, 'clubs'>): string {
  if (!p.clubs.some((c) => c.usedIn.length > 0)) return 'No. None of our games knows this footballer yet.';
  const asked = p.clubs.filter((c) => c.asked).length;
  const taken = p.clubs.filter((c) => c.usedIn.includes('ttt')).length;
  if (asked === 0) return 'Yes. But Tic Tac Toe asks about none of these clubs.';
  return taken >= asked ? `Yes. Tic Tac Toe accepts the name for ${asked === 1 ? 'the club' : `all ${n(asked)} clubs`} it asks about.` : `Yes, but Tic Tac Toe accepts the name for only ${n(taken)} of ${n(asked)} clubs it asks about.`;
}

function Person({ p, onOpen }: { p: HarnessFootballPerson; onOpen: (id: string) => void }) {
  return (
    <div className="border-b border-slate-100 px-4 py-3 last:border-b-0">
      <p className="text-[15px] font-semibold leading-snug text-slate-950">{personSays(p)}</p>
      <p className="mt-0.5 text-[13px]">
        <span className="font-semibold text-slate-950">{p.name}</span>
        <span className="text-slate-600">{[p.nationality ?? 'nationality not known', p.position].filter(Boolean).map((x) => `, ${x}`).join('')}</span>
      </p>
      <div className="mt-1.5 overflow-x-auto">
        <table className="w-full table-fixed sm:min-w-[44rem] text-left text-[13px]">
          <colgroup><col className="w-[28%]" /><col className="w-[16%]" /><col className="w-[10%] max-sm:hidden" /><col className="w-[24%] max-sm:hidden" /><col className="w-[22%]" /></colgroup>
          <thead className="sr-only"><tr><th>Club</th><th>Years</th><th className="max-sm:hidden">Games</th><th className="max-sm:hidden">Who says so</th><th>Tic Tac Toe</th></tr></thead>
          <tbody>
            {p.clubs.map((c) => {
              const verdict = verdictOf(c);
              const doubts = c.flags.filter((f) => f !== 'no_game_id' && FLAG[f]).map((f) => FLAG[f]);
              return (
                <tr key={c.id} className="align-top [&>td]:py-1 [&>td]:pr-4">
                  <td><button type="button" onClick={() => onOpen(c.id)} className="max-w-full truncate rounded text-left text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900 focus-visible:outline-2 focus-visible:outline-brand">{c.club}</button></td>
                  <td className="tabular-nums text-slate-700">{yearsOf(c.from, c.to, c.flags.includes('current'))}</td>
                  <td className="tabular-nums text-slate-700 max-sm:hidden">{c.games === null ? '' : `${n(c.games)} ${c.games === 1 ? 'game' : 'games'}`}</td>
                  <td className="text-slate-600 max-sm:hidden">{sourcesOf(c).join(', ')}{doubts.length > 0 && <span className="block text-amber-800">{doubts.join('. ')}</span>}</td>
                  <td className={verdict.tone}>{verdict.label}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PeopleList({ data, error, onOpen }: { data: HarnessFootballPeople | undefined; error: Error | null; onOpen: (id: string) => void }) {
  if (!data) return error ? <p role="alert" className="text-[13px] text-red-700">The search did not work. Try again.</p> : <Loading />;
  if (data.people.length === 0) return <EmptyState>We do not know a footballer with this name.</EmptyState>;
  return (
    <>
      {error && <RefreshErrorBanner />}
      <Panel className="overflow-hidden">{data.people.map((p, i) => <Person key={`${p.name}-${i}`} p={p} onOpen={onOpen} />)}</Panel>
      {data.more && <p className="text-[13px] text-slate-600">There are more. Type more of the name.</p>}
    </>
  );
}

/** Asked about one refused answer: where did he play, who says so, and would the game take him? */
function FindFootballer({ onOpen }: { onOpen: (id: string) => void }) {
  const [text, setText] = useState('');
  const q = text.trim();
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setAsked(q), 250);
    return () => clearTimeout(timer);
  }, [q]);
  const { data, error, isPlaceholderData } = useHarnessFootballPeople(asked);
  // Another name's result never stands under the one being typed.
  const own = asked === q && !isPlaceholderData;
  return (
    <div className="space-y-2.5">
      <label className="relative block max-w-2xl">
        <span className="sr-only">Name of the footballer</span>
        <Search className="pointer-events-none absolute left-4 top-4 h-5 w-5 text-slate-500" aria-hidden />
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a name" autoComplete="off" spellCheck={false} className={cn(FIELD, 'h-13 w-full pl-12 text-base')} />
      </label>
      {q.length >= 3 && <PeopleList data={own ? data : undefined} error={own ? error : null} onOpen={onOpen} />}
    </div>
  );
}

/** A new copy of the database, tested before the games may use it: green and it goes in, one red and the old one stays. */
export function SafetyCheck({ check, days }: { check: NonNullable<HarnessFootball['check']>; days: Array<{ at: string; passed: boolean }> }) {
  const tests = [...check.tests].sort((a, b) => Number(a.ok) - Number(b.ok));
  const failed = tests.filter((t) => !t.ok).length;
  const [all, setAll] = useState(false);
  return (
    <Section title="Was last night’s data safe?" description="Every night the games get new data, but only when no right answer was lost.">
      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
          <p className="text-sm">
            <span className={cn('font-semibold', check.passed ? 'text-emerald-700' : 'text-red-700')}>{check.passed ? `Yes, it passed all ${tests.length} checks` : `It was stopped: ${failed} of ${tests.length} checks failed. The games keep the data of before`}</span>
            <span className="text-slate-600">, {formatTbilisi(check.at)}</span>
          </p>
          {days.length > 1 && (
            <div className="flex items-center gap-2 text-[13px] text-slate-600">The last {days.length} nights<ol className="flex gap-1" aria-label="The last checks, the newest right">
              {[...days].reverse().map((d) => <li key={d.at} title={`${formatTbilisi(d.at)}: ${d.passed ? 'passed' : 'stopped'}`} className={cn('h-4 w-2 rounded-sm', d.passed ? 'bg-emerald-600' : 'bg-red-600')}><span className="sr-only">{formatTbilisi(d.at)}: {d.passed ? 'passed' : 'stopped'}</span></li>)}
            </ol></div>
          )}
        </div>
        <div className="border-t border-slate-100">{tests.filter((t) => all || !t.ok).map((t) => <TestRow key={t.id} t={t} />)}</div>
        {tests.length > failed && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="w-full border-t border-slate-100 px-4 py-2.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">{all ? 'Hide' : 'Show'} the {tests.length - failed} that passed</button>}
      </Panel>
    </Section>
  );
}
/** What the gap fixer did: proven cases go in, the rest stays as it was. */
export function Fixer({ nights, titles }: { nights: readonly HarnessFootballFixes[]; titles: ReadonlyMap<string, string> }) {
  const [last] = nights;
  const [result, setResult] = useState<'fixed' | 'held'>('fixed');
  const total = (of: 'fixed' | 'held') => last.byFault.reduce((sum, f) => sum + f[of], 0);
  const name = (fault: string) => titles.get(fault) ?? fault.replaceAll('_', ' ');
  const rows = last.byFault.filter((f) => f.fixed > 0).sort((a, b) => b.fixed - a.fixed);
  const none = last.byFault.filter((f) => f.fixed === 0).sort((a, b) => b.tried - a.tried);
  const samples = last.samples.filter((s) => s.result === result);
  const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
  return (
    <Section title="Gap fixer" description="It takes the gaps players meet most and looks for proof in two separate sources. What it cannot prove, it leaves alone.">
      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-slate-100 px-4 py-3 text-sm">
          <p><span className="font-semibold text-slate-950">{n(total('fixed'))} proven, {n(total('held'))} left alone</span><span className="text-slate-600">, {formatTbilisi(last.at)}</span></p>
          <p className="text-slate-600">{dollars(last.spentCents)} of {dollars(last.limitCents)} spent</p>
        </div>
        {nights.length > 1 && <div className="border-b border-slate-100 px-4 py-3"><p className={HQ_LABEL}>Proven each night</p><Spark values={[...nights].reverse().map((d) => d.byFault.reduce((sum, f) => sum + f.fixed, 0))} tone="emerald" className="mt-1 max-w-60" /></div>}
        <ul className="grid gap-x-8 gap-y-3 px-4 py-4 empty:hidden sm:grid-cols-2">
          {rows.map((f) => (
            <li key={f.fault}>
              <p className="flex items-baseline justify-between gap-3 text-[13px]"><span className="text-slate-900">{name(f.fault)}</span><span className="shrink-0 tabular-nums text-slate-600">{n(f.fixed)} of {n(f.tried)}</span></p>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden><span className="block h-full rounded-full bg-emerald-600" style={{ width: `${f.tried ? (100 * f.fixed) / f.tried : 0}%` }} /></span>
            </li>
          ))}
        </ul>
        {none.length > 0 && <p className="border-t border-slate-100 px-4 py-3 text-[13px] leading-relaxed text-slate-600"><span className="font-medium text-slate-900">No proof found yet:</span> {none.map((f) => `${name(f.fault)} (${n(f.tried)})`).join(', ')}.</p>}
        {last.samples.length > 0 && (
          <details className="group border-t border-slate-100">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">Read some of its cases<ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden /></summary>
            <div className="flex gap-2 px-4 pb-2 pt-1">
              {(['fixed', 'held'] as const).map((r) => <button key={r} type="button" aria-pressed={result === r} onClick={() => setResult(r)} className={cn('rounded-full border px-3 py-1 text-[13px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand', result === r ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-700 hover:bg-slate-50')}>{r === 'fixed' ? 'Proven' : 'Left alone'}</button>)}
            </div>
            <ul className="max-h-96 overflow-y-auto">
              {samples.map((s) => <li key={s.id} className="border-t border-slate-100 px-4 py-2.5"><p className="text-sm text-slate-950">{s.say}</p><p className="text-[13px] leading-relaxed text-slate-600">{s.why}</p></li>)}
              {samples.length === 0 && <li className="px-4 py-3 text-[13px] text-slate-600">None among these cases.</li>}
            </ul>
          </details>
        )}
      </Panel>
    </Section>
  );
}
/** Whether a new copy may be used, and what the gap fixer proposed. */
export function FactsChecks() {
  const { data } = useHarnessFootball();
  if (!data) return null;
  return (
    <>
      {data.check && <SafetyCheck check={data.check} days={data.checks ?? []} />}
      {data.fixes && data.fixes.length > 0 && <Fixer nights={data.fixes} titles={new Map(data.faults.map((f) => [f.id, f.title]))} />}
    </>
  );
}

/** What the watchman found: per job, what it means for players and whether somebody has to do something. */
export function Watch({ jobs, at }: { jobs: readonly HarnessFootballTest[]; at: string }) {
  const stopped = jobs.filter((w) => !w.ok);
  const [all, setAll] = useState(false);
  const running = jobs.filter((w) => w.ok);
  return (
    <Section title="Is everything really running?" description={`The watchman looks at what each job brought, not only at whether it ended. Last look ${formatTbilisi(at)}.`}>
      <Panel className="overflow-hidden">
        <p className="border-b border-slate-100 px-4 py-3 text-sm">
          <span className={cn('font-semibold', jobs.length === 0 ? 'text-slate-600' : stopped.length ? 'text-red-700' : 'text-emerald-700')}>{jobs.length === 0 ? 'No jobs were checked' : stopped.length ? `${stopped.length} of ${jobs.length} jobs need attention` : `All ${jobs.length} jobs did their work`}</span>
        </p>
        {[...stopped, ...(all ? running : [])].map((t) => <TestRow key={t.id} t={t} impact={t.ok ? undefined : jobImpact({ id: t.id, title: t.title, state: t.state ?? 'new', detail: t.detail })} />)}
        {running.length > 0 && <button type="button" onClick={() => setAll(!all)} className="w-full px-4 py-2.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">{all ? 'Hide' : 'Show'} the {running.length} that work</button>}
      </Panel>
    </Section>
  );
}
function TestRow({ t, impact, now }: { t: HarnessFootballTest; impact?: ReturnType<typeof jobImpact>; now?: number }) {
  const [open, setOpen] = useState(false);
  const Icon = t.ok ? Check : X;
  return (
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 border-b border-slate-100 px-4 py-2.5 text-left last:border-b-0 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', t.ok ? 'text-emerald-700' : 'text-red-700')} aria-label={t.ok ? 'Passed' : 'Failed'} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-slate-950">{impact ? impact.name : t.title}</span>
        {impact && <span className="block text-[13px] leading-relaxed text-slate-800">{impact.forPlayers} {impact.action}</span>}
        <span className={cn('block text-[13px] leading-relaxed text-slate-600', !open && (t.ok ? 'truncate' : 'line-clamp-2'))}>{t.detail}</span>
        {!t.ok && <FixBadge mark={whoFixes(`${t.id} ${t.title} ${t.detail}`, now)} className="mt-1" />}
      </span>
    </button>
  );
}

const PAGE = 15;
export function FootballView({ data, now, onOpen, onPrograms, onTransfers, transfers, comes = [], late: facts = [], missingWho, broken, behind: late }: { /** What of the football is missing, and since when. */ late?: ReadonlyArray<{ name: string; since: string; who?: string }>; /** Who acts on Tic Tac Toe missing answers, only when really known. */ missingWho?: string; /** What still comes in every day. */ comes?: readonly string[]; data: HarnessFootball; now?: number; /** "6 of our 43 sources are out of date" */ behind?: string; onOpen: (id: string) => void; onPrograms?: () => void; onTransfers?: () => void; /** New ones confirmed today. */ transfers?: number; /** The jobs that need a person. Missing: every one that is not fine. */ broken?: ReadonlyArray<Pick<Job, 'id' | 'title' | 'state' | 'detail'>> }) {
  const [filter, setFilter] = useState<ClubFilter>({ text: '', country: '', show: '', sort: 'players' });
  const [shown, setShown] = useState(PAGE);
  const set = (part: Partial<ClubFilter>) => { setFilter({ ...filter, ...part }); setShown(PAGE); };
  const clubs = useMemo(() => filterClubs(data.clubs, filter), [data.clubs, filter]);
  const countries = useMemo(() => tally(data.clubs, (c) => c.country).map(([c]) => c).sort(), [data.clubs]);
  const withGap = useMemo(() => new Map(tally(data.clubs.flatMap((c) => c.issues), (i) => i.code)), [data.clubs]);
  const { person, program, repaired, stale } = sortFaults(data.faults, data.takenAt);
  const news = newsOf(lastNight(data.faults, data.takenAt), transfers);
  const missing = missingAnswers(data);
  const [allClubs, setAllClubs] = useState(false);
  const [behind, setBehind] = useState(false);
  const empty: ReadonlyArray<Pick<Job, 'id' | 'title' | 'state' | 'detail'>> = broken ?? (data.check?.watch ?? []).filter((w) => !w.ok).map((w) => ({ id: w.id, title: w.title, state: w.state ?? 'new', detail: w.detail }));
  const showGap = (f: HarnessFootballFault) => Object.keys(ISSUE).find((code) => ISSUE[code].fault === f.id && withGap.has(code)) ?? null;
  const fault = (f: HarnessFootballFault) => {
    const code = showGap(f);
    return <FaultRow key={f.id} f={f} counted={lookedAt(f, data.takenAt)} clubs={code ? (withGap.get(code) ?? 0) : 0} next={data.check?.counts?.[f.id]} now={now} onClubs={code ? () => goTo(code) : null} />;
  };
  const goTo = (code: string) => {
    set({ show: code, text: '', country: '' });
    setBehind(true);
    setAllClubs(true);
    requestAnimationFrame(() => document.getElementById('football-clubs')?.scrollIntoView({ behavior: 'smooth' }));
  };
  return (
    <div className="space-y-8">
      {empty.length > 0 && (
        <button type="button" onClick={onPrograms} className="flex w-full items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-left text-sm text-red-900 hover:border-red-400 focus-visible:outline-2 focus-visible:outline-brand">
          <ul className="min-w-0 flex-1 space-y-2">
            {empty.map((w) => {
              const impact = jobImpact(w);
              return (
                <li key={w.id} className="space-y-1">
                  <p><b className="font-semibold">{impact.name}:</b> {impact.forPlayers} {impact.action}{w.detail ? ` (${w.detail})` : ''}</p>
                  <FixBadge mark={whoFixes(`${w.id} ${w.title} ${w.detail}`, now)} />
                </li>
              );
            })}
          </ul>
          <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        </button>
      )}
      {(facts.length > 0 || Boolean(missing)) && (() => {
        const missingRows = [...facts, ...(missing ? [{ name: 'Right answers in Tic Tac Toe', since: `${n(missing)} missing answers`, who: missingWho }] : [])];
        const marks = missingRows.map((x) => whoFixes(`${x.name} ${x.since}`, now));
        const allBeingFixed = marks.length > 0 && marks.every((m) => m.owner === 'fixing');
        return (
          <Section
            title="What is missing"
            description={BEHIND}
            actions={allBeingFixed ? <FixBadge mark={{ owner: 'fixing', label: 'Being fixed', note: marks.length === 1 ? '' : `All ${marks.length}`, dated: marks.map((m) => m.dated ?? '').sort()[0] || undefined }} /> : undefined}
          >
            <Panel>
              <dl className="divide-y divide-slate-100">
                {missingRows.map((x, i) => {
                  const mark = marks[i]!;
                  return (
                    <div key={x.name} className="flex items-baseline justify-between gap-4 px-4 py-3 text-sm max-sm:flex-col max-sm:gap-1.5">
                      <dt className="min-w-0 space-y-0.5">
                        <span className="block font-semibold text-slate-950">{x.name}</span>
                        {x.who && <span className="block text-[13px] font-normal text-slate-600">{x.who}</span>}
                        {allBeingFixed ? (mark.note && <span className="block text-[12.5px] font-normal text-slate-600">{mark.note}</span>) : <FixBadge mark={mark} className="mt-1" />}
                      </dt>
                      <dd className="shrink-0 tabular-nums text-slate-700">{x.since}</dd>
                    </div>
                  );
                })}
              </dl>
            </Panel>
          </Section>
        );
      })()}

      <Section title="Do our games know this footballer?">
        <FindFootballer onOpen={onOpen} />
      </Section>

      <Section title="New since yesterday" description={comes.length > 0 ? `New ${listed(comes)} come in every day.` : undefined}>
        <Panel>
          {news.length === 0 ? <p className="px-4 py-3 text-sm text-slate-700">Nothing new that a player would notice.</p>
            : <ul className="divide-y divide-slate-100">{news.map((x) => <li key={x.text} className="flex items-center gap-3 px-4 py-3 text-sm text-slate-950"><ToneMark tone={x.good ? 'good' : 'bad'} />{x.text}</li>)}</ul>}
        </Panel>
      </Section>

      <Panel className="overflow-hidden">
        <Fold flat title="All sources and clubs" says={late ?? 'What is old, what is missing, and every club'} open={behind} onOpen={setBehind}>
        {person.length > 0 && <Fold flat title="To compare by hand" says={`${toCompare(person)} that may be stored twice`}>{person.map(fault)}</Fold>}
        {(onPrograms || onTransfers) && (
          <div className="flex flex-wrap gap-2 border-b border-slate-200 px-4 py-3">
            {onPrograms && <Button size="sm" variant="outline" className="h-10" onClick={onPrograms}>Sources and programs</Button>}
            {onTransfers && <Button size="sm" variant="outline" className="h-10" onClick={onTransfers}>Transfers of this season</Button>}
          </div>
        )}
        {program.length + repaired.length > 0 && <Fold flat title="Gaps that programs fill" says={`${some(program.length, 'kind', 'kinds')}, counted again every night`}>{[...program, ...repaired].map(fault)}</Fold>}
        {stale.length > 0 && <Fold flat title="Not looked at again" says={`${some(stale.length, 'older line', 'older lines')}, perhaps not true any more`}>{stale.map(fault)}</Fold>}
        <div id="football-clubs" className="scroll-mt-20">
        <Fold title="Clubs one by one" says={`The ${n(data.clubs.length)} biggest, footballer by footballer`} open={allClubs} onOpen={setAllClubs}>
          <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative max-sm:w-full">
              <span className="sr-only">Find a club</span>
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden />
              <input value={filter.text} onChange={(e) => set({ text: e.target.value })} placeholder="Find a club" className={cn(FIELD, 'w-60 pl-9 max-sm:w-full')} />
            </label>
            <select aria-label="Country" value={filter.country} onChange={(e) => set({ country: e.target.value })} className={cn(FIELD, 'max-sm:min-w-0 max-sm:flex-1 max-sm:basis-[45%]')}>
              <option value="">All countries</option>
              {countries.map((c) => <option key={c}>{c}</option>)}
            </select>
            <select aria-label="Gaps" value={filter.show} onChange={(e) => set({ show: e.target.value })} className={cn(FIELD, 'max-sm:min-w-0 max-sm:flex-1 max-sm:basis-[45%]')}>
              <option value="">All clubs</option>
              {(['red', 'yellow', 'green'] as const).map((h) => <option key={h} value={h}>{HEALTH[h].label}</option>)}
              {Object.entries(ISSUE).filter(([code]) => withGap.has(code)).map(([code, i]) => <option key={code} value={code}>{i.label}</option>)}
            </select>
            <select aria-label="Order" value={filter.sort} onChange={(e) => set({ sort: e.target.value as ClubFilter['sort'] })} className={cn(FIELD, 'max-sm:min-w-0 max-sm:flex-1 max-sm:basis-[45%]')}>
              <option value="players">Most footballers first</option>
              <option value="now">Thinnest squad now first</option>
              <option value="name">By name</option>
            </select>
          </div>
          {clubs.length === 0 ? (
            <EmptyState>No club fits.</EmptyState>
          ) : (
            <Panel className="overflow-hidden">
              <div aria-hidden className="hidden items-center gap-4 border-b border-slate-200 px-4 py-2 text-[12px] font-medium text-slate-600 md:flex">
                <span className="w-2" /><span className="w-56">Club</span><span className="w-24 text-right">Footballers</span><span className="w-24 text-right max-lg:hidden">There now</span><span className="w-24 max-lg:hidden">By decade</span><span className="flex-1">Biggest gap</span><span className="w-4" />
              </div>
              {clubs.slice(0, shown).map((c) => {
                const issue = c.issues.find((i) => i.code === filter.show) ?? c.issues[0];
                return (
                  <button key={c.id} id={`club-${c.id}`} type="button" onClick={() => onOpen(c.id)} className="flex w-full items-center gap-4 border-b border-slate-100 px-4 py-2.5 text-left last:border-b-0 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
                    <span className={cn('h-2 w-2 shrink-0 rounded-full', HEALTH[c.health].dot)} role="img" aria-label={HEALTH[c.health].label} title={HEALTH[c.health].label} />
                    <span className="w-56 min-w-0 shrink-0 max-md:w-auto max-md:flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-950">{c.name}</span>
                      <span className="block truncate text-[13px] text-slate-600">{[c.country, yearsOf(c.from, c.to, false)].filter(Boolean).join(', ')}</span>
                      {issue && <span className="block text-[13px] leading-snug text-slate-600 md:hidden">{ISSUE[issue.code]?.say(issue.n) ?? issue.code}</span>}
                    </span>
                    <span className="shrink-0 text-right text-[13px] text-slate-600 md:w-24"><span className="text-sm font-semibold tabular-nums text-slate-950">{n(c.players)}</span><span className="sr-only"> footballers</span></span>
                    <span className="w-24 shrink-0 text-right text-[13px] tabular-nums text-slate-600 max-lg:hidden">{c.current === null ? '–' : n(c.current)}</span>
                    <span className="w-24 shrink-0 max-lg:hidden"><Decades decades={c.decades} /></span>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-slate-600 max-md:hidden">{issue ? (ISSUE[issue.code]?.say(issue.n) ?? issue.code) : 'Nothing missing that we know of'}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                  </button>
                );
              })}
              {clubs.length > shown && <button type="button" onClick={() => setShown(shown + 60)} className="w-full px-4 py-2.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">Show more, {n(clubs.length - shown)} left</button>}
            </Panel>
          )}
          </div>
        </Fold>
        </div>
        </Fold>
      </Panel>
    </div>
  );
}

const sourcesOf = (p: HarnessFootballPlayer) => [...new Set(p.sources.map((s) => SOURCE[s] ?? s))];
const POSITIONS = ['Goalkeeper', 'Defender', 'Midfielder', 'Forward'];
const SHOWS: Array<[string, string, (p: HarnessFootballPlayer) => boolean]> = [
  ['', 'All footballers', () => true],
  ['now', 'Marked as there now', (p) => p.flags.includes('current')],
  ['used', 'Used in a game', (p) => p.usedIn.length > 0],
  ['unknown', 'The games do not know', (p) => p.flags.includes('no_game_id')],
  ['nation', 'Nationality missing', (p) => !p.nationality],
  ['weak', 'Weak proof', (p) => p.flags.includes('wikidata_only') || p.flags.includes('maybe_b_team')],
];

export function ClubView({ club, onBack }: { club: HarnessFootballClubDetail; onBack: () => void }) {
  const [text, setText] = useState('');
  const [position, setPosition] = useState('');
  const [nation, setNation] = useState('');
  const [show, setShow] = useState('');
  const [shown, setShown] = useState(100);
  const nations = useMemo(() => tally(club.squad, (p) => p.nationality), [club.squad]);
  const list = useMemo(() => {
    const t = plain(text.trim());
    const fits = SHOWS.find(([k]) => k === show)![2];
    return club.squad.filter((p) => (!t || plain(p.name).includes(t)) && (!position || p.position === position) && (!nation || p.nationality === nation) && fits(p));
  }, [club.squad, text, position, nation, show]);
  const from = club.squad.length - nations.reduce((a, [, v]) => a + v, 0);
  const sources = Object.entries(club.sources).filter(([, v]) => v > 0).map(([k, v]): [string, number] => [SOURCE[k] ?? k, v]).sort((a, b) => b[1] - a[1]);
  const positions = POSITIONS.map((p): [string, number] => [p, club.squad.filter((x) => x.position === p).length]);
  return (
    <div className="space-y-8">
      <div>
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 rounded text-sm font-medium text-slate-600 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          <ArrowLeft className="h-4 w-4" aria-hidden /> All clubs
        </button>
        <h2 className="mt-3 font-display text-2xl font-semibold text-slate-950">{club.name}</h2>
        <p className="mt-0.5 flex items-center gap-2 text-sm text-slate-600">
          <span className={cn('h-2 w-2 rounded-full', HEALTH[club.health].dot)} aria-hidden />
          {[HEALTH[club.health].label, club.country, club.from ? `footballers since ${club.from}` : null].filter(Boolean).join(', ')}
        </p>
      </div>
      <Panel className="grid grid-cols-2 divide-x divide-slate-100 sm:grid-cols-4">
        <Stat label="Footballers" value={n(club.players)} />
        <Stat label="Marked as there now" value={club.current === null ? 'Not known' : n(club.current)} tone={club.current !== null && (club.current < 18 || club.current > 45) ? 'attention' : 'neutral'} hint={club.current !== null && club.current > 45 ? 'Too many: some have left' : undefined} />
        <Stat label="Right in Tic Tac Toe" value={club.answers ? n(club.answers) : 'Not used'} />
        <Stat label="Games do not know" value={n(club.squad.filter((p) => p.flags.includes('no_game_id')).length)} />
      </Panel>
      {club.issues.length > 0 && (
        <Section title="Missing or wrong here">
          <Panel>
            <ul className="divide-y divide-slate-100 text-sm text-slate-800">
              {club.issues.map((i) => (
                <li key={i.code} className="px-4 py-2.5">
                  {ISSUE[i.code]?.say(i.n) ?? i.code}
                  {i.code === 'seasons_missing' && club.missing.length > 0 && <span className="text-slate-600">: {club.missing.map((y) => `${y}/${String(y + 1).slice(2)}`).join(', ')}</span>}
                </li>
              ))}
            </ul>
          </Panel>
        </Section>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="By decade" description="Footballers who played there in each one.">
          <Panel className="px-4 pb-3 pt-4"><Decades decades={club.decades} tall /></Panel>
        </Section>
        <Section title="From where" description={from ? `Not known for ${n(from)}.` : 'Known for everybody.'}>
          <Panel className="px-4 py-4"><Bars rows={nations.slice(0, 8)} total={club.squad.length} /></Panel>
        </Section>
        <Section title="Positions" description={`Not known for ${n(club.squad.filter((p) => !p.position).length)}.`}>
          <Panel className="px-4 py-4"><Bars rows={positions} total={club.squad.length} /></Panel>
        </Section>
        <Section title="Who says so" description="A footballer can have several sources.">
          <Panel className="px-4 py-4"><Bars rows={sources} total={club.players} /></Panel>
        </Section>
      </div>
      <Section title="Footballers" description={`${n(list.length)} of ${n(club.squad.length)}.`}>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative">
            <span className="sr-only">Find a footballer</span>
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden />
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Find a footballer" className={cn(FIELD, 'w-60 pl-9 max-sm:w-full')} />
          </label>
          <select aria-label="Position" value={position} onChange={(e) => setPosition(e.target.value)} className={FIELD}>
            <option value="">All positions</option>
            {POSITIONS.map((p) => <option key={p}>{p}</option>)}
          </select>
          <select aria-label="Nationality" value={nation} onChange={(e) => setNation(e.target.value)} className={FIELD}>
            <option value="">From everywhere</option>
            {nations.map(([c, v]) => <option key={c} value={c}>{c} ({v})</option>)}
          </select>
          <select aria-label="Show" value={show} onChange={(e) => setShow(e.target.value)} className={FIELD}>
            {SHOWS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </div>
        {list.length === 0 ? (
          <EmptyState>No footballer fits.</EmptyState>
        ) : (
          <Panel className="overflow-x-auto">
            <table className="w-full min-w-[56rem] text-left text-[13px]">
              <thead>
                <tr className={cn(HQ_LABEL, 'border-b border-slate-200 [&>th]:px-4 [&>th]:py-2.5')}>
                  <th>Name</th><th>From</th><th>Position</th><th>Years</th><th className="text-right">Games</th><th>Who says so</th><th>Used in</th><th>To check</th>
                </tr>
              </thead>
              <tbody>
                {list.slice(0, shown).map((p, i) => (
                  <tr key={`${p.name}-${p.from}-${i}`} className="border-b border-slate-100 align-top last:border-b-0 [&>td]:px-4 [&>td]:py-2">
                    <td className="font-semibold text-slate-950">{p.name}</td>
                    <td className={p.nationality ? 'text-slate-700' : 'text-amber-800'}>{p.nationality ?? 'Not known'}</td>
                    <td className="text-slate-700">{p.position ?? ''}</td>
                    <td className="whitespace-nowrap tabular-nums text-slate-700">{yearsOf(p.from, p.to, p.flags.includes('current'))}</td>
                    <td className="text-right tabular-nums text-slate-700">{p.games ?? ''}</td>
                    <td className="whitespace-nowrap text-slate-600" title={sourcesOf(p).join(', ')}>{sourcesOf(p).length > 1 ? `${sourcesOf(p).length} sources` : sourcesOf(p)[0]}</td>
                    <td className="text-slate-600">{p.usedIn.map((g) => GAME[g] ?? g).join(', ')}</td>
                    <td className="text-amber-800">{p.flags.filter((f) => FLAG[f]).map((f) => FLAG[f]).join('. ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}
        {list.length > shown && <Button variant="outline" size="sm" onClick={() => setShown(shown + 300)}>Show more ({n(list.length - shown)} left)</Button>}
      </Section>
    </div>
  );
}

const Loading = () => (
  <div className="flex items-center gap-2 text-sm text-slate-600">
    <Loader2 className="h-4 w-4 animate-spin" /> Loading…
  </div>
);

function Club({ id, onBack }: { id: string; onBack: () => void }) {
  const { data, error, refetch } = useHarnessFootballClub(id);
  if (data) return <>{error && <RefreshErrorBanner className="mb-4" />}<ClubView club={data} onBack={onBack} /></>;
  return error ? (
    <div className="space-y-4">
      <Button variant="outline" size="sm" onClick={onBack}>All clubs</Button>
      <LoadErrorState error={error} fallback="Could not load the club" onRetry={() => void refetch()} />
    </div>
  ) : (
    <Loading />
  );
}

type ViewMore = Omit<Parameters<typeof FootballView>[0], 'data' | 'onOpen'>;
export function Football({ club, onClub, ...more }: { club: string | null; onClub: (id: string | null) => void } & ViewMore) {
  const { data, error, refetch } = useHarnessFootball();
  const clock = useHqClock(60_000).getTime();
  const last = useRef(club);
  useEffect(() => {
    if (!club && last.current) document.getElementById(`club-${last.current}`)?.scrollIntoView({ block: 'center' });
    last.current = club;
  }, [club]);
  // The list stays behind an open club, so its filter and place are there on the way back.
  return (
    <>
      {club && <Club key={club} id={club} onBack={() => onClub(null)} />}
      <div hidden={Boolean(club)}>
        <ClubList data={data} error={error} now={clock} onRetry={() => void refetch()} onClub={onClub} {...more} />
      </div>
    </>
  );
}

const OLD_MS = 2 * 86_400_000;
export function ClubList({ data, error, now, onRetry, onClub, ...more }: { data: HarnessFootball | undefined; error: Error | null; now: number; onRetry: () => void; onClub: (id: string) => void } & ViewMore) {
  if (!data) return error ? <LoadErrorState error={error} fallback="Could not load the football database" onRetry={onRetry} /> : <Loading />;
  if (!data.takenAt) return <EmptyState>The football database has not sent its copy yet. It comes every night.</EmptyState>;
  return (
    <div className="space-y-4">
      {error && <RefreshErrorBanner />}
      {now - Date.parse(data.takenAt) > OLD_MS ? (
        <p role="alert" className="text-[13px] font-medium text-red-700">This copy is old: {formatTbilisi(data.takenAt)}. A new one should come every night.</p>
      ) : null}
      <FootballView data={data} now={now} onOpen={onClub} {...more} />
      <p className="text-[13px] text-slate-600">Counted {formatTbilisi(data.takenAt)}, and again every night.</p>
    </div>
  );
}
