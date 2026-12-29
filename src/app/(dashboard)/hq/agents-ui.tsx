'use client';

import { useHqClock } from '@/hooks';
import { agentsOf, atWork, departmentOfAgent } from '@/lib/hq-agents';
import { DEPARTMENT_LOOK } from '@/lib/hq-departments';
import { formatRelative } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessAgent, HqDepartmentKey } from '@/types';
import { EmptyState, Section } from './hq-ui';

// Agent cards, the same on a department's page and on the company-wide Agents
// page, live from the harness.

/** "Claude Opus", "GPT": which AI an agent runs on, without the version string. */
export function modelName(model: string): string {
  if (model.startsWith('claude-')) {
    const family = model.split('-')[1] ?? '';
    return `Claude ${family.charAt(0).toUpperCase()}${family.slice(1)}`;
  }
  return model.startsWith('gpt') ? 'GPT' : model;
}

/** `allPaused`: the pause switch for every agent is on, whatever this agent's own switch says. */
export function RunningAgent({ a, now, allPaused = false }: { a: HarnessAgent; now: number; allPaused?: boolean }) {
  const look = DEPARTMENT_LOOK[agentDepartment(a)];
  const paused = allPaused || a.status !== 'active';
  return (
    <article className="hq-card flex flex-col gap-2 p-4" aria-label={a.name}>
      <div className="flex items-start gap-3">
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl font-display text-sm font-semibold', look.tint)} aria-hidden>
          {initials(a.name)}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-[15px] font-semibold tracking-tight text-slate-950">{a.name}</h3>
          <p className="text-[12px] text-slate-500">
            {modelName(a.model)}
            {a.altModel ? `, then ${modelName(a.altModel)}` : ''}
          </p>
        </div>
        <span className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-medium', paused ? 'bg-amber-50 text-amber-800' : 'bg-brand-soft text-brand-deep')}>
          {!paused && <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden />}
          {paused ? 'Paused' : 'Running'}
        </span>
      </div>
      <p className="text-[13px] leading-relaxed text-slate-600">{a.description}</p>
      <p className="mt-auto pt-1 text-[12px] tabular-nums text-slate-500">
        {a.runsToday.toLocaleString()} {a.runsToday === 1 ? 'run' : 'runs'} today
        {a.lastRunAt ? ` · last ${formatRelative(a.lastRunAt, now)}` : ' · has not run yet'}
      </p>
    </article>
  );
}

/** A department's agents. */
export function AgentRoster({ department, agents, loading, allPaused = false }: { department: HqDepartmentKey; agents: HarnessAgent[] | undefined; loading?: boolean; allPaused?: boolean }) {
  const now = useHqClock().getTime();
  const team = agentsOf(department, agents);
  return (
    <Section
      title="Agents at work"
      count={atWork(team, allPaused).on}
      description={allPaused ? 'Every agent is paused right now. Nothing new starts until someone switches them on in Content.' : "Their names, what they run on and today's work come live from HQ."}
    >
      {team.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {team.map((a) => (
            <RunningAgent key={a.slug} a={a} now={now} allPaused={allPaused} />
          ))}
        </div>
      ) : (
        <EmptyState>{loading ? 'Checking which agents are running…' : 'No agent works for this department yet.'}</EmptyState>
      )}
    </Section>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function agentDepartment(a: HarnessAgent): HqDepartmentKey {
  return departmentOfAgent(a.slug);
}
