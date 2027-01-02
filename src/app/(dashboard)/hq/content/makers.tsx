'use client';

import { useState } from 'react';
import { ChevronDown, Loader2, Play } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useHarnessFootballSummary, useHarnessMakers, useHqClock, useRunMaker, useSwitchAgent, useSwitchMaker } from '@/hooks';
import { formatRelative, formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessAgent, HarnessMaker, HarnessMakerState } from '@/types';
import { errorMessage, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../hq-ui';
import { modelName } from '../agents-ui';
import { Watch } from './football';
import { healsNow } from './heal';

// HQ → Content → Live map → Makers: everything that makes, checks or loads game content, HQ's agents and the timers
// and loops outside them, each with a switch, what it is, and what it did last.

const HOST: Record<HarnessMaker['host'], [string, string]> = {
  server: ['On the HQ server', 'Beside the agents, with a program of their own.'],
  facts: ['On the football database computer', 'Timers that fill the football database and keep Tic Tac Toe up to date.'],
  desk: ["On a person's computer", 'They stop when that computer sleeps. They should move to the football database computer.'],
  game: ['Inside the game server', 'Part of the game itself.'],
  hand: ['Started by a person', 'Nothing to switch: no content comes until somebody runs them.'],
};
const HOSTS = ['server', 'facts', 'desk', 'game', 'hand'] as const;

/** Pure: built, and waiting for a person's yes. It has no working switch yet. */
export const isWaiting = (m: HarnessMaker): boolean => Boolean(m.waits) && !m.connected && m.state === 'silent';
/** Nothing to switch: a person runs it, or it was never started. */
export const noSwitch = (m: HarnessMaker): boolean => m.control === 'none' || isWaiting(m);
/** Its switch does nothing: a setting elsewhere, or its machine, does not listen to HQ. */
export const switchDead = (m: HarnessMaker): boolean => m.control === 'own' || !m.connected;
const neverEnded = (m: HarnessMaker) => Boolean(m.startedAt && (!m.finishedAt || m.startedAt > m.finishedAt));

/** Pure: a maker's state in a few words, and how it looks. */
export function stateOf(m: HarnessMaker, now: number): { text: string; tone: 'good' | 'bad' | 'warn' | 'quiet' | 'live' } {
  const ago = (iso: string | null) => (iso ? formatRelative(iso, now) : '');
  const words: Record<HarnessMakerState, [string, 'good' | 'bad' | 'warn' | 'quiet' | 'live']> = {
    running: [`Running, started ${ago(m.startedAt)}`, 'live'],
    asked: ['Starting', 'live'],
    ok: [`Worked ${ago(m.finishedAt ?? m.seenAt)}`, 'good'],
    nothing: [`Ran ${ago(m.finishedAt)}, brought nothing`, 'warn'],
    failed: healsNow(m, now) ? [`Failed ${ago(m.finishedAt)}, tries again by itself`, 'warn'] : [neverEnded(m) ? `Started ${ago(m.startedAt)}, never finished` : `Failed ${ago(m.finishedAt)}`, 'bad'],
    late: [`Silent since ${ago(m.seenAt)}`, 'bad'],
    off: [neverEnded(m) ? 'Switched off, may still be running' : 'Switched off', neverEnded(m) ? 'warn' : 'quiet'],
    silent: [isWaiting(m) ? 'Built, not started yet' : m.connected ? 'Has not run yet' : m.host === 'game' ? 'Switched off by a programmer' : 'Not connected to HQ yet', 'quiet'],
    hand: ['By hand', 'quiet'],
  };
  const [text, tone] = words[m.state] ?? [m.state, 'quiet'];
  return { text, tone };
}

/** Pure: makers a person should look at, the worst first. */
export const needLook = (makers: readonly HarnessMaker[]): HarnessMaker[] => {
  const rank: Partial<Record<HarnessMakerState, number>> = { failed: 0, late: 1, nothing: 2 };
  return makers.filter((m) => rank[m.state] !== undefined).sort((a, b) => Number(b.live) - Number(a.live) || rank[a.state]! - rank[b.state]!);
};

const DOT = { good: 'bg-emerald-500', bad: 'bg-red-500', warn: 'bg-amber-500', quiet: 'bg-slate-300', live: 'bg-emerald-500 animate-pulse' } as const;
const TEXT = { good: 'text-slate-600', bad: 'text-red-700', warn: 'text-amber-800', quiet: 'text-slate-500', live: 'text-emerald-700' } as const;
const RUN = { ok: 'bg-emerald-400', failed: 'bg-red-500', nothing: 'bg-amber-400' } as const;

export function Toggle({ on, busy, disabled, label, onChange, dark }: { on: boolean; busy?: boolean; disabled?: boolean; label: string; onChange: (on: boolean) => void; /** On the dark board. */ dark?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled || busy}
      onClick={() => onChange(!on)}
      className={cn(
        'relative h-5 w-9 shrink-0 rounded-full transition-colors before:absolute before:-inset-x-1 before:-inset-y-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed',
        dark ? (on ? 'bg-emerald-500' : 'bg-transparent ring-1 ring-inset ring-white/40') : on ? 'bg-emerald-600' : 'bg-slate-300',
        disabled && 'opacity-35',
        busy && 'opacity-60'
      )}
    >
      <span className={cn('absolute top-0.5 h-4 w-4 rounded-full transition-[left]', on || !dark ? 'bg-white' : 'bg-white/50', on ? 'left-[1.125rem]' : 'left-0.5')} aria-hidden />
    </button>
  );
}

