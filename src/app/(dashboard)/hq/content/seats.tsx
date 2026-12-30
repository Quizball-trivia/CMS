'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { useHqClock, useRefreshAccounts, useSetSeatEmail } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HarnessOverview } from '@/types';
import { Panel, Section, errorMessage } from '../hq-ui';
import { AI_NAME, limitSays, weekOf } from './limit';
import { Fold } from './fold';
import { PageTop, ToneMark } from './top';
import { allowanceRows, georgianDateTime, lastSeenInfo, seatState, type AllowanceRow, type SeatState } from './plain';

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

function personalBadge(a: Seat, now: number): SeatState {
  if (a.state === 'auth') return { kind: 'login', label: 'Needs a new login', until: null };
  const times: number[] = [];
  let limited = false;
  if (a.state === 'limit' && a.blockedUntil && Date.parse(a.blockedUntil) > now) {
    limited = true;
    times.push(Date.parse(a.blockedUntil));
  }
  for (const w of Object.values(a.windows ?? {})) {
    if (w.status === 'rejected' && (!w.resets_at || Date.parse(w.resets_at) > now)) {
      limited = true;
      if (w.resets_at) times.push(Date.parse(w.resets_at));
    }
  }
  if (limited) {
    const until = times.length ? new Date(Math.max(...times)).toISOString() : null;
    return { kind: 'used-up', label: until ? `Limit hit until ${georgianDateTime(until)}` : 'Limit hit for now', until };
  }
  return { kind: 'off', label: 'Personal · agents never use', until: null };
}

function SeatCard({ a, now, personal = false }: { a: Seat; now: number; personal?: boolean }) {
  const st = personal ? personalBadge(a, now) : seatState(a, now);
  const rows = allowanceRows(a, now);
  const seen = lastSeenInfo(a, now);
  return (
    <Panel as="article" aria-label={labelOf(a)} className="space-y-2 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-medium text-slate-900">{labelOf(a)}</div>
          {!labelOf(a).startsWith(PROVIDER[a.provider]?.split(' ')[0] ?? a.provider) && <div className="text-[12px] text-slate-600">{PROVIDER[a.provider] ?? a.provider}</div>}
        </div>
        <span className={cn('rounded px-1.5 py-0.5 text-[12px] font-medium', TONE[st.kind])}>{st.label}</span>
      </div>
      {st.kind === 'login' && <p className="text-[13px] text-red-700">Someone has to sign in to this account again.</p>}
      {[...rows].sort((x, y) => Number(x.key === 'five_hour') - Number(y.key === 'five_hour')).map((r) => (
        <Allowance key={r.key} row={r} softPct={a.softPct} personal={personal} />
      ))}
      {a.provider === 'codex' && rows.length === 0 && <p className="text-[12px] text-slate-500">GPT does not tell us how much of its limit is used.</p>}
      <GptWeek seat={a} />
      <SeatEmail seat={a} weeklyReset={weeklyResetOf(rows)} />
      <p className="flex flex-wrap items-center justify-between gap-x-2 text-[12px] tabular-nums text-slate-600">
        {!personal && (
          <span>
            {`Used ${(a.runsToday ?? 0).toLocaleString('en-US')} times today`}
            {st.kind !== 'working' && (a.running ?? 0) > 0 ? ` · ${a.running} still finishing` : ''}
          </span>
        )}
        <span className={cn(seen.stale ? 'text-amber-700' : 'text-slate-500')}>{seen.text}</span>
      </p>
    </Panel>
  );
}

