'use client';

import { useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useDecideGoal, useGoalBoards, useUndoGoal } from '@/hooks';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { GoalBoards, GoalCard, GoalState } from '@/types';
import { EmptyState, errorMessage, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner } from '../hq-ui';
import { GameSwitches } from './game-switches';
import { GoalReplay } from './goal-replay';

// HQ → Content → Guess the Goal: agents draw a famous goal from its clip; a person looks at the two side by side and
// puts it in the game, sends it back with a word on what is wrong, or turns it down.

const n = (v: number) => v.toLocaleString('en-US');

export const GROUPS: ReadonlyArray<{ title: string; states: readonly GoalState[] }> = [
  { title: 'Waiting for you', states: ['waiting'] },
  { title: 'On their way', states: ['draw', 'check', 'facts'] },
  { title: 'In the game, drawn from the clip', states: ['live'] },
  { title: 'Need a better clip', states: ['no_clip'] },
  { title: 'Not used', states: ['refused', 'dropped', 'undone'] },
];
const DOING: Partial<Record<GoalState, string>> = { draw: 'is drawn from its clip', check: 'is put next to its clip and compared', facts: 'has its texts looked up on the web' };

/** Pure: how the game stands, in one line. */
export function stockLine({ stock, cards }: GoalBoards): string {
  const waiting = cards.filter((c) => c.state === 'waiting').length;
  return [
    `${n(stock.live)} ${stock.live === 1 ? 'goal is' : 'goals are'} in the game, ${n(stock.fromClips)} of them drawn from the clip.`,
    waiting ? `${n(waiting)} ${waiting === 1 ? 'waits' : 'wait'} for you.` : '',
    `${n(stock.next)} can be drawn next, ${n(stock.noClip)} need a clip that shows the goal.`,
    stock.notReady ? `${n(stock.notReady)} are not complete yet: a language or a detail is missing.` : '',
  ].filter(Boolean).join(' ');
}

function Texts({ card }: { card: GoalCard }) {
  const out = new Map(card.leftOut.map((l) => [l.about, l.why]));
  const under = (about: string, label: string, text: string) => text && (
    <div>
      <dt className={HQ_LABEL}>{label}</dt>
      <dd className={cn('mt-0.5', out.has(about) && 'text-slate-500 line-through decoration-slate-400')}>{text}</dd>
      {out.has(about) && <dd className="text-[13px] text-amber-800">Left out: {out.get(about)}.</dd>}
    </div>
  );
  return (
    <dl className="grid gap-x-8 gap-y-3 text-sm text-slate-800 md:grid-cols-2">
      <div>
        <dt className={HQ_LABEL}>Players choose from</dt>
        <dd className="mt-0.5"><ul>{card.options.map((o) => <li key={o.text} className={cn(o.right && 'font-semibold text-emerald-800')}>{o.text}{o.right && ' (right)'}</li>)}</ul></dd>
      </div>
      <div className="space-y-3">
        {under('fun_fact', 'Shown after it', card.funFact)}
        {under('bonus', 'Extra question', card.bonus)}
      </div>
    </dl>
  );
}

interface Deciding { busy: boolean; onDecide: (card: GoalCard, action: 'publish' | 'again' | 'refuse' | 'undo', note?: string) => void }

