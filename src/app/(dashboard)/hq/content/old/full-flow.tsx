'use client';

import { Fragment, useState } from 'react';
import { ArrowRight, ChevronDown, Loader2 } from 'lucide-react';
import { useHarnessAnswerChecks, useHarnessFlow, useHarnessFootballSummary, useHarnessMakers, useHarnessRefused, useHqClock } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HarnessAnswerCheck, HarnessAnswerChecks, HarnessFixState, HarnessFlow, HarnessFlowGame, HarnessFootball, HarnessMaker, HarnessRefused } from '@/types';
import { LoadErrorState, Panel, RefreshErrorBanner, Section } from '../../hq-ui';
import { CHECK_HEALTH, foundOf, totalsOf } from '../answer-checks';
import { DayLine } from '../day-line';
import { FlowLoop, STEP_STATE, type LoopNumber } from '../flow-loop';
import { FLOW_STEPS } from '../full-flow-plan';
import { GAME_PLAN, RECIPES } from './full-flow-plan';
import { isWaiting, needLook, stateOf } from '../makers';
import { sumOf, weeksOf } from '../refused';

// HQ → Content → Live map → Overview: the whole way from a fact on a page to an answer in a game and back, as one
// loop; what was wrong and how far each fix is; then the path of every game, today and as it will be.

const TONE = { good: 'bg-emerald-500', bad: 'bg-red-500', warn: 'bg-amber-500', quiet: 'bg-slate-300', live: 'bg-emerald-500 animate-pulse' } as const;

/** Pure: what makes a game today, in a few words, and whether it needs a person. */
export function madeToday(flow: HarnessFlow, game: HarnessFlow['games'][number]): { text: string; byHand: boolean; known: boolean } {
  const makers = game.routes.flatMap((r) => flow.makers.filter((m) => m.key === r.maker));
  // Missing answers that come in by themselves make no new content.
  const main = makers.filter((m) => !m.onlyAnswers);
  return { text: makers.map((m) => m.name).join(', ') || 'Not known', byHand: main.length > 0 && main.every((m) => m.run === 'person'), known: makers.length > 0 };
}

const WORST: HarnessAnswerCheck['health'][] = ['bad', 'weak', 'blind', 'good'];
/** Pure: a game can judge in more than one way (its daily, its rooms); the worst one speaks for it. */
export const worstCheck = (checks: readonly HarnessAnswerCheck[], game: string): HarnessAnswerCheck | undefined =>
  checks.filter((c) => c.boxes.includes(game)).sort((a, b) => WORST.indexOf(a.health) - WORST.indexOf(b.health))[0];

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

/** Days of content at which a person should start to worry. */
const LOW_DAYS = 7;
export interface Need { text: string; detail: string; to: 'makers' | Fault['from'] | null }
/** Pure: what only a person can settle, most pressing first. Empty: nothing to do. */
export function needsYou(flow: HarnessFlow, makers: readonly HarnessMaker[], football: Football | null): Need[] {
  const names = (list: readonly { name: string }[]) => list.slice(0, 3).map((x) => x.name).join(', ') + (list.length > 3 ? ` and ${list.length - 3} more` : '');
  const low = flow.games.filter((g) => g.daysLeft !== null && g.daysLeft <= LOW_DAYS);
  const look = needLook(makers);
  const waiting = makers.filter(isWaiting);
  const check = football?.check;
  const better = check?.passed ? (football?.faults ?? []).filter((f) => (check.counts?.[f.id] ?? f.count) < f.count).length : 0;
  return [
    ...low.map((g): Need => ({ text: `${g.name} runs out of content`, detail: g.daysLeft === 1 ? '1 day left' : `${g.daysLeft} days left`, to: null })),
    ...(look.length ? [{ text: look.length === 1 ? '1 job failed or brought nothing' : `${look.length} jobs failed or brought nothing`, detail: names(look), to: 'makers' } as const] : []),
    ...(check && !check.passed ? [{ text: 'The safety check stopped the new football database', detail: check.tests.filter((t) => !t.ok).map((t) => t.title).join(', '), to: 'football' } as const] : []),
    ...(better ? [{ text: 'A better football database waits for your yes', detail: `It passed the safety check; ${better} kinds of fault get smaller`, to: 'football' } as const] : []),
    ...(waiting.length ? [{ text: waiting.length === 1 ? '1 built job waits for your yes' : `${waiting.length} built jobs wait for your yes`, detail: names(waiting), to: 'makers' } as const] : []),
  ];
}

