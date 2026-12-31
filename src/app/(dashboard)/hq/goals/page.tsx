'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { harnessApi } from '@/lib/harness-api';
import type { EditorGoalWord } from '@/types';
import { GoalReview } from '../content/goals';
import { EditorPageState, EditorTop, LastDecision } from '../editor/parts';
import { useEditorPage } from '../editor/use-editor';
import { EmptyState } from '../hq-ui';

// An editor's page: the goals that wait for a person. The whole Goal maker is under Content, for admins.

const SAID = { yes: 'is in the game now.', again: 'was sent back to be drawn again.', no: 'was turned down.', unsure: '' };

export default function EditorGoalsPage() {
  const { page, error, decide, undo, busy } = useEditorPage('goals', () => harnessApi.editorGoals(), (v: { id: string; word: EditorGoalWord; at: string; note?: string }) => harnessApi.editorDecideGoal(v), (id: string) => harnessApi.editorUndo('goals', id));
  const [open, setOpen] = useState<string | null>(null);
  const goals = page.data?.goals ?? [];
  const card = goals.find((c) => c.id === open) ?? goals[0];
  return (
    <div className="space-y-5">
      <EditorTop title="Goals" yes="Watch the clip next to our drawing. A yes puts the goal in Guess the Goal, and players get it from then on." />
      <EditorPageState loaded={Boolean(page.data)} error={error} onRetry={() => void page.refetch()}>
        <LastDecision last={page.data?.last ?? null} said={SAID} busy={busy} onUndo={(id) => undo.mutate(id)} />
        {!card ? <EmptyState>No goal waits for you. New ones come by themselves.</EmptyState> : (
          <div className="grid items-start gap-5 lg:grid-cols-[17rem_1fr] [&>*]:min-w-0">
            <nav aria-label="Goals that wait" className="max-lg:order-last">
              <h2 className="mb-1 text-[13px] font-semibold text-slate-950">Waiting for you <span className="font-normal tabular-nums text-slate-500">{goals.length}</span></h2>
              <ul className="space-y-0.5">
                {goals.map((c) => (
                  <li key={c.id}>
                    <button type="button" aria-current={c.id === card.id || undefined} onClick={() => setOpen(c.id)} className={cn('w-full rounded-lg px-2.5 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-brand', c.id === card.id ? 'bg-slate-950 text-white' : 'text-slate-800 hover:bg-slate-200/70')}>
                      <span className="block truncate font-medium">{c.scorer}</span>
                      <span className={cn('block truncate text-[12px]', c.id === card.id ? 'text-white/70' : 'text-slate-600')}>{c.match}, {c.year}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
            <GoalReview key={card.id + card.at} card={{ ...card, by: '' }} busy={busy} noteNeeded
              onDecide={(c, action, note) => decide.mutate({ id: c.id, at: c.at, word: action === 'publish' ? 'yes' : action === 'again' ? 'again' : 'no', ...(note ? { note } : {}) }, { onSuccess: () => setOpen(null) })} />
          </div>
        )}
      </EditorPageState>
    </div>
  );
}
