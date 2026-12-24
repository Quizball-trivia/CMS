'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useAppSession } from '@/hooks/use-app-health';
import { ApiClientError } from '@/services/api-client';
import { countryLabel } from '@/lib/audience-labels';
import { georgiaDateTime } from '@/lib/analytics/format';
import { clock, count, duration, platformLabel, sessionPlayer, sessionTimeline } from '@/lib/app-health/words';
import type { AppSessionDetail } from '@/lib/app-health/types';
import { cn } from '@/lib/utils';
import { BackLink, BUTTON, CARD, Empty, HOME, LoadFailed, Spinner, StatCard, Timeline } from './parts';

export function SessionView({ id }: { id: string }) {
  const q = useAppSession(id);
  const back = <BackLink tab="sessions" label="Sessions" />;
  if (q.isLoading) return <>{back}<Spinner /></>;
  if (!q.data) {
    const gone = q.error instanceof ApiClientError && q.error.status === 404;
    return <>{back}{gone ? <Empty>This session is not here. Sessions are kept for 180 days.</Empty> : <LoadFailed what="this session" retry={() => void q.refetch()} />}</>;
  }
  return <>{back}<Session d={q.data} /></>;
}

const nf = new Intl.NumberFormat('en-US');
/** A long session has thousands of steps; the page draws them in parts. */
const PAGE = 200;
const TROUBLE = new Set(['d', 'r', 'n', 'l', 'p', 's']);

function Session({ d }: { d: AppSessionDetail }) {
  const { session: s } = d;
  const [trouble, setTrouble] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const problems = useMemo(() => new Map(d.problems.map((p) => [p.id, p])), [d.problems]);
  const steps = useMemo(() => sessionTimeline(d.steps, d.problems, s.startedAt), [d.steps, d.problems, s.startedAt]);
  const shown = trouble ? steps.filter((step) => TROUBLE.has(String(step[1]))) : steps;
  const player = sessionPlayer(s);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="break-words text-[22px] font-bold text-[#1E1F23]">
          {s.userId ? <Link href={`/analytics/persons/registered/${s.userId}`} className="hover:text-[#1d4aff] hover:underline">{player}</Link> : player}
        </h1>
        <p className="mt-1 text-sm text-[#5B5E6B]">
          {[georgiaDateTime(s.startedAt), s.model, `${platformLabel(s.platform)} ${s.os ?? ''}`.trim(), `version ${s.appVersion}${s.build ? ` (build ${s.build})` : ''}`,
            s.country && countryLabel(s.country), s.locale && `language ${s.locale}`, s.test && 'our test phone'].filter(Boolean).join(' · ')}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {s.userId && <Link href={`/analytics/persons/registered/${s.userId}`} className={BUTTON}>Player’s page</Link>}
          <Link href={`${HOME}?tab=sessions&install=${s.install}`} className={BUTTON}>Other sessions on this phone</Link>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Length" value={duration((Date.parse(s.lastAt) - Date.parse(s.startedAt)) / 1000)} />
        <StatCard label="Screens" value={s.screens} />
        <StatCard label="Taps" value={s.taps} sub={s.deadTaps ? `+ ${s.deadTaps} with no effect` : undefined} />
        <StatCard label="Angry taps" value={s.angryTaps} />
        <StatCard label="Problems" value={s.problems} alarm={s.problems > 0} sub={s.crashed ? 'the app crashed' : undefined} />
      </div>
      <section className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFF0EB] px-4 py-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[#1E1F23]">What the player did</h2>
            <p className="text-[13px] text-[#5B5E6B]">Minutes and seconds since the app was opened · {count(steps.length, 'step')}{d.stepsCut && ' loaded, there are more'}</p>
          </div>
          <button type="button" aria-pressed={trouble} onClick={() => { setTrouble((v) => !v); setLimit(PAGE); }}
            className={cn(BUTTON, trouble && 'border-[#1E1F23] bg-[#1E1F23] text-white hover:bg-[#1E1F23]')}>Only trouble</button>
        </div>
        {d.stepsExpired && !d.steps.length && <p className="px-4 pt-4 text-sm text-[#5B5E6B]">The steps are gone: they are kept for 45 days.</p>}
        {!d.stepsExpired && !d.steps.length && <p className="px-4 py-8 text-center text-sm text-[#5B5E6B]">The phone has not sent the steps of this session.</p>}
        <Timeline steps={shown.slice(0, limit)} time={clock} problems={problems} />
        {shown.length > limit && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFF0EB] px-4 py-3 text-sm text-[#5B5E6B]">
            <span>{nf.format(limit)} of {count(shown.length, 'step')} shown</span>
            <button type="button" onClick={() => setLimit((n) => n + PAGE)} className={BUTTON}>Show {nf.format(Math.min(PAGE, shown.length - limit))} more</button>
          </div>
        )}
        {d.stepsCut && <Cut>This session is very long. Only its first part is loaded; later steps are not on this page.</Cut>}
        {d.problemsCut && <Cut>This session has more problems than fit here. Only the first {nf.format(d.problems.length)} are shown.</Cut>}
      </section>
    </div>
  );
}

function Cut({ children }: { children: React.ReactNode }) {
  return <p className="border-t border-[#EFF0EB] px-4 py-3 text-sm text-[#8A5A00]">{children}</p>;
}
