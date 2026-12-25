'use client';

import { useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { formatRelative, formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessFlow, HarnessOverview } from '@/types';
import { EmptyState, HQ_LABEL, Panel, RefreshErrorBanner, Stat } from '../hq-ui';
import { AgentPanel, AiBadge, cardId, doingText, StateWord } from './agent-panel';
import { everybody, forGame, IDLE, type Group, type Worker } from './agents-team';
import { FactsChecks } from './football';
import { noSwitch, switchDead, Toggle, useAgentSwitch, useMakerActions } from './makers';
import type { Switches } from './now-board';
import { useTeam } from './use-team';

// HQ → Content → Who does what: everybody who makes or checks what players are asked, on which AI, what each does this minute
// and what each made in a day. A click opens one of them (agent-panel.tsx).

const Name = ({ w, onOpen }: { w: Worker; onOpen: (id: string) => void }) => (
  <button type="button" id={cardId(w.id)} onClick={() => onOpen(w.id)} className="rounded text-left after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-brand">
    {w.name}
  </button>
);

/** The switches of agents and programs, with the question before something the games live on is switched off. */
function useSwitches(): { switches: Switches; dialog: ReactNode } {
  const { dialog, ...maker } = useMakerActions();
  return { switches: { maker, agent: useAgentSwitch() }, dialog };
}

/** Above the row's own click. */
function Switch({ w, switches }: { w: Worker; switches: Switches }) {
  const { agent: a, program: m } = w;
  if (!a && (!m || noSwitch(m))) return null;
  const on = a ? a.status === 'active' : m!.isOn;
  return (
    <span className="relative z-[1] flex">
      <Toggle
        on={on} label={`${w.name}: ${on ? 'on' : 'off'}`}
        busy={a ? switches.agent.busy.has(a.slug) : switches.maker.busy.has(m!.id)} disabled={m ? switchDead(m) : false}
        onChange={(v) => (a ? switches.agent.onAgent(a, v) : switches.maker.onSwitch(m!, v))}
      />
    </span>
  );
}

function AgentCard({ w, now, games, switches, onOpen }: { w: Worker; now: number; games: HarnessFlow['games']; switches: Switches; onOpen: (id: string) => void }) {
  const top = w.made[0];
  return (
    <Panel as="article" className={cn('relative flex h-full flex-col p-4 transition-colors hover:border-slate-400', w.state === 'working' && 'border-emerald-500', w.state === 'failed' && 'border-red-400')}>
      <div className="flex items-start justify-between gap-3">
        <h4 className="min-w-0 text-[15px] font-semibold leading-snug text-slate-950"><Name w={w} onOpen={onOpen} /></h4>
        <Switch w={w} switches={switches} />
      </div>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]"><AiBadge w={w} /><StateWord state={w.state} /></p>
      {w.instead && <p className="mt-1 text-[12px] font-medium text-amber-800">Standing in for {w.instead}</p>}
      <p className="mt-2 text-sm leading-snug text-slate-700">{w.does}</p>
      {w.now.length > 0 ? (
        <p className="mt-2 border-l-2 border-emerald-500 pl-2.5 text-[13px] leading-snug text-emerald-900">
          {doingText(w.now[0]!, games)}{w.now.length > 1 && ` (and ${w.now.length - 1} more)`}
          {w.detail && <span className="block text-slate-600">{w.detail}</span>}
        </p>
      ) : w.detail !== IDLE ? (
        <p className={cn('mt-2 border-l-2 pl-2.5 text-[13px] leading-snug', w.state === 'failed' ? 'border-red-500 text-red-700' : 'border-slate-300 text-slate-600')}>{w.detail}</p>
      ) : null}
      <div className="mt-auto pt-4 text-[13px] text-slate-600">
        {top && <p className="font-medium text-slate-900"><b className="mr-1.5 font-display text-2xl font-semibold tabular-nums tracking-tight text-slate-950">{top.n.toLocaleString()}</b>{top.word}</p>}
        <p className="tabular-nums">
          {!w.told ? 'What it made is not known now' : top ? 'In 24 hours' : 'Nothing in 24 hours'}{w.failed > 0 && <span className="text-red-700">, {w.failed} failed</span>}. {w.lastAt ? `Last worked ${formatRelative(w.lastAt, now)}.` : 'Never worked yet.'}
        </p>
      </div>
    </Panel>
  );
}

