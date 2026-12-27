'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { useHqClock, useSetSeatEmail } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HarnessOverview } from '@/types';
import { Panel, Section, errorMessage } from '../hq-ui';
import { allowanceRows, georgianDateTime, seatState, type AllowanceRow, type SeatState } from './plain';

// The subscriptions the agents run on, one card each: which login it is, is it working, free or
// used up (and until when), and how much of each allowance is used and left. So when the agents go
// quiet, the reason is on screen, and you know which account to sign in to.

const TONE: Record<SeatState['kind'], string> = {
  working: 'bg-emerald-50 text-emerald-700',
  free: 'bg-slate-100 text-slate-700',
  'used-up': 'bg-amber-50 text-amber-800',
  login: 'bg-red-50 text-red-700',
  off: 'bg-slate-100 text-slate-500',
};
const PROVIDER: Record<string, string> = { claude: 'Claude', codex: 'Codex (ChatGPT)' };
type Seat = HarnessOverview['accounts'][number];

export function Seats({ data }: { data: HarnessOverview }) {
  // Ticks every minute, so "used up until" clears on screen when the time comes.
  const now = useHqClock().getTime();
  const seats = data.accounts.filter((a) => !a.reservedForPeople);
  const usedUp = seats.filter((a) => seatState(a, now).kind === 'used-up').length;
  return (
    <Section
      title="Subscriptions"
      count={usedUp}
      countTone="attention"
      description="The agents use every subscription. When one is used up, work moves to the next; a used-up one comes back by itself when its allowance resets."
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {seats.map((a) => {
          const st = seatState(a, now);
          const rows = allowanceRows(a, now);
          return (
            <Panel key={a.id} as="article" aria-label={a.label} className="space-y-2 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900">{a.label}</div>
                  <div className="text-[12px] text-slate-500">{PROVIDER[a.provider] ?? a.provider}</div>
                </div>
                <span className={cn('rounded px-1.5 py-0.5 text-[12px] font-medium', TONE[st.kind])}>{st.label}</span>
              </div>
              <SeatEmail seat={a} weeklyReset={weeklyResetOf(rows)} />
              {st.kind === 'login' && <p className="text-[13px] text-red-700">Someone has to sign this subscription in again on the worker.</p>}
              {rows.map((r) => (
                <Allowance key={r.key} row={r} softPct={a.softPct} />
              ))}
              {a.provider === 'codex' && rows.length === 0 && <p className="text-[12px] text-slate-500">Codex has not said how much of its allowance is used.</p>}
              <GptWeek seat={a} />
              <p className="text-[12px] tabular-nums text-slate-500">
                {a.runsToday ?? 0} runs today
                {st.kind !== 'working' && (a.running ?? 0) > 0 ? ` · ${a.running} still finishing` : ''}
              </p>
            </Panel>
          );
        })}
      </div>
    </Section>
  );
}

const WORK: Record<string, string> = { urgent: 'refused answers and reports', new: 'new questions', facts: 'facts of the daily games', rounds: 'new daily rounds', rest: 'other work', stored: 'second readings' };

/** The one GPT account is spent in an order over the week: what has used its share, and what a second Claude read instead. */
function GptWeek({ seat }: { seat: Seat }) {
  const waits = (seat.windows?.seven_day?.waits ?? []).map((w) => WORK[w] ?? w);
  const gap = seat.gap?.instead ? seat.gap : null;
  const one = seat.gap?.oneMaker ? seat.gap : null;
  if (!waits.length && !gap && !one) return null;
  return (
    <div className="space-y-1 text-[12px] text-slate-600">
      {waits.length > 0 && <p>Over their share for now, so they wait or go to Claude: {waits.join(', ')}.</p>}
      {one && <p className="font-medium text-amber-800">No second maker for {one.oneMaker} of {one.checks} checks in 24 hours: a Claude checked what a Claude wrote.</p>}
      {gap && (
        <p>
          In 7 days a second Claude read {gap.instead} questions instead of GPT.{gap.again > 0 && ` GPT read ${gap.again} of them again and objected to ${gap.objected}.`}
        </p>
      )}
    </div>
  );
}

