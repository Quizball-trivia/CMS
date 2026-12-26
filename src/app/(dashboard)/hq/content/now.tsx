'use client';

import { useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { useGoalBoards, useHarnessAnswerChecks, useHarnessFootballSummary, useHarnessMade, useHarnessRefused, useQuestionChecker } from '@/hooks';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessOverview } from '@/types';
import { Panel } from '../hq-ui';
import { AgentPanel } from './agent-panel';
import { everybody } from './agents-team';
import { working } from './board-plan';
import { DayLine } from './day-line';
import { FlowLoop } from './flow-loop';
import { loopNumbers, Steps } from './full-flow';
import { LiveMap } from './live-map';
import { MadeFilters, MadeList, type MadeFilter } from './made';
import { useAgentSwitch, useMakerActions } from './makers';
import { NeedsButton, needsList } from './needs';
import { NowBoard } from './now-board';
import { PICTURES, type PageKey, type Picture } from './pages';
import { useTeam } from './use-team';

// HQ → Content → Now: the whole way of a question in one picture, live, and under it what was written today.

const n = (v: number) => v.toLocaleString('en-US');
const some = (k: number, one: string) => `${n(k)} ${k === 1 ? one : `${one}s`}`;

export interface NowProps {
  data: HarnessOverview;
  picture: Picture;
  onPicture: (p: Picture) => void;
  /** Whose panel is open. */
  agent: string | null;
  onAgent: (id: string | null) => void;
  onPage: (page: PageKey, more?: Record<string, string>) => void;
}

export function Now({ data, picture, onPicture, agent, onAgent, onPage }: NowProps) {
  const { flow, makers, work, now, fresh, team, games, pending } = useTeam(data);
  const today = useHarnessMade({});
  const football = useHarnessFootballSummary().data ?? null;
  const refused = useHarnessRefused().data ?? null;
  const checker = useQuestionChecker().data ?? null;
  const checks = useHarnessAnswerChecks().data ?? null;
  const drawn = useGoalBoards().data;
  const goals = drawn?.cards.filter((c) => c.state === 'waiting').length;
  const { dialog, ...maker } = useMakerActions();
  const agentSwitch = useAgentSwitch();
  const [filter, setFilter] = useState<Omit<MadeFilter, 'day'>>({});
  const shown = useHarnessMade(filter);
  if (pending) return <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" /> Loading…</p>;
  const made = today.data?.pages[0] ?? null;
  const [agents, programs] = [working(team).filter((w) => w.agent).length, working(team).filter((w) => !w.agent).length];
  const busy = [agents && some(agents, 'agent'), programs && some(programs, 'program')].filter(Boolean).join(' and ');
  const paused = data.settings.paused;
  // "Nobody" and "nothing" may only be said when everybody was asked.
  const told = fresh && Boolean(makers.data);
  const known = told && Boolean(flow.data && football && checker && drawn);
  const written = made && `${some(made.counts.all, 'question')} today, ${n(made.counts.live)} in the games.`;
  const needs = needsList({ data, team, games, checker, check: football?.check, makers: makers.data?.makers, goals, now });
  return (
    <div className="space-y-8">
      <section className="hq-flow" aria-label="The way of a question">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 pb-4 pt-4 sm:px-5">
          <p className="min-w-[16rem] flex-1 font-display text-lg font-semibold leading-snug sm:text-xl" role="status">
            {!fresh ? <span className="text-amber-300">{work.data ? `No news from the agents since ${formatTbilisi(work.data.at)}. Trying again. ` : 'What the agents do now is not known. Trying again. '}</span>
              : paused ? <span className="text-amber-300">All agents are paused. </span>
              : <span className={busy ? 'text-brand' : 'text-white/80'}>{busy ? `${busy} at work. ` : makers.data ? 'Nobody is at work this minute. ' : 'No agent is at work; the programs are not known now. '}</span>}
            <span className="text-white/75">{written}</span>
          </p>
          <div role="group" aria-label="How to draw it" className="flex rounded-lg border border-white/15 p-0.5">
            {PICTURES.map((p) => (
              <button key={p.key} type="button" aria-pressed={picture === p.key} onClick={() => onPicture(p.key)} className={cn('h-8 rounded-md px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', picture === p.key ? 'bg-white/15 text-white' : 'text-white/65 hover:text-white')}>{p.label}</button>
            ))}
          </div>
          <NeedsButton needs={needs} known={known} onPage={onPage} />
        </div>
        {picture === 'steps' && (
          <NowBoard team={team} made={made} games={flow.data ? games : null} football={football} refused={refused} checker={checker} now={now} told={told} switches={{ maker, agent: agentSwitch }} onOpen={onAgent} onPage={onPage} />
        )}
        {picture === 'paths' && <LiveMap bare onCheck={(game) => onPage('judging', { game })} />}
        {picture === 'loop' && flow.data && <FlowLoop bare makers={makers.data?.makers ?? []} now={now} numbers={loopNumbers(flow.data, checks, football, refused?.days)} onMakers={() => onPage('makers')} />}
      </section>
      {picture === 'loop' && (
        <>
          <DayLine makers={makers.data?.makers ?? []} now={now} />
          <details className="group !mt-3">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded text-sm font-medium text-slate-700 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
              Read all ten steps
            </summary>
            <Panel className="mt-3"><Steps makers={makers.data?.makers ?? []} now={now} onMakers={() => onPage('makers')} /></Panel>
          </details>
        </>
      )}

      <section aria-labelledby="made-today" className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
          <h2 id="made-today" className="font-display text-xl font-semibold text-slate-950">Made today</h2>
          <MadeFilters data={shown.data?.pages[0]} filter={filter} onFilter={setFilter} />
        </div>
        <MadeList filter={filter} onFilter={setFilter} now={now} most={10} onGame={(game) => onPage('games', { game })} onAll={() => onPage('questions', { ...(filter.state && { state: filter.state }), ...(filter.game && { game: filter.game }) })} />
      </section>

      <AgentPanel worker={[...everybody(team.agents), ...everybody(team.programs)].find((w) => w.id === agent) ?? null} games={games} now={now} onClose={() => onAgent(null)} />
      {dialog}
    </div>
  );
}