export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 text-slate-800">{children}</dd>
    </div>
  );
}

export interface MakerActions {
  /** The ones whose change is on its way: there can be several. */
  busy: ReadonlySet<string>;
  onSwitch: (m: HarnessMaker, on: boolean) => void;
  onRun: (m: HarnessMaker) => void;
}

/** The button that starts it now, or why it has none. */
export function RunNow({ m, busy, onRun }: { m: HarnessMaker } & Pick<MakerActions, 'busy' | 'onRun'>) {
  const canStart = m.canRun && m.isOn && m.connected && !['running', 'asked'].includes(m.state);
  return (
    <>
      {isWaiting(m) && <p className="text-slate-600">It is ready, and starts only after your yes.</p>}
      {m.control === 'switch' && !m.connected && !isWaiting(m) && <p className="text-slate-600">{m.host === 'game' ? 'A setting of the game server keeps it off, so the switch does nothing.' : 'Its machine does not ask HQ yet, so the switch cannot stop it.'}</p>}
      {m.control === 'own' && <p className="text-slate-600">It has a switch of its own, outside this page.</p>}
      {m.canRun && !isWaiting(m) && (
        <Button size="sm" variant="outline" disabled={!canStart || busy.has(m.id)} onClick={() => onRun(m)}>
          {busy.has(m.id) || m.state === 'asked' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Play className="mr-1.5 h-3.5 w-3.5" />}
          {m.state === 'running' ? 'Running' : m.state === 'asked' ? 'Starting' : 'Run now'}
        </Button>
      )}
    </>
  );
}

