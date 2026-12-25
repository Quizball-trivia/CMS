'use client';

import { useCallback, useState } from 'react';
import { CornerLeftUp, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { HarnessMaker } from '@/types';
import { FLOW_STEPS, REPAIRS, type FlowStep, type FlowStepKey, type StepState } from './full-flow-plan';
import { stateOf } from './makers';

// The ten steps as one closed circuit. Current runs only between two steps that both run: where a step does not exist
// yet the wire is broken, and that is where the circle is open today.

export const STEP_STATE: Record<StepState, { label: string; dot: string; ink: string }> = {
  works: { label: 'Works', dot: 'bg-emerald-500', ink: 'text-brand' },
  partly: { label: 'Works in part', dot: 'bg-amber-500', ink: 'text-amber-300' },
  building: { label: 'Built, not started', dot: 'bg-slate-400', ink: 'text-white/70' },
};
const BY: Record<FlowStep['by'], string> = { code: 'Code, no AI', ai: 'AI', both: 'Code and AI' };
const DOT = { good: 'bg-brand', bad: 'bg-red-400', warn: 'bg-amber-400', quiet: 'bg-white/35', live: 'bg-brand animate-pulse' } as const;

const NODE = { w: 176, h: 76 };
const HEIGHT = 520;
const EDGE = 28;
/** Below this the circle has no room for its middle; the list under it says the same. */
const MIN_WIDTH = 900;

/** Pure: where the ten boxes stand, clockwise: four on top, one right, four below, one left. */
export function ringOf(width: number): Array<{ x: number; y: number }> {
  const left = EDGE;
  const right = width - EDGE - NODE.w;
  const top = EDGE;
  const bottom = HEIGHT - EDGE - NODE.h;
  const across = (i: number) => left + ((right - left) * i) / 3;
  const middle = (HEIGHT - NODE.h) / 2;
  return [
    ...[0, 1, 2, 3].map((i) => ({ x: across(i), y: top })),
    { x: right, y: middle },
    ...[3, 2, 1, 0].map((i) => ({ x: across(i), y: bottom })),
    { x: left, y: middle },
  ];
}

/** Pure: the wire from one box to the next, from edge to edge, and the way its arrow points. */
export function wireOf(a: { x: number; y: number }, b: { x: number; y: number }): { d: string; x: number; y: number; angle: number } {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const out = Math.min(dx ? (NODE.w / 2 + 4) / Math.abs(dx) : 1, dy ? (NODE.h / 2 + 4) / Math.abs(dy) : 1);
  const end = { x: b.x - dx * out, y: b.y - dy * out };
  return { d: `M${a.x + dx * out} ${a.y + dy * out}L${end.x} ${end.y}`, ...end, angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

/** Pure: a wire runs only when what it leaves and what it reaches both run. */
export const wireRuns = (from: StepState, to: StepState): boolean => from !== 'building' && to !== 'building';

export interface LoopNumber { label: string; value: string; note: string; tone?: 'attention' }

function StepDetails({ step, makers, now, onMakers }: { step: FlowStep; makers: readonly HarnessMaker[]; now: number; onMakers: () => void }) {
  const jobs = step.makers.flatMap((id) => makers.find((m) => m.id === id) ?? []);
  return (
    <>
      <h3 className="pr-8 font-display text-lg font-semibold leading-tight text-white">{step.title}</h3>
      <p className="mt-0.5 text-[13px] text-white/70">
        {step.when} · {BY[step.by]} · <span className={STEP_STATE[step.state].ink}>{STEP_STATE[step.state].label}</span>
      </p>
      <p className="mt-2 text-sm leading-relaxed text-white/85">{step.does}</p>
      {step.gap && <p className="mt-2 text-sm leading-relaxed text-white/85"><b className="text-amber-300">Missing:</b> {step.gap}</p>}
      {jobs.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
          {jobs.map((m) => {
            const live = stateOf(m, now);
            return (
              <li key={m.id}>
                <button type="button" onClick={onMakers} title={live.text} aria-label={`${m.name}: ${live.text}`} className="flex items-center gap-1.5 rounded text-[13px] text-white/70 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                  <span className={cn('h-1.5 w-1.5 rounded-full', DOT[live.tone])} aria-hidden />
                  {m.name}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function CaseDetails({ index }: { index: number }) {
  const c = REPAIRS[index];
  return (
    <>
      <h3 className="pr-8 font-display text-lg font-semibold leading-tight text-white">{c.title}</h3>
      <ol className="mt-3 space-y-2 text-sm leading-snug">
        {c.steps.map((s, i) => {
          const step = FLOW_STEPS.find((x) => x.key === s.at)!;
          return (
            <li key={`${s.at}${i}`} className="grid grid-cols-[1.5rem_1fr] text-white/85">
              <span className="font-semibold tabular-nums text-brand">{i + 1}</span>
              <span>
                {s.does}
                {step.state === 'building' && <span className="text-amber-300"> (not started)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

type Shown = { step: FlowStepKey } | { case: number } | null;

export function FlowLoop({ makers, now, numbers, onMakers, bare }: { /** Inside a dark panel. */ bare?: boolean; makers: readonly HarnessMaker[]; now: number; numbers: readonly LoopNumber[]; onMakers: () => void }) {
  const [width, setWidth] = useState(1120);
  const [shown, setShown] = useState<Shown>(null);
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const wide = width >= MIN_WIDTH;
  const ring = ringOf(width);
  const centre = (i: number) => ({ x: ring[i].x + NODE.w / 2, y: ring[i].y + NODE.h / 2 });
  const steps = shown && 'case' in shown ? REPAIRS[shown.case].steps : null;
  const lit = (key: FlowStepKey) => (shown === null ? true : 'step' in shown ? shown.step === key : steps!.some((s) => s.at === key));
  const step = shown && 'step' in shown ? FLOW_STEPS.find((s) => s.key === shown.step)! : null;
  const failedOf = (s: FlowStep) => s.makers.filter((id) => { const m = makers.find((x) => x.id === id); return m && stateOf(m, now).tone === 'bad'; }).length;
  const cases = (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[13px] text-white/70">Follow a case:</span>
      {REPAIRS.map((r, i) => {
        const on = shown !== null && 'case' in shown && shown.case === i;
        return (
          <button key={r.key} type="button" aria-pressed={on} onClick={() => setShown(on ? null : { case: i })} className={cn('rounded-full border px-3 py-1 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand', on ? 'border-brand bg-brand/15 text-white' : 'border-white/20 text-white/80 hover:border-white/60 hover:text-white')}>
            {r.title}
          </button>
        );
      })}
    </div>
  );
  const middle = step ? (
    <StepDetails step={step} makers={makers} now={now} onMakers={onMakers} />
  ) : shown && 'case' in shown ? (
    <CaseDetails index={shown.case} />
  ) : (
    <>
      <dl className="mx-auto grid w-fit grid-cols-2 gap-x-14 gap-y-5 text-center max-sm:gap-x-6">
        {numbers.map((x) => (
          <div key={x.label}>
            <dt className="text-[13px] text-white/70">{x.label}</dt>
            <dd className={cn('font-display text-[28px] font-semibold leading-tight tabular-nums', x.tone === 'attention' ? 'text-amber-300' : 'text-white')}>{x.value}</dd>
            <dd className="text-[13px] text-white/70">{x.note}</dd>
          </div>
        ))}
      </dl>
      {wide && <p className="mt-5 text-center text-[13px] text-white/70">Click a step to see what it does.</p>}
    </>
  );
  const close = shown && (
    <button type="button" onClick={() => setShown(null)} aria-label="Close" className="absolute right-0 top-0 rounded-md p-1.5 text-white/70 hover:bg-white/10 hover:text-white">
      <X className="h-4 w-4" />
    </button>
  );
  return (
    <section className={bare ? undefined : 'hq-flow'} aria-label="The loop">
      <div className={cn('border-b border-white/10 px-5', bare ? 'pb-4' : 'py-3.5')}>{cases}</div>
      <div ref={measure}>
        {!wide ? (
          <div className="px-5 py-5">
            <div className="relative">{!step && close}{!step && middle}</div>
            <ol className="mt-6">
              {FLOW_STEPS.map((s, i) => {
                const on = step?.key === s.key;
                const order = steps?.flatMap((x, k) => (x.at === s.key ? [k + 1] : [])) ?? [];
                return (
                  <li key={s.key} className="relative pb-3">
                    {i < FLOW_STEPS.length - 1 && <span aria-hidden className={cn('absolute bottom-0 left-6 top-12 w-px', wireRuns(s.state, FLOW_STEPS[i + 1]!.state) ? 'bg-brand/70' : 'border-l border-dashed border-white/30')} />}
                    <button type="button" aria-expanded={on} onClick={() => setShown(on ? null : { step: s.key })} className={cn('relative flex min-h-12 w-full items-center gap-3 rounded-lg border bg-ink-2 px-3 text-left focus-visible:outline-2 focus-visible:outline-brand', s.state === 'building' && 'border-dashed', on || order.length ? 'border-white' : 'border-white/20', !lit(s.key) && 'opacity-40')}>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[12px] font-semibold tabular-nums text-white">{i + 1}</span>
                      <span className="min-w-0 flex-1 text-sm font-semibold text-white">{s.short}</span>
                      <span className={cn('text-right text-[12px]', STEP_STATE[s.state].ink)}>{STEP_STATE[s.state].label}{failedOf(s) > 0 && <span className="block text-red-300">{failedOf(s)} failed</span>}</span>
                      {order.length > 0 && <span className="absolute -right-2 -top-2 rounded-full bg-brand px-1.5 text-[12px] font-bold leading-5 text-black">{order.join(', ')}</span>}
                    </button>
                    {on && <div className="relative ml-6 border-l border-white/20 py-3 pl-6"><StepDetails step={s} makers={makers} now={now} onMakers={onMakers} /></div>}
                  </li>
                );
              })}
            </ol>
            <p className="flex items-center justify-center gap-1.5 text-[12px] text-white/70"><CornerLeftUp className="h-3.5 w-3.5" aria-hidden />What it learns goes back to step 1</p>
          </div>
        ) : (
          <div className="relative" style={{ height: HEIGHT }}>
            <svg width={width} height={HEIGHT} className="pointer-events-none absolute inset-0" aria-hidden>
              {FLOW_STEPS.map((s, i) => {
                const next = (i + 1) % FLOW_STEPS.length;
                const { d, x, y, angle } = wireOf(centre(i), centre(next));
                const runs = wireRuns(s.state, FLOW_STEPS[next].state);
                return (
                  <g key={s.key} style={{ opacity: shown ? 0.35 : 1 }}>
                    <path d={d} className="hq-wire" data-on={runs ? 'today' : 'still'} data-kind={runs ? undefined : 'hand'} />
                    {runs && <path d={d} className="hq-spark" data-on="today" />}
                    <path d="M-7 -5L0 0L-7 5" transform={`translate(${x} ${y}) rotate(${angle})`} className="hq-wire" data-on={runs ? 'today' : 'still'} strokeLinecap="round" strokeLinejoin="round" />
                  </g>
                );
              })}
            </svg>
            {FLOW_STEPS.map((s, i) => {
              const on = shown !== null && 'step' in shown && shown.step === s.key;
              const order = steps?.flatMap((x, k) => (x.at === s.key ? [k + 1] : [])) ?? [];
              const bad = failedOf(s);
              return (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${s.title}, ${STEP_STATE[s.state].label}`}
                  onClick={() => setShown(on ? null : { step: s.key })}
                  style={{ left: ring[i].x, top: ring[i].y, width: NODE.w, height: NODE.h }}
                  className={cn('absolute rounded-lg border bg-ink-2 px-3 text-left transition-[opacity,border-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand', s.state === 'building' && 'border-dashed', on || order.length ? 'border-white' : 'border-white/20 hover:border-white/60', !lit(s.key) && 'opacity-35')}
                >
                  <span className="flex items-center gap-2 text-sm font-semibold text-white"><span className="text-[12px] tabular-nums text-white/60">{i + 1}</span><span className="truncate">{s.short}</span></span>
                  <span className={cn('mt-0.5 block truncate text-[12px]', STEP_STATE[s.state].ink)}>{STEP_STATE[s.state].label}{bad > 0 && <span className="text-red-300"> · {bad} failed</span>}</span>
                  {order.length > 0 && <span className="absolute -right-2 -top-2 rounded-full bg-brand px-1.5 text-[12px] font-bold leading-5 text-black">{order.join(', ')}</span>}
                </button>
              );
            })}
            <div className="absolute flex items-center justify-center" style={{ left: EDGE + NODE.w + 36, right: EDGE + NODE.w + 36, top: EDGE + NODE.h + 20, bottom: EDGE + NODE.h + 20 }}>
              <div className="relative max-h-full w-full max-w-xl overflow-y-auto" aria-live="polite">{close}{middle}</div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
