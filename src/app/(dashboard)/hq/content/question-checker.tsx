'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { harnessKeys } from '@/hooks/use-harness';
import { harnessApi } from '@/lib/harness-api';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { QuestionChecker, QuestionCheckerText } from '@/types';
import { EmptyState, errorMessage, HQ_LABEL, LoadErrorState, Meter, Panel, RefreshErrorBanner, Section, Stat } from '../hq-ui';

// HQ → Content → Question Checker: every night two agents answer a part of the question bank without seeing our answer.
// What both turn down goes off, is repaired and comes back when both agree. This page shows what it did and what waits for a person.

const KEY = [...harnessKeys.all, 'question-checker'] as const;
const n = (v: number) => v.toLocaleString('en-US');

const REPAIR: Record<string, string> = {
  writing: 'Being repaired',
  proposed: 'Repaired, waits for both checkers',
  failed: 'Not repaired, a person has to look',
  person: 'No repair will come, a person has to look',
};
const forPerson = (repair: string | null) => repair === 'failed' || repair === 'person';
/** Pure: where a question that is off stands. */
export const stageOf = (repair: string | null, repairer = true) => (repair ? REPAIR[repair] : repairer ? 'Waits for the repairer' : 'Waits, the repairer is switched off');

/** Pure: whether it runs, in one line, and whether that needs attention. */
export function runLine(d: Pick<QuestionChecker, 'state' | 'why'>): { title: string; why: string | null; bad: boolean } {
  switch (d.state) {
    case 'running': return { title: 'On: it works every night from 23:00 to 11:00', why: null, bad: false };
    case 'failing': return { title: 'On, but its last round came to nothing', why: d.why, bad: true };
    case 'waiting': return { title: 'On, but nothing runs', why: d.why, bad: true };
    case 'stopped': return { title: 'Off: it stopped by itself', why: d.why, bad: true };
    default: return { title: 'Off', why: null, bad: false };
  }
}

/** Pure: what a repair changed besides the question's own words, or null. */
export function changedAnswers(before: QuestionCheckerText, after: QuestionCheckerText): string | null {
  const same = before.options.join('\n') === after.options.join('\n');
  if (same && before.right === after.right) return null;
  const right = `right answer: ${after.options[after.right] ?? '?'}${before.options[before.right] !== after.options[after.right] ? `, before: ${before.options[before.right] ?? '?'}` : ''}`;
  return same ? right.replace(/^r/, 'R') : `Options now: ${after.options.join(', ')}. Before: ${before.options.join(', ')}. ${right.replace(/^r/, 'R')}`;
}

const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const more = (shown: number, all: number) => (all > shown ? <p className="text-[13px] text-slate-600">{n(shown)} of {n(all)} shown.</p> : null);

function QuestionLink({ id, children }: { id: string; children: string | null }) {
  return <Link href={`/questions/${id}`} className="font-semibold text-slate-950 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900">{children ?? 'No English text'}</Link>;
}

