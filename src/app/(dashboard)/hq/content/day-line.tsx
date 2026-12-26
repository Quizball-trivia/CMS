'use client';

import { useState } from 'react';
import { HQ_TIMEZONE } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessMaker } from '@/types';
import { Panel } from '../hq-ui';
import { isTestCopy } from './agents-plan';
import { FLOW_STEPS } from './full-flow-plan';

// The last 24 hours on one line per step of the loop: every job that ran, at its hour. A hole in a line is a job that
// did not come.

const DAY_MS = 86_400_000;
type Result = HarnessMaker['runs'][number]['result'];
const RESULT: Record<Result, { label: string; dot: string }> = {
  ok: { label: 'Worked', dot: 'bg-emerald-500' },
  nothing: { label: 'Ran, brought nothing', dot: 'bg-amber-500' },
  failed: { label: 'Failed', dot: 'bg-red-500' },
};
const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: HQ_TIMEZONE });

export interface DayRun { maker: string; at: number; result: Result; says: string }
/** Pure: the runs of the last 24 hours by step of the loop, oldest first; a step without a run is left out. A job no step names stands under Other, so none is hidden; copies for tests are left out. */
export function runsByStep(makers: readonly HarnessMaker[], now: number): Array<{ key: string; label: string; runs: DayRun[] }> {
  const byId = new Map(makers.map((m) => [m.id, m]));
  const inLoop = new Set(FLOW_STEPS.flatMap((s) => s.makers));
  const other = makers.map((m) => m.id).filter((id) => !inLoop.has(id) && !isTestCopy(id));
  return [...FLOW_STEPS.map((s) => ({ key: s.key as string, label: s.short, ids: s.makers })), { key: 'other', label: 'Other', ids: other }].map((s) => ({
    key: s.key,
    label: s.label,
    runs: s.ids
      .flatMap((id) => { const m = byId.get(id); return m ? m.runs.map((r) => ({ maker: m.name, at: Date.parse(r.at), result: r.result, says: r.says })) : []; })
      .filter((r) => r.at <= now && r.at > now - DAY_MS)
      .sort((a, b) => a.at - b.at),
  })).filter((s) => s.runs.length > 0);
}

export function DayLine({ makers, now }: { makers: readonly HarnessMaker[]; now: number }) {
  const [at, setAt] = useState<DayRun | null>(null);
  const lanes = runsByStep(makers, now);
  if (lanes.length === 0) return null;
  const all = lanes.flatMap((l) => l.runs);
  const count = (r: Result) => all.filter((x) => x.result === r).length;
  // Every third full hour, in Georgia (a whole number of hours from UTC).
  const first = Math.ceil((now - DAY_MS) / 10_800_000) * 10_800_000;
  const ticks = Array.from({ length: 8 }, (_, i) => first + i * 10_800_000).filter((t) => t <= now);
  const left = (t: number) => `${((t - (now - DAY_MS)) / DAY_MS) * 100}%`;
  return (
    <Panel className="px-4 pb-3 pt-4">
      <div className="flex min-h-10 flex-wrap items-start justify-between gap-x-8 gap-y-1 text-[13px]">
        <p className="min-w-0 text-slate-700" aria-live="polite">
          {at ? <><span className="font-semibold text-slate-950">{at.maker}</span>, {clock(at.at)}. {at.says || `${RESULT[at.result].label}.`}</> : 'Point at a dot to see what ran.'}
        </p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
          {(['ok', 'nothing', 'failed'] as const).map((r) => (
            <li key={r} className="flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-full', RESULT[r].dot)} aria-hidden />{RESULT[r].label} <span className="font-semibold tabular-nums text-slate-950">{count(r)}</span></li>
          ))}
        </ul>
      </div>
      <div className="mt-2 overflow-x-auto">
        <div className="grid min-w-[40rem] grid-cols-[8.5rem_1fr] gap-x-3 pb-1 pr-3" onMouseLeave={() => setAt(null)}>
          {lanes.map((l) => (
            <div key={l.key} className="contents">
              <span className="flex h-7 items-center truncate text-[13px] text-slate-700">{l.label}</span>
              <ol className="relative h-7" aria-label={l.label}>
                <span className="absolute inset-x-0 top-1/2 border-t border-slate-200" aria-hidden />
                {l.runs.map((r) => (
                  <li key={`${r.maker}${r.at}`} className="absolute top-0" style={{ left: left(r.at) }}>
                    <button type="button" onMouseEnter={() => setAt(r)} onFocus={() => setAt(r)} onBlur={() => setAt(null)} onClick={() => setAt(r)} aria-label={`${r.maker}, ${clock(r.at)}: ${RESULT[r.result].label}`} className="flex h-7 w-5 -translate-x-1/2 items-center justify-center rounded focus-visible:outline-2 focus-visible:outline-brand">
                      <span className={cn('h-2.5 w-2.5 rounded-full ring-2 ring-white', RESULT[r.result].dot, at === r && 'scale-140')} />
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          <span />
          <div className="relative h-5 text-[12px] tabular-nums text-slate-500" aria-hidden>
            {ticks.map((t) => <span key={t} className="absolute -translate-x-1/2" style={{ left: left(t) }}>{clock(t)}</span>)}
          </div>
        </div>
      </div>
    </Panel>
  );
}
