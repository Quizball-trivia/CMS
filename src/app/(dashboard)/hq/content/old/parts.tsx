'use client';

import { useState } from 'react';
import { Flag, Lightbulb } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { HarnessIdea, HarnessLiveItem, HarnessShow } from '@/types';
import { EmptyState, Panel, Section } from '../../hq-ui';
import { waitingIdeas } from '../ideas';
import { MarketChip, type MarketScope } from '../markets';
import { LanguagePicker, Meta, NoteDialog, QuestionBody, useItemDecision } from '../questions';
import { changedAfterApproval, showDay, showStatus, TONE } from '../show';

// The parts of the old view's Today page that the new view shows in another way.

/** The Monday show in one line. */
export function ShowSummary({ show, paused, onOpen }: { show: HarnessShow; paused: boolean; onOpen: () => void }) {
  const s = showStatus(show, paused);
  return (
    <Section title="Monday show" description={`ორშაბათობა, episode ${show.episode} · ${showDay(show.eventDate)}`}>
      <div className={cn('flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm', TONE[s.tone])}>
        <span>{s.text}</span>
        <Button size="sm" variant="outline" onClick={onOpen}>
          {show.pack?.status === 'ready' ? (changedAfterApproval(show) ? 'Save the changes' : 'Review the pack') : 'Open'}
        </Button>
      </div>
    </Section>
  );
}

/** The newest ideas waiting, with a way to the Ideas tab. */
export function IdeasSummary({ ideas, scope, onOpen }: { ideas: HarnessIdea[] | undefined; scope: MarketScope; onOpen: () => void }) {
  const waiting = waitingIdeas(ideas, scope);
  if (waiting.length === 0) return null;
  return (
    <Section
      title="Ideas waiting for you"
      count={waiting.length}
      actions={
        <Button size="sm" variant="outline" onClick={onOpen}>
          <Lightbulb className="mr-1.5 h-4 w-4" /> Open ideas
        </Button>
      }
    >
      <Panel className="divide-y divide-slate-100">
        {waiting.slice(0, 3).map((i) => (
          <button key={i.id} type="button" onClick={onOpen} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-slate-50">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-slate-900">{i.title}</span>
              <span className="block text-[12px] text-slate-600">{i.source === 'person' ? `${i.createdBy ?? 'Someone'}'s idea, planned` : `From the ${i.agentName ?? 'Market Scout'}`}</span>
            </span>
            <MarketChip market={i.market} />
          </button>
        ))}
      </Panel>
    </Section>
  );
}

export function JustLive({ items }: { items: HarnessLiveItem[] }) {
  const [lang, setLang] = useState('en');
  const [flagging, setFlagging] = useState<HarnessLiveItem | null>(null);
  const [showAll, setShowAll] = useState(false);
  const { run, pending } = useItemDecision();
  const shown = showAll ? items : items.slice(0, 6);
  return (
    <Section
      title="Just went live"
      count={items.length}
      description="The newest agent questions in Kickoff. Something off? Flag it: it leaves the game and the writer learns why."
      actions={items.length ? <LanguagePicker value={lang} onChange={setLang} /> : undefined}
    >
      {items.length === 0 ? (
        <Panel>
          <EmptyState className="px-4 py-3">No agent questions in Kickoff yet.</EmptyState>
        </Panel>
      ) : (
        <>
          <div className="grid gap-3 lg:grid-cols-2">
            {shown.map((it) => (
              <Panel key={it.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <Meta category={it.category} difficulty={it.difficulty} when={it.releasedAt} />
                  <Button size="sm" variant="ghost" className="h-7 text-slate-600 hover:text-red-700" onClick={() => setFlagging(it)} aria-label="Flag this question">
                    <Flag className="mr-1 h-3.5 w-3.5" /> Flag
                  </Button>
                </div>
                <QuestionBody q={it.question} lang={lang} />
              </Panel>
            ))}
          </div>
          {items.length > 6 && (
            <button type="button" className="mt-2 text-sm font-medium text-slate-700 underline-offset-2 hover:underline" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Show fewer' : `Show all ${items.length}`}
            </button>
          )}
        </>
      )}
      <NoteDialog
        key={flagging?.id ?? 'none'}
        action={flagging ? 'flag' : null}
        pending={pending}
        onClose={() => setFlagging(null)}
        onSubmit={(note) => {
          if (!flagging) return;
          const id = flagging.id;
          // Close only this dialog: another one may be open by the time the call returns.
          run(flagging, 'flag', note, () => setFlagging((cur) => (cur?.id === id ? null : cur)));
        }}
      />
    </Section>
  );
}
