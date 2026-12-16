'use client';

import { useState } from 'react';
import { ChevronDown, ExternalLink, Loader2, Mail, Power } from 'lucide-react';
import { toast } from 'sonner';
import { useDecideReply, useHarnessOutreach, useInvestorMessages, useSetInvestor, useUpdateOutreach } from '@/hooks';
import { formatRelative } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import { ApiClientError } from '@/services';
import type { HarnessInvestor, HarnessInvestorStatus, HarnessOutreach, HarnessOutreachUpdate, HarnessReplyDraft } from '@/types';
import { safeLink } from './reports';
import { EmptyState, errorMessage, LoadErrorState, Panel, Section } from './hq-ui';

// Investor outreach: the Investor Outreach agent writes to funds and angels from the owner's Gmail, follows up, and
// submits application forms; the Reply Reader sorts what they answer and suggests a reply, which goes out only when a
// founder presses Send. Founders only (it is their mailbox): for
// anyone else the server answers 403 and nothing is shown.

const STATUS: Record<HarnessInvestorStatus, { label: string; tone: string }> = {
  new: { label: 'Not contacted yet', tone: 'bg-slate-100 text-slate-600' },
  contacted: { label: 'Contacted', tone: 'bg-sky-50 text-sky-700' },
  replied: { label: 'Answered: yours now', tone: 'bg-amber-50 text-amber-800' },
  interested: { label: 'Interested', tone: 'bg-brand-soft text-brand-deep' },
  declined: { label: 'Said no', tone: 'bg-slate-100 text-slate-500' },
  bounced: { label: 'Address bounced', tone: 'bg-red-50 text-red-700' },
  do_not_contact: { label: 'Never contact', tone: 'bg-slate-200 text-slate-700' },
  unreachable: { label: 'Could not reach', tone: 'bg-slate-100 text-slate-500' },
};

function Stat({ label, value, note }: { label: string; value: number | string; note?: string }) {
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</div>
      <div className="font-display text-2xl font-semibold tabular-nums text-slate-950">{value}</div>
      {note && <div className="text-[12px] text-slate-500">{note}</div>}
    </div>
  );
}