type Ask = { title: string; text: string; yes: string; go: () => void };
/** What changes the live games is asked twice. */
function AskDialog({ ask, onClose }: { ask: Ask | null; onClose: () => void }) {
  return (
    <Dialog open={ask !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{ask?.title}</DialogTitle>
          <DialogDescription>{ask?.text}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => { ask?.go(); onClose(); }}>{ask?.yes}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function QuestionCheckerView({ data, busy, onSwitch, onBack }: { data: QuestionChecker; busy: string | null; onSwitch: (on: boolean) => void; onBack: (id: string) => void }) {
  const [shown, setShown] = useState(20);
  const [ask, setAsk] = useState<Ask | null>(null);
  const run = runLine(data);
  const { counts, noticed } = data;
  const nightsLeft = data.perNight > 0 ? Math.ceil((data.total - data.asked) / data.perNight) : 0;
  const turns = data.asked >= data.total ? 'All of them, now again from the oldest' : `Of ${n(data.total)}${data.on && nightsLeft ? `, about ${n(nightsLeft)} nights left` : ''}`;
  const share = (k: 'codex' | 'claude') => (noticed.planted ? noticed[k] / noticed.planted : 1);
  const button = (id: string, label: string, asked: Omit<Ask, 'go' | 'yes'>) => (
    <Button size="sm" variant="outline" className="shrink-0" disabled={busy !== null} onClick={() => setAsk({ ...asked, yes: label, go: () => onBack(id) })}>
      {busy === id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{label}
    </Button>
  );
  const flip = () => (data.on
    ? setAsk({ title: 'Switch off the Question Checker?', text: 'The round under way ends with nothing changed, and repairs being written are dropped. What it took out stays out until it is on again or a person puts it back.', yes: 'Switch off', go: () => onSwitch(false) })
    : onSwitch(true));
  return (
    <div className="space-y-8">
      <Panel className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4">
        <div className="min-w-64 flex-1">
          <p className="text-base font-semibold text-slate-950">{run.title}</p>
          {run.why && <p role="alert" className={cn('mt-0.5 text-sm', run.bad ? 'text-red-700' : 'text-slate-600')}>{run.why}</p>}
          <p className="mt-0.5 max-w-2xl text-sm text-slate-600">
            Two AIs from different makers answer {n(data.perNight)} questions a night without seeing our answer. When both say one is wrong it goes out of the games (up to {data.offPerNight} a night), is repaired, and comes back once both agree with the new text. A question on a quiz page stays and waits for a person.
          </p>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">It reads questions with four options, and True or False. It does not read questions with a picture, lists, numbers, career paths or the games with their own questions.</p>
          {data.tests === 0 && <p className="mt-2 text-sm text-amber-700">The questions known to be wrong are not loaded yet. It cannot be switched on without them.</p>}
          {data.on && !data.repairer && <p className="mt-2 text-sm text-amber-700">The repairer is switched off: what goes out stays out.</p>}
        </div>
        <Button variant={data.on ? 'outline' : 'default'} disabled={busy !== null || (!data.on && data.tests === 0)} onClick={flip}>
          {busy === 'switch' && <Loader2 className="h-4 w-4 animate-spin" />}
          {data.on ? 'Switch off' : 'Switch on'}
        </Button>
      </Panel>

      <Panel className="grid grid-cols-2 divide-x divide-slate-100 sm:grid-cols-4">
        <div>
          <Stat label="Had their turn" value={n(data.asked)} hint={turns} />
          <Meter pct={data.total ? (100 * data.asked) / data.total : 0} className="mx-4 mb-1.5" />
          <p className="mx-4 mb-3 text-[12px] text-slate-500">Counts picture questions, which are skipped.</p>
        </div>
        <Stat label="Out of the games" value={n(counts.off)} hint={counts.person ? `${n(counts.person)} ${counts.person === 1 ? 'waits' : 'wait'} for a person` : 'None waits for a person'} tone={counts.person ? 'attention' : 'neutral'} />
        <Stat label="Repaired and back" value={n(counts.repaired)} hint="Both checkers agreed" />
        <Stat
          label="Planted mistakes noticed"
          value={noticed.planted ? <span className="text-xl">Codex {Math.round(100 * share('codex'))}%, Claude {Math.round(100 * share('claude'))}%</span> : 'Not yet'}
          hint={noticed.planted ? `Of the last ${n(noticed.planted)}. Stops below ${Math.round(100 * noticed.least)}%` : 'Wrong questions we mix in on purpose'}
          tone={Math.min(share('codex'), share('claude')) < 0.5 ? 'attention' : 'neutral'}
        />
      </Panel>

      <Section title="Out of the games" description="Both checkers said it is wrong. Correct it and put it back, or put it back as it is if you are sure: they will leave it alone as it reads then.">
        {data.off.length === 0 ? <EmptyState>None.</EmptyState> : (
          <Panel className="overflow-hidden">
            {data.off.map((q) => (
              <div key={q.id} className="flex items-start gap-4 border-b border-slate-100 px-4 py-3 last:border-b-0 max-md:flex-col max-md:gap-2">
                <div className="min-w-0 flex-1 text-sm">
                  <QuestionLink id={q.id}>{q.prompt}</QuestionLink>
                  {q.reason && <p className="mt-0.5 text-[13px] text-slate-600">{q.reason}</p>}
                </div>
                <div className="w-64 shrink-0 text-[13px] text-slate-600 max-md:w-auto">
                  <p className={cn('font-medium', forPerson(q.repair) ? 'text-amber-700' : 'text-slate-900')}>{stageOf(q.repair, data.repairer)}</p>
                  {forPerson(q.repair) && q.note && <p>{q.note}</p>}
                  <p>{q.category ? `${q.category}, ` : ''}{formatTbilisi(q.at)}</p>
                </div>
                {button(q.id, 'Put back', { title: 'Put this question back?', text: `"${q.prompt ?? 'No English text'}" goes into the games again as it reads now, and the checkers leave it alone.` })}
              </div>
            ))}
          </Panel>
        )}
        {more(data.off.length, counts.off)}
      </Section>

      <Section title="A person should look" description="Still in the games. Only one of the two objected, three times in a row, or it is on a quiz page. Correct it and it leaves this list until they have read it again, or say it is right.">
        {data.doubts.length === 0 ? <EmptyState>None.</EmptyState> : (
          <Panel className="overflow-hidden">
            {data.doubts.map((q) => (
              <div key={q.id} className="flex items-start gap-4 border-b border-slate-100 px-4 py-3 text-sm last:border-b-0 max-md:flex-col max-md:gap-2">
                <div className="min-w-0 flex-1">
                  <QuestionLink id={q.id}>{q.prompt}</QuestionLink>
                  <p className="mt-0.5 text-[13px] text-slate-600">{[q.category, q.reason ?? (q.partly ? null : 'It has no English text, or not exactly one right option')].filter(Boolean).join('. ')}</p>
                  {q.partly && <p className="text-[13px] text-amber-700">It went off and is played again, but not yet in Kick Off or a partner game.</p>}
                </div>
                {q.partly ? button(q.id, 'Put back everywhere', { title: 'Put this question back everywhere?', text: `"${q.prompt ?? 'No English text'}" is played again in Kick Off and the partner games too, as it reads now, and the checkers leave it alone.` })
                  : q.reason && button(q.id, 'It is right', { title: 'Is this question right?', text: `"${q.prompt ?? 'No English text'}" stays in the games as it reads now, and the checkers leave it alone.` })}
              </div>
            ))}
          </Panel>
        )}
        {more(data.doubts.length, counts.doubts)}
      </Section>

      <Section title="Repaired and back" description="What it said before, and what the repair wrote.">
        {data.repaired.length === 0 ? <EmptyState>None yet.</EmptyState> : (
          <Panel className="overflow-hidden">
            {data.repaired.slice(0, shown).map((q) => {
              const answers = changedAnswers(q.before, q.after);
              return (
                <div key={`${q.id}${q.at}`} className="border-b border-slate-100 px-4 py-3 text-sm last:border-b-0">
                  {q.before.prompt !== q.after.prompt && <p className="text-slate-500 line-through decoration-slate-300">{q.before.prompt}</p>}
                  <QuestionLink id={q.id}>{q.after.prompt}</QuestionLink>
                  {answers && <p className="mt-0.5 text-[13px] text-slate-700">{answers}</p>}
                  <p className="mt-0.5 text-[13px] text-slate-600">
                    {[q.note, q.category, formatTbilisi(q.at)].filter(Boolean).join(' · ')}
                    {q.source?.startsWith('https://') && <a href={q.source} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 underline underline-offset-2">Proof<ExternalLink className="h-3 w-3" /></a>}
                  </p>
                </div>
              );
            })}
          </Panel>
        )}
        {data.repaired.length > shown ? <Button variant="outline" size="sm" onClick={() => setShown(shown + 40)}>Show more ({n(data.repaired.length - shown)} left)</Button> : more(data.repaired.length, counts.repaired)}
      </Section>

      {data.nights.length > 0 && (
        <Section title="Night by night" description="The last 14 nights. Each checker is asked every planted question.">
          <Panel className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-[13px]">
              <thead><tr className={cn(HQ_LABEL, 'border-b border-slate-200 [&>th]:px-4 [&>th]:py-2.5')}><th>Night of</th><th className="text-right">Checked</th><th className="text-right">Taken out</th><th className="text-right">Repaired</th><th className="text-right">Codex noticed</th><th className="text-right">Claude noticed</th></tr></thead>
              <tbody>
                {data.nights.map((x) => (
                  <tr key={x.day} className="border-b border-slate-100 text-slate-700 last:border-b-0 [&>td]:px-4 [&>td]:py-2 [&>td]:tabular-nums">
                    <td className="font-medium text-slate-950">
                      {dayLabel(x.day)}
                      {x.stopped && <span className="block font-normal text-red-700">Stopped by itself: {x.stopped}</span>}
                      {x.failed > 0 && <span className="block font-normal text-amber-700">{x.failed === 1 ? '1 round' : `${n(x.failed)} rounds`} came to nothing{x.error ? `: ${x.error}` : ''}</span>}
                    </td>
                    <td className="text-right">{n(x.asked)}</td>
                    <td className="text-right">{n(x.off)}</td>
                    <td className="text-right">{n(x.back)}</td>
                    <td className="text-right">{x.planted ? `${x.codex} of ${x.planted}` : 'None'}</td>
                    <td className="text-right">{x.planted ? `${x.claude} of ${x.planted}` : 'None'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </Section>
      )}
      <AskDialog ask={ask} onClose={() => setAsk(null)} />
    </div>
  );
}

export function QuestionCheckerPage() {
  const client = useQueryClient();
  const { data, error, refetch } = useQuery({ queryKey: KEY, queryFn: () => harnessApi.questionChecker(), staleTime: 60_000, refetchInterval: 60_000, retry: 1 });
  const done = () => client.invalidateQueries({ queryKey: KEY });
  const change = useMutation({ mutationFn: (on: boolean) => harnessApi.switchQuestionChecker(on), onSettled: done, onError: (e) => toast.error(errorMessage(e, 'Could not switch it')) });
  const back = useMutation({ mutationFn: (id: string) => harnessApi.putQuestionBack(id), onSettled: done, onError: (e) => toast.error(errorMessage(e, 'Could not save it')), onSuccess: ({ left }) => { if (left) toast.warning(`Saved, but ${left}.`, { duration: 15_000 }); else toast.success('Saved: it is in the games as it reads now'); } });
  if (!data) return error ? <LoadErrorState error={error} fallback="Could not load the Question Checker" onRetry={() => void refetch()} /> : <div className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>;
  return (
    <div className="space-y-4">
      {error && <RefreshErrorBanner />}
      <QuestionCheckerView data={data} busy={change.isPending ? 'switch' : back.isPending ? back.variables : null} onSwitch={(on) => change.mutate(on)} onBack={(id) => back.mutate(id)} />
    </div>
  );
}
