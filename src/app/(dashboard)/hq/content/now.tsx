'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight, Loader2, TriangleAlert } from 'lucide-react';
import { useDoubtChecker, useGoalBoards, useHarnessAnswerChecks, useHarnessGameLines, useHarnessOutput } from '@/hooks';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { ContentDesk, HarnessGameLine, HarnessMade, HarnessOverview } from '@/types';
import { LoadErrorState, Panel, RefreshErrorBanner } from '../hq-ui';
import { AgentPanel } from './agent-panel';
import { alarmRows } from './alarm';
import { AllRight } from './all-right';
import { everybody } from './agents-team';
import { DayLine } from './day-line';
import { FlowLoop } from './flow-loop';
import { loopNumbers, Steps } from './full-flow';
import { limitSays, weekOf } from './limit';
import { LiveMap } from './live-map';
import { brokenIn, decisionsIn, Needs, needsList, ownedBy } from './needs';
import { fillWord, daysOf, inGame, n, newToday, runningOut, writtenIn, type Days } from './numbers';
import { PICTURES, type PageKey, type Picture } from './pages';
import { shownGames } from './play';
import { refusedWaitCounts } from './refused';
import { standOf } from './stand';
import { useSwitches } from './switches';
import { FixBadge, PageTop } from './top';
import { comesBack } from './trouble';
import { useHq } from './use-hq';
import { useWay } from './use-way';
import { Way } from './way';
import { forPlayers, type WayKey } from './way-plan';
import { knownFix, whoFixes } from './who-fixes';

// HQ → Content → Today: is it running, what needs a person, the way from source to player, and what every game got today.

export interface GameToday { key: string; name: string; /** What agents wrote today, in questions. */ written: ReturnType<typeof writtenIn>; /** What came into the game today, in its own unit. */ fresh: ReturnType<typeof newToday>; /** Null: it does not run out on a day. */ days: Days | null; live: number | null; unit: readonly [string, string] }
/** Pure: every game today. Those that need something or have unknown stock stay open; only games that surely have enough sit behind "Show all games". */
export function gamesToday(lines: readonly HarnessGameLine[], made: Pick<HarnessMade, 'games'> | null, desk: Pick<ContentDesk, 'games'> | undefined, goals: number | null = 0): { needs: GameToday[]; rest: GameToday[] } {
  const rows = shownGames(lines).filter((g) => !g.sameAs).map((g): GameToday => ({ key: g.key, name: g.name, written: writtenIn(made?.games.find((x) => x.key === g.key)), fresh: newToday(g), days: daysOf(g, desk), live: inGame(g).live, unit: g.unit }));
  const left = (r: GameToday) => r.days?.left ?? Infinity;
  const isNew = (r: GameToday) => r.fresh.n > 0;
  const isUnknown = (r: GameToday) => r.days === null && r.live == null;
  const goalsUnknown = goals === null;
  // Waiting goals are already in Today's top inbox, so Guess the Goal is only lifted here when empty, unknown, or goals failed to load.
  const needsSomething = (r: GameToday) => Boolean(r.days?.short || r.days?.urgent || r.live === 0 || isUnknown(r) || (goalsUnknown && r.key === 'guess-the-goal'));
  return {
    needs: rows.filter(needsSomething).sort((a, b) => left(a) - left(b) || a.name.localeCompare(b.name)),
    rest: [
      ...rows.filter((r) => !needsSomething(r) && isNew(r)).sort((a, b) => (b.written?.all ?? 0) - (a.written?.all ?? 0) || a.name.localeCompare(b.name)),
      ...rows.filter((r) => !needsSomething(r) && !isNew(r)).sort((a, b) => left(a) - left(b) || a.name.localeCompare(b.name)),
    ],
  };
}
/** Pure: how many other games surely have enough. */
export function noneSays(rest: readonly GameToday[]): string {
  return rest.length === 1 ? '1 other game has enough or never runs out.' : `${n(rest.length)} other games have enough or never run out.`;
}