function ProgramRow({ w, now, switches, onOpen }: { w: Worker; now: number; switches: Switches; onOpen: (id: string) => void }) {
  const said = w.program?.says;
  return (
    <li className={cn('relative grid gap-x-5 gap-y-1 px-4 py-3 transition-colors md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_9rem]', w.state === 'failed' ? 'bg-red-50/60 hover:bg-red-50' : 'hover:bg-slate-50')}>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-slate-950">
          <Name w={w} onOpen={onOpen} />
          {w.brand !== 'none' && <AiBadge w={w} />}
        </p>
        <p className="mt-0.5 text-[13px] leading-snug text-slate-600">{w.does}</p>
      </div>
      <div className="min-w-0 text-[13px] leading-snug">
        {said && <p className={cn('line-clamp-2', w.state === 'failed' ? 'text-red-700' : w.state === 'look' ? 'text-amber-800' : 'text-slate-900')}>{said}</p>}
        {w.state !== 'working' && w.lastAt && <p className="tabular-nums text-slate-600">Last ran {formatRelative(w.lastAt, now)}</p>}
        {w.state === 'off' && <p className="text-slate-600">{w.detail}</p>}
      </div>
      <div className="flex items-start justify-between gap-3 text-[13px] leading-snug"><StateWord state={w.state} /><Switch w={w} switches={switches} /></div>
    </li>
  );
}

const FIRST = 4;
function Programs({ group, now, switches, onOpen }: { group: Group; now: number; switches: Switches; onOpen: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const hidden = group.workers.length - FIRST;
  return (
    <Panel className="overflow-hidden">
      <ul className="divide-y divide-slate-100">
        {(all || hidden < 2 ? group.workers : group.workers.slice(0, FIRST)).map((w) => <ProgramRow key={w.id} w={w} now={now} switches={switches} onOpen={onOpen} />)}
      </ul>
      {hidden > 1 && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="w-full border-t border-slate-200 px-4 py-2.5 text-left text-[13px] font-medium text-sky-700 hover:underline">
          {all ? 'Show fewer' : `Show all ${group.workers.length}`}
        </button>
      )}
    </Panel>
  );
}

