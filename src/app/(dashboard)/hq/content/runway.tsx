'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { harnessKeys } from '@/hooks/use-harness';
import { skyShotApi } from '@/lib/sky-shot-api';
import { cn } from '@/lib/utils';
import type { HarnessRunwayRow } from '@/types';
import { errorMessage, EmptyState, Panel, Section } from '../hq-ui';

// Runway: how many days of content each daily game has left, shortest first.
// A game stops at its last stored day or at the fixed end in its code,
// whichever comes first, so both are shown.

/** "9 Dec" from a YYYY-MM-DD day (with the year when it is not this one's neighbour). */
const shortDay = (d: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));

const URGENT = 14;
const SOON = 30;

function tone(days: number): { bar: string; chip: string; label: string } {
  if (days < URGENT) return { bar: 'bg-red-500', chip: 'bg-red-50 text-red-700', label: 'Running out' };
  if (days < SOON) return { bar: 'bg-amber-500', chip: 'bg-amber-50 text-amber-800', label: 'Getting short' };
  return { bar: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700', label: 'Healthy' };
}

const ago = (iso: string) => {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return min < 1 ? 'just now' : min < 60 ? `${min} min ago` : `${Math.round(min / 60)} h ago`;
};

/** Sky Shot's days come from its question library: what is in it, what the builder is doing, and a button for more. */
const open = (request: { state: string } | null | undefined): request is { state: string; questions: number; made: number } =>
  request?.state === 'waiting' || request?.state === 'working';

export function Library({ library }: { library: NonNullable<HarnessRunwayRow['library']> }) {
  const client = useQueryClient();
  // The runway is cached on the server for a few minutes; the request itself is read live (every minute while open).
  const live = useQuery({ queryKey: ['sky-shot', 'builder'], queryFn: () => skyShotApi.builder(), refetchInterval: (q) => (open(q.state.data?.request) ? 60_000 : false) });
  const ask = useMutation({
    mutationFn: () => skyShotApi.askBuilder(7),
    onSuccess: () => { toast.success('Asked the builder for 7 more questions'); void client.invalidateQueries({ queryKey: ['sky-shot', 'builder'] }); void client.invalidateQueries({ queryKey: harnessKeys.overview() }); },
    onError: (error) => toast.error(errorMessage(error, 'The builder could not be asked')),
  });
  // The live read (when in) is newer than the cached runway: its status and counts win.
  const b = live.data?.status ? { ...library.builder, ...live.data.status } : library.builder;
  const counts = live.data ?? library;
  const builder = !b ? 'Builder not set up yet' : b.running ? `Builder: ${b.doing || 'waiting for work'} (${ago(b.seenAt)})` : `Builder stopped (last seen ${ago(b.seenAt)})`;
  const request = live.data ? (open(live.data.request) ? live.data.request : null) : library.request;
  const failed = live.data?.request?.state === 'failed' ? live.data.request : null;
  const asked = request ? `${request.questions} more asked, ${request.state === 'working' ? `${request.made} done so far` : 'waiting for the builder (it looks every 10 minutes)'}` : null;
  return (
    <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 pl-0 text-[12px] text-slate-600 sm:pl-44">
      <span>
        Library: <b className="text-slate-900">{counts.unused}</b> approved questions not in a day yet ({counts.daysInLibrary} more {counts.daysInLibrary === 1 ? 'day' : 'days'}) · {counts.drafts} waiting for review
      </span>
      <span className={cn(b?.running ? 'text-emerald-700' : 'text-amber-800')}>{builder}</span>
      {asked ? <span className="text-slate-700">{asked}</span> : null}
      {failed ? <span className="text-red-700">The last request failed ({failed.made} of {failed.questions} made){failed.note ? `: ${failed.note}` : ''}</span> : null}
      {b?.usage && Object.keys(b.usage).length ? (
        <span>
          Builder today, on the Claude subscription (not billed per call): {Object.entries(b.usage).map(([model, u]) => `${count(u.calls)} ${model}`).join(', ')} calls (would be about {dollars(Object.values(b.usage).reduce((sum, u) => sum + u.dollars, 0))} on the API)
        </span>
      ) : null}
      <button
        type="button"
        disabled={ask.isPending || request !== null}
        onClick={() => ask.mutate()}
        className="rounded border border-slate-300 bg-white px-2 py-0.5 font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
      >
        {ask.isPending ? 'Asking…' : 'Make 7 more questions'}
      </button>
      <Link href={library.href} className="font-medium text-brand-deep underline-offset-2 hover:underline">Open Sky Shot</Link>
      {library.liveCheck ? <LiveCheckLine check={library.liveCheck} /> : null}
    </div>
  );
}

const MODEL: Record<string, string> = { 'claude-sonnet-5-5': 'Sonnet 5.5', 'claude-haiku-5-5': 'Haiku 5.5', 'claude-opus-5-5': 'Opus 5.5' };
const count = (n: number) => n.toLocaleString('en-US');
const dollars = (n: number) => `$${n.toFixed(2)}`;

function LiveCheckLine({ check }: { check: NonNullable<NonNullable<HarnessRunwayRow['library']>['liveCheck']> }) {
  const v = check.verdicts;
  const model = MODEL[check.model] ?? check.model;
  if (!check.on) return <span className="w-full text-amber-800">Answer check is off (no model key on this server): a right answer missing from the list is refused</span>;
  return (
    <span className="w-full">
      Answer check ({model}, web search when unsure): today <b className="text-slate-900">{count(check.today.recall)}</b> checks, {count(check.today.search)} searches (about {dollars(check.costToday)})
      {' · '}last 7 days {count(check.week.recall)} checks, {count(check.week.search)} searches (about {dollars(check.costWeek)})
      {' · '}verdicts: {count(v.right)} right, {count(v.wrong)} wrong, {count(v.unsure)} not sure
      {' · '}limit {count(check.limits.recall)} checks and {count(check.limits.search)} searches a day
    </span>
  );
}

function needs(r: HarnessRunwayRow): string {
  if (r.storedThrough === null) return 'No days stored';
  if (r.limitedBy === 'content') return 'Needs more days';
  if (r.limitedBy === 'calendar') return 'Days are ready; its fixed end date must be lifted';
  return 'Needs more days and its fixed end date lifted';
}

/** `expanded`: every game from the start (the Runway tab); otherwise the short ones first (Today). */
export function Runway({ rows, expanded = false }: { rows: HarnessRunwayRow[]; expanded?: boolean }) {
  const [showAll, setShowAll] = useState(expanded);
  const urgent = rows.filter((r) => r.daysLeft < SOON);
  const shown = showAll ? rows : urgent.length ? urgent : rows.slice(0, 4);
  return (
    <Section
      title="Runway"
      count={rows.filter((r) => r.daysLeft < URGENT).length}
      countTone="attention"
      description="Days of content each daily game has left. Under 14 days is urgent."
      actions={
        rows.length > shown.length || showAll ? (
          <button type="button" className="text-sm font-medium text-slate-700 underline-offset-2 hover:underline" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Show only the short ones' : `Show all ${rows.length}`}
          </button>
        ) : undefined
      }
    >
      <Panel className="divide-y divide-slate-100">
        {rows.length === 0 ? (
          <EmptyState className="px-4 py-3">No daily games found.</EmptyState>
        ) : (
          shown.map((r) => {
            const t = tone(r.daysLeft);
            return (
              <div key={r.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                <div className="w-40 shrink-0 font-medium text-slate-900">{r.label}</div>
                <div className="w-20 shrink-0 tabular-nums">
                  <span className="text-lg font-semibold text-slate-950">{r.daysLeft}</span> <span className="text-slate-600">days</span>
                </div>
                <div className="h-2 min-w-[120px] flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <div className={cn('h-full', t.bar)} style={{ width: `${Math.min(100, (r.daysLeft / 90) * 100)}%` }} />
                </div>
                <div className="w-full text-[12px] text-slate-600 sm:w-auto sm:min-w-[260px]">
                  {r.endsOn ? <>Last day {shortDay(r.endsOn)} · </> : null}
                  {needs(r)}
                </div>
                <span className={cn('rounded px-1.5 py-0.5 text-[12px] font-medium', t.chip)}>{t.label}</span>
                {r.library ? <Library library={r.library} /> : null}
              </div>
            );
          })
        )}
      </Panel>
    </Section>
  );
}