/** Claude's own weekly reset time on the card, the one Settings → Usage shows too; null when the card has none. */
function weeklyResetOf(rows: AllowanceRow[]): string | null {
  const w = rows.find((r) => r.key === 'seven_day');
  return w && w.resets && !w.resetGuessed ? w.resets : null;
}

function Allowance({ row: r, softPct }: { row: AllowanceRow; softPct: number }) {
  const hit = r.hitUntil !== undefined;
  const until = r.hitUntil ? georgianDateTime(r.hitUntil) : 'its reset';
  return (
    <div className="text-[12px] text-slate-600">
      <div className="flex flex-wrap justify-between gap-x-2">
        <span>{r.label}</span>
        <span className="tabular-nums">
          {[r.used !== null ? `${r.used}% used · ${r.left}% left` : null, r.note, !hit && r.resets ? `resets ${georgianDateTime(r.resets)}` : null].filter(Boolean).join(' · ')}
        </span>
      </div>
      {r.used !== null && (
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${r.label}: ${r.used}% used, ${r.left}% left`}>
          <div className={cn('h-full', r.high ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${r.used}%` }} />
        </div>
      )}
      {hit && (
        <p className="mt-1 font-medium text-amber-800">
          {r.hitHard ? `Limit hit until ${until}` : `Limit hit (agents stop at ${softPct}%) until ${until}`}
        </p>
      )}
    </div>
  );
}

/** Which login the seat is. Typed in by the team; the weekly reset time is how to tell the accounts apart. */
function SeatEmail({ seat, weeklyReset }: { seat: Seat; weeklyReset: string | null }) {
  const save = useSetSeatEmail();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const email = seat.email ?? null;
  // An older backend does not send the field: nothing to show or set yet.
  if (seat.email === undefined) return null;

  const submit = (next: string | null) =>
    save.mutate(
      { id: seat.id, email: next },
      {
        onSuccess: () => setEditing(false),
        onError: (e) => toast.error(errorMessage(e, 'Could not save the email.')),
      },
    );

  // Everything that edits is locked while a save runs, so its reply cannot close an edit made after it.
  if (editing) {
    return (
      <form
        className="space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          const v = value.trim();
          submit(v ? v : null);
        }}
      >
        <Input
          type="email"
          autoFocus
          disabled={save.isPending}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="name@quizball.io"
          aria-label={`Login of ${seat.label}`}
          className="h-8 text-[13px]"
        />
        {seat.provider === 'claude' && (
          <p className="text-[12px] text-slate-500">
            To check: sign in to claude.ai with the account and open Settings → Usage.{' '}
            {weeklyReset
              ? `If its weekly limit resets ${georgianDateTime(weeklyReset)}, it is this one.`
              : 'This card has no weekly reset time yet (it shows after the agents next use it), so compare once it does.'}
          </p>
        )}
        <div className="flex gap-2">
          <button type="submit" disabled={save.isPending} className="rounded bg-slate-900 px-2 py-1 text-[12px] font-medium text-white disabled:opacity-50">
            {save.isPending ? 'Saving…' : 'Save'}
          </button>
          <button type="button" disabled={save.isPending} onClick={() => setEditing(false)} className="rounded px-2 py-1 text-[12px] text-slate-600 hover:bg-slate-100">
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2 text-[13px]">
      {email ? <span className="truncate font-medium text-slate-800">{email}</span> : <span className="text-slate-500">Login not set yet</span>}
      <button
        type="button"
        onClick={() => {
          setValue(email ?? '');
          setEditing(true);
        }}
        disabled={save.isPending}
        className="shrink-0 text-[12px] font-medium text-sky-700 hover:underline disabled:opacity-50"
      >
        {email ? 'Change' : 'Set email'}
      </button>
    </div>
  );
}
