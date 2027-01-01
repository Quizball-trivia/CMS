'use client';

import { useState, type ReactNode } from 'react';
import { Loader2, Search } from 'lucide-react';
import { formatRelative, formatTbilisi } from '@/lib/hq-time';
import type { HarnessOverview } from '@/types';
import { EmptyState, Panel, RefreshErrorBanner } from '../hq-ui';
import { AgentPanel } from './agent-panel';
import { everybody, type Worker } from './agents-team';
import { Fold } from './fold';
import { n, some } from './numbers';
import { useSwitches } from './switches';
import { useHq } from './use-hq';
import { PageTop, type Tone, type TitlePart } from './top';
import { LightDot, WorkerLine, WorkerRow } from './way';
import { forPlayers, inOrder, lightOf, placeOf, type Light } from './way-plan';

// HQ → Content → Agents: everybody who makes, checks or translates what players are asked, in three groups: who needs
// you, who is at work, who rests. One line each; the switch is in the window of the agent.

export const WHO = [
  { key: 'all', label: 'All', note: '' },
  { key: 'needs', label: 'Broken', note: 'The last try failed' }, { key: 'now', label: 'At work now', note: 'At this minute' },
  { key: 'self', label: 'Work by themselves', note: 'Nobody has to start them' }, { key: 'hand', label: 'Started by a person', note: 'Do nothing by themselves' }, { key: 'silent', label: 'Do not tell HQ how it went', note: 'Look at what they made' },
  { key: 'off', label: 'Switched off', note: 'Do nothing until switched on' }, { key: 'yes', label: 'Waits for your yes', note: 'New, never started' },
  { key: 'gpt', label: 'Agents that use GPT', note: '' }, { key: 'claude', label: 'Agents that use Claude', note: '' },
] as const;
export type Who = (typeof WHO)[number]['key'];
/** Pure: does somebody belong under this filter? */
export function isWho(w: Worker, who: Who): boolean {
  if (who === 'all') return true;
  if (who === 'now' || who === 'needs') return lightOf(w) === (who === 'now' ? 'working' : 'needs');
  if (who === 'gpt' || who === 'claude') return w.agent?.status === 'active' && w.agent.provider === (who === 'gpt' ? 'codex' : 'claude');
  return placeOf(w) === who;
}
/** Pure: is anybody broken, how many are there, and what does a person have to do about them. */
export function teamSays(workers: readonly Worker[], paused = false, /** False: something about them could not be loaded, or is old. */ known = true): { tone: Tone; title: TitlePart[]; /** The rest of the count, small under the title. */ about: string; who: string; todo: string | null; go: Who | null } {
  const who = `${some(workers.length, 'agent')}`;
  const [broken, yes, off] = (['needs', 'yes', 'off'] as const).map((key) => workers.filter((w) => isWho(w, key)).length) as [number, number, number];
  const silent = workers.filter((w) => placeOf(w) === 'silent').length;
  const aside = [silent > 0 && `${silent} ${silent === 1 ? 'does' : 'do'} not tell HQ how it went`, off > 0 && `${off} ${off === 1 ? 'is' : 'are'} switched off`].filter(Boolean).join(', ');
  const calm = workers.length - silent - off - yes - broken;
  const fine = calm > 0 ? `No problems found in ${some(calm, 'agent')}.` : 'No problems found.';
  return {
    tone: broken > 0 ? 'bad' : paused || !known || workers.length === 0 ? 'off' : yes > 0 ? 'none' : 'good', who,
    title: broken > 0 ? [{ text: workers.length === 1 ? 'This agent is broken.' : `${broken} of ${workers.length} agents ${broken === 1 ? 'is' : 'are'} broken.`, bad: true }] : [{ text: paused ? 'Paused: agents that use AI start nothing new. The others may go on.' : workers.length === 0 ? 'No agents were returned.' : !known ? 'Not everything about the agents could be loaded.' : yes > 0 ? `${some(yes, 'agent')} ${yes === 1 ? 'waits' : 'wait'} for your approval.` : fine }],
    about: paused || !known || workers.length === 0 ? '' : [broken === 0 && yes > 0 && calm > 0 ? `No problems found in ${n(calm)} ${calm === 1 ? 'other' : 'others'}.` : '', aside && `${aside}.`].filter(Boolean).join(' '),
    todo: broken > 0 ? `look at the ${broken} that ${broken === 1 ? 'is' : 'are'} broken.` : null,
    go: broken > 0 ? 'needs' : yes > 0 ? 'yes' : null,
  };
}
const has = (w: Worker, q: string) => `${w.name} ${w.does} ${w.ai}`.toLowerCase().includes(q);
/** Pure: the three groups of the page. Everybody stands in exactly one. */
export function groupsOf(workers: readonly Worker[]): { needs: Worker[]; busy: Worker[]; rest: Worker[] } {
  const needs = workers.filter((w) => isWho(w, 'needs') || isWho(w, 'yes'));
  const busy = workers.filter((w) => !needs.includes(w) && isWho(w, 'now'));
  return { needs: inOrder(needs), busy: inOrder(busy), rest: inOrder(workers.filter((w) => !needs.includes(w) && !busy.includes(w))) };
}