export function MakerRow({ m, now, busy, onSwitch, onRun, startOpen = false }: { m: HarnessMaker; now: number; startOpen?: boolean } & MakerActions) {
  const [open, setOpen] = useState(startOpen);
  const s = stateOf(m, now);
  const runs = m.runs.slice(0, 10).reverse();
  return (
    <div className="border-b border-slate-100 last:border-b-0">
      <div className="flex items-center gap-3 px-4 py-2.5">
        {noSwitch(m) ? (
          <span className="w-9 shrink-0" aria-hidden />
        ) : (
          <Toggle on={m.isOn} busy={busy.has(m.id)} disabled={switchDead(m)} label={`${m.name}: ${m.isOn ? 'on' : 'off'}`} onChange={(on) => onSwitch(m, on)} />
        )}
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className={cn('truncate text-sm font-semibold', m.isOn ? 'text-slate-950' : 'text-slate-500')}>{m.name}</span>
              {m.live && <span className="shrink-0 text-[12px] text-slate-500">changes the live game</span>}
            </span>
            <span className="block truncate text-[13px] text-slate-600">{m.says && s.tone !== 'good' ? m.says : m.what}</span>
          </span>
          <span className="hidden w-[6.5rem] shrink-0 items-center justify-end gap-[3px] md:flex" role="img" aria-label={runs.length ? `Last ${runs.length} runs, ${runs.filter((r) => r.result === 'ok').length} worked` : 'No runs recorded'}>
            {runs.map((r) => (
              <span key={r.at} title={`${formatTbilisi(r.at)}${r.says ? `: ${r.says}` : ''}`} className={cn('h-4 w-[6px] rounded-[1px]', RUN[r.result])} />
            ))}
          </span>
          <span className={cn('flex w-[11.5rem] shrink-0 items-center gap-2 text-[13px] max-sm:w-auto', TEXT[s.tone])}>
            <span className={cn('h-2 w-2 shrink-0 rounded-full', DOT[s.tone])} aria-hidden />
            <span className="max-sm:hidden">{s.text}</span>
          </span>
          <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      </div>
      {open && (
        <div className="space-y-3 pb-4 pl-16 pr-4 text-[13px] leading-relaxed max-sm:pl-4">
          <dl className="max-w-3xl space-y-1">
            <Fact label="What it does">{m.what}</Fact>
            <Fact label="Why">{m.why}</Fact>
            <Fact label="Games">{m.games}</Fact>
            <Fact label="When">{m.when}</Fact>
            <Fact label="Changes">{m.writes}</Fact>
            <Fact label="AI cost">{m.ai ?? 'None. No AI is involved.'}</Fact>
            <Fact label={m.host === 'hand' ? 'If nobody runs it' : 'Can be off for'}>{m.offFor}</Fact>
            {m.says && <Fact label="Last words">{m.says}</Fact>}
            {m.lastOkAt && m.state !== 'ok' && <Fact label="Last worked">{formatTbilisi(m.lastOkAt)}</Fact>}
            {m.switchedAt && <Fact label="Last switched">{`${m.switchedBy ?? 'Somebody'}, ${formatTbilisi(m.switchedAt)}`}</Fact>}
          </dl>
          <RunNow m={m} busy={busy} onRun={onRun} />
        </div>
      )}
    </div>
  );
}

function AgentRow({ a, now, allPaused, busy, onSwitch }: { a: HarnessAgent; now: number; allPaused: boolean; busy: boolean; onSwitch: (a: HarnessAgent, on: boolean) => void }) {
  const on = a.status === 'active';
  return (
    <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-2.5 last:border-b-0">
      <Toggle on={on} busy={busy} label={`${a.name}: ${on ? 'on' : 'off'}`} onChange={(v) => onSwitch(a, v)} />
      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-sm font-semibold', on ? 'text-slate-950' : 'text-slate-500')}>{a.name}</p>
        <p className="truncate text-[13px] text-slate-600">{a.description}</p>
      </div>
      <span className="hidden w-[6.5rem] shrink-0 text-right text-[13px] text-slate-500 md:block">{modelName(a.model)}</span>
      <span className="w-[13rem] shrink-0 text-[13px] tabular-nums text-slate-600 max-sm:hidden">
        {!on ? 'Switched off' : allPaused ? 'All agents are paused' : `${a.runsToday} ${a.runsToday === 1 ? 'run' : 'runs'} today${a.lastRunAt ? `, last ${formatRelative(a.lastRunAt, now)}` : ''}`}
      </span>
    </div>
  );
}

