'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { harnessKeys } from '@/hooks/use-harness';
import { harnessApi } from '@/lib/harness-api';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { QuestionChecker, QuestionCheckerRound } from '@/types';
import { EmptyState, errorMessage, HQ_LABEL, LoadErrorState, Meter, Panel, RefreshErrorBanner, Section, Stat } from '../hq-ui';

// HQ → Content → Question Checker: every night two agents answer a part of the question bank without seeing our answer.
// What both turn down goes off, is repaired and comes back when both agree. This page shows what it did and what waits for a person.

const KEY = [...harnessKeys.all, 'question-checker'] as const;
const n = (v: number) => v.toLocaleString('en-US');

const REPAIR: Record<string, string> = {
  writing: 'Being repaired',
  proposed: 'Repaired, waits for both checkers',
  failed: 'Not repaired, a person has to look',
};
/** Pure: where a question that is off stands. */
export const stageOf = (repair: string | null) => (repair ? REPAIR[repair] : 'Waits for the repairer');

/** Pure: the rounds of each night together, the newest first (a night runs from 23:00 to 11:00 and has the date it began on). */
export function nightsOf(rounds: readonly QuestionCheckerRound[]) {
  const nights = new Map<string, { day: string; asked: number; off: number; back: number; planted: number; noticed: number; stopped: string | null }>();
  for (const r of rounds) {
    const day = new Date(new Date(r.at).getTime() + 4 * 3_600_000 - 12 * 3_600_000).toISOString().slice(0, 10);
    const night = nights.get(day) ?? { day, asked: 0, off: 0, back: 0, planted: 0, noticed: 0, stopped: null };
    const planted = r.result?.tests?.planted ?? 0;
    if (r.status === 'done') {
      night.asked += r.size - planted;
      night.off += r.result?.switchedOff ?? 0;
      night.back += r.result?.repaired ?? 0;
      night.planted += 2 * planted;
      night.noticed += (r.result?.tests?.codex ?? 0) + (r.result?.tests?.claude ?? 0);
    }
    if (r.status === 'held') night.stopped ??= r.error;
    nights.set(day, night);
  }
  return [...nights.values()].sort((a, b) => (a.day < b.day ? 1 : -1));
}

const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

function QuestionLink({ id, children }: { id: string; children: string }) {
  return <Link href={`/questions/${id}`} className="font-semibold text-slate-950 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900">{children}</Link>;
}