/** A group's heading beside its cards; `step` puts it on the line the work follows. */
function Stage({ group, step, last, children }: { group: Group; step?: number; last?: boolean; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`group-${group.key}`} className="relative grid gap-x-6 gap-y-3 xl:grid-cols-[12.5rem_minmax(0,1fr)]">
      {step !== undefined && !last && <span aria-hidden className="absolute -bottom-8 left-3 top-8 hidden w-px bg-slate-300 xl:block" />}
      <div className="flex gap-3">
        {step !== undefined && <span aria-hidden className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white text-[12px] font-semibold tabular-nums text-slate-700">{step}</span>}
        <div>
          <h3 id={`group-${group.key}`} className="font-display text-base font-semibold leading-6 text-slate-950">{group.title}</h3>
          <p className="text-[13px] leading-snug text-slate-600">{group.note}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

const some = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

export function AgentsView({ data, open, onOpen, game, onGame }: { data: HarnessOverview; /** Whose panel is open. */ open: string | null; onOpen: (id: string | null) => void; game: string | null; onGame: (game: string | null) => void }) {
  const { flow, makers, work, now, fresh, team, games, pending } = useTeam(data);
  const { switches, dialog } = useSwitches();
  if (pending) {
    return <div className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" /> Loading…</div>;
  }
  const only = games.find((g) => g.key === game);
  const [agents, programs] = only ? [forGame(team.agents, only.key), forGame(team.programs, only.key)] : [team.agents, team.programs];
  const [allAgents, allPrograms] = [everybody(team.agents), everybody(team.programs)];
  const [shownAgents, shownPrograms] = [everybody(agents), everybody(programs)];
  const working = (list: Worker[]) => list.filter((w) => w.state === 'working').length;
  const look = allPrograms.filter((w) => w.state === 'failed' || w.state === 'look').length;
  const stopped = allAgents.filter((w) => w.state === 'failed').length;
  const made = work.data?.made;
  return (
    <div className="space-y-8">
      {!work.data ? <RefreshErrorBanner>What the agents do and made today could not be loaded.{flow.data && makers.data ? ' The rest of the page is right.' : ''}</RefreshErrorBanner>
        : !fresh ? <RefreshErrorBanner>Not live. The numbers are from {formatTbilisi(work.data.at)}. Trying again.</RefreshErrorBanner>
        : (flow.error || makers.error) && <RefreshErrorBanner />}

      <section aria-labelledby="team-today">
        <h2 id="team-today" className={cn(HQ_LABEL, 'mb-2')}>The last 24 hours{only && ', every game'}</h2>
        <Panel className="grid grid-cols-2 overflow-hidden max-sm:[&>*:nth-child(n+3)]:border-t max-sm:[&>*:nth-child(even)]:border-l sm:grid-cols-4 sm:divide-x [&>*]:border-slate-200">
          <Stat label="Working now" value={fresh ? working(allAgents) + working(allPrograms) : '?'} tone={fresh && working(allAgents) + working(allPrograms) > 0 ? 'good' : 'neutral'} hint={!fresh ? 'Not known now' : makers.data ? `${some(working(allAgents), 'agent')}, ${some(working(allPrograms), 'program')}` : `${some(working(allAgents), 'agent')}. The programs are not known now`} />
          <Stat label="Written" value={made?.write.toLocaleString() ?? '?'} hint={made ? `${made.translate.toLocaleString()} translated` : undefined} />
          <Stat label="Checked" value={made?.check.toLocaleString() ?? '?'} hint="Each several times" />
          <Stat label="Failed jobs" value={work.data?.failed.toLocaleString() ?? '?'} tone={work.data?.failed ? 'attention' : 'neutral'} hint={!makers.data ? 'The programs are not known now' : [stopped && `${some(stopped, 'agent')} stopped`, look && `${some(look, 'program')} to look at`].filter(Boolean).join(', ') || 'Nobody is stopped'} />
        </Panel>
      </section>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-2 font-medium text-slate-900">
          Who works for
          <select value={only?.key ?? ''} onChange={(e) => onGame(e.target.value || null)} className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-normal text-slate-900 focus-visible:outline-2 focus-visible:outline-brand">
            <option value="">every game</option>
            {[...games].sort((a, b) => a.name.localeCompare(b.name)).map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
          </select>
        </label>
        {only && (
          <p role="status" className="text-slate-600">
            {shownAgents.length} of {some(allAgents.length, 'agent')}, {shownPrograms.length} of {some(allPrograms.length, 'program')}.{' '}
            <button type="button" onClick={() => onGame(null)} className="font-medium text-sky-700 hover:underline">Show everyone</button>
          </p>
        )}
      </div>

      <section aria-labelledby="team-agents" className="space-y-5">
        <div>
          <h2 id="team-agents" className="font-display text-xl font-semibold text-slate-950">Agents</h2>
          <p className="text-sm text-slate-600">They think with AI. From top to bottom is the way a question goes.</p>
        </div>
        {agents.length === 0 && <EmptyState>No agent works for this game. Programs or people make its content.</EmptyState>}
        <div className="space-y-8">
          {agents.map((g, i) => (
            <Stage key={g.key} group={g} step={i + 1} last={i === agents.length - 1}>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] gap-3">
                {g.workers.map((w) => <li key={w.id}><AgentCard w={w} now={now} games={games} switches={switches} onOpen={onOpen} /></li>)}
              </ul>
            </Stage>
          ))}
        </div>
      </section>

      <section aria-labelledby="team-programs" className="space-y-5">
        <div>
          <h2 id="team-programs" className="font-display text-xl font-semibold text-slate-950">Programs</h2>
          <p className="text-sm text-slate-600">They follow fixed rules. Only the few with a badge use AI.</p>
        </div>
        {!makers.data ? <EmptyState>The programs could not be loaded.</EmptyState> : programs.length === 0 && <EmptyState>No program works for this game.</EmptyState>}
        <div className="space-y-8">
          {programs.map((g) => <Stage key={g.key} group={g}><Programs group={g} now={now} switches={switches} onOpen={onOpen} /></Stage>)}
        </div>
        {!only && team.copies > 0 && <p className="text-[13px] text-slate-600">{some(team.copies, 'more program')} only {team.copies === 1 ? 'does' : 'do'} the same for our test games. The page All switches has every one.</p>}
      </section>

      <AgentPanel worker={[...allAgents, ...allPrograms].find((w) => w.id === open) ?? null} games={games} now={now} onClose={() => onOpen(null)} />
      {dialog}
    </div>
  );
}

/** Football data → What keeps it fresh: the programs that fill it, with the lists of right answers made from it. */
export function FactsPrograms({ data, agent, onAgent }: { data: HarnessOverview; agent: string | null; onAgent: (id: string | null) => void }) {
  const { team, now, games, pending } = useTeam(data);
  const { switches, dialog } = useSwitches();
  if (pending) return <div className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" /> Loading…</div>;
  const groups = team.programs.filter((g) => g.key === 'facts' || g.key === 'answers');
  return (
    <div className="space-y-8">
      {groups.length === 0 && <EmptyState>The programs could not be loaded.</EmptyState>}
      {groups.map((g) => <Stage key={g.key} group={g}><Programs group={g} now={now} switches={switches} onOpen={onAgent} /></Stage>)}
      <FactsChecks />
      <AgentPanel worker={everybody(groups).find((w) => w.id === agent) ?? null} games={games} now={now} onClose={() => onAgent(null)} />
      {dialog}
    </div>
  );
}