/** `noteNeeded`: whoever turns it down says why. */
export function GoalReview({ card, busy, onDecide, noteNeeded = false }: { card: GoalCard; noteNeeded?: boolean } & Deciding) {
  const [note, setNote] = useState('');
  const [wrong, setWrong] = useState(false);
  // Nobody puts a goal in the game without its clip beside it.
  const [seen, setSeen] = useState(false);
  const marks = [card.close.drawn !== null && `${card.close.drawn} by the agent that drew it`, card.close.checked !== null && `${card.close.checked} by the checker`].filter(Boolean).join(', ');
  const redraw = card.state === 'refused' || card.state === 'no_clip' || card.state === 'dropped' || card.state === 'undone';
  return (
    <Panel as="article" aria-label={card.title} className="space-y-5 p-4 sm:p-5">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="font-display text-xl font-semibold text-slate-950">{card.title}</h2>
        <p className="text-[13px] text-slate-600">{[card.difficulty, card.rounds > 1 && `drawn ${card.rounds} times`, formatTbilisi(card.at), card.by && `by ${card.by}`].filter(Boolean).join(' · ')}</p>
      </header>
      {DOING[card.state] && <p className="text-sm text-slate-700">This goal {DOING[card.state]}{card.busy ? ' right now' : ' soon'}.</p>}
      {card.reason && <p className={cn('rounded-lg px-3 py-2 text-sm', card.state === 'no_clip' ? 'bg-amber-50 text-amber-950' : 'bg-slate-100 text-slate-800')}>{card.reason}</p>}
      {card.board && <GoalReplay clip={card.clip} board={card.board} onSeen={setSeen} />}
      {!card.board && <video src={card.clip} controls muted playsInline preload="metadata" aria-label="The clip" className="aspect-video w-full max-w-2xl rounded-lg bg-slate-950 object-contain" />}
      {card.board && (marks || card.notes.length > 0) && (
        <div className="text-sm text-slate-800">
          <h3 className="font-semibold text-slate-950">Look at this before you decide</h3>
          {marks && <p className="mt-1">How close it is to the clip, of 10: {marks}.</p>}
          <ul className="mt-1 list-disc space-y-1 pl-5">{card.notes.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      )}
      <Texts card={card} />
      {card.sources.length > 0 && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-slate-600">
          Checked on {card.sources.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-slate-800 underline underline-offset-2">{new URL(u).hostname.replace(/^www\./, '')}<ExternalLink className="h-3 w-3" aria-hidden /></a>)}
        </p>
      )}
      {(card.state === 'waiting' || card.state === 'live' || redraw) && (
        <footer className="space-y-3 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {card.state === 'waiting' && <Button disabled={busy || !seen} onClick={() => onDecide(card, 'publish')}>Put in the game</Button>}
            {card.state === 'live' && <Button variant="outline" disabled={busy} onClick={() => onDecide(card, 'undo')}>Take out of the game</Button>}
            {card.state === 'waiting' && <Button variant="outline" disabled={busy} aria-expanded={wrong} onClick={() => setWrong(!wrong)}>Not right</Button>}
            {redraw && !wrong && <Button variant="outline" disabled={busy} onClick={() => setWrong(true)}>Draw it again</Button>}
            {busy && <Loader2 className="h-4 w-4 animate-spin text-slate-500" aria-label="Saving" />}
          </div>
          {wrong && card.state !== 'live' && (
            <div className="max-w-2xl space-y-2">
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={3} aria-label="What is not right" placeholder="What is not right? For example: the cross came from the other side." />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busy || note.trim().length < 5} onClick={() => onDecide(card, 'again', note.trim())}>Send back to be drawn again</Button>
                {card.state === 'waiting' && <Button size="sm" variant="outline" disabled={busy || (noteNeeded && note.trim().length < 5)} onClick={() => onDecide(card, 'refuse', note.trim() || undefined)}>Turn it down for good</Button>}
              </div>
            </div>
          )}
        </footer>
      )}
    </Panel>
  );
}

const DONE = { publish: 'In the game now', again: 'Sent back to be drawn again', refuse: 'Turned down', undo: 'Removed from the game' } as const;

export function GoalsPage() {
  const { data, error, isLoading, refetch } = useGoalBoards();
  const [decide, undo] = [useDecideGoal(), useUndoGoal()];
  const [open, setOpen] = useState<string | null>(null);
  if (error && !data) return <LoadErrorState error={error} fallback="Could not load the goals" onRetry={() => void refetch()} />;
  if (isLoading || !data) return <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>;
  const groups = GROUPS.map((g) => ({ ...g, cards: data.cards.filter((c) => g.states.includes(c.state)) })).filter((g) => g.cards.length);
  const card = data.cards.find((c) => c.id === open) ?? groups[0]?.cards[0];
  const act: Deciding['onDecide'] = (c, action, note) => {
    const sent = action === 'undo' ? undo.mutateAsync({ id: c.id, at: c.at }) : decide.mutateAsync({ id: c.id, action, at: c.at, ...(note ? { note } : {}) });
    // The next one that waits comes up by itself.
    sent.then(() => { toast.success(`${c.scorer}: ${DONE[action]}`); setOpen(null); }, (e: unknown) => { toast.error(errorMessage(e, 'That could not be saved')); void refetch(); });
  };
  return (
    <div className="space-y-6">
      {error && <RefreshErrorBanner />}
      <div>
        <h2 className="font-display text-xl font-semibold text-slate-950">Guess the Goal, drawn from the clip</h2>
        <p className="mt-0.5 max-w-4xl text-sm text-slate-600">{stockLine(data)}</p>
      </div>
      {card ? (
        <div className="grid items-start gap-6 lg:grid-cols-[17rem_1fr] [&>*]:min-w-0">
          <nav aria-label="Goals" className="space-y-4 max-lg:order-last lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
            {groups.map((g) => (
              <div key={g.title}>
                <h3 className="mb-1 text-[13px] font-semibold text-slate-950">{g.title} <span className="font-normal tabular-nums text-slate-500">{n(g.cards.length)}</span></h3>
                <ul className="space-y-0.5">
                  {g.cards.map((c) => (
                    <li key={c.id}>
                      <button type="button" aria-current={c.id === card.id || undefined} onClick={() => setOpen(c.id)} className={cn('w-full rounded-lg px-2.5 py-1.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-brand', c.id === card.id ? 'bg-slate-950 text-white' : 'text-slate-800 hover:bg-slate-200/70')}>
                        <span className="block truncate font-medium">{c.scorer}</span>
                        <span className={cn('block truncate text-[12px]', c.id === card.id ? 'text-white/70' : 'text-slate-600')}>{c.match}, {c.year}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          <GoalReview key={card.id + card.at} card={card} busy={decide.isPending || undo.isPending} onDecide={act} />
        </div>
      ) : <EmptyState>No goal has been drawn from its clip yet.</EmptyState>}
      <GameSwitches game="guess-the-goal" />
    </div>
  );
}