export function QuestionCheckerView({ data, busy, onSwitch, onBack }: { data: QuestionChecker; busy: string | null; onSwitch: (on: boolean) => void; onBack: (id: string) => void }) {
  const [shown, setShown] = useState(20);
  const nights = nightsOf(data.rounds);
  const planted = nights.reduce((t, x) => t + x.planted, 0);
  const noticed = nights.reduce((t, x) => t + x.noticed, 0);
  const stopped = !data.on ? nights.find((x) => x.stopped)?.stopped : null;
  const forPerson = data.off.filter((q) => q.repair === 'failed').length;
  const nightsLeft = data.perNight > 0 ? Math.ceil((data.total - data.asked) / data.perNight) : 0;
  return (
    <div className="space-y-8">
      <Panel className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4">
        <div className="min-w-64 flex-1">
          <p className="text-base font-semibold text-slate-950">{data.on ? 'On: it works every night from 23:00 to 11:00' : 'Off'}</p>
          <p className="mt-0.5 max-w-2xl text-sm text-slate-600">
            Two AIs from different makers answer {n(data.perNight)} questions a night without seeing our answer. When both say a question is wrong it goes out of every game, is repaired, and comes back once both agree with the new text.
          </p>
          {stopped && <p role="alert" className="mt-2 text-sm text-red-700">It stopped by itself: {stopped}</p>}
          {data.productionOnly && <p className="mt-2 text-sm text-slate-600">This is not the production server: here it never runs by itself.</p>}
          {data.tests === 0 && <p className="mt-2 text-sm text-amber-700">The questions known to be wrong are not loaded yet. It cannot be switched on without them.</p>}
        </div>
        <Button variant={data.on ? 'outline' : 'default'} disabled={busy !== null || (!data.on && data.tests === 0)} onClick={() => onSwitch(!data.on)}>
          {busy === 'switch' && <Loader2 className="h-4 w-4 animate-spin" />}
          {data.on ? 'Switch off' : 'Switch on'}
        </Button>
      </Panel>

      <Panel className="grid grid-cols-2 divide-x divide-slate-100 sm:grid-cols-4">
        <div>
          <Stat label="Checked so far" value={n(data.asked)} hint={data.asked >= data.total ? 'All of them, now again from the oldest' : `Of ${n(data.total)}, about ${n(nightsLeft)} nights left`} />
          <Meter pct={data.total ? (100 * data.asked) / data.total : 0} className="mx-4 mb-3" />
        </div>
        <Stat label="Out of the games" value={n(data.off.length)} hint={forPerson ? `${n(forPerson)} wait for a person` : 'None waits for a person'} tone={forPerson ? 'attention' : 'neutral'} />
        <Stat label="Repaired and back" value={n(data.repaired.length)} hint="Both checkers agreed" />
        <Stat label="Planted mistakes noticed" value={planted ? `${Math.round((100 * noticed) / planted)}%` : 'Not yet'} hint="It stops by itself below 30%" tone={planted && noticed / planted < 0.5 ? 'attention' : 'neutral'} />
      </Panel>

      <Section title="Out of the games" description="Both checkers said it is wrong. Put one back if you are sure it is right: they will leave it alone as it reads now.">
        {data.off.length === 0 ? <EmptyState>None.</EmptyState> : (
          <Panel className="overflow-hidden">
            {data.off.map((q) => (
              <div key={q.id} className="flex items-start gap-4 border-b border-slate-100 px-4 py-3 last:border-b-0 max-md:flex-col max-md:gap-2">
                <div className="min-w-0 flex-1 text-sm">
                  <QuestionLink id={q.id}>{q.prompt}</QuestionLink>
                  {q.reason && <p className="mt-0.5 text-[13px] text-slate-600">{q.reason}</p>}
                </div>
                <div className="w-64 shrink-0 text-[13px] text-slate-600 max-md:w-auto">
                  <p className={cn('font-medium', q.repair === 'failed' ? 'text-amber-700' : 'text-slate-900')}>{stageOf(q.repair)}</p>
                  {q.repair === 'failed' && q.note && <p>{q.note}</p>}
                  <p>{q.category ? `${q.category}, ` : ''}{formatTbilisi(q.at)}</p>
                </div>
                <Button size="sm" variant="outline" className="shrink-0" disabled={busy !== null} onClick={() => onBack(q.id)}>{busy === q.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Put back</Button>
              </div>
            ))}
          </Panel>
        )}
      </Section>

      <Section title="A person should look" description="Still in the games. Only one of the two objected, three times in a row, or it stands on a quiz page.">
        {data.doubts.length === 0 ? <EmptyState>None.</EmptyState> : (
          <Panel className="overflow-hidden">
            {data.doubts.map((q) => (
              <div key={q.id} className="border-b border-slate-100 px-4 py-3 text-sm last:border-b-0">
                <QuestionLink id={q.id}>{q.prompt}</QuestionLink>
                <p className="mt-0.5 text-[13px] text-slate-600">{[q.category, q.reason ?? 'It has no single right option'].filter(Boolean).join('. ')}</p>
              </div>
            ))}
          </Panel>
        )}
      </Section>

      <Section title="Repaired and back" description="What it said before, and what players read now.">
        {data.repaired.length === 0 ? <EmptyState>None yet.</EmptyState> : (
          <Panel className="overflow-hidden">
            {data.repaired.slice(0, shown).map((q) => (
              <div key={`${q.id}${q.at}`} className="border-b border-slate-100 px-4 py-3 text-sm last:border-b-0">
                {q.before !== q.after && <p className="text-slate-500 line-through decoration-slate-300">{q.before}</p>}
                <QuestionLink id={q.id}>{q.after}</QuestionLink>
                <p className="mt-0.5 text-[13px] text-slate-600">
                  {[q.note, q.category, formatTbilisi(q.at)].filter(Boolean).join(' · ')}
                  {q.source?.startsWith('https://') && <a href={q.source} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 underline underline-offset-2">Proof<ExternalLink className="h-3 w-3" /></a>}
                </p>
              </div>
            ))}
          </Panel>
        )}
        {data.repaired.length > shown && <Button variant="outline" size="sm" onClick={() => setShown(shown + 40)}>Show more ({n(data.repaired.length - shown)} left)</Button>}
      </Section>

      {nights.length > 0 && (
        <Section title="Night by night">
          <Panel className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-[13px]">
              <thead><tr className={cn(HQ_LABEL, 'border-b border-slate-200 [&>th]:px-4 [&>th]:py-2.5')}><th>Night of</th><th className="text-right">Checked</th><th className="text-right">Taken out</th><th className="text-right">Repaired</th><th className="text-right">Planted noticed</th></tr></thead>
              <tbody>
                {nights.map((x) => (
                  <tr key={x.day} className="border-b border-slate-100 text-slate-700 last:border-b-0 [&>td]:px-4 [&>td]:py-2 [&>td]:tabular-nums">
                    <td className="font-medium text-slate-950">{dayLabel(x.day)}{x.stopped && <span className="ml-2 font-normal text-red-700">stopped by itself</span>}</td>
                    <td className="text-right">{n(x.asked)}</td>
                    <td className="text-right">{n(x.off)}</td>
                    <td className="text-right">{n(x.back)}</td>
                    <td className="text-right">{x.planted ? `${x.noticed} of ${x.planted}` : 'None'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </Section>
      )}
    </div>
  );
}

export function QuestionCheckerPage() {
  const client = useQueryClient();
  const { data, error, refetch } = useQuery({ queryKey: KEY, queryFn: () => harnessApi.questionChecker(), staleTime: 60_000, retry: 1 });
  const done = () => client.invalidateQueries({ queryKey: KEY });
  const change = useMutation({ mutationFn: (on: boolean) => harnessApi.switchQuestionChecker(on), onSettled: done, onError: (e) => toast.error(errorMessage(e, 'Could not switch it')) });
  const back = useMutation({ mutationFn: (id: string) => harnessApi.putQuestionBack(id), onSettled: done, onError: (e) => toast.error(errorMessage(e, 'Could not put it back')), onSuccess: () => toast.success('It is in the games again') });
  if (!data) return error ? <LoadErrorState error={error} fallback="Could not load the Question Checker" onRetry={() => void refetch()} /> : <div className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>;
  return (
    <div className="space-y-4">
      {error && <RefreshErrorBanner />}
      <QuestionCheckerView data={data} busy={change.isPending ? 'switch' : back.isPending ? back.variables : null} onSwitch={(on) => change.mutate(on)} onBack={(id) => back.mutate(id)} />
    </div>
  );
}
