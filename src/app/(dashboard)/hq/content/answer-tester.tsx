'use client';

import { useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAnswerFinds, useAnswerTester, useDecideFind, useSetHarnessPolicy } from '@/hooks/use-harness';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessAnswerFind, HarnessAnswerHunt, HarnessAnswerTester, HarnessAnswerTesterAgent } from '@/types';
import { EmptyState, errorMessage, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section, Stat } from '../hq-ui';

// HQ → Content → Answer Tester: every day an agent answers questions of every typing game without seeing our answers.
// What a game refuses and a second agent finds right goes into the game: a spelling by itself, a new answer by a person here.

const n = (v: number) => v.toLocaleString('en-US');

const CAUSE: Record<HarnessAnswerFind['cause'], string> = {
  spelling: 'The game does not know this spelling',
  missing: 'The answer is missing from our list',
  unknown_name: 'The game does not know this name',
  no_data: 'The game has no facts about this answer',
  not_on_list: 'Not in our full list: the list may be wrong',
  other_answer: 'Another answer than ours: the question may be wrong',
};
const SHOWS: ReadonlyArray<{ state: HarnessAnswerFind['state']; label: string }> = [
  { state: 'waiting', label: 'Right, but not in the game' },
  { state: 'added', label: 'Added' },
  { state: 'held', label: 'Kept out' },
  { state: 'undone', label: 'Taken out again' },
  { state: 'closed', label: 'Wrong or not proven' },
];

/** Pure: whether a program can write this find into its game, or its facts have to be corrected instead. */
export const canAdd = (find: Pick<HarnessAnswerFind, 'game' | 'forms' | 'cause'>, games: HarnessAnswerTester['games']) =>
  find.cause !== 'not_on_list' && (games.find((g) => g.id === find.game)?.adds ?? []).includes(find.forms.length ? 'spelling' : 'answer');

/** Pure: each game's last two weeks in one line, the ones that refused most right answers first. */
export function byGame(games: HarnessAnswerTester['games'], hunts: readonly HarnessAnswerHunt[]) {
  return games.map((g) => {
    const mine = hunts.filter((h) => h.game === g.id);
    const sum = (k: 'answers' | 'accepted' | 'right' | 'added') => mine.reduce((t, h) => t + (h.result?.[k] ?? 0), 0);
    return { ...g, last: mine[0] ?? null, questions: mine.reduce((t, h) => t + (h.step === 'failed' ? 0 : h.questions), 0), answers: sum('answers'), accepted: sum('accepted'), right: sum('right'), added: sum('added') };
  }).sort((a, b) => b.right - a.right || b.answers - a.answers);
}

/** Pure: how the last turn of a game went. */
export function lastTurn(hunt: HarnessAnswerHunt | null): { text: string; bad: boolean } {
  if (!hunt) return { text: 'No turn yet', bad: false };
  if (hunt.step === 'hunt') return { text: 'Answering now', bad: false };
  if (hunt.step === 'check') return { text: 'Being checked now', bad: false };
  if (hunt.step === 'done' && hunt.questions === 0) return { text: `Nothing new to ask, ${formatTbilisi(hunt.at)}`, bad: false };
  return hunt.step === 'failed' ? { text: `Came to nothing: ${hunt.error ?? 'no reason given'}`, bad: true } : { text: formatTbilisi(hunt.at), bad: false };
}

const hour = (h: number) => `${String(h).padStart(2, '0')}:00`;
const share = (v: number) => `${Math.round(100 * v)}%`;

/** Pure: what the Answer Tester does at this moment, in one line. */
export function nowDoing(d: Pick<HarnessAnswerTester, 'on' | 'at' | 'paused' | 'hours' | 'agents' | 'today' | 'games'>): { text: string; tone: 'work' | 'rest' | 'off' | 'bad' } {
  const working = d.agents.filter((a) => a.workingOn);
  if (working.length) return { text: `Working now: ${working.map((a) => a.workingOn).join(', ')}`, tone: 'work' };
  if (!d.on) return { text: 'Off', tone: 'off' };
  if (d.paused) return { text: 'On, but all agents are paused in HQ, so nothing starts', tone: 'bad' };
  const paused = d.agents.find((a) => !a.active);
  if (paused || d.agents.length < 2) return { text: `On, but ${paused?.name ?? 'an agent'} is paused, so nothing starts`, tone: 'bad' };
  const queued = d.agents.reduce((t, a) => t + a.queued, 0);
  if (queued) return { text: 'On, waiting for a free account', tone: 'rest' };
  if (d.today.games >= d.games.length) return { text: 'Done for today', tone: 'rest' };
  const h = (new Date(d.at).getUTCHours() + 4) % 24;
  return h < d.hours.from || h >= d.hours.until ? { text: `On, starts again at ${hour(d.hours.from)}`, tone: 'rest' } : { text: 'On, the next game starts within half an hour', tone: 'rest' };
}

