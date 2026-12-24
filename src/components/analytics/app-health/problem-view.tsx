'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Check, Copy, EyeOff, Loader2, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { TileChart } from '@/components/analytics/board/tile-chart';
import { copyText } from '@/components/analytics/person/person-tabs';
import { useAppProblem, useSetProblemState } from '@/hooks/use-app-health';
import { ApiClientError } from '@/services/api-client';
import { georgiaDateTime, relativeTime } from '@/lib/analytics/format';
import type { InsightTileDef } from '@/lib/analytics/types';
import { before, count, platformLabel, problemSummary, problemTitle, screenLabel, sessionPlayer, stateWords, trailEnd } from '@/lib/app-health/words';
import type { ProblemGroupDetail, ProblemOccurrence } from '@/lib/app-health/types';
import { cn } from '@/lib/utils';
import { BackLink, BUTTON, CARD, Empty, KindPill, LoadFailed, PlatformPill, sessionHref, Spinner, StatePill, Timeline } from './parts';

const DAYS: InsightTileDef = {
  kind: 'insight', id: 'app-problem', name: '', description: '', layout: null, display: 'stackedBar', x: 'day',
  y: [{ column: 'count', label: 'Times', color: '#f14f58' }], needs: 'mobile',
};

export function ProblemView({ fingerprint }: { fingerprint: string }) {
  const includeTest = useSearchParams().get('test') === '1';
  const q = useAppProblem(fingerprint, includeTest);
  const back = <BackLink tab="problems" label="Problems" />;
  if (q.isLoading) return <>{back}<Spinner /></>;
  if (!q.data) {
    const gone = q.error instanceof ApiClientError && q.error.status === 404;
    return <>{back}{gone ? <Empty>This problem is not here. Problems are kept for 180 days, and ones seen only on our test phones are hidden.</Empty> : <LoadFailed what="this problem" retry={() => void q.refetch()} />}</>;
  }
  return <>{back}<Problem g={q.data} /></>;
}

