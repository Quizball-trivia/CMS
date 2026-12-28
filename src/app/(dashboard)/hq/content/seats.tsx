'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { useHqClock, useSetSeatEmail } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HarnessOverview } from '@/types';
import { Panel, Section, errorMessage } from '../hq-ui';
import { AI_NAME, limitSays, weekOf } from './limit';
import { Fold } from './fold';
import { PageTop, ToneMark } from './top';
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
const PROVIDER: Record<string, string> = { claude: 'Claude', codex: 'GPT (ChatGPT)' };
const SPAN: Record<string, string> = { five_hour: 'Limit for 5 hours', seven_day: 'Limit for the week' };
/** Our one GPT account is still called after an old program. */
const labelOf = (a: { label: string; provider: string }) => (a.provider === 'codex' ? a.label.replace(/^Codex\b/, 'GPT') : a.label);
type Seat = HarnessOverview['accounts'][number];

export function Seats({ data, folded = false }: { data: HarnessOverview; /** Behind one line; open by itself when a login is needed. */ folded?: boolean }) {
  // Ticks every minute, so "used up until" clears on screen when the time comes.
  const now = useHqClock().getTime();
  // The one that is alone comes first: when it is full, nothing stands in for it.
  const seats = data.accounts.filter((a) => !a.reservedForPeople).sort((a, b) => Number(b.provider === 'codex') - Number(a.provider === 'codex'));
  const full = seats.filter((a) => seatState(a, now).kind === 'used-up');
  const each = (['claude', 'codex'] as const).flatMap((ai) => { const v = seats.filter((a) => a.provider === ai).length; return v ? `${v} for ${AI_NAME[ai]}` : []; }).join(', ');
  const back = full.length === 1 ? seatState(full[0]!, now).label.replace(/^U/, 'u') : '';
  const stands = `${each}. ${full.length === 0 ? 'All of them can work now' : `${seats.length - full.length} can work now, ${full.length === 1 ? `1 for ${AI_NAME[full[0]!.provider]} is ${back}` : `${full.length} are used up for now`}`}`;
  const how = 'The agents use every account. When one is used up, the next one takes the work, and it comes back by itself.';
  const cards = (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {seats.map((a) => {
          const st = seatState(a, now);
          const rows = allowanceRows(a, now);
          return (
            <Panel key={a.id} as="article" aria-label={labelOf(a)} className="space-y-2 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900">{labelOf(a)}</div>
                  {!labelOf(a).startsWith(PROVIDER[a.provider]?.split(' ')[0] ?? a.provider) && <div className="text-[12px] text-slate-600">{PROVIDER[a.provider] ?? a.provider}</div>}
                </div>
                <span className={cn('rounded px-1.5 py-0.5 text-[12px] font-medium', TONE[st.kind])}>{st.label}</span>
              </div>
              {st.kind === 'login' && <p className="text-[13px] text-red-700">Someone has to sign in to this account again.</p>}
              {[...rows].sort((x, y) => Number(x.key === 'five_hour') - Number(y.key === 'five_hour')).map((r) => (
                <Allowance key={r.key} row={r} softPct={a.softPct} />
              ))}
              {a.provider === 'codex' && rows.length === 0 && <p className="text-[12px] text-slate-500">GPT does not tell us how much of its limit is used.</p>}
              <SeatEmail seat={a} weeklyReset={weeklyResetOf(rows)} />
              <p className="text-[12px] tabular-nums text-slate-600">
                {`Used ${(a.runsToday ?? 0).toLocaleString('en-US')} times today`}
                {st.kind !== 'working' && (a.running ?? 0) > 0 ? ` · ${a.running} still finishing` : ''}
              </p>
            </Panel>
          );
        })}
      </div>
  );
  if (!folded) return <Section title="Our accounts" description={`${how} ${stands}.`}>{cards}</Section>;
  return <Fold title={`Our ${seats.length} AI accounts`} says={stands} start={seats.some((a) => seatState(a, now).kind === 'login')}><p className="mb-3 text-[13px] text-slate-700">{how}</p>{cards}</Fold>;
}