/** Every game in one line: what is new in it today, and what players can get now. */
function ByGame({ rows, goals = 0, stale = false, now, onGame }: { rows: ReturnType<typeof gamesToday>; /** Drawn goals that wait for a yes, or null when goals could not be loaded. */ goals?: number | null; /** True when the latest refresh failed, so stock counts may be stale. */ stale?: boolean; now?: number; onGame: (game: string) => void }) {
  const [all, setAll] = useState(false);
  const row = (r: GameToday) => {
    const moving = r.written?.moving ?? 0;
    const unknown = r.days === null && r.live == null;
    const needsMark = r.key === 'guess-the-goal' && goals && goals > 0
      ? { owner: 'you' as const, label: 'You' as const, note: '' }
      : (r.days?.short || r.days?.urgent || r.live === 0)
        ? (knownFix(`${r.key} ${r.name}${r.days?.short || r.days?.urgent ? ` ${r.days.left} days left` : ''}`, now) ?? (r.days?.filling ? null : whoFixes(`${r.key} ${r.name}`, now)))
        : null;
    const showLowWarn = Boolean(r.days && !r.days.urgent && (r.days.left < 14 || !r.days.filling));
    return (
      <li key={r.key} className="relative flex min-h-11 items-center gap-x-3 px-4 py-2 hover:bg-slate-50 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_1rem] md:gap-x-3">
        <span className="min-w-0 max-md:flex-1">
          <button type="button" onClick={() => onGame(r.key)} className="block min-w-0 rounded text-left text-sm font-semibold text-slate-950 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand">{r.name}</button>
          {needsMark && needsMark.owner !== 'you' && <FixBadge mark={needsMark} className="mt-0.5" />}
          {!needsMark && r.days?.filling && (r.days.short || r.days.urgent) && <span className="block text-[12px] text-slate-600">{fillWord(r.days)}</span>}
        </span>
        <span className="text-[13px] tabular-nums text-slate-700">{r.fresh.n > 0 ? <b className="font-semibold text-slate-950">{n(r.fresh.n)} new {r.unit[r.fresh.n === 1 ? 0 : 1]}</b> : r.key === 'guess-the-goal' && goals === null ? 'Could not check waiting goals' : moving > 0 ? `${n(moving)} on the way` : <span className="max-md:hidden">nothing new</span>}</span>
        <span className={cn('shrink-0 text-right text-[13px] tabular-nums whitespace-nowrap md:text-left', r.days?.urgent ? 'font-semibold text-red-700' : unknown ? 'text-slate-600' : 'text-slate-700')}>{r.days ? <>{showLowWarn && <TriangleAlert className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-amber-700" role="img" aria-label="Needs a look:" />}{n(r.days.left)} {r.days.left === 1 ? 'day' : 'days'}<span className="max-md:hidden"> ready</span></> : unknown ? 'We do not know how much is left' : <>{n(r.live!)}<span className={cn(r.fresh.n > 0 && 'max-md:hidden')}> {r.unit[r.live === 1 ? 0 : 1]}</span>{r.fresh.n > 0 && <span className="md:hidden"> in all</span>}</>}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 max-md:-ml-2" aria-hidden />
      </li>
    );
  };
  return (
    <Panel className="overflow-hidden">
      {(rows.needs.length > 0 || all) && <div className="hidden gap-x-3 border-b border-slate-200 px-4 py-2 text-[13px] font-medium text-slate-600 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_1rem]" aria-hidden><span>Game</span><span>New today</span><span>Ready</span></div>}
      {rows.needs.length > 0 ? <ul className="divide-y divide-slate-100">{rows.needs.map(row)}</ul> : <p className="px-4 py-4 text-sm text-slate-700">{rows.rest.length === 0 ? 'No games were returned.' : stale ? 'Could not check every game just now.' : 'No game needs anything right now.'}</p>}
      {rows.rest.length > 0 && (
        <>
          {all && <ul className="divide-y divide-slate-100 border-t border-slate-100">{rows.rest.map(row)}</ul>}
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="flex min-h-11 w-full items-center gap-1.5 border-t border-slate-100 px-4 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
            <span className="min-w-0"><b className="font-medium text-slate-950">{all ? 'Show fewer games' : 'Show all games'}</b>{!all && !stale && <> · {noneSays(rows.rest)}</>}</span>
            <ChevronDown className={cn('ml-auto h-4 w-4 shrink-0 transition-transform', all && 'rotate-180')} aria-hidden />
          </button>
        </>
      )}
    </Panel>
  );
}

export interface NowProps {
  data: HarnessOverview;
  /** The page How it works: only the diagrams. */
  diagram?: boolean;
  picture: Picture;
  onPicture: (p: Picture) => void;
  /** Whose panel is open. */
  agent: string | null;
  onAgent: (id: string | null) => void;
  onPage: (page: PageKey, more?: Record<string, string>) => void;
}

export function Now({ data, diagram = false, picture, onPicture, agent, onAgent, onPage }: NowProps) {
  const all = useHq(data);
  const { flow, makers, work, now, fresh, team, games, jobs, pending } = all;
  const { made, football, refused, checker, desk, steps, sound, absent, worn, retry } = useWay(all, null);
  const checks = useHarnessAnswerChecks().data ?? null;
  const drawnQuery = useGoalBoards();
  const drawn = drawnQuery.data;
  const linesQuery = useHarnessGameLines();
  const lines = linesQuery.data;
  const output = useHarnessOutput();
  const doubts = useDoubtChecker();
  const { switches, dialog } = useSwitches(games);
  const [step, setStep] = useState<WayKey | null>(null);
  if (pending || (!lines && !linesQuery.error)) return <p className="flex min-h-[60vh] items-start gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" /> Loading…</p>;
  if (diagram) return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-semibold text-slate-950">How a question gets to a player</h2>
            <div className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                <p className="text-sm text-slate-600">{picture === 'steps' ? 'All games together. Open a step to see who does it.' : picture === 'paths' ? 'Where the questions of every game come from. Press anything to see its whole path.' : 'How a mistake is found, repaired and learned from.'}</p>
                <div role="group" aria-label="How to draw it" className="flex rounded-lg bg-slate-200/70 p-0.5">
                  {PICTURES.map((p) => (
                    <button key={p.key} type="button" aria-pressed={picture === p.key} onClick={() => onPicture(p.key)} className={cn('h-8 rounded-md px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', picture === p.key ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950')}>{p.label}</button>
                  ))}
                </div>
              </div>
              {picture === 'steps' && <Way steps={steps} game={null} open={step} onStep={setStep} games={games} now={now} onWorker={onAgent} onQuestions={() => onPage('questions', { state: 'live' })} onFacts={() => onPage('football', { view: 'programs' })} />}
              {picture === 'paths' && <section className="hq-flow pt-3"><LiveMap bare onCheck={(game) => onPage('judging', { game })} /></section>}
              {picture === 'loop' && flow.data && (
                <>
                  <section className="hq-flow pt-3"><FlowLoop bare makers={makers.data?.makers ?? []} now={now} numbers={loopNumbers(flow.data, checks, football, refused?.days)} onMakers={() => onPage('agents')} /></section>
                  <DayLine makers={makers.data?.makers ?? []} now={now} />
                  <details className="group">
                    <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded text-sm font-medium text-slate-700 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"><ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />Read all ten steps</summary>
                    <Panel className="mt-3"><Steps makers={makers.data?.makers ?? []} now={now} onMakers={() => onPage('agents')} /></Panel>
                  </details>
                </>
              )}
            </div>

      <AgentPanel switches={switches} worker={[...everybody(team.agents), ...everybody(team.programs)].find((w) => w.id === agent) ?? null} games={games} now={now} onClose={() => onAgent(null)} />
      {dialog}
    </div>
  );
  const paused = data.settings.paused;
  // "Nothing" may only be said when everybody was asked.
  // A failed refresh counts as not known: what is on screen may be old. So does a list that is cut off and shows none for a person.
  const cutOff = refused ? refusedWaitCounts(refused) : null;
  const known = fresh && !work.error && sound && [linesQuery, drawnQuery, output, doubts, makers, flow].every((q) => q.data && !q.error) && !(cutOff?.atLeast && cutOff.total === 0);
  const stale = [linesQuery, drawnQuery, output, doubts, makers, flow].some((q) => q.data && q.error) || worn || Boolean(work.data && (work.error || !fresh));
  const missing = absent || !work.data || [linesQuery, drawnQuery, output, doubts, makers, flow].some((q) => !q.data);
  const alarms = output.data?.alarms ?? [];
  const goals = drawn ? drawn.cards.filter((c) => c.state === 'waiting').length : null;
  const refusedWaiting = refused ? refusedWaitCounts(refused) : null;
  const needs = needsList({ data, team, games, checker, check: football?.check, makers: makers.data?.makers, goals: goals ?? 0, doubts: doubts.data?.counts.person, refused: refusedWaiting, alarms, now });
  const broken = brokenIn(needs);
  const decide = decisionsIn(needs);
  const [fixing, yours] = [ownedBy(needs, 'fixing', now), ownedBy(needs, 'you', now)];
  const shown = everybody(team.agents).filter(forPlayers);
  const everyone = [...everybody(team.agents), ...everybody(team.programs)];
  const failing = shown.filter((x) => x.failed > 0 && x.state !== 'failed');
  const weeks = (['codex', 'claude'] as const).flatMap((ai) => weekOf(data.accounts, ai, now) ?? []);
  const stand = standOf({
    lines: lines?.games ?? null, broken, decide, fixing, yours, known, missing: missing && !stale, paused, jobs, failed: failing.reduce((t, x) => t + x.failed, 0), failedNames: failing.map((x) => x.name), staff: everyone.filter(forPlayers).length,
    brokenNames: needs.filter((x) => x.kind === 'broken').map((x) => x.text), limits: weeks.map((x) => limitSays(x, data.agents, now)),
    limited: shown.filter((x) => x.state === 'failed' && comesBack(x)).length,
    silent: fresh ? null : work.data ? `No news from the agents since ${formatTbilisi(work.data.at)}` : 'HQ cannot tell what the agents do now',
  });
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <PageTop tone={stand.tone} title={stand.title} about={stand.subline} />
        <Needs needs={needs} known={known} now={now} onPage={onPage} old={!missing} onRetry={() => { retry(); for (const q of [linesQuery, drawnQuery, output, doubts, makers, flow]) if (q.error || !q.data) void q.refetch(); if (work.error || !work.data || !fresh) void work.refetch(); }} />
        <AllRight rows={[...stand.rows, ...alarmRows(alarms, new Set(games.map((g) => g.key)))]} now={now} onPage={onPage} />
      </div>

      <section aria-labelledby="by-game" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <div>
            <h2 id="by-game" className="font-display text-lg font-semibold text-slate-950">The games today</h2>
            <p className="text-sm text-slate-600">{lines && gamesToday(lines.games, made, desk, goals).needs.every((g) => g.days?.short) ? 'Games below our goal of 30 days ready.' : 'Games that need attention.'}{lines && desk && runningOut(lines.games, desk).some((g) => g.days.left < 14 || !g.days.filling) && <> <span><TriangleAlert className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-amber-700" aria-hidden />means less than 14 days are left, or that nobody adds more.</span></>}</p>
          </div>
          <button type="button" onClick={() => onPage('questions')} className="flex min-h-9 items-center gap-1 rounded text-sm font-medium text-slate-950 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Read the new questions<ChevronRight className="h-4 w-4" aria-hidden /></button>
        </div>
        {lines ? (
          <>
            {linesQuery.error && <RefreshErrorBanner />}
            <ByGame goals={goals} stale={Boolean(linesQuery.error) || Boolean(drawnQuery.error)} now={now} rows={gamesToday(lines.games, made, desk, goals)} onGame={(game) => onPage('games', { game })} />
          </>
        ) : (
          <LoadErrorState error={linesQuery.error} fallback="The games could not be loaded" onRetry={() => void linesQuery.refetch()} />
        )}
      </section>

      <AgentPanel switches={switches} worker={[...everybody(team.agents), ...everybody(team.programs)].find((w) => w.id === agent) ?? null} games={games} now={now} onClose={() => onAgent(null)} />
      {dialog}
    </div>
  );
}
