'use client';

import { cn } from '@/lib/utils';
import type { HarnessAnswerChecks, HarnessFlow, HarnessFootball, HarnessMaker, HarnessRefused } from '@/types';
import { totalsOf } from './answer-checks';
import { STEP_STATE, type LoopNumber } from './flow-loop';
import { FLOW_STEPS } from './full-flow-plan';
import { stateOf } from './makers';
import { sumOf, weeksOf } from './refused';

// HQ → Content → Now → The loop: the numbers in its middle, and its ten steps in words.

const TONE = { good: 'bg-emerald-500', bad: 'bg-red-500', warn: 'bg-amber-500', quiet: 'bg-slate-300', live: 'bg-emerald-500 animate-pulse' } as const;

/** Pure: what makes a game today, in a few words, and whether it needs a person. */
export function madeToday(flow: HarnessFlow, game: HarnessFlow['games'][number]): { text: string; byHand: boolean; known: boolean } {
  const makers = game.routes.flatMap((r) => flow.makers.filter((m) => m.key === r.maker));
  // Missing answers that come in by themselves make no new content.
  const main = makers.filter((m) => !m.onlyAnswers);
  return { text: makers.map((m) => m.name).join(', ') || 'Not known', byHand: main.length > 0 && main.every((m) => m.run === 'person'), known: makers.length > 0 };
}

type Football = Pick<HarnessFootball, 'totals' | 'faults' | 'check'>;
type Checks = Pick<HarnessAnswerChecks, 'games' | 'causes'>;

/** Pure: the four numbers in the middle of the loop. A number that has not come yet is left out, never shown as zero. */
export function loopNumbers(flow: HarnessFlow, checks: Checks | null, football: Football | null, daily: readonly HarnessRefused['days'][number][] = []): LoopNumber[] {
  const running = FLOW_STEPS.filter((s) => s.state !== 'building').length;
  const alone = flow.games.map((g) => madeToday(flow, g)).filter((m) => m.known && !m.byHand).length;
  const refused = checks ? totalsOf(checks.games).refused : null;
  const { known, people } = football?.totals ?? {};
  const out: LoopNumber[] = [
    { label: 'Steps that run', value: `${running} of ${FLOW_STEPS.length}`, note: 'the loop is closed when all do', tone: running < FLOW_STEPS.length ? 'attention' : undefined },
    { label: 'Games that fill themselves', value: `${alone} of ${flow.games.length}`, note: 'the rest wait for a person' },
  ];
  // Read again every day by the check; the older reading by hand stands in until the first day has come.
  const week = weeksOf(daily);
  const typed = sumOf(week.now);
  if (typed.judged) out.push({ label: 'Refused answers that were right', value: `${((100 * typed.right) / typed.judged).toFixed(1)}%`, note: `${typed.right.toLocaleString('en-US')} of ${typed.judged.toLocaleString('en-US')} in ${week.days} days` });
  else if (refused?.judged) out.push({ label: 'Refused answers that were right', value: `${((100 * refused.wrong) / refused.judged).toFixed(1)}%`, note: `${refused.wrong} of ${refused.judged.toLocaleString('en-US')} read by hand` });
  if (known !== undefined && people) out.push({ label: 'Footballers the games know', value: `${Math.round((100 * known) / people)}%`, note: `${known.toLocaleString('en-US')} of ${people.toLocaleString('en-US')}` });
  return out;
}

export function Steps({ makers, now, onMakers }: { makers: readonly HarnessMaker[]; now: number; onMakers: () => void }) {
  const byId = new Map(makers.map((m) => [m.id, m]));
  return (
    <ol>
      {FLOW_STEPS.map((s, i) => {
        const state = STEP_STATE[s.state];
        const known = s.makers.flatMap((id) => byId.get(id) ?? []);
        return (
          <li key={s.key} className="grid grid-cols-[1.75rem_1fr] gap-x-4 px-5 pt-5 last:pb-5">
            <div className="flex flex-col items-center" aria-hidden>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-950 text-[13px] font-semibold tabular-nums text-white">{i + 1}</span>
              {i < FLOW_STEPS.length - 1 && <span className="mt-2 w-px flex-1 bg-slate-300" />}
            </div>
            <div className="min-w-0 pb-1">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
                <h3 className="text-base font-semibold text-slate-950">{s.title}</h3>
                <span className="text-[13px] text-slate-600">{s.when}</span>
                <span className={cn('ml-auto flex items-center gap-2 text-[13px] font-medium text-slate-700 max-sm:ml-0')}>
                  <span className={cn('h-2 w-2 rounded-full', state.dot)} aria-hidden />
                  {state.label}
                </span>
              </div>
              <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-700">{s.does}</p>
              {s.gap && <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-950"><span className="font-semibold">Missing: </span>{s.gap}</p>}
              {known.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                  {known.map((m) => {
                    const live = stateOf(m, now);
                    return (
                      <li key={m.id}>
                        <button type="button" onClick={onMakers} title={live.text} aria-label={`${m.name}: ${live.text}`} className="flex items-center gap-2 rounded text-[13px] text-slate-600 hover:text-slate-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', TONE[live.tone])} aria-hidden />
                          {m.name}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
