'use client';

import { useState } from 'react';
import { Check, Loader2, Mail, RefreshCw, Repeat, Send, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApproveShowPack, useCheckShowPack, useNewShowPack, useSendShowEmail, useShowEmail, useShowPackChanging, useSwapShowQuestion, useTestShowEmail } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HarnessShow, HarnessShowPack, HarnessShowQuestion, HarnessShowText } from '@/types';
import { EmptyState, errorMessage, Panel, Section } from '../hq-ui';

// The Monday show (ორშაბათობა): the agents prepare the question pack for the
// next show night and check every question; a person reads it, changes what
// they don't like and approves it. Approving loads it for the hosts. This is
// the one place in the Content tab where a person approves: the questions are
// read out live. A question can still be changed after approval: the show
// keeps the approved version until the changed pack is saved.

const KIND_LABEL: Record<string, string> = {
  true_false: 'True or false',
  mcq: 'Multiple choice',
  put_in_order: 'Put in order',
  career_path: 'Career path',
  who_am_i: 'Who am I?',
};
const LINES_LABEL: Record<string, string> = { put_in_order: 'Right order', career_path: 'Clubs, in order', who_am_i: 'Clues, in order' };

/** "Monday, 4 January 2027" from a YYYY-MM-DD show date. */
export function showDay(eventDate: string): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${eventDate}T00:00:00Z`));
}

/** One line on where the pack stands, used on Today and at the top of the show section. */
export function showStatus(show: HarnessShow, paused: boolean): { tone: 'ok' | 'attention' | 'working' | 'idle'; text: string } {
  const p = show.pack;
  if (!p) {
    if (show.loaded) return { tone: 'ok', text: 'A pack was loaded by hand for this show.' };
    return paused ? { tone: 'idle', text: 'No pack yet. The agents are paused, so none is being prepared.' } : { tone: 'working', text: 'No pack yet. The agents are preparing one; it appears here within a few minutes.' };
  }
  if (p.status === 'approved') {
    return show.loadedIsThisPack
      ? { tone: 'ok', text: `Approved${p.approvedBy ? ` by ${p.approvedBy}` : ''} and loaded for the show.` }
      : { tone: 'attention', text: 'Approved here, but the pack stored for the show is a different one: someone loaded another by hand afterwards.' };
  }
  // Changed after it was approved: nothing reaches the show until it is saved again.
  const earlier = changedAfterApproval(show) ? ' The show still has the version approved earlier until you save this one.' : '';
  if (p.status === 'checking') return { tone: 'working', text: `The checker is verifying ${p.counts.checking} of ${p.counts.total} questions.${earlier}` };
  if (p.status === 'flagged') return { tone: 'working', text: `The checker flagged ${p.counts.flagged} question${p.counts.flagged === 1 ? '' : 's'}; they are being swapped for new ones.${earlier}` };
  // Questions a person changed wait unchecked until they press Check: they pick first, the checker runs once.
  if (p.counts.checking > 0)
    return { tone: 'attention', text: `${p.counts.checking} changed question${p.counts.checking === 1 ? ' has' : 's have'} not been checked yet. Change any others you want, then press Check.${earlier}` };
  const rest = [p.counts.flagged ? `${p.counts.flagged} flagged` : '', p.counts.notChecked ? `${p.counts.notChecked} not checked` : ''].filter(Boolean).join(', ');
  if (earlier) return { tone: 'attention', text: `Changed but not saved: ${p.counts.total} questions, ${p.counts.ok} checked${rest ? `, ${rest}` : ''}.${earlier}` };
  return { tone: 'attention', text: `Ready for you: ${p.counts.total} questions, ${p.counts.ok} checked${rest ? `, ${rest}` : ''}. Read it and approve.` };
}

/** The pack was approved and loaded, and a question was changed since: the show still holds the approved version. */
export function changedAfterApproval(show: HarnessShow): boolean {
  return !!show.pack && show.pack.status !== 'approved' && show.loadedIsThisPack;
}

const TONE: Record<string, string> = {
  ok: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  attention: 'border-amber-200 bg-amber-50 text-amber-900',
  working: 'border-sky-200 bg-sky-50 text-sky-900',
  idle: 'border-slate-200 bg-slate-50 text-slate-700',
};

/** The compact card on Today. */
export function ShowSummary({ show, paused, onOpen }: { show: HarnessShow; paused: boolean; onOpen: () => void }) {
  const s = showStatus(show, paused);
  return (
    <Section title="Monday show" description={`ორშაბათობა, episode ${show.episode} · ${showDay(show.eventDate)}`}>
      <div className={cn('flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm', TONE[s.tone])}>
        <span>{s.text}</span>
        <Button size="sm" variant="outline" onClick={onOpen}>
          {show.pack?.status === 'ready' ? (changedAfterApproval(show) ? 'Save the changes' : 'Review the pack') : 'Open'}
        </Button>
      </div>
    </Section>
  );
}

function Both({ t, big = false }: { t: HarnessShowText; big?: boolean }) {
  return (
    <span>
      <span lang="ka" className={cn(big ? 'text-[15px] font-medium text-slate-950' : 'text-slate-900')}>
        {t.ka}
      </span>
      {t.en && <span className="block text-[12px] text-slate-500">{t.en}</span>}
    </span>
  );
}

function CheckChip({ q, waiting }: { q: HarnessShowQuestion; waiting: boolean }) {
  if (q.check === 'ok')
    return (
      <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[12px] font-medium text-emerald-700">
        <Check className="h-3 w-3" aria-hidden /> Checked
      </span>
    );
  if (q.check === 'flagged') return <span className="rounded bg-red-50 px-1.5 py-0.5 text-[12px] font-medium text-red-700">Flagged</span>;
  if (q.check === 'skipped') return <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[12px] font-medium text-amber-800">Not checked</span>;
  // Changed by a person and not sent to the checker yet.
  if (waiting) return <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[12px] font-medium text-amber-800">New, not checked yet</span>;
  return (
    <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-1.5 py-0.5 text-[12px] font-medium text-sky-700">
      <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> Being checked
    </span>
  );
}

function Question({ q, n, canSwap, onSwap, swapping, waiting }: { q: HarnessShowQuestion; n: number; canSwap: boolean; onSwap: () => void; swapping: boolean; waiting: boolean }) {
  return (
    <article aria-label={`Question ${n}`} className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[12px] text-slate-600">
          <span className="font-semibold text-slate-900">Question {n}</span>
          <CheckChip q={q} waiting={waiting} />
        </div>
        {canSwap && (
          <Button size="sm" variant="outline" onClick={onSwap} disabled={swapping} aria-label={`Change question ${n}`}>
            {swapping ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Repeat className="mr-1 h-3.5 w-3.5" />} Change
          </Button>
        )}
      </div>
      {q.note && <p className={cn('rounded-md px-2.5 py-1.5 text-[13px]', q.check === 'flagged' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900')}>{q.note}</p>}
      {q.prompt && (
        <p>
          <Both t={q.prompt} big />
        </p>
      )}
      {q.instruction && (
        <p className="text-sm">
          <Both t={q.instruction} />
        </p>
      )}
      {q.image && (
        // eslint-disable-next-line @next/next/no-img-element -- question photos live on the game's own storage, any size
        <img src={q.image} alt="The photo shown with this question" className="max-h-48 rounded-md border border-slate-200" />
      )}
      {q.options.length > 0 && (
        <ul className="grid gap-1 sm:grid-cols-2">
          {q.options.map((o, i) => (
            <li key={i} className={cn('rounded-md border px-2.5 py-1.5 text-sm', o.correct ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200')}>
              {o.correct && <Check className="mr-1 inline h-3.5 w-3.5 text-emerald-700" aria-label="correct answer" />}
              <Both t={o.text} />
            </li>
          ))}
        </ul>
      )}
      {q.lines.length > 0 && (
        <div>
          <p className="text-[12px] font-medium text-slate-600">{LINES_LABEL[q.kind] ?? 'Lines'}</p>
          <ol className="ml-5 list-decimal space-y-1 text-sm">
            {q.lines.map((l, i) => (
              <li key={i}>
                <Both t={l} />
              </li>
            ))}
          </ol>
        </div>
      )}
      {q.answer && q.options.length === 0 && (
        <p className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-sm">
          <span className="mr-1 text-[12px] font-medium text-emerald-800">Answer</span>
          <Both t={q.answer} />
        </p>
      )}
    </article>
  );
}

function cutText(cut: { keep_percent?: number; keep_count?: number } | null): string | null {
  if (!cut) return null;
  return cut.keep_percent ? `After this round the top ${cut.keep_percent}% go through.` : `After this round the top ${cut.keep_count} go through.`;
}

function Pack({ pack, show }: { pack: HarnessShowPack; show: HarnessShow }) {
  const swap = useSwapShowQuestion();
  const fresh = useNewShowPack();
  const approve = useApproveShowPack();
  const check = useCheckShowPack();
  // The confirmation belongs to the pack as it was read: if the pack changes underneath (someone else swapped a
  // question or asked for a new pack), the dialog closes instead of approving something nobody looked at.
  const seen = `${pack.id}@${pack.updatedAt}`;
  const [asked, setAsked] = useState<{ what: 'approve' | 'new'; seen: string } | null>(null);
  const confirm = asked && asked.seen === seen ? asked.what : null;
  const setConfirm = (what: 'approve' | 'new' | null) => setAsked(what ? { what, seen } : null);
  const [swappingIndex, setSwappingIndex] = useState<number | null>(null);
  // One request at a time. A question can be changed before approval, after it, and while other questions are
  // still with the checker; not while the agents are swapping flagged ones themselves.
  const changing = useShowPackChanging();
  // Changed questions the checker has not been asked about yet (the pack waits for the person meanwhile).
  const unchecked = pack.status === 'ready' ? pack.counts.checking : 0;
  const ready = pack.status === 'ready' && unchecked === 0 && !changing;
  const canChange = pack.status !== 'flagged' && !changing;
  const wasApproved = pack.status === 'approved';
  const resave = changedAfterApproval(show);
  const unsure = pack.counts.flagged + pack.counts.notChecked;

  const doSwap = (index: number) => {
    setSwappingIndex(index);
    swap.mutate(
      { id: pack.id, index, seen: pack.updatedAt },
      {
        onSuccess: () =>
          toast.success(
            wasApproved || resave
              ? 'Changed. Press Check when you have chosen your questions. The show keeps the earlier pack until you save.'
              : 'Changed. Press Check when you have chosen your questions.'
          ),
        onError: (e) => toast.error(errorMessage(e, 'Could not change the question')),
        onSettled: () => setSwappingIndex(null),
      }
    );
  };
  const doCheck = () =>
    check.mutate(pack.id, {
      onSuccess: () => toast.success('The changed questions are being checked.'),
      onError: (e) => toast.error(errorMessage(e, 'Could not start the check')),
    });
  const run = () => {
    const done = { onSettled: () => setConfirm(null) };
    if (confirm === 'approve')
      approve.mutate({ id: pack.id, seen: pack.updatedAt }, { ...done, onSuccess: () => toast.success(resave ? 'Saved. This is now the pack the show plays.' : 'Approved and loaded for the show.'), onError: (e) => toast.error(errorMessage(e, 'Could not approve the pack')) });
    else fresh.mutate(pack.id, { ...done, onSuccess: () => toast.success('A new pack is being prepared.'), onError: (e) => toast.error(errorMessage(e, 'Could not start a new pack')) });
  };
  const busy = approve.isPending || fresh.isPending;

  return (
    <>
      {pack.status !== 'approved' && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setConfirm('approve')} disabled={!ready}>
            {resave ? 'Save and load for the show' : 'Approve and load for the show'}
          </Button>
          {unchecked > 0 && (
            <Button onClick={doCheck} disabled={changing}>
              {check.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-1 h-4 w-4" />} Check {unchecked} changed question{unchecked === 1 ? '' : 's'}
            </Button>
          )}
          <Button variant="outline" onClick={() => setConfirm('new')} disabled={changing}>
            <RefreshCw className="mr-1 h-4 w-4" /> New pack
          </Button>
          {(pack.status !== 'ready' || unchecked > 0) && <span className="self-center text-[13px] text-slate-600">You can {resave ? 'save' : 'approve'} once every question has been checked.</span>}
        </div>
      )}

      {pack.rounds.map((r, ri) => (
        <Panel key={ri} as="section" className="divide-y divide-slate-100">
          <header className="px-4 py-2.5">
            <h3 className="text-sm font-semibold text-slate-950" lang="ka">
              {r.title || KIND_LABEL[r.kind] || r.kind}
            </h3>
            <p className="text-[12px] text-slate-600">
              {KIND_LABEL[r.kind] ?? r.kind} · {r.questions.length} question{r.questions.length === 1 ? '' : 's'}
              {cutText(r.cut) ? ` · ${cutText(r.cut)}` : ''}
            </p>
          </header>
          {r.questions.map((q) => (
            // index is the question's place in the whole show, so it is also its number on screen.
            <Question key={`${q.index}-${q.prompt?.ka ?? q.answer?.ka ?? ''}`} q={q} n={q.index + 1} canSwap={canChange} waiting={unchecked > 0} swapping={swappingIndex === q.index} onSwap={() => doSwap(q.index)} />
          ))}
        </Panel>
      ))}

      {pack.removed && pack.removed.length > 0 && (
        <details className="rounded-lg border border-slate-200 bg-white">
          <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium text-slate-900">
            Taken out of this pack ({pack.removed.length})
          </summary>
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {pack.removed.map((r, i) => (
              <li key={i} className="space-y-1 px-4 py-2.5 text-sm">
                <div className="text-[12px] text-slate-600">
                  {KIND_LABEL[r.kind ?? ''] ?? 'Question'} · {r.by === 'checker' ? 'removed by the checker' : 'changed by a person'}
                </div>
                <Both t={r.text} />
                {r.note && <p className="rounded-md bg-red-50 px-2.5 py-1.5 text-[13px] text-red-800">{r.note}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}

      <Dialog open={confirm !== null} onOpenChange={(o) => !o && !busy && setConfirm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirm === 'approve' ? (resave ? 'Save this pack?' : 'Approve this pack?') : 'Throw this pack away?'}</DialogTitle>
            <DialogDescription>
              {confirm === 'approve'
                ? `These ${pack.counts.total} questions are loaded for the show on ${showDay(show.eventDate)} and the hosts read them out. ${
                    unsure ? `${unsure} question${unsure === 1 ? ' is' : 's are'} flagged or not checked: read ${unsure === 1 ? 'it' : 'them'} first. ` : ''
                  }${show.loaded ? (resave ? 'It replaces the version approved earlier.' : 'A pack is already stored for this show; this one replaces it.') : ''}`
                : 'The agents build a completely new pack and check it again. That takes a few minutes.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={run} disabled={busy}>
              {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              {confirm === 'approve' ? (resave ? 'Save and load' : 'Approve and load') : 'Build a new pack'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** "Today at 22:00, register" to Georgian players: preview, a test to yourself, then one button for everyone. */
function ShowEmail() {
  const { data: e, isLoading } = useShowEmail();
  const test = useTestShowEmail();
  const send = useSendShowEmail();
  // The Monday the confirmation was opened for: a dialog left open can't send another week's reminder.
  const [confirmFor, setConfirmFor] = useState<string | null>(null);
  if (isLoading || !e) return null;
  const confirming = confirmFor !== null && confirmFor === e.eventDate;
  const fmt = (n: number) => n.toLocaleString('en-US');
  const onError = (err: Error) => toast.error(errorMessage(err, 'That did not work. Try again.'));
  const r = e.running;
  return (
    <Panel aria-label="Reminder email">
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold"><Mail className="h-4 w-4" /> Reminder email to Georgian players</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Subject: <span className="text-foreground">{e.subject}</span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              For {showDay(e.eventDate)}: sent to {fmt(e.sent)}, {fmt(e.remaining)} still to reach (country Georgia or Georgian language, one per inbox, unsubscribed excluded).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={test.isPending} onClick={() => test.mutate(undefined, { onError })}>
              {test.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Mail className="mr-1 h-4 w-4" />}
              Send me a test
            </Button>
            <Button size="sm" disabled={!!e.blocked || !!r || send.isPending || e.remaining === 0} onClick={() => setConfirmFor(e.eventDate)}>
              <Send className="mr-1 h-4 w-4" />
              {e.remaining === 0 ? 'Sent to everyone' : `Send to ${fmt(e.remaining)} Georgian players`}
            </Button>
          </div>
        </div>
        {e.blocked && <p className="text-sm text-muted-foreground">{e.blocked}</p>}
        {r && (
          <div role="status" className="space-y-1">
            <div className="text-sm">Sending: {fmt(r.sent)} of {fmt(r.total)}…</div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary transition-all" style={{ width: `${r.total ? Math.round(((r.sent + r.failed + r.unclear) / r.total) * 100) : 0}%` }} />
            </div>
          </div>
        )}
        {!r && e.last && (
          <p className={cn('text-sm', e.last.error ? 'text-destructive' : 'text-muted-foreground')}>
            {`Last send by ${e.last.by}: ${fmt(e.last.sent)} emails${e.last.finishedAt ? `, finished ${new Date(e.last.finishedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}.`}
            {e.last.error ? ` ${e.last.error}` : ''}
          </p>
        )}
        <iframe title="Email preview" srcDoc={e.html.replaceAll('https://quizball.io/assets/', '/api/email-asset/')} sandbox="" className="h-[640px] w-full rounded-lg border bg-white" />
      </div>
      <Dialog open={confirming} onOpenChange={(open) => !open && setConfirmFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send the reminder now?</DialogTitle>
            <DialogDescription>
              {`"${e.subject}" goes to ${fmt(e.remaining)} Georgian players. It takes about 3 minutes. Anyone already reached is skipped, so sending again never doubles up.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmFor(null)} disabled={send.isPending}>Cancel</Button>
            <Button
              disabled={send.isPending}
              onClick={() => confirmFor && send.mutate(confirmFor, { onSuccess: () => setConfirmFor(null), onError })}
            >
              {send.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Send to {fmt(e.remaining)} players
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

/** The Monday show tab. */
export function Show({ show, paused }: { show: HarnessShow; paused: boolean }) {
  const s = showStatus(show, paused);
  return (
    <Section
      title="Monday show"
      description={`ორშაბათობა, episode ${show.episode} · ${showDay(show.eventDate)}, 22:00 Georgian time. The agents prepare and check the questions. You read them, change what you don't like, have the new ones checked and approve: only then are they loaded for the hosts. You can still change a question after approving, until the show starts.`}
    >
      <div className="space-y-3">
        <div role="status" className={cn('rounded-lg border px-4 py-3 text-sm', TONE[s.tone])}>
          {s.text}
        </div>
        <ShowEmail />
        {show.pack ? <Pack pack={show.pack} show={show} /> : <EmptyState>{show.loaded ? 'Nothing to review here.' : 'The pack will appear here.'}</EmptyState>}
      </div>
    </Section>
  );
}
