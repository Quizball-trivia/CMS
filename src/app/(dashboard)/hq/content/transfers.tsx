'use client';

import { useEffect, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHarnessTransfers, useHqClock } from '@/hooks';
import { formatRelative, formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessTransfer, HarnessTransferLeague, HarnessTransfers, HarnessTransfersQuery, HarnessTransferState } from '@/types';
import { EmptyState, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section, Stat } from '../hq-ui';

// HQ → Content → Transfers: every footballer who joined a club this season, and whether our games count him there
// already. The Transfer Watcher sends the whole season every morning.

const n = (v: number) => v.toLocaleString('en-US');
const FIELD = 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand';
const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** Pure: 2026 as "2026/27". */
export const seasonName = (year: number) => `${year}/${String((year + 1) % 100).padStart(2, '0')}`;

/** What a move can be, the worst first, as the bars and the filter show them. */
export const MOVE_STATES: ReadonlyArray<{ key: HarnessTransferState; label: string; what: string; bar: string; ink: string }> = [
  { key: 'missing', label: 'Still refused', what: 'He has played there, and a game still refuses him', bar: 'bg-red-600', ink: 'text-red-700' },
  { key: 'unsure', label: 'Not clear yet', what: 'We cannot see yet whether he has played there', bar: 'bg-amber-500', ink: 'text-amber-800' },
  { key: 'unknown', label: 'Not in our database', what: 'He is not in our football database yet', bar: 'bg-slate-500', ink: 'text-slate-700' },
  { key: 'waits', label: 'Has not played yet', what: 'No match for the club yet, so he does not count there', bar: 'bg-slate-300', ink: 'text-slate-600' },
  { key: 'counted', label: 'Counted', what: 'The games accept him for the club and its league', bar: 'bg-emerald-600', ink: 'text-emerald-700' },
];
const STATE = new Map(MOVE_STATES.map((s) => [s.key, s]));

const LEAGUES: Record<string, string> = {
  'premier-league': 'Premier League', 'la-liga': 'La Liga', 'serie-a': 'Serie A', bundesliga: 'Bundesliga', 'ligue-1': 'Ligue 1', eredivisie: 'Eredivisie',
  'primeira-liga': 'Primeira Liga', 'super-lig': 'Süper Lig', 'scottish-premiership': 'Scottish Premiership', 'belgian-pro-league': 'Belgian Pro League',
};
export const leagueName = (key: string | null): string => (key === null ? 'Other leagues' : (LEAGUES[key] ?? key.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())));