export interface AgentsListProps { data: HarnessOverview; who: Who; onWho: (who: Who) => void; game: string | null; onGame: (game: string | null) => void; open: string | null; onOpen: (id: string | null) => void }

const GroupName = ({ id, title, n, light, forYou }: { id: string; title: string; n: number; light?: Light; /** A person has to do something: the same red number as on Today. */ forYou?: boolean }) => <h3 id={id} className="flex items-center gap-2.5 font-display text-base font-semibold text-slate-950">{light && <span className="flex" aria-hidden><LightDot light={light} /></span>}{title}{forYou && n > 0 ? <span className="min-w-5 rounded-full bg-red-600 px-1.5 text-center font-sans text-[12px] leading-5 tabular-nums text-white">{n}</span> : <span className="font-sans text-sm tabular-nums text-slate-600">{n}</span>}</h3>;
function Group({ none, children, ...name }: Parameters<typeof GroupName>[0] & { none: string; children: ReactNode }) {
  return <section aria-labelledby={name.id} className="space-y-2.5"><GroupName {...name} /><Panel className="overflow-hidden">{name.n > 0 ? <ul className="divide-y divide-slate-100">{children}</ul> : <p className="px-4 py-3 text-sm text-slate-700">{none}</p>}</Panel></section>;
}