function NeedsYou({ needs, onMakers, onFaults }: { needs: readonly Need[]; onMakers: () => void; onFaults: (from: Fault['from']) => void }) {
  return (
    <Panel className="divide-y divide-slate-100">
      {needs.map((n) => {
        const words = (
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-950">{n.text}</span>
            <span className="block text-[13px] text-slate-600">{n.detail}</span>
          </span>
        );
        const to = n.to;
        return to === null ? (
          <div key={n.text} className="flex items-center gap-3 px-4 py-2.5">{words}</div>
        ) : (
          <button key={n.text} type="button" onClick={() => (to === 'makers' ? onMakers() : onFaults(to))} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
            {words}
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
          </button>
        );
      })}
    </Panel>
  );
}

const FIXES: ReadonlyArray<{ state: HarnessFixState; title: string; note: string; dot: string }> = [
  { state: 'open', title: 'To do', note: 'Found, nobody works on it', dot: 'bg-red-500' },
  { state: 'fixing', title: 'Being fixed', note: 'Built or being built, not used yet', dot: 'bg-sky-600' },
  { state: 'staging', title: 'On staging', note: 'Being tried', dot: 'bg-amber-500' },
  { state: 'live', title: 'Fixed', note: 'Players have it', dot: 'bg-emerald-500' },
];
export interface Fault { title: string; detail: string; state: HarnessFixState; from: 'checks' | 'football' }
/** Pure: everything we know is wrong, from the answer checks and from the football database, worst first within each. */
export function allFaults(checks: Checks | null, football: Football | null): Fault[] {
  const n = (v: number) => v.toLocaleString('en-US');
  const countOf = (f: HarnessFootball['faults'][number]): string => {
    const next = f.status === 'fixing' ? football?.check?.counts?.[f.id] : undefined;
    return [`${n(f.count)} now`, next !== undefined ? `${n(next)} in the new copy` : f.countBefore !== null && f.countBefore !== f.count ? `${n(f.countBefore)} before` : ''].filter(Boolean).join(', ');
  };
  return [
    ...(checks?.causes ?? []).map((c): Fault => ({ title: c.title, detail: c.fix, state: c.state, from: 'checks' })),
    ...(football?.faults ?? [])
      .filter((f) => f.status !== 'accepted')
      .sort((a, b) => a.priority - b.priority || b.count - a.count)
      .map((f): Fault => ({ title: f.title, detail: countOf(f), state: f.status === 'fixed' ? 'live' : f.status === 'fixing' ? 'fixing' : 'open', from: 'football' })),
  ];
}

