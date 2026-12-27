'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useDecideDoubt, useDoubtChecker, useSetHarnessPolicy } from '@/hooks/use-harness';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessDoubtCheck, HarnessDoubtChecker, HarnessDoubtRow } from '@/types';
import { modelName } from '../agents-ui';
import { EmptyState, errorMessage, LoadErrorState, Panel, RefreshErrorBanner, Section, Stat } from '../hq-ui';
import { AskDialog, type Ask } from './question-checker';

// HQ → Content → Doubt Checker: what the Quality Reader found untrue is looked up on the web by two AIs of different makers.
// Both "fine" closes it, one mistake both name and prove repairs it or takes it out, and what they cannot settle waits here for a person.

const n = (v: number) => v.toLocaleString('en-US');
const SAYS = { fine: ['fine', 'text-emerald-800'], wrong: ['wrong', 'text-red-700'], unsure: ['could not find out', 'text-slate-700'] } as const;
const PER_DAY = [5, 10, 20, 35, 60, 100];
type Action = 'fine' | 'out' | 'undo';

/** Pure: where a doubt stands, in one sentence. */
export function standing({ state, round, by, note }: Pick<HarnessDoubtCheck, 'state' | 'round' | 'by' | 'note'>): string {
  switch (state) {
    case 'checking': return round > 1 ? 'The first look did not settle it, so both AIs look it up once more.' : 'Two AIs are looking it up.';
    case 'wrong': return note && !note.startsWith('Both AIs') ? note : 'It is wrong, and it is being put right.';
    case 'person': return `A person has to decide. ${note}`.trim();
    case 'fixed': return `It was wrong. ${note}`.trim();
    case 'fine': return by ? note : 'Both AIs looked it up and found nothing wrong.';
    default: return note;
  }
}

const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

/** What became of one doubt: what each AI said, with its pages, and what a person can do about it. `closed`: the question no longer shows its doubt. */
export function DoubtCheck({ check: c, closed = true }: { check: HarnessDoubtCheck; closed?: boolean }) {
  const decide = useDecideDoubt();
  const [ask, setAsk] = useState<Ask | null>(null);
  const go = (action: Action) => decide.mutate({ id: c.id, action }, {
    onSuccess: (r) => (action === 'out' && r.state !== 'fixed' ? toast.warning(r.note, { duration: 15_000 }) : toast.success(r.note)),
    onError: (e) => toast.error(errorMessage(e, 'Could not save it')),
  });
  // While they look, nobody is told what one of them said.
  const said = c.state === 'checking' ? [] : c.opinions.filter((o) => o.round === c.round);
  const busy = (action: Action) => decide.isPending && decide.variables.action === action && <Loader2 className="h-3.5 w-3.5 animate-spin" />;
  return (
    <div className="mt-1 space-y-1 border-l-2 border-slate-200 pl-3 text-[13px] leading-snug text-slate-700">
      {closed && <p className="text-slate-600">An AI editor thought: {c.doubt}</p>}
      <p className={cn('font-medium', c.state === 'person' ? 'text-amber-800' : 'text-slate-900')}>{standing(c)}</p>
      {said.map((o, i) => (
        <p key={i}>
          <span className="font-semibold text-slate-900">{modelName(o.model)}: <span className={SAYS[o.verdict][1]}>{SAYS[o.verdict][0]}.</span></span> {o.why}{o.right && ` Right: ${o.right}`}
          {o.links.map((l) => <a key={l.url} href={l.url} title={l.says || undefined} target="_blank" rel="noreferrer" className="ml-2 text-sky-700 underline decoration-sky-300 underline-offset-2 hover:decoration-sky-700">{host(l.url)}</a>)}
        </p>
      ))}
      {(c.state === 'person' || c.state === 'maker' || c.canUndo) && (
        <div className="flex flex-wrap gap-2 pt-1">
          {(c.state === 'person' || c.state === 'maker') && <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => go('fine')}>{busy('fine')}It is fine</Button>}
          {c.canOut && <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => setAsk({ title: 'Is it wrong?', text: 'It is put right where a program can do that. Else it leaves the game, or its day is made again. You can undo it here.', yes: 'It is wrong', go: () => go('out') })}>{busy('out')}It is wrong</Button>}
          {c.canUndo && <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => setAsk({ title: 'Put it back as it was?', text: 'Players get it again exactly as it was before, and this doubt is closed. If somebody has changed it since, nothing happens.', yes: 'Put back', go: () => go('undo') })}>{busy('undo')}Undo</Button>}
        </div>
      )}
      <AskDialog ask={ask} onClose={() => setAsk(null)} />
    </div>
  );
}

