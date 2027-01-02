'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useHarnessAgentLatest } from '@/hooks';
import { formatRelative, formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessAgentOutput, HarnessFlow, HarnessMaker } from '@/types';
import { EmptyState, LoadErrorState } from '../hq-ui';
import { agentName, gameName, STATE_WORD, type Worker, type WorkerState } from './agents-team';
import { Fact, noSwitch, RunNow, switchDead, Toggle, useAgentSwitch, useMakerActions } from './makers';
import { verdictWord } from './mark-does';
import { MarkItem } from './marks';
import { comesBack, leftOver } from './trouble';
import { sayMatch } from './say-match';
import { ToneMark, type Tone } from './top';
import { StopList, stopsWhat, type Switches } from './switches';

// One agent or program of HQ → Content → Who does what up close: what it does now, how it works, and the latest it made.

const LOOK: Record<WorkerState, { dot: string; ink: string }> = {
  working: { dot: 'bg-emerald-600 motion-safe:animate-pulse', ink: 'text-emerald-800' },
  waiting: { dot: 'bg-slate-400', ink: 'text-slate-600' },
  off: { dot: 'border border-slate-500 bg-white', ink: 'text-slate-600' },
  failed: { dot: 'bg-red-600', ink: 'text-red-700' },
  look: { dot: 'bg-slate-500', ink: 'text-slate-700' },
  unknown: { dot: 'border border-dashed border-slate-500 bg-white', ink: 'text-slate-600' },
  hand: { dot: 'border border-slate-500 bg-white', ink: 'text-slate-600' },
};
const BRAND: Record<Worker['brand'], string> = { claude: 'bg-orange-50 text-orange-900', gpt: 'bg-sky-50 text-sky-900', ai: 'bg-violet-50 text-violet-900', none: 'bg-slate-100 text-slate-700' };

export function StateWord({ state }: { state: WorkerState }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium', LOOK[state].ink)}>
      <span className={cn('h-2 w-2 rounded-full', LOOK[state].dot)} aria-hidden />
      {STATE_WORD[state]}
    </span>
  );
}
export function AiBadge({ w }: { w: Worker }) {
  return <span className={cn('inline-block rounded px-1.5 py-0.5 text-[12px] font-semibold', BRAND[w.brand])}>{w.ai}</span>;
}
/** These sentences say themselves where their questions are from. */
const SAYS_WHERE = /question bank|Kick Off|Monday show|players are asked/;
/** Pure: "Writing a puzzle, for Pistas". Work that says itself what it is about is left as it is. */
export const doingText = (job: Worker['now'][number], games: HarnessFlow['games']): string => {
  const game = gameName(job.game, games);
  return game && !SAYS_WHERE.test(job.doing) ? `${job.doing}, for ${game}` : job.doing;
};
/** The card takes the focus back when its panel closes. */
export const cardId = (id: string) => `worker-${id}`;

