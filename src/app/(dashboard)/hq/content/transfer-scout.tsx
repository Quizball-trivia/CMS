'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useHarnessTransferScout, useSetHarnessPolicy } from '@/hooks';
import { formatRelative, formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessScoutMove, HarnessTransferScout } from '@/types';
import { EmptyState, errorMessage, Panel, RefreshErrorBanner, Section } from '../hq-ui';
import { Toggle } from './makers';
import { dayLabel, MOVE_STATES } from './transfer-words';

// HQ → Content → Transfers, on top: the Transfer Scout, an agent that reads the sites that write about transfers. What is
// confirmed goes into the football database the next morning.

const n = (v: number) => v.toLocaleString('en-US');
const times = (v: number) => (v === 1 ? 'once a day' : `${v} times a day`);

/** Pure: how far a move is, in a few words: news, then the games. */
export function howFar(m: Pick<HarnessScoutMove, 'state' | 'games' | 'unmatched'>): { label: string; why: string; bar: string; ink: string } {
  if (m.state === 'one_site') return { label: 'Not sure yet', why: 'It waits for the club or a second newspaper', bar: 'bg-amber-500', ink: 'text-amber-800' };
  const s = MOVE_STATES.find((x) => x.key === m.games);
  if (s) return { label: s.label, why: s.what, bar: s.bar, ink: s.ink };
  return { label: 'Confirmed', why: m.unmatched || 'Goes into our football database at 08:00', bar: 'bg-sky-600', ink: 'text-sky-800' };
}

function Move({ m }: { m: HarnessScoutMove }) {
  const s = howFar(m);
  return (
    <li className="grid gap-x-5 gap-y-1 border-b border-slate-100 px-4 py-3 text-[13px] last:border-b-0 md:grid-cols-[4.5rem_minmax(0,3fr)_minmax(0,2fr)]">
      <span className="tabular-nums text-slate-600">{dayLabel(m.day ?? m.firstSeen.slice(0, 10))}</span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-950 [overflow-wrap:anywhere]">{m.name}</p>
        <p className="text-slate-600 [overflow-wrap:anywhere]">{m.from ? `${m.from} to ` : 'To '}<span className="text-slate-900">{m.to}</span>{m.kind === 'loan' && ', on loan'}{m.kind === 'back' && ', back from a loan'}</p>
        <p className="mt-0.5 flex flex-wrap gap-x-2.5 text-xs">
          {m.sources.map((x) => <a key={x.url} href={x.url} target="_blank" rel="noreferrer" className="text-slate-600 underline decoration-slate-300 underline-offset-2 hover:text-slate-950 hover:decoration-slate-900 focus-visible:outline-2 focus-visible:outline-brand">{x.site}{x.official && ' (official)'}</a>)}
        </p>
      </div>
      <div className="min-w-0">
        <p className={cn('flex items-center gap-1.5 font-medium', s.ink)}><span className={cn('h-2 w-2 shrink-0 rounded-full', s.bar)} aria-hidden />{s.label}</p>
        <p className="text-slate-600">{s.why}</p>
      </div>
    </li>
  );
}

const FIRST = 6;

export function ScoutView({ data, now, busy, onSwitch }: { data: HarnessTransferScout; now: number; busy: boolean; onSwitch: (on: boolean) => void }) {
  const [shown, setShown] = useState(FIRST);
  const [allPlayed, setAllPlayed] = useState(false);
  const played = allPlayed ? data.played : data.played.slice(0, 4);
  return (
    <Section title="News from the web" description="An agent reads the sites that write about transfers. A move counts as confirmed when the club or the league says it, or two newspapers do.">
      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 px-4 py-3 text-sm">
          <Toggle on={data.on} busy={busy} label={`Transfer Scout: ${data.on ? 'on' : 'off'}`} onChange={onSwitch} />
          <span className="font-semibold text-slate-950">Transfer Scout</span>
          <span className="text-slate-700">
            {!data.on ? 'Off. No site is read, and what it found stays.' : data.working ? 'Reading now.' : `Reads ${times(data.perDay)}${data.windowOpen ? ', the transfer window is open' : ''}.`}{' '}
            {data.lastAt && <span title={formatTbilisi(data.lastAt)}>Last read {formatRelative(data.lastAt, now)}.</span>}
          </span>
          <span className="text-slate-700 md:ml-auto"><b className="font-semibold tabular-nums text-slate-950">{n(data.today.found)}</b> found today, <b className="font-semibold tabular-nums text-slate-950">{n(data.today.confirmed)}</b> confirmed</span>
        </div>
        {data.moves.length === 0 ? <p className="px-4 py-6 text-center text-sm text-slate-600">Nothing found yet.</p> : <ul>{data.moves.slice(0, shown).map((m) => <Move key={m.id} m={m} />)}</ul>}
        {data.sites.length > 0 && (
          <details className="border-t border-slate-100 px-4 py-2.5 text-[13px] text-slate-600">
            <summary className="w-fit cursor-pointer rounded hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-brand">{n(data.sites.length)} {data.sites.length === 1 ? 'site' : 'sites'} read since yesterday</summary>
            <p className="mt-1.5 text-xs [overflow-wrap:anywhere]">{data.sites.join(', ')}</p>
          </details>
        )}
      </Panel>
      {data.moves.length > shown && <Button variant="outline" size="sm" onClick={() => setShown(shown + 30)}>Show more ({n(data.moves.length - shown)} left)</Button>}
      {data.played.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-950">Has played for the new club</h3>
          <p className="text-[13px] text-slate-600">Two agents, each on its own, found a match. The games count him from the next morning.</p>
          <Panel className="overflow-hidden">
            <ul className="divide-y divide-slate-100">
              {played.map((p) => (
                <li key={`${p.name}|${p.to}`} className="flex flex-wrap items-baseline gap-x-2 px-4 py-2.5 text-[13px]">
                  <span className="text-sm font-semibold text-slate-950">{p.name}</span><span className="text-slate-700">{p.to}</span>
                  {p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="min-w-0 text-slate-600 underline decoration-slate-300 underline-offset-2 [overflow-wrap:anywhere] hover:text-slate-950">{p.match || 'The match'}</a> : <span className="text-slate-600">{p.match}</span>}
                </li>
              ))}
            </ul>
          </Panel>
          {data.played.length > played.length && <Button variant="outline" size="sm" onClick={() => setAllPlayed(true)}>Show all {n(data.played.length)}</Button>}
        </div>
      )}
    </Section>
  );
}

export function TransferScout({ now }: { now: number }) {
  const { data, error } = useHarnessTransferScout();
  const change = useSetHarnessPolicy();
  if (!data) return error ? <EmptyState>Could not load the news from the web. The list below is not touched by this.</EmptyState> : <div className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" /> Loading…</div>;
  const set = (on: boolean) => { change.mutateAsync({ key: 'transfers.on', value: on }).then(() => toast.success(`Transfer Scout: ${on ? 'on' : 'off'}`), (e: unknown) => toast.error(errorMessage(e, 'Only a founder can change this.'))); };
  return (
    <div className="space-y-3">
      {error && <RefreshErrorBanner />}
      <ScoutView data={data} now={now} busy={change.isPending} onSwitch={set} />
    </div>
  );
}