function Rows({ rows, all }: { rows: readonly HarnessDoubtRow[]; all: number }) {
  const [shown, setShown] = useState(20);
  if (rows.length === 0) return <EmptyState>None.</EmptyState>;
  return (
    <>
      <Panel className="overflow-hidden">
        {rows.slice(0, shown).map((r) => (
          <div key={r.id} className="border-b border-slate-100 px-4 py-3 text-sm last:border-b-0">
            <p className="font-semibold text-slate-950">{r.title}</p>
            <p className="text-[13px] text-slate-600">{[r.name, r.shelf === 'days' || r.shelf === 'show' ? r.item.slice(0, 10) : '', formatTbilisi(r.at)].filter(Boolean).join(' · ')}</p>
            <DoubtCheck check={r} />
          </div>
        ))}
      </Panel>
      {rows.length > shown ? <Button variant="outline" size="sm" onClick={() => setShown(shown + 40)}>Show more ({n(rows.length - shown)} left)</Button> : all > rows.length && <p className="text-[13px] text-slate-600">{n(rows.length)} of {n(all)} shown.</p>}
    </>
  );
}

export function DoubtCheckerView({ data, busy, onPolicy }: { data: HarnessDoubtChecker; busy: boolean; onPolicy: (key: 'on' | 'per_day', value: unknown) => void }) {
  const { counts: c } = data;
  const asleep = data.on && data.agents < 2;
  const open = c.waiting + c.checking;
  return (
    <div className="space-y-8">
      <Panel className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4">
        <div className="min-w-64 flex-1">
          <p className="text-base font-semibold text-slate-950">{!data.on ? 'Off' : asleep ? 'On, but nothing starts' : 'On'}</p>
          {asleep && <p role="alert" className="mt-0.5 text-sm text-red-700">One of its two agents is paused. Switch it on under Agents.</p>}
          <p className="mt-0.5 max-w-2xl text-sm text-slate-600">
            When the Quality Reader finds something that looks untrue, two AIs of different makers look it up on the web, and neither is told what the other said. When both say it is fine, the doubt is closed. (If one maker cannot answer, two AIs of the other may close a doubt, but they never change anything.) When both makers name the same mistake, and our program finds the right name or year on their pages, it is put right or leaves the game. A small number or a score always goes to a person. Otherwise both look once more, and what is still open after that goes to a person.
          </p>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">You can undo here what it changed, unless somebody has changed the question since. A day that was made again can be undone until two days before it is played. It never changes a day that was played, today or tomorrow, it deletes nothing, and it takes nothing out of a game that would have too few left. Sky Shot questions, goals and the Monday show are only corrected by a person.{data.leftOut?.length ? ` Not checked, because the Play page does not show them: ${data.leftOut.join(', ')}. The partner’s games are checked.` : ''}</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            A day
            <select className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm" value={data.perDay} disabled={busy} onChange={(e) => onPolicy('per_day', Number(e.target.value))}>
              {[...new Set([...PER_DAY, data.perDay])].sort((a, b) => a - b).map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <Button variant={data.on ? 'outline' : 'default'} disabled={busy} onClick={() => onPolicy('on', !data.on)}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}{data.on ? 'Switch off' : 'Switch on'}
          </Button>
        </div>
      </Panel>

      <Panel className="grid grid-cols-2 divide-x divide-slate-100 sm:grid-cols-4">
        <Stat label={data.on ? 'To look up' : 'Nobody checks'} value={n(open)} hint={data.on ? `${n(c.checking)} now, up to ${n(data.perDay)} a day` : 'It is switched off'} />
        <Stat label="For a person" value={n(c.person)} hint={c.maker ? `${n(c.maker)} more ${c.maker === 1 ? 'is' : 'are'} with the Darts maker` : 'The AIs could not settle them'} tone={c.person ? 'attention' : 'neutral'} />
        <Stat label="Nothing wrong" value={n(c.fine)} hint="Doubts that were closed" />
        <Stat label="Put right" value={n(c.fixed)} hint={c.late ? `${n(c.late)} came too late, their day had begun` : 'Repaired or taken out'} />
      </Panel>

      <Section title="A person has to decide" description="The two AIs do not agree, or no program can change it."><Rows rows={data.person} all={c.person} /></Section>
      {data.maker.length > 0 && <Section title="With the Darts maker" description="Both AIs call the board wrong. The Darts maker corrects the numbers and makes it again. When fewer than three days are left, a person decides."><Rows rows={data.maker} all={c.maker} /></Section>}
      <Section title="What it did" description="The newest first. The last 500 changes stay here to be undone."><Rows rows={data.done} all={c.fine + c.fixed + c.late} /></Section>
    </div>
  );
}

export function DoubtCheckerPage() {
  const { data, error, refetch } = useDoubtChecker();
  const policy = useSetHarnessPolicy();
  if (!data) return error ? <LoadErrorState error={error} fallback="Could not load the Doubt Checker" onRetry={() => void refetch()} /> : <div className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>;
  return (
    <div className="space-y-4">
      {error && <RefreshErrorBanner />}
      <DoubtCheckerView data={data} busy={policy.isPending} onPolicy={(key, value) => policy.mutate({ key: `doubts.${key}`, value }, { onError: (e) => toast.error(errorMessage(e, 'Could not switch it')) })} />
    </div>
  );
}
