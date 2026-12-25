'use client';

import { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useDecideRefused, useHarnessAnswerChecks, useHarnessRefused } from '@/hooks';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessRefused, HarnessRefusedAnswer, HarnessRefusedDay } from '@/types';
import { EmptyState, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section, Stat } from '../hq-ui';

// HQ → Content → Live map → Refused answers: what players typed and a game refused, read again every day. The share
// that was right after all is the number to push down; what is proven waits here for the next load or for a person.
// Beside them stand the right answers the Answer Hunter found before anybody typed them.

const n = (v: number) => v.toLocaleString('en-US');
const pct = (part: number, of: number) => (of ? (100 * part) / of : 0);
const share = (part: number, of: number) => (of ? `${pct(part, of).toFixed(1)}%` : 'None read');
const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const FIELD = 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand';

export type RefusedSum = Pick<HarnessRefusedDay, 'refused' | 'judged' | 'right' | 'unsure' | 'spentCents'>;
/** Pure: the counts of some lines together. */
export const sumOf = (rows: readonly HarnessRefusedDay[]): RefusedSum =>
  rows.reduce<RefusedSum>((t, r) => ({ refused: t.refused + r.refused, judged: t.judged + r.judged, right: t.right + r.right, unsure: t.unsure + r.unsure, spentCents: t.spentCents + r.spentCents }), { refused: 0, judged: 0, right: 0, unsure: 0, spentCents: 0 });

/** Pure: one line per day, oldest first, and one per game, the one that wrongs most players first. */
export function byDay(days: readonly HarnessRefusedDay[]): Array<RefusedSum & { day: string }> {
  return [...new Set(days.map((d) => d.day))].sort().map((day) => ({ day, ...sumOf(days.filter((d) => d.day === day)) }));
}
export function byGame(days: readonly HarnessRefusedDay[]): Array<RefusedSum & { game: string; likely: number }> {
  return [...new Set(days.map((d) => d.game))]
    .map((game) => {
      const s = sumOf(days.filter((d) => d.game === game));
      // Not everything refused is read: the share found in what was read, over all that was refused.
      return { game, ...s, likely: Math.round((s.refused * pct(s.right, s.judged)) / 100) };
    })
    .sort((a, b) => b.likely - a.likely || b.refused - a.refused);
}
/** Pure: the last week the check ran, and the week before it. */
export function weeksOf(days: readonly HarnessRefusedDay[]) {
  const all = [...new Set(days.map((d) => d.day))].sort().reverse();
  const last = new Set(all.slice(0, 7));
  const before = new Set(all.slice(7, 14));
  return { days: last.size, now: days.filter((d) => last.has(d.day)), before: before.size === 7 ? days.filter((d) => before.has(d.day)) : [] };
}

const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function DayChart({ rows }: { rows: ReturnType<typeof byDay> }) {
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(5, Math.ceil(Math.max(...rows.map((r) => pct(r.right, r.judged))) / 5) * 5);
  // Another game can have fewer days than the bar the pointer was on.
  const on = Math.min(at ?? rows.length - 1, rows.length - 1);
  const shown = rows[on];
  return (
    <div>
      <p className="text-[13px] tabular-nums text-slate-600" aria-live="polite">
        <span className="font-semibold text-slate-950">{dayLabel(shown.day)}: {share(shown.right, shown.judged)}</span>, {n(shown.right)} of {n(shown.judged)} read again{shown.unsure > 0 && `, ${n(shown.unsure)} not sure`}
      </p>
      <div className="mt-3 grid grid-cols-[2.25rem_1fr] gap-x-2">
        <div className="flex h-36 flex-col justify-between text-right text-[12px] tabular-nums leading-none text-slate-500"><span>{top}%</span><span>{top / 2}%</span><span>0%</span></div>
        <div className="relative h-36 border-b border-slate-300">
          <span className="absolute inset-x-0 top-0 border-t border-slate-100" aria-hidden />
          <span className="absolute inset-x-0 top-1/2 border-t border-slate-100" aria-hidden />
          <ol className="relative flex h-full items-stretch gap-[2px]" aria-label="Right after all, by day" onMouseLeave={() => setAt(null)}>
            {rows.map((r, i) => (
              <li key={r.day} className="flex min-w-0 flex-1 items-end justify-center" onMouseEnter={() => setAt(i)}>
                <button type="button" onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)} aria-label={`${dayLabel(r.day)}: ${share(r.right, r.judged)}`} className="flex h-full w-full items-end justify-center focus-visible:outline-2 focus-visible:outline-brand">
                  <span className={cn('w-full max-w-7 rounded-t', on === i ? 'bg-sky-800' : 'bg-sky-600')} style={{ height: r.judged ? `${Math.max(1.5, (pct(r.right, r.judged) / top) * 100)}%` : 0 }} />
                </button>
              </li>
            ))}
          </ol>
        </div>
        <span />
        <div className="mt-1.5 flex justify-between text-[12px] text-slate-500"><span>{dayLabel(rows[0].day)}</span>{rows.length > 1 && <span>{dayLabel(rows[rows.length - 1].day)}</span>}</div>
      </div>
    </div>
  );
}