function Agents({ agents }: { agents: readonly HarnessAnswerTesterAgent[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[56rem] text-left text-[13px]">
        <thead><tr className={cn(HQ_LABEL, 'border-b border-slate-100 [&>th]:whitespace-nowrap [&>th]:px-4 [&>th]:py-2.5')}><th>Agent</th><th>Now</th><th>Account</th><th>Account used</th><th className="text-right">Runs today</th><th className="text-right">Last run</th></tr></thead>
        <tbody>
          {agents.map((a) => (
            <tr key={a.slug} className="border-b border-slate-100 text-slate-700 last:border-b-0 [&>td]:px-4 [&>td]:py-2 [&>td]:tabular-nums">
              <td><span className="font-medium text-slate-950">{a.name}</span> <span className="text-slate-500">{a.model}</span></td>
              <td>{a.workingOn ? <span className="text-emerald-700">{a.workingOn}, since {formatTbilisi(a.since)}</span> : !a.active ? <span className="text-red-700">Paused</span> : a.queued ? `${n(a.queued)} waiting` : 'Resting'}</td>
              <td>{a.account ?? 'None yet'}{a.others > 0 && <span className="text-slate-500"> or {n(a.others)} others</span>}</td>
              <td>{[a.fiveHour !== null && `${share(a.fiveHour)} of 5 hours`, a.week !== null && `${share(a.week)} of the week`].filter(Boolean).join(', ') || 'Not known now'}</td>
              <td className="text-right">{n(a.runsToday)}{a.failedToday > 0 && <span className="text-red-700">, {n(a.failedToday)} failed</span>}</td>
              <td className="whitespace-nowrap text-right">{a.lastAt ? formatTbilisi(a.lastAt) : 'Never'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Ask = { title: string; text: string; yes: string; go: () => void };
interface Actions { busy: string | null; onPolicy: (key: 'on' | 'add', value: boolean) => void; onDecide: (id: string, action: 'add' | 'hold' | 'undo') => void }

function Find({ find, data, busy, ask, onDecide }: { find: HarnessAnswerFind; data: HarnessAnswerTester; busy: string | null; ask: (a: Ask) => void; onDecide: Actions['onDecide'] }) {
  const game = data.games.find((g) => g.id === find.game)?.name ?? find.game;
  const typed = find.forms.length ? find.forms.join(', ') : find.answer;
  const add = () => ask({ title: 'Add it to the game?', text: `${game} will accept ${typed}${find.forms.length ? ` for ${find.answer}` : ''} in the question "${find.question}". You can take it out again here.`, yes: 'Add', go: () => onDecide(find.id, 'add') });
  const undo = () => ask({ title: 'Take it out of the game?', text: `${game} will refuse ${typed} again.`, yes: 'Take out', go: () => onDecide(find.id, 'undo') });
  const able = canAdd(find, data.games);
  // The Monday show keeps its answers in its own pack.
  const facts = find.game !== 'monday-show' && !data.games.find((g) => g.id === find.game)?.adds.length;
  return (
    <div className="flex items-start gap-4 border-b border-slate-100 px-4 py-3 text-sm last:border-b-0 max-md:flex-col max-md:gap-2">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-slate-950">{find.answer}{find.forms.length > 0 && <span className="font-normal text-slate-700"> typed as {find.forms.join(', ')}</span>}</p>
        <p className="mt-0.5 text-slate-700">{game}: {find.question}</p>
        <p className="mt-0.5 text-[13px] text-slate-600">{CAUSE[find.cause]}.{find.why && ` ${find.why}`}</p>
        {find.quote && <p className="mt-0.5 text-[13px] text-slate-600">&ldquo;{find.quote}&rdquo;</p>}
        {find.note && (able || find.state === 'added') && <p className="mt-0.5 text-[13px] text-amber-700">{find.note}</p>}
        <p className="mt-0.5 text-[13px] text-slate-500">
          {[find.day && `Played on ${find.day}`, formatTbilisi(find.at), find.by && `by ${find.by}`].filter(Boolean).join(' · ')}
          {find.source?.startsWith('https://') && <a href={find.source} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 text-slate-700 underline underline-offset-2">Page<ExternalLink className="h-3 w-3" aria-hidden /></a>}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {busy === find.id && <Loader2 className="h-4 w-4 animate-spin text-slate-500" aria-label="Saving" />}
        {find.state === 'added' && <Button size="sm" variant="outline" disabled={busy !== null} onClick={undo}>Take out</Button>}
        {(find.state === 'waiting' || find.state === 'held' || find.state === 'undone') && (able
          ? <Button size="sm" disabled={busy !== null} onClick={add}>Add</Button>
          : <span className="max-w-44 text-[13px] text-slate-600">{facts ? 'This game reads the football database. The fact has to go in there.' : 'Only a person can change this: correct the question itself.'}</span>)}
        {find.state === 'waiting' && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => onDecide(find.id, 'hold')}>Keep out</Button>}
      </div>
    </div>
  );
}

const DOT = { work: 'animate-pulse bg-emerald-500', rest: 'bg-emerald-500', off: 'bg-slate-300', bad: 'bg-red-500' } as const;

const PAGE = 30;
export interface FindsShown { state: HarnessAnswerFind['state']; game: string; limit: number }
/** `found`: undefined while they load, null when they could not be read. */
interface FoundProps { shows: FindsShown; found: { total: number; finds: HarnessAnswerFind[] } | null | undefined; onShow: (next: FindsShown) => void }

export function AnswerTesterView({ data, shows, found, busy, onPolicy, onDecide, onShow }: { data: HarnessAnswerTester } & FoundProps & Actions) {
  const { state: show, game } = shows;
  const [ask, setAsk] = useState<Ask | null>(null);
  const rows = byGame(data.games, data.hunts);
  const sum = (k: 'questions' | 'answers' | 'accepted' | 'right' | 'added') => rows.reduce((t, r) => t + r[k], 0);
  const finds = found?.finds ?? [];
  const left = (found?.total ?? 0) - finds.length;
  const now = nowDoing(data);
  const { today } = data;
  const flip = () => (data.on
    ? setAsk({ title: 'Switch off the Answer Tester?', text: 'No game gets a new turn. What is being checked now still ends, and what was added stays.', yes: 'Switch off', go: () => onPolicy('on', false) })
    : onPolicy('on', true));
  const flipAdd = () => (data.adds
    ? onPolicy('add', false)
    : setAsk({ title: 'Let it add spellings by itself?', text: `Up to ${data.perDay} a day go into the live games without a person: only new spellings of answers a game has, which two agents found right. New answers wait here for you. Every one can be taken out here.`, yes: 'Let it add', go: () => onPolicy('add', true) }));
  return (
    <div className="space-y-8">
      <Panel className="divide-y divide-slate-100">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4">
          <div className="min-w-64 flex-1">
            <p className="flex items-center gap-2 text-base font-semibold text-slate-950"><span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', DOT[now.tone])} aria-hidden />{now.text}</p>
            <p className="mt-0.5 text-[13px] text-slate-600">Each game once a day, {n(data.atOnce)} at a time, {hour(data.hours.from)} to {hour(data.hours.until)}. {data.adds ? `Adds what two AIs find right, up to ${n(data.perDay)} a day.` : 'Right answers wait for a person.'}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={busy !== null} onClick={flipAdd}>{busy === 'add' && <Loader2 className="h-4 w-4 animate-spin" />}{data.adds ? 'Stop adding' : 'Let it add'}</Button>
            <Button variant={data.on ? 'outline' : 'default'} disabled={busy !== null} onClick={flip}>{busy === 'on' && <Loader2 className="h-4 w-4 animate-spin" />}{data.on ? 'Switch off' : 'Switch on'}</Button>
          </div>
        </div>
        <div className="grid grid-cols-2 divide-x divide-slate-100 sm:grid-cols-5">
          <Stat label="Games today" value={`${n(today.games)} of ${n(data.games.length)}`} hint={today.failed ? `${n(today.failed)} failed` : `${n(sum('questions'))} questions in 14 days`} tone={today.failed ? 'attention' : 'neutral'} />
          <Stat label="Answers tried today" value={n(today.answers)} hint={sum('answers') ? `${((100 * sum('accepted')) / sum('answers')).toFixed(1)}% taken in 14 days` : 'None in 14 days'} />
          <Stat label="Right but refused today" value={n(today.right)} hint={`${n(sum('right'))} in 14 days`} />
          <Stat label="Added by itself today" value={`${n(today.added)} of ${n(data.perDay)}`} hint={`${n(data.counts.added ?? 0)} in the games now`} />
          <Stat label="Waiting for a person" value={n(data.counts.waiting ?? 0)} tone={data.counts.waiting ? 'attention' : 'neutral'} />
        </div>
        <Agents agents={data.agents} />
      </Panel>

      <Section title="What it found" description="Answers a game refused, and what the second AI said about them.">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {SHOWS.map((s) => (
            <button key={s.state} type="button" aria-pressed={show === s.state} onClick={() => onShow({ ...shows, state: s.state, limit: PAGE })} className={cn('rounded-full border px-3 py-1 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', show === s.state ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 text-slate-700 hover:border-slate-400')}>
              {s.label} <span className="tabular-nums">{n(data.counts[s.state] ?? 0)}</span>
            </button>
          ))}
          <select aria-label="Game" value={game} onChange={(e) => onShow({ ...shows, game: e.target.value, limit: PAGE })} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[13px] text-slate-900 focus-visible:outline-2 focus-visible:outline-brand sm:ml-auto">
            <option value="">All games</option>
            {data.games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
        {finds.length === 0 ? <EmptyState>{found === null ? 'These could not be loaded. The page tries again in a minute.' : found ? 'None.' : 'Loading…'}</EmptyState> : (
          <Panel className="overflow-hidden">{finds.map((f) => <Find key={f.id} find={f} data={data} busy={busy} ask={setAsk} onDecide={onDecide} />)}</Panel>
        )}
        {left > 0 && <Button variant="outline" size="sm" className="mt-3" onClick={() => onShow({ ...shows, limit: Math.min(5000, shows.limit + 100) })}>Show more ({n(left)} left)</Button>}
      </Section>

      <Section title="Game by game" description="The last 14 days.">
        <Panel className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-[13px]">
            <thead><tr className={cn(HQ_LABEL, 'border-b border-slate-200 [&>th]:px-4 [&>th]:py-2.5')}><th>Game</th><th>Last turn</th><th className="text-right">Questions</th><th className="text-right">Answers tried</th><th className="text-right">Taken</th><th className="text-right">Right but refused</th><th className="text-right">Added</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const last = lastTurn(r.last);
                return (
                  <tr key={r.id} className="border-b border-slate-100 text-slate-700 last:border-b-0 [&>td]:px-4 [&>td]:py-2 [&>td]:tabular-nums">
                    <td className="font-medium text-slate-950">{r.name}</td>
                    <td className={cn(last.bad && 'text-red-700')}>{last.text}</td>
                    <td className="text-right">{n(r.questions)}</td>
                    <td className="text-right">{n(r.answers)}</td>
                    <td className="text-right">{n(r.accepted)}</td>
                    <td className="text-right">{n(r.right)}</td>
                    <td className="text-right">{n(r.added)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      </Section>

      <Dialog open={ask !== null} onOpenChange={(open) => !open && setAsk(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{ask?.title}</DialogTitle>
            <DialogDescription>{ask?.text}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAsk(null)}>Cancel</Button>
            <Button onClick={() => { ask?.go(); setAsk(null); }}>{ask?.yes}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const SAID = { added: 'Added: the game accepts it now', held: 'Kept out', undone: 'Taken out of the game' } as const;

export function AnswerTesterPage() {
  const { data, error, refetch } = useAnswerTester();
  const [shows, setShows] = useState<FindsShown>({ state: 'waiting', game: '', limit: PAGE });
  const found = useAnswerFinds(shows);
  const policy = useSetHarnessPolicy();
  const decide = useDecideFind();
  if (!data) return error ? <LoadErrorState error={error} fallback="Could not load the Answer Tester" onRetry={() => void refetch()} /> : <div className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>;
  const busy = policy.isPending ? policy.variables.key.replace('answer_tester.', '') : decide.isPending ? decide.variables.id : null;
  return (
    <div className="space-y-4">
      {error && <RefreshErrorBanner />}
      <AnswerTesterView
        data={data}
        shows={shows}
        found={found.data ?? (found.error ? null : undefined)}
        onShow={setShows}
        busy={busy}
        onPolicy={(key, value) => policy.mutate({ key: `answer_tester.${key}`, value }, { onError: (e) => toast.error(errorMessage(e, 'Could not switch it')) })}
        onDecide={(id, action) => decide.mutate({ id, action }, { onSuccess: (r) => { if (r.note) toast.warning(r.note, { duration: 15_000 }); else toast.success(SAID[r.state]); }, onError: (e) => toast.error(errorMessage(e, 'Could not save it')) })}
      />
    </div>
  );
}
