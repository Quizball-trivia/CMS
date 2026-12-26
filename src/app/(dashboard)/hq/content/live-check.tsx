'use client';

import { useHqClock } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HarnessOverview, LiveChecks } from '@/types';
import { Meter, Panel, Section } from '../hq-ui';
import { allowanceRows, georgianDateTime, type AllowanceRow } from './plain';

// The live answer check: Claude Sonnet reads an answer our lists do not know before the game refuses it. It runs on one
// subscription, so what matters here is how full that one is, how fast it fills, and which game uses it.

const WEEK_MS = 7 * 86_400_000;
/** A day after the reset says too little about the week. */
const TELLING_MS = 86_400_000;
const n = (v: number) => v.toLocaleString('en-US');
const all = (c: { memory: number; searches: number }) => c.memory + c.searches;

/** Where the weekly allowance ends up if the rest of the week goes like the part behind us; null when that cannot be said. */
export function weekEndsAt(row: Pick<AllowanceRow, 'used' | 'resets' | 'resetGuessed'> | undefined, now: number): number | null {
  if (!row || row.used === null || !row.resets || row.resetGuessed) return null;
  const gone = WEEK_MS - (Date.parse(row.resets) - now);
  return gone < TELLING_MS || gone > WEEK_MS ? null : Math.round((row.used * WEEK_MS) / gone);
}

function status(c: LiveChecks): { text: string; tone: string } {
  if (c.open) return { text: 'Working', tone: 'bg-emerald-50 text-emerald-700' };
  if (c.why === 'limit') return { text: c.until ? `Stopped at its limit until ${georgianDateTime(c.until)}` : 'Stopped at its limit', tone: 'bg-amber-50 text-amber-800' };
  return c.why === 'login' ? { text: 'Has to be signed in again', tone: 'bg-red-50 text-red-700' } : { text: 'Does not answer', tone: 'bg-red-50 text-red-700' };
}

export function LiveCheck({ data }: { data: Pick<HarnessOverview, 'accounts'> }) {
  const now = useHqClock().getTime();
  const seat = data.accounts.find((a) => a.liveChecks);
  const c = seat?.liveChecks;
  if (!seat || !c) return null;
  const rows = allowanceRows(seat, now).filter((r) => r.key === 'five_hour' || r.key === 'seven_day');
  const ends = weekEndsAt(rows.find((r) => r.key === 'seven_day'), now);
  const st = status(c);
  const most = Math.max(1, ...c.days.map(all));
  return (
    <Section title="Sonnet check of unknown answers" description="When a player types an answer our lists do not know, Claude Sonnet looks at it before the game refuses it. When it stops, the games use our lists alone.">
      <Panel className="grid gap-x-10 gap-y-6 p-4 md:grid-cols-2">
        <div className="space-y-3 text-[13px] text-slate-700">
          <p className="flex flex-wrap items-center gap-2">
            <span className={cn('rounded px-1.5 py-0.5 text-[12px] font-medium', st.tone)}>{st.text}</span>
            <span>on {seat.label}, which HQ&apos;s agents use too</span>
          </p>
          {rows.map((r) => (
            <div key={r.key}>
              <div className="flex flex-wrap justify-between gap-x-2">
                <span>{r.label}</span>
                <span className="tabular-nums">{r.used === null ? r.note : `${r.used}% used${r.resets ? `, ${r.resetGuessed ? 'looked at again' : 'starts again'} ${georgianDateTime(r.resets)}` : ''}`}</span>
              </div>
              {r.used !== null && <Meter pct={r.used} tone={r.high ? 'bad' : r.used >= 70 ? 'attention' : 'good'} className="mt-1" />}
            </div>
          ))}
          <p className="text-slate-600">
            {`It stops at ${seat.softPct}%.`}
            {ends !== null && (ends >= seat.softPct ? <span className="font-medium text-amber-800"> At this speed the week will not last.</span> : ` At this speed the week ends at about ${ends}%.`)}
          </p>
        </div>
        <div className="space-y-4 text-[13px] text-slate-700">
          <table className="w-full tabular-nums">
            <thead className="text-left text-[12px] text-slate-500">
              <tr><th className="pb-1 font-medium">Today</th><th className="pb-1 text-right font-medium">Quick</th><th className="pb-1 text-right font-medium">With web search</th></tr>
            </thead>
            <tbody>
              {c.games.map((g) => (
                <tr key={g.game} className="border-t border-slate-100"><td className="py-1.5">{g.game}</td><td className="text-right">{n(g.memory)}</td><td className="text-right">{n(g.searches)}</td></tr>
              ))}
              {c.games.length === 0 && <tr className="border-t border-slate-100"><td colSpan={3} className="py-1.5 text-slate-500">No answer checked yet today.</td></tr>}
            </tbody>
          </table>
          {c.days.length > 0 && (
            <ul aria-label="Checks per day" className="space-y-1">
              {c.days.map((d) => (
                <li key={d.day} className="grid grid-cols-[4.5rem_1fr_3.5rem] items-center gap-2 tabular-nums">
                  <span className="text-slate-500">{new Date(`${d.day}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' })}</span>
                  <span aria-hidden className="h-2 rounded-sm bg-sky-300" style={{ width: `${Math.max(1, Math.round((all(d) / most) * 100))}%` }} />
                  <span className="text-right">{n(all(d))}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>
    </Section>
  );
}