/** Switching off something that changes the live game is asked twice, with what players will notice. */
export function OffDialog({ m, onClose, onOff }: { m: HarnessMaker | null; onClose: () => void; onOff: (m: HarnessMaker) => void }) {
  return (
    <Dialog open={m !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Switch off {m?.name}?</DialogTitle>
          <DialogDescription>
            It changes the live game. It can be off for: {m?.offFor} {m?.state === 'running' ? 'The run in progress ends by itself; no new one starts.' : ''}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Keep it on
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (m) onOff(m);
              onClose();
            }}
          >
            Switch off
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Several changes can be on their way at once: each keeps its own row busy and says how it ended. */
function useEach() {
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const go = (id: string, work: Promise<unknown>, done: string, failed: string) => {
    setBusy((b) => new Set(b).add(id));
    work.then(() => toast.success(done), (e: unknown) => toast.error(errorMessage(e, failed))).finally(() => setBusy((b) => new Set([...b].filter((x) => x !== id))));
  };
  return { busy, go };
}

/** The buttons, wherever makers are shown: the list and the map's panel. */
export function useMakerActions(): MakerActions & { dialog: React.ReactNode } {
  const change = useSwitchMaker();
  const run = useRunMaker();
  const [asking, setAsking] = useState<HarnessMaker | null>(null);
  const { busy, go } = useEach();
  const set = (m: HarnessMaker, on: boolean) => go(m.id, change.mutateAsync({ id: m.id, on }), `${m.name} is ${on ? 'on' : 'off'}`, 'Could not change the switch');
  return {
    busy,
    onSwitch: (m, on) => (!on && m.live ? setAsking(m) : set(m, on)),
    onRun: (m) => go(m.id, run.mutateAsync(m.id), `${m.name} starts within a minute`, 'Could not start it'),
    dialog: <OffDialog m={asking} onClose={() => setAsking(null)} onOff={(m) => set(m, false)} />,
  };
}

/** The switch of an agent, wherever agents are shown. */
export function useAgentSwitch(): { busy: ReadonlySet<string>; onAgent: (a: HarnessAgent, on: boolean) => void } {
  const agent = useSwitchAgent();
  const { busy, go } = useEach();
  return { busy, onAgent: (a, on) => go(a.slug, agent.mutateAsync({ slug: a.slug, on }), `${a.name} is ${on ? 'on' : 'off'}`, 'Could not change the switch') };
}

export function MakersView({ makers, agents, allPaused, now, actions, agentBusy, onAgent }: { makers: HarnessMaker[]; agents: HarnessAgent[]; allPaused: boolean; now: number; actions: MakerActions; agentBusy: ReadonlySet<string>; onAgent: (a: HarnessAgent, on: boolean) => void }) {
  const look = needLook(makers);
  const waiting = makers.filter(isWaiting);
  const looked = new Set([...look, ...waiting].map((m) => m.id));
  const row = (m: HarnessMaker) => <MakerRow key={m.id} m={m} now={now} busy={actions.busy} onSwitch={actions.onSwitch} onRun={actions.onRun} />;
  return (
    <div className="space-y-8">
      {look.length > 0 && (
        <Section title="Needs a look" count={look.length} countTone="attention" description="They failed, went silent, or ran and brought nothing in.">
          <Panel className="overflow-hidden">{look.map(row)}</Panel>
        </Section>
      )}
      {waiting.length > 0 && (
        <Section title="Waits for your yes" count={waiting.length} description="They are ready. None of them runs by itself yet.">
          <Panel className="overflow-hidden">{waiting.map(row)}</Panel>
        </Section>
      )}
      <Section title="HQ agents" count={agents.length} description="Off means no new job. The job it is on is finished first.">
        <Panel className="overflow-hidden">
          {agents.map((a) => (
            <AgentRow key={a.slug} a={a} now={now} allPaused={allPaused} busy={agentBusy.has(a.slug)} onSwitch={onAgent} />
          ))}
        </Panel>
      </Section>
      {HOSTS.map((h) => {
        const mine = makers.filter((m) => m.host === h && !looked.has(m.id));
        return mine.length ? (
          <Section key={h} title={HOST[h][0]} count={mine.length} description={HOST[h][1]}>
            <Panel className="overflow-hidden">{mine.map(row)}</Panel>
          </Section>
        ) : null;
      })}
    </div>
  );
}

export function Makers({ agents, allPaused }: { agents: HarnessAgent[]; allPaused: boolean }) {
  const { data, error, refetch } = useHarnessMakers();
  const clock = useHqClock(10_000).getTime();
  const { dialog, ...actions } = useMakerActions();
  const agentSwitch = useAgentSwitch();
  const watch = useHarnessFootballSummary().data?.check;
  if (!data) {
    return error ? (
      <LoadErrorState error={error} fallback="Could not load the makers" onRetry={() => void refetch()} />
    ) : (
      <div className="flex items-center gap-2 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );
  }
  return (
    <div className="space-y-8">
      {error && <RefreshErrorBanner />}
      {watch && watch.watch.length > 0 && <Watch jobs={watch.watch} at={watch.at} />}
      <MakersView
        makers={data.makers}
        agents={agents}
        allPaused={allPaused}
        now={clock}
        actions={actions}
        agentBusy={agentSwitch.busy}
        onAgent={agentSwitch.onAgent}
      />
      {dialog}
    </div>
  );
}