export function AgentsList({ data, who, onWho, game, onGame, open, onOpen }: AgentsListProps) {
  const { flow, makers, work, now, fresh, team, games, pending } = useHq(data);
  const { switches, dialog } = useSwitches(games);
  const [text, setText] = useState('');
  if (pending) return <p className="flex min-h-[60vh] items-start gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />Loading…</p>;
  const everyone = [...everybody(team.agents), ...everybody(team.programs)];
  const only = games.find((g) => g.key === game);
  const mine = everyone.filter((w) => (only ? w.games.has(only.key) : forPlayers(w)));
  const hidden = only ? [] : everyone.filter((w) => !forPlayers(w));
  const q = text.trim().toLowerCase();
  const found = mine.filter((w) => isWho(w, who) && (!q || has(w, q)));
  const row = { games, ago: (iso: string) => formatRelative(iso, now), now, switches, onOpen };
  const says = teamSays(mine, data.settings.paused, Boolean(work.data && fresh && !flow.error && !makers.error && !work.error));
  const picked = who !== 'all' || q !== '';
  const { needs, busy, rest: all } = groupsOf(mine);
  const [rest, off, unseen] = [all.filter((w) => !isWho(w, 'off') && !isWho(w, 'silent')), all.filter((w) => isWho(w, 'off')), all.filter((w) => isWho(w, 'silent'))];
  const otherMain = rest.length + off.length;
  const otherTotal = otherMain + hidden.length;
  const line = (w: Worker) => <WorkerLine key={w.id} w={w} {...row} />;
  const needLine = (w: Worker) => <WorkerRow key={w.id} w={w} {...row} wide />;
  return (
    <div className="space-y-6">
      {!work.data ? <RefreshErrorBanner>What the agents do now could not be loaded.</RefreshErrorBanner>
        : !fresh ? <RefreshErrorBanner>Not live. The numbers are from {formatTbilisi(work.data.at)}. Trying again.</RefreshErrorBanner>
        : (flow.error || makers.error) && <RefreshErrorBanner />}
      <PageTop
        tone={says.tone} title={only ? [...says.title, { text: `For ${only.name}.` }] : says.title} about={says.about} todo={says.todo}
      />
      <div className="flex items-center gap-2">
        <select aria-label="Who works for" value={only?.key ?? ''} onChange={(e) => onGame(e.target.value || null)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-brand max-sm:w-32">
          <option value="">Every game</option>
          {[...games].sort((a, b) => a.name.localeCompare(b.name)).map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
        </select>
        <label className="relative block min-w-0 max-sm:flex-1 sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden />
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Find a name" aria-label="Find an agent" className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-brand" />
        </label>
      </div>
      {picked ? (
        <section aria-labelledby="found" className="space-y-3">
          <h3 id="found" role="status" className="flex flex-wrap items-baseline gap-x-3 font-display text-base font-semibold text-slate-950">{q ? `${some(found.length, 'name')} with “${text.trim()}”` : `${WHO.find((x) => x.key === who)!.label}: ${found.length}`}<button type="button" onClick={() => { setText(''); onWho('all'); }} className="min-h-9 rounded font-sans text-[13px] font-medium text-slate-950 underline decoration-slate-400 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-brand">Show all {mine.length}</button></h3>
          {found.length === 0 ? <EmptyState>{who === 'needs' ? 'Nobody is broken.' : who === 'now' ? 'Nobody is at work this minute.' : 'Nobody.'}</EmptyState> : <Panel className="overflow-hidden"><ul className="divide-y divide-slate-100">{inOrder(found).map(line)}</ul></Panel>}
        </section>
      ) : (
        <>
          <Group id="needs-you" title="Needs you" n={needs.length} forYou none="Nobody.">{needs.map(needLine)}</Group>
          <Group id="at-work" title="At work now" n={busy.length} light="working" none="Nobody this minute.">{busy.map(line)}</Group>
          {unseen.length > 0 && <Panel className="overflow-hidden"><Fold flat title={<>Results unknown: <span className="tabular-nums">{unseen.length}</span></>} says="So nobody here can say whether their last work succeeded"><ul className="divide-y divide-slate-100">{unseen.map(line)}</ul></Fold></Panel>}
          {otherTotal > 0 && (
            <Panel className="overflow-hidden">
              <Fold
                flat
                title={<>Other agents: <span className="tabular-nums">{otherMain || otherTotal}</span></>}
                says={[rest.length > 0 && `Waiting for work or started by a person: ${rest.length}`, off.length > 0 && `Switched off: ${off.length}`].filter(Boolean).join(' · ')}
              >
                {rest.length > 0 && (
                  <div>
                    <p className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-[12px] font-semibold text-slate-600">Waiting for work or started by a person ({rest.length})</p>
                    <ul className="divide-y divide-slate-100">{rest.map(line)}</ul>
                  </div>
                )}
                {off.length > 0 && (
                  <div className={rest.length > 0 ? 'border-t border-slate-200' : undefined}>
                    <p className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-[12px] font-semibold text-slate-600">Switched off ({off.length})</p>
                    <ul className="divide-y divide-slate-100">{off.map(line)}</ul>
                  </div>
                )}
                {hidden.length > 0 && (
                  <div className={rest.length + off.length > 0 ? 'border-t border-slate-200' : undefined}>
                    <p className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-[12px] font-semibold text-slate-600">For hidden or upcoming games ({hidden.length})</p>
                    <ul className="divide-y divide-slate-100">{inOrder(hidden).map(line)}</ul>
                  </div>
                )}
              </Fold>
            </Panel>
          )}
        </>
      )}
      <AgentPanel switches={switches} worker={everyone.find((w) => w.id === open) ?? null} games={games} now={now} onClose={() => onOpen(null)} />
      {dialog}
    </div>
  );
}