function StateButtons({ g }: { g: ProblemGroupDetail }) {
  const change = useSetProblemState(g.fingerprint);
  const set = (state: 'open' | 'fixed' | 'ignored', done: string) =>
    change.mutate(state, { onSuccess: () => { toast.success(done); }, onError: () => { toast.error('Could not save. Try again.'); } });
  const closed = g.state === 'fixed' || g.state === 'ignored';
  return (
    <div className="flex flex-wrap items-center gap-2">
      {g.state !== 'fixed' && (
        <button type="button" disabled={change.isPending} onClick={() => set('fixed', 'Marked as fixed')} className={cn(BUTTON, 'border-[#30A46C] text-[#1F7A4D]')}>
          {change.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Fixed
        </button>
      )}
      {g.state !== 'ignored' && (
        <button type="button" disabled={change.isPending} onClick={() => set('ignored', 'Ignored')} className={BUTTON}><EyeOff className="h-4 w-4" />Ignore</button>
      )}
      {(closed || g.state === 'came_back') && (
        <button type="button" disabled={change.isPending} onClick={() => set('open', 'Open again')} className={BUTTON}><RotateCcw className="h-4 w-4" />Reopen</button>
      )}
    </div>
  );
}

/** Most stacks already open with the error's own name and message. */
function errorText(o: ProblemOccurrence): string {
  const head = [o.name, o.message].filter(Boolean).join(': ');
  return (o.stack.startsWith(head) ? [o.stack] : [head, o.stack]).filter(Boolean).join('\n');
}

function Problem({ g }: { g: ProblemGroupDetail }) {
  const [chosen, setChosen] = useState(0);
  const o = g.occurrences[chosen] ?? g.occurrences[0];
  const days = useMemo(() => ({ id: 'app-problem', columns: ['day', 'count'], rows: g.days, note: null, computedAt: g.lastSeen }), [g]);
  const [headline, ...facts] = problemSummary(g);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <div className="flex flex-wrap items-center gap-1.5"><StatePill state={g.state} /><KindPill kind={g.kind} />{g.platforms.map((p) => <PlatformPill key={p.name} platform={p.name} />)}</div>
          <h1 className="mt-2 break-words text-[20px] font-bold leading-snug text-[#1E1F23]">{problemTitle(g)}</h1>
        </div>
        <StateButtons g={g} />
      </div>

      <section className={cn(CARD, 'px-4 py-4')} aria-label="What happened">
        <p className="text-[17px] font-semibold leading-snug text-[#1E1F23]">{headline}</p>
        <ul className="mt-2 space-y-1 text-[15px] text-[#1E1F23]">{facts.map((f) => <li key={f}>{f}</li>)}</ul>
        <p className="mt-2 text-sm text-[#5B5E6B]">
          First seen <span title={georgiaDateTime(g.firstSeen)}>{relativeTime(g.firstSeen)}</span>, last <span title={georgiaDateTime(g.lastSeen)}>{relativeTime(g.lastSeen)}</span>.
          {' '}{stateWords(g.state).hint}{g.stateAt && g.state !== 'new' && g.state !== 'open' ? ` (${georgiaDateTime(g.stateAt)})` : ''}.
        </p>
      </section>

      {o && (
        <>
          {g.occurrences.length > 1 && (
            <label className="flex flex-wrap items-center gap-2 text-sm text-[#5B5E6B]">
              Show the time it happened to
              <select value={g.occurrences.indexOf(o)} onChange={(e) => setChosen(Number(e.target.value))}
                className="h-9 max-w-full rounded-md border border-[#D0D1C9] bg-white px-2 text-sm font-medium text-[#1E1F23]">
                {g.occurrences.map((x, i) => <option key={x.id} value={i}>{sessionPlayer(x)}, {relativeTime(x.at)}</option>)}
              </select>
              {g.count > g.occurrences.length && <span>(latest {g.occurrences.length} of {count(g.count, 'time')})</span>}
            </label>
          )}
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
            <Before o={o} kind={g.kind} />
            <Phone o={o} />
          </div>
          <section className={CARD}>
            <div className="flex items-center justify-between gap-3 border-b border-[#EFF0EB] px-4 py-2.5">
              <div>
                <h2 className="text-[15px] font-semibold text-[#1E1F23]">For the developer</h2>
                <p className="text-[13px] text-[#5B5E6B]">Where in the code it happened</p>
              </div>
              <button type="button" onClick={() => copyText(errorText(o), 'Error')} className={BUTTON}><Copy className="h-4 w-4" />Copy</button>
            </div>
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words px-4 py-3 font-mono text-[12px] leading-relaxed text-[#1E1F23]">
              {errorText(o) || 'Nothing was reported.'}
            </pre>
          </section>
        </>
      )}

      <section className={CARD}>
        <h2 className="border-b border-[#EFF0EB] px-4 py-3 text-[15px] font-semibold text-[#1E1F23]">Last 30 days</h2>
        <div className="h-48 p-3">
          <TileChart tile={DAYS} result={days} />
        </div>
      </section>
    </div>
  );
}

function Before({ o, kind }: { o: ProblemOccurrence; kind: string }) {
  const end = trailEnd(o.trail, o.at, o.sessionStartedAt);
  const trail = o.trail.filter((s) => !(s[1] === 'p' && String(s[2]).toLowerCase() === o.id));
  return (
    <section className={CARD}>
      <div className="border-b border-[#EFF0EB] px-4 py-3">
        <h2 className="text-[15px] font-semibold text-[#1E1F23]">What the player did just before</h2>
      </div>
      {trail.length === 0 && <p className="px-4 pt-6 text-center text-sm text-[#5B5E6B]">The phone could not tell what came before.</p>}
      <Timeline steps={trail} time={(ms) => before(end - ms)} highlight={(
        <li className="mt-1 flex items-start gap-3 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700">
          <span className="w-[92px] shrink-0 pt-px text-right font-mono text-[12px] sm:w-28">then</span>
          <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-600" />
          <span className="min-w-0 flex-1 break-words">{problemTitle({ name: o.name, message: o.message, kind })}</span>
        </li>
      )} />
    </section>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 border-b border-[#EFF0EB] px-4 py-2 text-sm last:border-0">
      <dt className="w-24 shrink-0 text-[#5B5E6B]">{label}</dt>
      <dd className="min-w-0 flex-1 break-words text-[#1E1F23]">{children}</dd>
    </div>
  );
}

function Phone({ o }: { o: ProblemOccurrence }) {
  return (
    <section className={CARD}>
      <h2 className="border-b border-[#EFF0EB] px-4 py-3 text-[15px] font-semibold text-[#1E1F23]">Who and where</h2>
      <dl>
        <Fact label="When">{georgiaDateTime(o.at)}</Fact>
        <Fact label="Player">
          {o.userId ? <Link href={`/analytics/persons/registered/${o.userId}`} className="text-[#1d4aff] hover:underline">{sessionPlayer(o)}</Link> : 'Not signed in'}
          {o.test && ' (our test phone)'}
        </Fact>
        <Fact label="Screen">{screenLabel(o.screen)}</Fact>
        <Fact label="Phone">{[o.model, `${platformLabel(o.platform)} ${o.os ?? ''}`.trim(), o.memoryMb && `${(o.memoryMb / 1024).toFixed(1)} GB memory`].filter(Boolean).join(', ')}</Fact>
        <Fact label="App">{o.appVersion}{o.build && ` (build ${o.build})`}{o.update && `, update ${o.update.slice(0, 8)}`}</Fact>
        {o.graphics && <Fact label="Pictures">{o.graphics.replace(/^3d\b/, '3D stadium').replace(/^2d\b/, '2D (lighter)').replace(/^(3D stadium|2D \(lighter\)) (.+)$/, '$1 · $2')}</Fact>}
        {Object.entries(o.info).map(([k, v]) => <Fact key={k} label={k}>{String(v)}</Fact>)}
      </dl>
      <div className="border-t border-[#EFF0EB] px-4 py-3">
        {o.sessionId
          ? <Link href={sessionHref(o.sessionId)} className={cn(BUTTON, 'w-full')}>See the whole session</Link>
          : <p className="text-[13px] text-[#5B5E6B]">The phone did not say which session this was.</p>}
      </div>
    </section>
  );
}