export function Seats({ data, folded = false }: { data: HarnessOverview; /** Behind one line; open by itself when a login is needed. */ folded?: boolean }) {
  // Ticks every minute, so "used up until" clears on screen when the time comes.
  const now = useHqClock().getTime();
  const refresh = useRefreshAccounts();
  const [refreshQueued, setRefreshQueued] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  // The one that is alone comes first: when it is full, nothing stands in for it.
  const seats = data.accounts.filter((a) => !a.reservedForPeople).sort((a, b) => Number(b.provider === 'codex') - Number(a.provider === 'codex'));
  const personalSeats = data.accounts.filter((a) => a.reservedForPeople).sort((a, b) => Number(b.provider === 'codex') - Number(a.provider === 'codex'));
  const full = seats.filter((a) => seatState(a, now).kind === 'used-up');
  const usable = seats.filter((a) => {
    const k = seatState(a, now).kind;
    return k === 'free' || k === 'working';
  });
  const needLogin = seats.filter((a) => seatState(a, now).kind === 'login');
  const each = (['claude', 'codex'] as const).flatMap((ai) => { const v = seats.filter((a) => a.provider === ai).length; return v ? `${v} for ${AI_NAME[ai]}` : []; }).join(', ');
  const back = full.length === 1 ? seatState(full[0]!, now).label.replace(/^U/, 'u') : '';
  const agentSummary =
    seats.length === 0
      ? 'No agent accounts'
      : full.length === 0 && needLogin.length === 0 && usable.length === seats.length
        ? `${each}. All of them can work now`
        : `${each}. ${usable.length} can work now${full.length === 1 ? `, 1 for ${AI_NAME[full[0]!.provider]} is ${back}` : full.length > 1 ? `, ${full.length} are used up for now` : ''}${needLogin.length ? `, ${needLogin.length} need a new login` : ''}`;
  const stands = `${agentSummary}${personalSeats.length ? ` · ${personalSeats.length} personal` : ''}`;
  const how = 'The agents use every account below. Active accounts update on every run, and stale accounts refresh automatically while HQ is running.';
  const onRefresh = () =>
    refresh.mutate(undefined, {
      onSuccess: (res) => {
        const waitMs = Math.max(15, Math.min(120, res?.cooldownSeconds ?? 60)) * 1_000;
        setRefreshQueued(true);
        toast.success(
          res?.accepted === false
            ? 'A refresh was just requested — HQ updates automatically as accounts respond.'
            : 'Refresh requested — HQ updates automatically as each account responds.',
        );
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setRefreshQueued(false), waitMs);
      },
      onError: (e) => toast.error(errorMessage(e, 'Could not request a refresh.')),
    });
  const refreshBtn = (
    <button
      type="button"
      onClick={onRefresh}
      disabled={refresh.isPending || refreshQueued}
      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[12px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
    >
      {refresh.isPending ? 'Asking…' : refreshQueued ? 'Refresh requested' : 'Refresh limits'}
    </button>
  );
  const cards = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-slate-700">{how}</p>
        {refreshBtn}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {seats.map((a) => (
          <SeatCard key={a.id} a={a} now={now} />
        ))}
      </div>
      {personalSeats.length > 0 && (
        <div className="space-y-2 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-[13px] font-semibold text-slate-900">Team &amp; personal accounts</h4>
            <p className="text-[12px] text-slate-600">Agents never run jobs on these; shown here so every subscription’s limit and reset stays in one place.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {personalSeats.map((a) => (
              <SeatCard key={a.id} a={a} now={now} personal />
            ))}
          </div>
        </div>
      )}
    </div>
  );
  if (!folded) return <Section title="Our accounts" description={`${stands}.`}>{cards}</Section>;
  return <Fold title={`Our ${seats.length + personalSeats.length} AI accounts`} says={stands} start={seats.some((a) => seatState(a, now).kind === 'login') || personalSeats.some((a) => a.state === 'auth')}>{cards}</Fold>;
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

function Allowance({ row: r, softPct, personal = false }: { row: AllowanceRow; softPct: number; personal?: boolean }) {
  const hit = r.hitUntil !== undefined;
  const showHitBanner = hit && (!personal || r.hitHard);
  const until = r.hitUntil ? georgianDateTime(r.hitUntil) : 'its reset';
  return (
    <div className="text-[12px] text-slate-600">
      <div className="flex flex-wrap justify-between gap-x-2">
        <span className="font-medium text-slate-800">{SPAN[r.key] ?? r.label}</span>
        <span className="tabular-nums">
          {[r.used !== null ? `${r.used}% used` : null, r.note, !showHitBanner && r.resets ? `begins again ${georgianDateTime(r.resets)}` : null].filter(Boolean).join(', ')}
        </span>
      </div>
      {/* Always show the bar when we have a reading so both 5-hour and weekly usage are easy to compare at a glance. */}
      {r.used !== null && (
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${r.label}: ${r.used}% used, ${r.left}% left`}>
          <div className={cn('h-full', r.high ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${r.used}%` }} />
        </div>
      )}
      {showHitBanner && (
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