/** Over the accounts: does each AI last until its new week, and what happens when it does not. */
export function LimitsTop({ data, now, onAgents }: { data: HarnessOverview; now: number; /** To the agents that use one AI. */ onAgents?: (who: 'gpt' | 'claude') => void }) {
  const weeks = (['codex', 'claude'] as const).flatMap((ai) => weekOf(data.accounts, ai, now) ?? []).map((w) => ({ ...limitSays(w, data.agents, now), used: w.used, gone: w.gone }));
  const soon = weeks.filter((w) => w.tone === 'soon');
  const logins = data.accounts.filter((a) => seatState(a, now).kind === 'login').length;
  return (
    <PageTop
      tone={logins > 0 ? 'bad' : soon.length > 0 ? 'soon' : weeks.length > 0 ? 'good' : 'off'}
      title={[...(logins > 0 ? [{ text: `${logins} ${logins === 1 ? 'account needs' : 'accounts need'} a new login.`, bad: true }] : []), ...(soon.length > 0 ? [...soon.map((w) => ({ text: w.title })), { text: 'The games go on.' }] : [{ text: weeks.length > 0 ? 'Both AIs last until the new week.' : 'HQ does not know how much is used.' }])]}
      about="Our agents think with two AIs, Claude and GPT. Each has a limit for a week. This page shows how much of it is used."
      todo={logins > 0 && 'sign in again on the account in red.'} note={logins === 0 && soon.length > 0 && 'If you want it to last longer, switch off an agent that thinks with it.'}
      act={logins === 0 && soon.length > 0 && onAgents ? { label: `See who uses ${AI_NAME[soon[0]!.ai]}`, onClick: () => onAgents(soon[0]!.ai === 'codex' ? 'gpt' : 'claude') } : undefined}
    >
      <ul className="mt-3 grid gap-3 text-sm text-slate-800 lg:grid-cols-2">{weeks.map((w) => (
        <li key={w.ai}>
          <Panel className="h-full space-y-2 px-4 py-3">
            <p className="flex items-center gap-2.5 text-base font-semibold text-slate-950"><ToneMark tone={w.tone} />{AI_NAME[w.ai]}<span className="ml-auto tabular-nums">{w.used}% used</span></p>
            <span className="relative block h-3 rounded-sm bg-slate-200" role="img" aria-label={`${w.used}% of the limit used, ${w.gone}% of the week gone`}>
              <span className={cn('block h-full rounded-sm', w.tone === 'soon' ? 'bg-amber-500' : 'bg-emerald-600')} style={{ width: `${Math.max(1, w.used)}%` }} />
              <span className="absolute -inset-y-1 w-0.5 bg-slate-950" style={{ left: `${w.gone}%` }} />
            </span>
            <p>{w.text}{w.then && <span className="mt-1 block"><b className="font-semibold text-slate-950">What happens then:</b> {w.then}</span>}</p>
          </Panel>
        </li>
      ))}</ul>
      {weeks.length > 0 && <p className="mt-2 text-[13px] text-slate-600">The black line shows how much of that AI’s week is gone.</p>}
    </PageTop>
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
        <span className="font-medium text-slate-800">{SPAN[r.key] ?? r.label}</span>
        <span className="tabular-nums">
          {[r.used !== null ? `${r.used}% used` : null, r.note, !hit && r.resets ? `begins again ${georgianDateTime(r.resets)}` : null].filter(Boolean).join(', ')}
        </span>
      </div>
      {/* The week is what runs out; the five hours come back the same day. */}
      {r.used !== null && (r.key !== 'five_hour' || r.high) && (
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${r.label}: ${r.used}% used, ${r.left}% left`}>
          <div className={cn('h-full', r.high ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${r.used}%` }} />
        </div>
      )}
      {hit && (
        <p className="mt-1 font-medium text-amber-800">
          {r.hitHard ? `Used up until ${until}` : `Our agents start nothing new here above ${softPct}%: the rest is for people. They come back ${until}`}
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
      {email ? <span className="truncate font-medium text-slate-800">{email}</span> : <span className="text-slate-500">Email not noted yet</span>}
      <button
        type="button"
        onClick={() => {
          setValue(email ?? '');
          setEditing(true);
        }}
        disabled={save.isPending}
        className="shrink-0 text-[12px] font-medium text-sky-700 hover:underline disabled:opacity-50"
      >
        {email ? 'Change' : 'Note it'}
      </button>
    </div>
  );
}