type Cause = NonNullable<HarnessRefused['causes']>[number];
const PARTS = [
  { key: 'added', label: 'The game accepts it now', bar: 'bg-emerald-600' },
  { key: 'ready', label: 'Proven, waits for the next load', bar: 'bg-sky-600' },
  { key: 'held', label: 'Held, not proven yet', bar: 'bg-amber-500' },
] as const;
function Causes({ causes, on, onPick }: { causes: Cause[]; on: string; onPick: (cause: string) => void }) {
  const top = Math.max(...causes.map((c) => c.answers));
  return (
    <div className="px-4 pb-3 pt-3">
      <ul className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-slate-600">
        {PARTS.map((p) => <li key={p.key} className="flex items-center gap-1.5"><span className={cn('h-2.5 w-2.5 rounded-sm', p.bar)} aria-hidden />{p.label}</li>)}
      </ul>
      <ul>
        {causes.map((c) => {
          const part = { added: c.added, ready: c.ready, held: c.answers - c.added - c.ready };
          return (
            <li key={c.cause}>
              <button type="button" aria-pressed={on === c.cause} onClick={() => onPick(c.cause)} className={cn('grid w-full grid-cols-[15rem_1fr_3rem] items-center gap-3 rounded px-1 py-1.5 text-left text-[13px] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand max-sm:grid-cols-[1fr_3rem]', on === c.cause && 'bg-sky-50')}
                title={PARTS.filter((p) => part[p.key]).map((p) => `${p.label}: ${n(part[p.key])}`).join('\n')}>
                <span className="text-slate-900">{c.cause}</span>
                <span className="flex h-3 gap-[2px] max-sm:order-last max-sm:col-span-2">
                  {PARTS.map((p) => part[p.key] > 0 && <span key={p.key} className={cn('min-w-[2px] rounded-sm', p.bar)} style={{ width: `${(100 * part[p.key]) / top}%` }} />)}
                </span>
                <span className="text-right tabular-nums text-slate-700">{n(c.answers)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const VERDICT: Record<HarnessRefusedAnswer['verdict'], { label: string; tone: string }> = {
  right: { label: 'Right', tone: 'text-emerald-700' },
  unsure: { label: 'Not sure', tone: 'text-amber-800' },
  wrong: { label: 'Wrong', tone: 'text-slate-600' },
};
const STATE: Record<HarnessRefusedAnswer['state'], string> = {
  found: 'Found',
  ready: 'Waits for the next load',
  added: 'The game accepts it now',
  held: 'Held until proven',
  rejected: 'Stays refused',
};
const SHOWS: Array<{ key: string; label: string; fits: (a: HarnessRefusedAnswer) => boolean }> = [
  { key: 'todo', label: 'Not proven yet', fits: (a) => a.state === 'held' && a.verdict !== 'wrong' },
  { key: 'ready', label: 'Waits for the next load', fits: (a) => a.state === 'ready' || (a.state === 'found' && a.verdict === 'right') },
  { key: 'added', label: 'Accepted now', fits: (a) => a.state === 'added' },
  { key: 'hunted', label: 'Found by the Answer Hunter', fits: (a) => a.foundBy === 'hunter' && a.verdict !== 'wrong' },
  { key: 'wrong', label: 'Really wrong', fits: (a) => a.verdict === 'wrong' },
  { key: '', label: 'All', fits: () => true },
];

export function RefusedView({ data, nameOf, busy, onDecide }: { data: HarnessRefused; nameOf: (game: string) => string; busy: string | null; onDecide: (id: string, state: 'ready' | 'held') => void }) {
  const [game, setGame] = useState('');
  const [show, setShow] = useState(() => SHOWS.find((s) => s.key && data.answers.some(s.fits))?.key ?? '');
  const [cause, setCause] = useState('');
  const [shown, setShown] = useState(40);
  const weeks = useMemo(() => weeksOf(data.days), [data.days]);
  const days = useMemo(() => byDay(data.days.filter((d) => !game || d.game === game)), [data.days, game]);
  const games = useMemo(() => byGame(weeks.now), [weeks]);
  const now = sumOf(weeks.now);
  const before = weeks.before.length ? sumOf(weeks.before) : null;
  const inGame = data.answers.filter((a) => (!game || a.game === game) && (!cause || a.cause === cause));
  const list = inGame.filter(SHOWS.find((s) => s.key === show)!.fits);
  // The page holds only the newest of each kind: without a filter the whole number is known, else what is here.
  const { states } = data.totals;
  const hunted = Object.values(data.totals.hunted ?? {}).reduce((a, b) => a + b, 0);
  const whole: Record<string, number | undefined> = { todo: states.held, ready: (states.ready ?? 0) + (states.found ?? 0), added: states.added, hunted };
  const total = (s: (typeof SHOWS)[number]) => (s.key in whole ? (game || cause ? inGame.filter(s.fits).length : (whole[s.key] ?? 0)) : null);
  const period = weeks.days === 1 ? 'the last day' : `the last ${weeks.days} days`;
  return (
    <div className="space-y-8">
      <Panel className="grid grid-cols-2 divide-x divide-slate-100 sm:grid-cols-4">
        <Stat label="Right after all" value={share(now.right, now.judged)} hint={before ? `${share(before.right, before.judged)} the week before` : `Of ${n(now.judged)} read again`} tone={pct(now.right, now.judged) > 2 ? 'attention' : 'neutral'} />
        <Stat label="Refused answers" value={n(now.refused)} hint={`In ${period}`} />
        <Stat label="Accepted since" value={n(data.totals.states.added ?? 0)} hint={`${n((data.totals.states.ready ?? 0) + (data.totals.states.found ?? 0))} wait for the next load`} />
        <Stat label="Cost" value={dollars(now.spentCents)} hint={`${dollars(weeks.days ? now.spentCents / weeks.days : 0)} a day, limit $1`} />
      </Panel>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr] [&>*]:min-w-0">
        <Section title="Is it getting better?" description={`Share of refused answers that were right after all${game ? `, ${nameOf(game)}` : ''}. Lower is better.`}>
          <Panel className="px-4 pb-4 pt-4">{days.length ? <DayChart rows={days} /> : <p className="text-sm text-slate-600">Nothing for this game.</p>}</Panel>
        </Section>
        <Section title="By game" description="The games that wrong most players come first. Click one to see only its answers.">
          <Panel className="overflow-x-auto">
            <table className="w-full min-w-[30rem] text-left text-[13px]">
              <thead><tr className={cn(HQ_LABEL, 'border-b border-slate-200 [&>th]:px-4 [&>th]:py-2.5')}><th>Game</th><th className="text-right">Refused</th><th className="text-right">Read again</th><th className="text-right">Right after all</th></tr></thead>
              <tbody>
                {games.map((g) => (
                  <tr key={g.game} className={cn('border-b border-slate-100 last:border-b-0 [&>td]:px-4 [&>td]:py-2', game === g.game && 'bg-sky-50')}>
                    <td><button type="button" aria-pressed={game === g.game} onClick={() => setGame(game === g.game ? '' : g.game)} className="rounded font-semibold text-slate-950 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900 focus-visible:outline-2 focus-visible:outline-brand">{nameOf(g.game)}</button></td>
                    <td className="text-right tabular-nums text-slate-700">{n(g.refused)}</td>
                    <td className="text-right tabular-nums text-slate-700">{n(g.judged)}</td>
                    <td className={cn('text-right tabular-nums', pct(g.right, g.judged) > 5 ? 'text-red-700' : 'text-slate-900')}>{g.judged ? `${n(g.right)} (${share(g.right, g.judged)})` : 'Not yet'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </Section>
      </div>

      {data.causes && data.causes.length > 0 && (
        <Section title="Why good answers were refused" description="Different answers that are right, or may be. Click a reason to see its answers.">
          <Panel><Causes causes={data.causes} on={cause} onPick={(c) => { setCause(cause === c ? '' : c); setShow(''); setShown(40); }} /></Panel>
        </Section>
      )}

      <Section title="The answers" description={`${cause ? `Only “${cause}”. ` : ''}The newest of each kind. A proven one goes into the game with the next load. Hold it if you do not agree.`}>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Which answers" className="flex flex-wrap gap-1.5">
            {SHOWS.filter((s) => s.key !== 'hunted' || hunted > 0).map((s) => (
              <button key={s.key} type="button" aria-pressed={show === s.key} onClick={() => { setShow(s.key); setShown(40); }} className={cn('h-9 rounded-lg border px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', show === s.key ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400')}>
                {s.label}{total(s) !== null && <span className="ml-1 tabular-nums opacity-70">{n(total(s)!)}</span>}
              </button>
            ))}
          </div>
          <select aria-label="Game" value={game} onChange={(e) => setGame(e.target.value)} className={FIELD}>
            <option value="">All games</option>
            {[...new Set(data.days.map((d) => d.game))].map((g) => [g, nameOf(g)] as const).sort((a, b) => a[1].localeCompare(b[1])).map(([g, label]) => <option key={g} value={g}>{label}</option>)}
          </select>
        </div>
        {list.length === 0 ? (
          <EmptyState>None here.</EmptyState>
        ) : (
          <Panel className="overflow-hidden">
            {list.slice(0, shown).map((a) => (
              <div key={a.id} className="flex items-start gap-4 border-b border-slate-100 px-4 py-3 last:border-b-0 max-md:flex-col max-md:gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm"><span className="font-semibold text-slate-950">{a.answer}</span> <span className="text-slate-600">to “{a.question}”</span></p>
                  <p className="mt-0.5 text-[13px] text-slate-600">
                    <span className={cn('font-medium', VERDICT[a.verdict].tone)}>{VERDICT[a.verdict].label}</span>{a.reason && `. ${a.reason}`}
                  </p>
                  {(a.cause || a.action) && a.verdict !== 'wrong' && <p className="mt-0.5 text-[13px] text-slate-600">{[a.cause && `Why it was refused: ${a.cause}`, a.action && `Fix: ${a.action}`].filter(Boolean).join('. ')}</p>}
                </div>
                <div className="w-56 shrink-0 text-[13px] text-slate-600 max-md:w-auto">
                  <p className="text-slate-900">{STATE[a.state]}</p>
                  <p>{nameOf(a.game)}, {a.players === 0 ? `found by the Answer Hunter on ${dayLabel(a.day)}, nobody typed it yet` : `typed ${a.players === 1 ? 'once' : `${n(a.players)} times`}, last on ${dayLabel(a.day)}`}</p>
                  {a.stateBy && <p>By {a.stateBy}, {formatTbilisi(a.stateAt)}</p>}
                </div>
                <div className="flex w-32 shrink-0 justify-end gap-2 max-md:w-auto">
                  {a.verdict !== 'wrong' && a.state !== 'added' && a.state !== 'ready' && <Button size="sm" disabled={busy !== null} onClick={() => onDecide(a.id, 'ready')}>{busy === a.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Accept it</Button>}
                  {a.state === 'ready' && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => onDecide(a.id, 'held')}>{busy === a.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Hold</Button>}
                </div>
              </div>
            ))}
          </Panel>
        )}
        {list.length > shown && <Button variant="outline" size="sm" onClick={() => setShown(shown + 80)}>Show more ({n(list.length - shown)} left)</Button>}
      </Section>
    </div>
  );
}

export function Refused() {
  const { data, error, refetch } = useHarnessRefused();
  const checks = useHarnessAnswerChecks();
  const decide = useDecideRefused();
  if (!data) return error ? <LoadErrorState error={error} fallback="Could not load the refused answers" onRetry={() => void refetch()} /> : <div className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>;
  if (data.days.length === 0) return <EmptyState>The daily check of refused answers has not run yet.</EmptyState>;
  const names = new Map(checks.data?.games.map((g) => [g.id, g.name]));
  const nameOf = (game: string) => names.get(game) ?? game.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
  return (
    <div className="space-y-4">
      {error && <RefreshErrorBanner />}
      <RefusedView data={data} nameOf={nameOf} busy={decide.isPending ? decide.variables.id : null} onDecide={(id, state) => decide.mutate({ id, state })} />
    </div>
  );
}