const Part = ({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) => (
  <section className="border-t border-slate-200 px-5 py-5 sm:px-6">
    <h3 className="font-display text-base font-semibold text-slate-950">{title}</h3>
    {note && <p className="text-[13px] text-slate-600">{note}</p>}
    <div className="mt-2.5">{children}</div>
  </section>
);

const TONE: Record<HarnessAgentOutput['tone'], string> = { good: 'bg-emerald-50 text-emerald-800', warn: 'bg-slate-100 text-slate-800', bad: 'bg-slate-200/80 text-slate-900', plain: 'bg-slate-100 text-slate-700' };
const LINES = 4;
function Output({ o, w, now, games }: { o: HarnessAgentOutput; /** Whose work it is: only a writer made the thing itself. */ w: Worker; now: number; games: HarnessFlow['games'] }) {
  const right = o.item.lines.filter((l) => l.mark === 'right');
  const lines = right.length ? right : o.item.lines;
  return (
    <li className="py-3.5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-slate-600">
        <span className={cn('rounded px-1.5 py-0.5 font-semibold', TONE[o.tone])}>{verdictWord(o.verdict)}</span>
        <time dateTime={o.at} title={formatTbilisi(o.at)} className="tabular-nums">{formatRelative(o.at, now)}</time>
        <span className="min-w-0">{[gameName(o.game, games), ...o.item.tags.slice(0, 2)].filter(Boolean).join(' · ')}</span>
      </div>
      <p className="mt-1.5 text-sm font-medium leading-snug text-slate-950 [overflow-wrap:anywhere]">{sayMatch(o.item.title)}</p>
      {lines.length > 0 && (
        <ul className={cn('mt-1 text-[13px] leading-snug [overflow-wrap:anywhere]', right.length ? 'text-emerald-800' : 'text-slate-700')}>
          {lines.slice(0, LINES).map((l, i) => <li key={i}>{right.length > 0 && <span className="text-slate-500">{i === 0 ? 'Answer: ' : ''}</span>}{sayMatch(l.text)}</li>)}
          {lines.length > LINES && <li className="text-slate-500">and {lines.length - LINES} more</li>}
        </ul>
      )}
      {o.why && <p className="mt-1 text-[13px] leading-snug text-slate-600 [overflow-wrap:anywhere]">{o.why}</p>}
      {o.shelf && o.game && <MarkItem game={o.game} shelf={o.shelf} item={o.item} maker={w.group === 'writes' ? w.name : ''} />}
    </li>
  );
}

function Outputs({ w, now, games }: { w: Worker; now: number; games: HarnessFlow['games'] }) {
  const { data, error, refetch } = useHarnessAgentLatest(w.id);
  if (!data) return error ? <LoadErrorState error={error} fallback="Could not load its latest work" onRetry={() => void refetch()} /> : <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" /> Loading…</p>;
  if (data.outputs.length === 0) return <EmptyState>Nothing to show yet.</EmptyState>;
  return <ul className="divide-y divide-slate-100">{data.outputs.map((o) => <Output key={o.id} o={o} w={w} now={now} games={games} />)}</ul>;
}

const RESULT = { ok: ['Worked', TONE.good], nothing: ['Found nothing new', TONE.warn], failed: ['Failed', TONE.bad] } as const;
function Runs({ m, now }: { m: HarnessMaker; now: number }) {
  if (m.runs.length === 0) return <EmptyState>{m.host === 'hand' ? 'HQ does not see what a person starts.' : 'It has not told HQ about a run yet.'}</EmptyState>;
  return (
    <ul className="divide-y divide-slate-100">
      {m.runs.slice(0, 10).map((r) => (
        <li key={r.at} className="py-2.5 text-[13px] first:pt-0">
          <span className={cn('mr-2.5 rounded px-1.5 py-0.5 text-[12px] font-semibold', RESULT[r.result][1])}>{RESULT[r.result][0]}</span>
          <time dateTime={r.at} title={formatTbilisi(r.at)} className="tabular-nums text-slate-600">{formatRelative(r.at, now)}</time>
          {r.says && <p className="mt-1 leading-snug text-slate-800 [overflow-wrap:anywhere]">{r.says}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Pure: is one agent or program all right, in one sentence. */
export function workerStand(w: Pick<Worker, 'state' | 'detail' | 'agent' | 'program' | 'failing' | 'heals'>): { tone: Tone; text: string } {
  const why = w.detail ? `${w.detail.replace(/\.$/, '')}.` : '';
  if (leftOver(w)) return { tone: 'off', text: `${leftOver(w)}. ${w.failing ?? ''}` };
  if (w.state === 'failed' && w.heals) return { tone: 'soon', text: `Its last try failed. ${why}` };
  if (w.state === 'failed') return comesBack(w) ? { tone: 'off', text: 'Its AI account is used up for now. It goes on by itself.' } : { tone: 'bad', text: `No. Its last try failed: ${why}` };
  if (w.state === 'off') return { tone: 'off', text: `It does nothing now. ${why}` };
  if (w.state === 'hand') return { tone: 'off', text: 'It works only when a person starts it.' };
  if (w.state === 'unknown') return { tone: 'off', text: `HQ cannot see. ${why}` };
  return { tone: 'good', text: w.state === 'working' ? 'Yes. It is at work now:' : w.state === 'look' ? `Yes, but the last time it found nothing new. ${why}` : `Yes. ${why}` };
}

function Body({ w, games, now, actions, agentSwitch, switches }: { w: Worker; games: HarnessFlow['games']; now: number; switches?: Switches; actions: ReturnType<typeof useMakerActions>; agentSwitch: ReturnType<typeof useAgentSwitch> }) {
  const { agent: a, program: m } = w;
  const stops = stopsWhat(w, games);
  const stand = workerStand(w);
  const on = a ? a.status === 'active' : Boolean(m?.isOn);
  return (
    <>
      <header className="px-5 pb-5 pt-5 sm:px-6">
        <SheetTitle className="pr-8 font-display text-xl font-semibold text-slate-950">{w.name}</SheetTitle>
        <SheetDescription className="mt-1 text-sm leading-snug text-slate-700">{w.does}</SheetDescription>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {!w.instead && <AiBadge w={w} />}
          {(a || (m && !noSwitch(m))) && (
            <span className="ml-auto flex items-center gap-2 text-[13px] text-slate-700">
              {on ? 'On' : 'Off'}
              {switches ? <Toggle on={on} busy={switches.busy(w)} disabled={m ? switchDead(m) : false} label={`${w.name}: ${on ? 'on' : 'off'}`} onChange={(v) => switches.onSwitch(w, v)} />
                : a ? <Toggle on={on} busy={agentSwitch.busy.has(a.slug)} label={`${w.name}: ${on ? 'on' : 'off'}`} onChange={(v) => agentSwitch.onAgent(a, v)} />
                : m && <Toggle on={on} busy={actions.busy.has(m.id)} disabled={switchDead(m)} label={`${w.name}: ${on ? 'on' : 'off'}`} onChange={(v) => actions.onSwitch(m, v)} />}
            </span>
          )}
        </div>
        {w.instead && <p className="mt-2 text-[13px] text-slate-700">It works with {w.instead}. When {w.instead} is busy or used up, it goes on with {w.ai}, as it did the last time.</p>}
      </header>

      <Part title="Is it all right?">
        <p className="mb-2 flex items-start gap-2 text-sm text-slate-900"><ToneMark tone={stand.tone} /><span className={cn('min-w-0 [overflow-wrap:anywhere]', stand.tone === 'bad' && 'font-medium text-red-700')}>{stand.text}</span></p>
        {w.now.length > 0 && (
          <ul className="space-y-1.5 text-sm text-slate-900">
            {w.now.map((j) => <li key={j.id} className="border-l-2 border-emerald-500 pl-2.5">{doingText(j, games)}{j.since && <span className="text-slate-600"> · started {formatRelative(j.since, now)}</span>}</li>)}
            {w.detail && <li className="text-[13px] text-slate-600">{w.detail}</li>}
          </ul>
        )}
        {a && !w.told && <p className="mt-2 text-[13px] text-slate-600">What it made in 24 hours is not known now.</p>}
        {a && w.told && <p className="mt-2 text-[13px] text-slate-600">In 24 hours: {[...w.made.map((x) => `${x.n.toLocaleString()} ${x.word}`), ...(w.failed ? [`${w.failed} failed and tried again`] : [])].join(', ') || 'nothing'}.</p>}
      </Part>

      {w.steps.length > 0 && (
        <Part title="What it does, step by step">
          <ol className="space-y-2.5">
            {w.steps.map((s, i) => (
              <li key={s} className="flex gap-3 text-sm leading-snug text-slate-800">
                <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold tabular-nums text-slate-700">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </Part>
      )}

      <Part title="Good to know">
        <dl className="space-y-1.5 text-[13px] leading-snug">
          {w.reads && <Fact label="It reads">{w.reads}</Fact>}
          <Fact label="Works for">{stops.where}</Fact>
          {w.checkedBy && <Fact label="Checked by">{w.checkedBy}</Fact>}
          {a && agentName(a.name) !== a.name && <Fact label="Also called">{a.name}, on other pages of HQ</Fact>}
          {m && <Fact label="Why">{m.why}</Fact>}
          {m && m.host === 'hand' && <Fact label="If nobody runs it">{m.offFor}</Fact>}
          {m && <Fact label="AI cost">{m.ai ?? 'None. No AI is involved.'}</Fact>}
          {m && m.live && <Fact label="Careful">It changes what players meet.</Fact>}
        </dl>
        {m && <div className="mt-3 space-y-2 text-[13px]"><RunNow m={m} busy={actions.busy} onRun={actions.onRun} /></div>}
      </Part>

      {(a || (m && m.host !== 'hand')) && <Part title="If it is switched off"><StopList stops={{ ...stops, where: '' }} /></Part>}

      {a && <Part title="Its latest work"><Outputs w={w} now={now} games={games} /></Part>}
      {m && <Part title="The last times it worked" note="In the program’s own words. It can count in another way than these pages do."><Runs m={m} now={now} /></Part>}
    </>
  );
}

export function AgentPanel({ worker, games, now, onClose, switches }: { worker: Worker | null; games: HarnessFlow['games']; now: number; onClose: () => void; /** The page's own switches, which ask before one stops. */ switches?: Switches }) {
  const actions = useMakerActions();
  const agentSwitch = useAgentSwitch();
  // The last one stays drawn while the panel slides out.
  const [last, setLast] = useState<Worker | null>(null);
  if (worker && worker !== last) setLast(worker);
  const w = worker ?? last;
  return (
    <>
      <Sheet open={worker !== null} onOpenChange={(open) => !open && onClose()}>
        <SheetContent
          className="w-full gap-0 overflow-y-auto bg-white p-0 data-[state=open]:duration-200 data-[state=closed]:duration-150 motion-reduce:data-[state=closed]:animate-none motion-reduce:data-[state=open]:animate-none sm:max-w-xl"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            // Its line may be folded away by now: then to the open step it belongs to.
            if (last) (document.getElementById(cardId(last.id)) ?? document.querySelector<HTMLElement>('[data-open-step]'))?.focus({ preventScroll: true });
          }}
        >
          {w && <Body key={w.id} w={w} games={games} now={now} actions={actions} agentSwitch={agentSwitch} switches={switches} />}
        </SheetContent>
      </Sheet>
      {actions.dialog}
    </>
  );
}