function Leagues({ rows, on, onPick }: { rows: HarnessTransferLeague[]; on: string | undefined; onPick: (league: string) => void }) {
  return (
    <div className="overflow-x-auto">
      <ul className="flex flex-wrap gap-x-5 gap-y-1 px-4 pt-3 text-[13px] text-slate-600">
        {MOVE_STATES.map((s) => <li key={s.key} className="flex items-center gap-1.5" title={s.what}><span className={cn('h-2.5 w-2.5 rounded-sm', s.bar)} aria-hidden />{s.label}</li>)}
      </ul>
      <table className="mt-1 w-full min-w-[36rem] text-left text-[13px]">
        <thead>
          <tr className={cn(HQ_LABEL, 'border-b border-slate-200 [&>th]:px-4 [&>th]:py-2.5')}><th>League</th><th className="w-full"><span className="sr-only">Shares</span></th><th className="whitespace-nowrap text-right">Moves</th><th className="whitespace-nowrap text-right">Counted</th><th className="whitespace-nowrap text-right">Still refused</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.league ?? ''} className={cn('border-b border-slate-100 last:border-b-0 [&>td]:px-4 [&>td]:py-2', on !== undefined && on === r.league && 'bg-sky-50')}>
              <td className="whitespace-nowrap">
                {r.league === null ? <span className="text-slate-700">{leagueName(null)}</span> : (
                  <button type="button" aria-pressed={on === r.league} onClick={() => onPick(r.league!)} className="rounded font-semibold text-slate-950 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900 focus-visible:outline-2 focus-visible:outline-brand">{leagueName(r.league)}</button>
                )}
              </td>
              <td>
                <span className="flex h-3 gap-[2px]" role="img" aria-label={MOVE_STATES.filter((s) => r[s.key]).map((s) => `${s.label}: ${n(r[s.key])}`).join(', ')} title={MOVE_STATES.filter((s) => r[s.key]).map((s) => `${s.label}: ${n(r[s.key])}`).join('\n')}>
                  {MOVE_STATES.map((s) => r[s.key] > 0 && <span key={s.key} className={cn('min-w-[2px] rounded-sm', s.bar)} style={{ width: `${(100 * r[s.key]) / r.moves}%` }} />)}
                </span>
              </td>
              <td className="text-right tabular-nums text-slate-700">{n(r.moves)}</td>
              <td className="text-right tabular-nums text-slate-700">{n(r.counted)}</td>
              <td className={cn('text-right tabular-nums', r.missing ? 'text-red-700' : 'text-slate-700')}>{n(r.missing)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Move({ m, now }: { m: HarnessTransfer; now: number }) {
  const s = STATE.get(m.state)!;
  return (
    <li className="grid gap-x-5 gap-y-1 border-b border-slate-100 px-4 py-3 text-[13px] last:border-b-0 md:grid-cols-[4.5rem_minmax(0,3fr)_minmax(0,2fr)]">
      <span className="tabular-nums text-slate-600">{m.day ? dayLabel(m.day) : 'No date'}</span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-950 [overflow-wrap:anywhere]">{m.name}</p>
        <p className="text-slate-600 [overflow-wrap:anywhere]">{m.from ? `${m.from} to ` : 'To '}<span className="text-slate-900">{m.to}</span>{m.kind === 'loan' && ', on loan'}{m.league && `, ${leagueName(m.league)}`}</p>
      </div>
      <div className="min-w-0">
        <p className={cn('flex items-center gap-1.5 font-medium', s.ink)}><span className={cn('h-2 w-2 rounded-full', s.bar)} aria-hidden /><span>{s.label}{m.state === 'counted' && m.countedAt && <span className="font-normal text-slate-600" title={formatTbilisi(m.countedAt)}>, seen {formatRelative(m.countedAt, now)}</span>}</span></p>
        {(m.games > 0 || m.lacks.length > 0) && <p className="text-slate-600">{[m.games > 0 && `${n(m.games)} league ${m.games === 1 ? 'game' : 'games'} there`, m.lacks.length > 0 && `Not counted for: ${m.lacks.join(', ')}`].filter(Boolean).join('. ')}</p>}
      </div>
    </li>
  );
}

const FIRST = 25;

export function TransfersView({ data, query, busy, onQuery, now }: { data: HarnessTransfers; query: HarnessTransfersQuery; /** The list on screen is still the one from before. */ busy: boolean; onQuery: (q: HarnessTransfersQuery) => void; now: number }) {
  const [text, setText] = useState(query.q ?? '');
  const [shown, setShown] = useState(FIRST);
  useEffect(() => {
    const q = text.trim();
    const next = q.length > 1 ? q : undefined;
    if (next === query.q) return;
    const timer = setTimeout(() => onQuery({ ...query, q: next }), 250);
    return () => clearTimeout(timer);
  }, [text, query, onQuery]);
  const { total } = data;
  const of = (league: string | undefined) => (league ? data.leagues.find((l) => l.league === league) : undefined) ?? total;
  const counts = of(query.league);
  // The counts know the league and not the search.
  const whole = query.q ? null : query.state ? counts[query.state] : counts.moves;
  return (
    <div className="space-y-8">
      <Panel className="grid grid-cols-2 overflow-hidden max-lg:[&>*:nth-child(n+3)]:border-t max-lg:[&>*:nth-child(even)]:border-l lg:grid-cols-4 lg:divide-x [&>*]:border-slate-200">
        <Stat label="Moves this season" value={n(total.moves)} hint={total.newMoves ? `${n(total.newMoves)} new since yesterday` : 'None new since yesterday'} />
        <Stat label="The games count them" value={n(total.counted)} hint={total.newlyCounted ? `${n(total.newlyCounted)} more since yesterday` : 'None more since yesterday'} tone="good" />
        <Stat label="Played, still refused" value={n(total.missing)} hint="Right answers we miss" tone={total.missing ? 'attention' : 'neutral'} />
        <Stat label="Not clear or not known" value={n(total.unsure + total.unknown)} hint={`${n(total.waits)} not played yet`} />
      </Panel>

      <Section title="By league" description="Click a league to see only its moves.">
        <Panel><Leagues rows={data.leagues} on={query.league} onPick={(league) => onQuery({ ...query, league: query.league === league ? undefined : league })} /></Panel>
      </Section>

      <Section title="The moves" description="The newest first. A footballer counts for a club after his first match for it.">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative">
            <span className="sr-only">Search a footballer or a club</span>
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" aria-hidden />
            <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Footballer or club" className={cn(FIELD, 'w-60 pl-9')} />
          </label>
          <select aria-label="League" value={query.league ?? ''} onChange={(e) => onQuery({ ...query, league: e.target.value || undefined })} className={FIELD}>
            <option value="">All leagues</option>
            {data.leagues.filter((l) => l.league !== null).map((l) => <option key={l.league} value={l.league!}>{leagueName(l.league)}</option>)}
          </select>
          <div role="group" aria-label="Which moves" className="flex flex-wrap gap-1.5">
            {[{ key: undefined, label: 'All' }, ...MOVE_STATES].map((s) => (
              <button key={s.label} type="button" aria-pressed={query.state === s.key} onClick={() => onQuery({ ...query, state: s.key })} className={cn('h-9 rounded-lg border px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', query.state === s.key ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400')}>
                {s.label} <span className="tabular-nums opacity-70">{n(s.key ? counts[s.key] : counts.moves)}</span>
              </button>
            ))}
          </div>
          {busy && <Loader2 className="h-4 w-4 text-slate-500 motion-safe:animate-spin" aria-label="Loading" />}
        </div>
        {data.moves.length === 0 ? <EmptyState>None here.</EmptyState> : (
          <Panel className={cn('overflow-hidden', busy && 'opacity-60')}><ul>{data.moves.slice(0, shown).map((m) => <Move key={m.id} m={m} now={now} />)}</ul></Panel>
        )}
        {data.moves.length > shown && <Button variant="outline" size="sm" onClick={() => setShown(shown + 100)}>Show more ({n(data.moves.length - shown)} left)</Button>}
        {data.moves.length <= shown && whole !== null && whole > data.moves.length && !busy && <p className="text-[13px] text-slate-600">The newest {n(data.moves.length)} of {n(whole)}. Search for a name to find an older one.</p>}
      </Section>
    </div>
  );
}

export function Transfers() {
  const [query, setQuery] = useState<HarnessTransfersQuery>({});
  const { data, error, refetch, isPlaceholderData } = useHarnessTransfers(query);
  const now = useHqClock(60_000).getTime();
  if (!data) return error ? <LoadErrorState error={error} fallback="Could not load the transfers" onRetry={() => void refetch()} /> : <div className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" /> Loading…</div>;
  if (data.season === null || !data.at) return <EmptyState>The Transfer Watcher has not sent anything yet.</EmptyState>;
  // Two mornings without a word: what is shown may be behind.
  const old = now - Date.parse(data.at) > 36 * 60 * 60_000;
  return (
    <div className="space-y-5">
      {error && <RefreshErrorBanner />}
      <div className="max-w-3xl">
        <h2 className="font-display text-xl font-semibold text-slate-950">Transfers of {seasonName(data.season)}</h2>
        <p className="mt-0.5 text-sm text-slate-600">
          Every morning at 08:00 the Transfer Watcher reads the clubs of each league and every transfer. The morning update of the answers at 09:10 then adds who is missing.{' '}
          <span className={cn('tabular-nums', old && 'font-medium text-red-700')} title={formatTbilisi(data.at)}>Last read {formatRelative(data.at, now)}.</span>
        </p>
      </div>
      <TransfersView data={data} query={query} busy={isPlaceholderData} onQuery={setQuery} now={now} />
    </div>
  );
}