function Settings({ data }: { data: HarnessOutreach }) {
  const s = data.settings;
  const update = useUpdateOutreach();
  // Only what a person changed is kept here; everything else follows the server, so a refresh never undoes typing.
  const server = { deckUrl: s.deckUrl, raise: s.raise, revenue: s.revenue, founder: s.founder, highlights: s.highlights, dailyNew: s.dailyNew, maxFollowUps: s.maxFollowUps, followUpDays: s.followUpDays, forms: s.forms };
  const [edits, setEdits] = useState<Partial<typeof server>>({});
  const form = { ...server, ...edits };
  const dirty = (Object.keys(edits) as Array<keyof typeof server>).some((k) => edits[k] !== server[k]);
  const set = <K extends keyof typeof server>(k: K, v: (typeof server)[K]) => setEdits((e) => ({ ...e, [k]: v }));
  const save = () => {
    const body: HarnessOutreachUpdate = {};
    for (const k of Object.keys(edits) as Array<keyof typeof server>) {
      const v = edits[k];
      if (v !== undefined && v !== server[k]) (body as Record<string, unknown>)[k] = typeof v === 'string' ? v.trim() : v;
    }
    if (!Object.keys(body).length) return setEdits({});
    const submitted = { ...edits };
    update.mutate(body, {
      onSuccess: () => {
        // Only what was saved is cleared: anything typed while saving stays.
        setEdits((now) => Object.fromEntries(Object.entries(now).filter(([k, v]) => submitted[k as keyof typeof server] !== v)) as Partial<typeof server>);
        toast.success('Saved');
      },
      onError: (e) => toast.error(errorMessage(e, 'Could not save')),
    });
  };
  const field = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-400 focus:outline-none';
  const label = 'mb-1 block text-[12px] font-medium text-slate-600';
  return (
    <Panel className="space-y-4 p-4 sm:p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className={label}>Deck link (every first email links it; nothing is sent without it)</span>
          <input className={field} value={form.deckUrl} onChange={(e) => set('deckUrl', e.target.value)} placeholder="https://…" />
        </label>
        <label className="sm:col-span-2">
          <span className={label}>Numbers from the deck (emails quote these first, so they never contradict it; any number here may be used)</span>
          <textarea className={cn(field, 'min-h-[96px]')} value={form.highlights} onChange={(e) => set('highlights', e.target.value)} />
        </label>
        <label>
          <span className={label}>What we are raising</span>
          <textarea className={cn(field, 'min-h-[72px]')} value={form.raise} onChange={(e) => set('raise', e.target.value)} />
        </label>
        <label>
          <span className={label}>How we make money</span>
          <textarea className={cn(field, 'min-h-[72px]')} value={form.revenue} onChange={(e) => set('revenue', e.target.value)} />
        </label>
        <label>
          <span className={label}>New investors a day (max 40)</span>
          <input type="number" min={0} max={40} className={field} value={form.dailyNew} onChange={(e) => set('dailyNew', Number(e.target.value))} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className={label}>Follow-ups (max 3)</span>
            <input type="number" min={0} max={3} className={field} value={form.maxFollowUps} onChange={(e) => set('maxFollowUps', Number(e.target.value))} />
          </label>
          <label>
            <span className={label}>Days between</span>
            <input type="number" min={3} max={30} className={field} value={form.followUpDays} onChange={(e) => set('followUpDays', Number(e.target.value))} />
          </label>
        </div>
        <label className="flex items-center gap-2 sm:col-span-2">
          <input type="checkbox" checked={form.forms} onChange={(e) => set('forms', e.target.checked)} />
          <span className="text-sm text-slate-700">Submit funds&apos; application forms too</span>
        </label>
        <label className="sm:col-span-2">
          <span className={label}>
            Founder and company details for forms (full name, role, phone, LinkedIn, legal entity, country of incorporation, founding date, team size…). A form that asks for anything not written here is not submitted.
          </span>
          <textarea className={cn(field, 'min-h-[110px]')} value={form.founder} onChange={(e) => set('founder', e.target.value)} />
        </label>
      </div>
      <div className="flex items-center justify-end gap-3">
        {dirty && <span className="text-[12px] text-slate-500">Not saved</span>}
        <button type="button" onClick={save} disabled={!dirty || update.isPending} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 py-2 text-sm font-medium text-white disabled:opacity-40">
          {update.isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Save
        </button>
      </div>
    </Panel>
  );
}

function Messages({ id }: { id: string }) {
  const q = useInvestorMessages(id, true);
  if (q.isLoading) return <p className="px-4 py-3 text-sm text-slate-500">Loading…</p>;
  if (q.error) return <p className="px-4 py-3 text-sm text-red-700">{errorMessage(q.error, 'Could not load the emails')}</p>;
  if (!q.data?.length) return <p className="px-4 py-3 text-sm text-slate-500">Nothing sent yet.</p>;
  return (
    <ol className="space-y-3 px-4 py-3">
      {q.data.map((m) => (
        <li key={m.id} className={cn('rounded-xl border p-3', m.direction === 'in' ? 'border-amber-200 bg-amber-50/50' : 'border-slate-200 bg-white')}>
          <div className="mb-1 flex flex-wrap items-center gap-x-2 text-[12px] text-slate-500">
            <span className="font-medium text-slate-700">{m.direction === 'in' ? 'They wrote' : m.channel === 'form' ? 'Form' : m.kind === 'first' ? 'First email' : m.kind === 'answer' ? 'Your reply' : 'Follow-up'}</span>
            <span>{formatRelative(m.sent_at ?? m.created_at)}</span>
            {m.status !== 'sent' && m.status !== 'received' && <span className="text-red-700">{m.status}{m.error ? `: ${m.error}` : ''}</span>}
          </div>
          {m.subject && <div className="text-sm font-medium text-slate-900">{m.subject}</div>}
          <pre className="mt-1 whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-slate-700">{m.body}</pre>
        </li>
      ))}
    </ol>
  );
}

const GAP = /\[[^\][]*\]/;

/** Their answer and the reply the agent suggests. Nothing goes out until Send; what is on the screen is what is sent. */
function SuggestedReply({ name, draft }: { name: string; draft: HarnessReplyDraft }) {
  const decide = useDecideReply();
  const [editing, setEditing] = useState(false);
  // What was typed, on top of the text it started from: when the saved text changes (sent and returned, or edited by
  // the other founder), the screen follows it.
  const [edited, setEdited] = useState<{ base: string; text: string } | null>(null);
  const text = edited?.base === draft.body ? edited.text : draft.body;
  const gap = GAP.exec(text)?.[0];
  const button = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-40';

  if (draft.status === 'approved' || draft.status === 'sending') {
    return (
      <p className="mx-3.5 mb-3 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Sending your reply{draft.decided_at && `, approved ${formatRelative(draft.decided_at)}`}. It waits while the HQ agents are paused.
      </p>
    );
  }
  if (draft.outdated && draft.status !== 'waiting') {
    return <p className="px-3.5 pb-3 text-[13px] font-medium text-amber-900">They wrote again and there is no suggested reply yet. Open Emails to read it.</p>;
  }
  if (draft.status === 'sent' || draft.status === 'refused' || draft.status === 'by_hand') {
    const note = { sent: 'Your reply was sent.', refused: 'You chose not to send the suggested reply.', by_hand: 'You answered them in Gmail.' }[draft.status];
    return <p className="px-3.5 pb-3 text-[12px] text-slate-500">{note}</p>;
  }
  if (draft.status !== 'waiting') return null;

  const send = () =>
    decide.mutate(
      { id: draft.id, decision: 'send', body: text.trim() },
      {
        onSuccess: () => {
          setEditing(false);
          toast.success(`Sending your reply to ${name}`);
        },
         onError: (e) => toast.error(errorMessage(e, 'Could not send it')) },
    );
  const refuse = () => decide.mutate({ id: draft.id, decision: 'refuse' }, { onError: (e) => toast.error(errorMessage(e, 'Could not change it')) });
  return (
    <div className="mx-3.5 mb-3.5 space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
      <div>
        <div className="text-[12px] font-medium text-slate-600">They wrote {formatRelative(draft.their_at)}</div>
        <pre className="mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed text-slate-700">{draft.their_text}</pre>
      </div>
      <div className="border-t border-slate-200 pt-3">
        <div className="text-[12px] font-medium text-slate-600">Suggested reply</div>
        <div className="break-words text-[12px] text-slate-500">
          To {draft.to_address}
          {draft.cc.length > 0 && `, copy to ${draft.cc.join(', ')}`}
        </div>
        {editing ? (
          <textarea
            aria-label={`Reply to ${name}`}
            className="mt-2 min-h-[200px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-900 focus:border-slate-500 focus:outline-none"
            value={text}
            maxLength={10_000}
            readOnly={decide.isPending}
            onChange={(e) => setEdited({ base: draft.body, text: e.target.value })}
          />
        ) : (
          <pre className="mt-2 whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-white px-3 py-2 font-sans text-sm leading-relaxed text-slate-900">{text}</pre>
        )}
      </div>
      {draft.error && <p className="text-[13px] font-medium text-red-700">Not sent: {draft.error}</p>}
      {draft.needs.length > 0 && (
        <div className="text-[13px] text-amber-900">
          <span className="font-medium">Before you send:</span>
          <ul className="ml-4 list-disc">
            {draft.needs.map((n, k) => (
              <li key={k}>{n}</li>
            ))}
          </ul>
        </div>
      )}
      {gap && <p className="text-[13px] font-medium text-amber-900">Fill in {gap} before sending.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={send} disabled={decide.isPending || !!gap || text.trim().length < 2} className={cn(button, 'bg-slate-950 text-white')}>
          {decide.isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Send
        </button>
        <button type="button" onClick={() => setEditing((v) => !v)} disabled={decide.isPending} className={cn(button, 'border border-slate-300 bg-white text-slate-700')}>
          {editing ? 'Done editing' : 'Edit'}
        </button>
        {text !== draft.body && (
          <button type="button" onClick={() => setEdited(null)} disabled={decide.isPending} className={cn(button, 'text-slate-500 hover:text-slate-900')}>
            Undo changes
          </button>
        )}
        <button type="button" onClick={refuse} disabled={decide.isPending} className={cn(button, 'text-slate-500 hover:text-red-700 sm:ml-auto')}>
          Don&apos;t send
        </button>
      </div>
    </div>
  );
}

/** Waiting on the founder: a reply to decide on, or an answer nobody has dealt with yet. */
const needsYou = (i: HarnessInvestor) =>
  i.stuck || i.draft?.status === 'waiting' || (['interested', 'replied'].includes(i.status) && !(i.draft && !i.drafting && !i.draft.outdated && ['sent', 'refused', 'by_hand'].includes(i.draft.status)));

function Row({ i }: { i: HarnessInvestor }) {
  const [open, setOpen] = useState(false);
  const setInvestor = useSetInvestor();
  const href = safeLink(i.source);
  const act = (status: 'do_not_contact' | 'replied') =>
    setInvestor.mutate({ id: i.id, status }, { onError: (e) => toast.error(errorMessage(e, 'Could not change it')) });
  const st = STATUS[i.status];
  return (
    <li>
      <div className="grid gap-x-4 gap-y-1 px-3.5 py-3 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <div className="font-medium text-slate-950">{i.name}</div>
          <div className="text-[12px] text-slate-500">{[i.kind, i.person, i.where_text].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="min-w-0 space-y-1 text-[13px] leading-relaxed text-slate-700">
          {i.reply_summary ? <p className="font-medium text-slate-900">{i.reply_summary}</p> : <p className="line-clamp-2">{i.why}</p>}
          {i.note && <p className="text-slate-500">{i.note}</p>}
          <p className="text-[12px] text-slate-500">
            {i.email ?? (i.form_url ? 'application form' : '')}
            {i.last_contacted_at && ` · last contact ${formatRelative(i.last_contacted_at)}`}
            {i.follow_ups > 0 && ` · ${i.follow_ups} follow-up${i.follow_ups > 1 ? 's' : ''}`}
            {i.next_follow_up_at && i.status === 'contacted' && ` · next ${formatRelative(i.next_follow_up_at)}`}
            {href && (
              <a href={href} target="_blank" rel="noreferrer noopener" className="ml-2 inline-flex items-center gap-0.5 text-slate-500 underline-offset-2 hover:underline">
                source <ExternalLink className="size-3" aria-hidden />
              </a>
            )}
          </p>
          {i.stuck && <p className="text-[12px] font-medium text-red-700">A message was started and not confirmed. Check your Sent folder before marking anything.</p>}
        </div>
        <div className="flex flex-wrap items-start gap-2 sm:justify-end">
          <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-medium', st.tone)}>{st.label}</span>
          {['new', 'contacted'].includes(i.status) && (
            <>
              <button type="button" className="text-[12px] text-slate-500 hover:text-slate-900" onClick={() => act('replied')} disabled={setInvestor.isPending}>
                I&apos;ll take it
              </button>
              <button type="button" className="text-[12px] text-slate-500 hover:text-red-700" onClick={() => act('do_not_contact')} disabled={setInvestor.isPending}>
                Never contact
              </button>
            </>
          )}
          {(i.first_contacted_at || i.stuck || i.status !== 'new') && (
            <button type="button" className="inline-flex items-center gap-0.5 text-[12px] text-slate-500 hover:text-slate-900" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              Emails <ChevronDown className={cn('size-3.5 transition', open && 'rotate-180')} aria-hidden />
            </button>
          )}
        </div>
      </div>
      {i.drafting && <p className="px-3.5 pb-3 text-[13px] text-slate-500">Writing a suggested reply…</p>}
      {/* A new suggestion starts fresh; the same one keeps what was typed while the page refreshes. */}
      {i.draft && !(i.drafting && i.draft.status !== 'waiting') && <SuggestedReply key={i.draft.id} name={i.name} draft={i.draft} />}
      {open && <Messages id={i.id} />}
    </li>
  );
}

export function Outreach() {
  const q = useHarnessOutreach();
  const update = useUpdateOutreach();
  const [filter, setFilter] = useState<'attention' | 'all'>('attention');
  // Not a founder: the server says no and the panel is not shown at all.
  if (q.error instanceof ApiClientError && (q.error.status === 403 || q.error.status === 401)) return null;
  if (q.error && !q.data) return <LoadErrorState error={q.error} fallback="Could not load investor outreach" onRetry={() => void q.refetch()} />;
  const d = q.data;
  const sending = d ? d.blockers.length === 0 : false;
  const toggle = () =>
    d && update.mutate({ enabled: !d.settings.enabled }, { onError: (e) => toast.error(errorMessage(e, 'Could not switch it')) });
  const attention = d?.investors.filter(needsYou) ?? [];
  const list = filter === 'attention' ? attention : (d?.investors ?? []);

  return (
    <Section
      title="Investor outreach"
      description={
        d?.settings.gmail.connected
          ? `Investor Outreach writes to funds and angels from ${d.settings.gmail.address ?? 'your Gmail'}, follows up, and submits forms. When someone answers, it suggests a reply; nothing goes back to them until you press Send.`
          : 'Investor Outreach writes to funds and angels from your Gmail, follows up, and submits forms. When someone answers, it suggests a reply; nothing goes back to them until you press Send.'
      }
      actions={
        d && (
          <button
            type="button"
            onClick={toggle}
            disabled={update.isPending}
            className={cn('inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium', d.settings.enabled ? 'bg-slate-950 text-white' : 'border border-slate-300 bg-white text-slate-700')}
          >
            <Power className="size-4" aria-hidden />
            {d.settings.enabled ? 'On: switch off' : 'Off: switch on'}
          </button>
        )
      }
    >
      {!d ? (
        <Panel className="p-5 text-sm text-slate-500">Loading…</Panel>
      ) : (
        <>
          <Panel className="space-y-4 p-4 sm:p-5">
            <div className={cn('flex items-start gap-2 rounded-lg px-3 py-2 text-sm', sending ? 'bg-brand-soft text-brand-deep' : 'bg-amber-50 text-amber-900')}>
              <Mail className="mt-0.5 size-4 shrink-0" aria-hidden />
              {sending ? (
                <span>Sending on weekdays, 10:00 to 19:00 Tbilisi time, up to {d.settings.dailyNew} new investors a day.</span>
              ) : (
                <span>
                  Not sending: {d.blockers.join(' ')}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
              <Stat label="Today" value={`${d.counts.sent_today}/${d.counts.cap}`} note="new investors" />
              <Stat label="Contacted" value={d.counts.contacted} />
              <Stat label="Follow-ups" value={d.counts.follow_ups} />
              <Stat label="Answered" value={d.counts.answered} />
              <Stat label="Interested" value={d.counts.interested} />
              <Stat label="Said no" value={d.counts.declined} />
              <Stat label="In line" value={d.counts.waiting} note="found, not written to" />
            </div>
          </Panel>

          <Settings data={d} />

          <Panel className="overflow-hidden">
            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-2.5 text-sm">
              {(['attention', 'all'] as const).map((f) => (
                <button key={f} type="button" onClick={() => setFilter(f)} className={cn('rounded-md px-2 py-1', filter === f ? 'bg-slate-100 font-medium text-slate-950' : 'text-slate-500')}>
                  {f === 'attention' ? `Needs you (${attention.length})` : `Everyone (${d.investors.length})`}
                </button>
              ))}
            </div>
            {list.length ? (
              <ul className="divide-y divide-slate-100">
                {list.map((i) => (
                  <Row key={i.id} i={i} />
                ))}
              </ul>
            ) : (
              <EmptyState className="m-4">{filter === 'attention' ? 'Nobody is waiting on you.' : 'No investors found yet.'}</EmptyState>
            )}
          </Panel>
        </>
      )}
    </Section>
  );
}
