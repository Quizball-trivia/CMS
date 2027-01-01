'use client';

import { useHqClock, useHqOnlineNow } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HqOnlineActivity, HqOnlineNow } from '@/types';
import { HQ_LABEL, Panel } from './hq-ui';

// The first thing on the HQ home page: how many people are on QuizBall this second, and what they are doing.

const n = (v: number) => v.toLocaleString('en-US');
const TOP_GAMES = 6;
/** Four missed answers: after this the count is no longer "now", whatever stopped it (no internet, a request that hangs). */
const LIVE_MS = 20_000;

/** "61 in a match · 9 searching · 12 in a room", leaving out what nobody is doing. */
export function doingLine(a: HqOnlineActivity): string {
  const parts = [a.playing > 0 && `${n(a.playing)} in a match`, a.searching > 0 && `${n(a.searching)} searching for one`, a.waiting > 0 && `${n(a.waiting)} waiting in a room`];
  return parts.filter(Boolean).join(' · ') || 'Nobody is in a match right now';
}

/** The split is renewed every 30 seconds; when that fails the server keeps sending the last one for up to two minutes. */
const SPLIT_LATE_MS = 45_000;

/** " (counted 70 seconds ago)" for a split that is late, else nothing. Both times are the server's, never the browser's. */
export function splitAge(d: HqOnlineNow): string {
  const age = d.activity ? Date.parse(d.at) - Date.parse(d.activity.at) : 0;
  return age > SPLIT_LATE_MS ? ` (counted ${Math.round(age / 1000)} seconds ago)` : '';
}

export function OnlineNow() {
  const q = useHqOnlineNow();
  const clock = useHqClock(5_000).getTime();
  const d = q.data;
  const known = d?.online ?? null;
  // A number that stopped updating is not "now": say so instead of showing it as live.
  const stuck = !!q.error || (!!d && clock - q.dataUpdatedAt > LIVE_MS);
  const live = known !== null && !stuck;
  // Without a total there is no split either: the games never stand there alone.
  const games = known === null ? [] : (d?.activity?.games ?? []);
  const rest = games.slice(TOP_GAMES).reduce((sum, g) => sum + g.players, 0);
  return (
    <Panel as="section" aria-label="Online now" className="flex flex-wrap items-center gap-x-8 gap-y-3 px-5 py-4">
      <div>
        <div className={cn(HQ_LABEL, 'flex items-center gap-2')}>
          <span className={live ? 'hq-live-dot' : 'h-2 w-2 rounded-full bg-slate-300'} aria-hidden /> Online now
        </div>
        <div className={cn('mt-1 font-display text-[40px] font-semibold leading-none tabular-nums tracking-tight', stuck ? 'text-slate-400' : 'text-slate-950')}>{known === null ? '—' : n(known)}</div>
      </div>
      <div className="min-w-0 flex-1 basis-64 space-y-2">
        <p className="text-sm text-slate-800">
          {stuck
            ? d ? 'Not updating right now. This is the last count.' : 'Could not load who is online. Trying again.'
            : !d ? 'Counting…' : known === null ? 'Could not be counted right now.' : d.activity ? `${doingLine(d.activity)}${splitAge(d)}` : 'What they are doing is not counted yet.'}
        </p>
        {games.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Players in each game">
            {games.slice(0, TOP_GAMES).map((g) => (
              <li key={g.name} className="rounded-full bg-slate-100 px-2.5 py-1 text-[12px] text-slate-700">
                {g.name} <b className="font-semibold tabular-nums text-slate-950">{n(g.players)}</b>
              </li>
            ))}
            {rest > 0 && <li className="rounded-full bg-slate-100 px-2.5 py-1 text-[12px] text-slate-700">Other games <b className="font-semibold tabular-nums text-slate-950">{n(rest)}</b></li>}
          </ul>
        )}
        <p className="text-[12px] leading-relaxed text-slate-500">
          Members, and guests in a game or a room. Visitors without an account and partner sites are not counted. Solo daily games show as online only.
        </p>
      </div>
    </Panel>
  );
}