function Faults({ faults, onOpen }: { faults: readonly Fault[]; onOpen: (from: Fault['from']) => void }) {
  return (
    <Panel className="grid divide-y divide-slate-200 md:grid-cols-2 md:divide-x xl:grid-cols-4 xl:divide-y-0">
      {FIXES.map((col) => {
        const mine = faults.filter((f) => f.state === col.state);
        return (
          <div key={col.state} className="px-4 py-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-950">
              <span className={cn('h-2 w-2 rounded-full', col.dot)} aria-hidden />
              {col.title}
              <span className="ml-auto tabular-nums">{mine.length}</span>
            </h3>
            <p className="text-[13px] text-slate-600">{col.note}</p>
            <ul className="mt-3 space-y-2.5">
              {mine.map((f) => (
                <li key={`${f.from}${f.title}`}>
                  <button type="button" onClick={() => onOpen(f.from)} className="group block w-full rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                    <span className="block text-[13px] font-medium leading-snug text-slate-950 group-hover:underline">{f.title}</span>
                    <span className="block text-[13px] leading-snug text-slate-600">{f.detail}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </Panel>
  );
}

/** Pure: one game from where its facts come from to how its answers are judged, as the boxes of a chain. */
export function pathOfGame(flow: HarnessFlow, game: HarnessFlowGame, checks: readonly HarnessAnswerCheck[]): Array<{ title: string; lines: string[] }> {
  const inputs = [...new Set(game.routes.flatMap((r) => r.reads))].flatMap((k) => flow.inputs.find((i) => i.key === k) ?? []);
  const sources = [...new Set(inputs.flatMap((i) => i.from))].flatMap((k) => flow.sources.find((s) => s.key === k)?.name ?? []);
  const makers = game.routes.flatMap((r) => flow.makers.find((m) => m.key === r.maker) ?? []);
  const mine = checks.filter((c) => c.boxes.includes(game.key));
  return [
    { title: 'Facts come from', lines: sources },
    { title: 'Read as', lines: inputs.map((i) => i.name) },
    { title: 'Made by', lines: makers.map((m) => (m.steps.length ? `${m.name}: ${m.steps.map((s) => s.name.toLowerCase()).join(', ')}` : m.name)) },
    { title: 'Kept in', lines: [flow.stores.find((s) => s.key === game.store)?.name ?? game.store, ...(game.daysLeft === null ? [] : [`${game.daysLeft} days left`])] },
    { title: 'Answers judged', lines: mine.map((c) => (mine.length > 1 ? `${c.name}: ${foundOf(c)}` : foundOf(c))) },
  ].map((b) => ({ ...b, lines: b.lines.length ? b.lines : ['Not known'] }));
}

function GamePath({ flow, game, checks }: { flow: HarnessFlow; game: HarnessFlowGame; checks: readonly HarnessAnswerCheck[] }) {
  const mine = checks.filter((c) => c.boxes.includes(game.key));
  const causes = mine.flatMap((c) => c.causes);
  return (
    <div className="space-y-4 pb-3 pt-1">
      <ol className="flex flex-col gap-3 lg:flex-row lg:gap-0">
        {pathOfGame(flow, game, checks).map((b, i) => (
          <li key={b.title} className="flex min-w-0 lg:flex-1">
            {i > 0 && <span className="mt-6 hidden w-5 shrink-0 border-t border-slate-400 lg:block" aria-hidden />}
            <div className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2">
              <h4 className="text-[13px] font-semibold text-slate-950">{b.title}</h4>
              {b.lines.map((l) => <p key={l} className="text-[13px] leading-snug text-slate-700">{l}</p>)}
            </div>
          </li>
        ))}
      </ol>
      {causes.length > 0 && (
        <div className="max-w-3xl">
          <h4 className="text-[13px] font-semibold text-slate-950">Known faults</h4>
          <ul className="mt-1 space-y-1">
            {causes.map((x) => {
              const f = FIXES.find((y) => y.state === x.state)!;
              return (
                <li key={x.what} className="flex items-baseline gap-2 text-[13px] text-slate-700">
                  <span className={cn('h-1.5 w-1.5 shrink-0 -translate-y-px rounded-full', f.dot)} aria-hidden />
                  <span>{x.what} <b className="font-medium text-slate-950">{f.title}:</b> {x.fix}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function Steps({ makers, now, onMakers }: { makers: readonly HarnessMaker[]; now: number; onMakers: () => void }) {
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

export interface FullFlowProps {
  flow: HarnessFlow;
  makers: readonly HarnessMaker[];
  /** Null: not here yet, or it could not be read. */
  checks: Checks | null;
  football: Football | null;
  refused?: Pick<HarnessRefused, 'days'> | null;
  now: number;
  onMakers: () => void;
  onCheck: (game: string) => void;
  onFaults: (from: Fault['from']) => void;
}

export function FullFlowView({ flow, makers, checks, football, refused, now, onMakers, onCheck, onFaults }: FullFlowProps) {
  const [open, setOpen] = useState<string | null>(null);
  const judged = checks?.games ?? [];
  const games = flow.games.map((g) => ({ ...g, today: madeToday(flow, g), plan: GAME_PLAN[g.key], check: worstCheck(judged, g.key) }));
  const hand = games.filter((g) => g.today.byHand).length;
  const faults = allFaults(checks, football);
  const needs = needsYou(flow, makers, football);
  const groups = [
    ...RECIPES.map((r) => ({ ...r, rows: games.filter((g) => g.plan?.recipe === r.key) })),
    { key: 'none', title: 'No recipe yet', note: 'Nobody has decided how these will be made.', rows: games.filter((g) => !g.plan) },
  ].filter((g) => g.rows.length > 0);
  return (
    <div className="space-y-10">
      <div className="space-y-3">
        <FlowLoop makers={makers} now={now} numbers={loopNumbers(flow, checks, football, refused?.days)} onMakers={onMakers} />
        <details className="group">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded text-sm font-medium text-slate-700 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
            Read all ten steps
          </summary>
          <Panel className="mt-3"><Steps makers={makers} now={now} onMakers={onMakers} /></Panel>
        </details>
      </div>

      {needs.length > 0 && (
        <Section title="Needs you" count={needs.length} countTone="attention" description="Everything else runs or waits for a machine.">
          <NeedsYou needs={needs} onMakers={onMakers} onFaults={onFaults} />
        </Section>
      )}

      {makers.some((m) => m.runs.length > 0) && (
        <Section title="The last 24 hours" description="Every job outside HQ's own agents, at the hour it ran, Georgia time. The agents are on the Map.">
          <DayLine makers={makers} now={now} />
        </Section>
      )}

      {faults.length > 0 && (
        <Section title="What is wrong, and how far each fix is" count={faults.length} description="From reading real answers and from counting the football database. Click one to see its cause.">
          <Faults faults={faults} onOpen={onFaults} />
        </Section>
      )}

      <Section title="Every game: what makes it now, and what will" description={`${hand} of ${games.length} games still wait for a person to run a script. Click a game to see its whole path.`}>
        <Panel className="overflow-x-auto">
          <table className="w-full min-w-[60rem] text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600 [&>th]:px-4 [&>th]:py-2.5 [&>th]:font-medium">
                <th className="w-[12rem]">Game</th><th className="w-[14rem]">Made now by</th><th>Will be made like this</th><th className="w-[9rem]">Judging answers</th><th className="w-[6.5rem]">Days left</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <Fragment key={group.key}>
                  <tr className="bg-slate-50"><th colSpan={5} scope="colgroup" className="px-4 py-2 font-normal text-slate-600"><span className="font-semibold text-slate-950">{group.title}</span> · {group.note}</th></tr>
                  {group.rows.map((g) => (
                    <Fragment key={g.key}>
                    <tr className="border-t border-slate-100 align-top [&>td]:px-4 [&>td]:py-2">
                      <td>
                        <button type="button" aria-expanded={open === g.key} onClick={() => setOpen(open === g.key ? null : g.key)} className="flex items-start gap-1.5 rounded text-left font-semibold text-slate-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                          <ChevronDown className={cn('mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform', open !== g.key && '-rotate-90')} aria-hidden />
                          {g.name}
                        </button>
                      </td>
                      <td className={g.today.byHand ? 'text-amber-800' : 'text-slate-700'}>{g.today.text}</td>
                      <td className="text-slate-700">{g.plan?.goal ?? ''}</td>
                      <td>
                        {g.check ? (
                          <button type="button" onClick={() => onCheck(g.check!.id)} aria-label={`${g.name}: how its answers are judged`} className={cn('rounded text-left font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand', CHECK_HEALTH[g.check.health].text)}>{CHECK_HEALTH[g.check.health].label}</button>
                        ) : <span className="text-slate-500">Not checked</span>}
                      </td>
                      <td className={cn('tabular-nums', g.daysLeft !== null && g.daysLeft < 14 ? 'font-semibold text-red-700' : 'text-slate-700')}>{g.daysLeft ?? 'No days'}</td>
                    </tr>
                    {open === g.key && <tr className="bg-slate-50"><td colSpan={5} className="px-4 pt-2"><GamePath flow={flow} game={g} checks={judged} /></td></tr>}
                    </Fragment>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </Panel>
      </Section>
    </div>
  );
}

export function FullFlow({ onMakers, onCheck, onFaults }: Pick<FullFlowProps, 'onMakers' | 'onCheck' | 'onFaults'>) {
  const flow = useHarnessFlow();
  const makers = useHarnessMakers();
  const checks = useHarnessAnswerChecks();
  const football = useHarnessFootballSummary();
  const refused = useHarnessRefused();
  const now = useHqClock();
  if (!flow.data) {
    if (flow.isError) return <LoadErrorState error={flow.error} fallback="The flow could not be loaded" onRetry={() => void flow.refetch()} />;
    return <div className="flex justify-center py-20"><Loader2 className="h-5 w-5 animate-spin text-slate-400" aria-label="Loading" /></div>;
  }
  return (
    <>
      {(flow.isError || makers.isError || checks.isError || football.isError || refused.isError) && <RefreshErrorBanner className="mb-4" />}
      <FullFlowView flow={flow.data} makers={makers.data?.makers ?? []} checks={checks.data ?? null} football={football.data ?? null} refused={refused.data ?? null} now={now.getTime()} onMakers={onMakers} onCheck={onCheck} onFaults={onFaults} />
    </>
  );
}
