'use client';

import { useState } from 'react';
import { Check, ChevronDown, Copy, Hand, Loader2, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useHarnessEngineering, useHqClock, useSetEngTask } from '@/hooks';
import { formatRelative } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessEngTask, HarnessEngTaskStatus } from '@/types';
import { EmptyState, errorMessage, Hero, HeroStat, HQ_PAGE, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../hq-ui';
import { pileTasks, taskOrigin } from './engineering';

// Work on the game itself that no agent builds. A task gets here when someone
// accepts an idea that needs the game changed: the HQ Assistant has already
// written what is wanted and a prompt for Claude Code. An engineer takes it,
// copies the prompt, builds it by hand and marks it done.

const GLOW = '#6366f1';

const SAID: Record<HarnessEngTaskStatus, string> = { open: 'Put back on the list', doing: 'It is yours', done: 'Marked done', dropped: 'Dropped' };

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function TaskCard({ task }: { task: HarnessEngTask }) {
  const now = useHqClock().getTime();
  const set = useSetEngTask();
  const [open, setOpen] = useState(false);
  const over = task.status === 'done' || task.status === 'dropped';
  const move = (status: HarnessEngTaskStatus) =>
    set.mutate({ id: task.id, status }, { onSuccess: () => toast.success(SAID[status]), onError: (e) => toast.error(errorMessage(e, 'Could not save that')) });
  const copyPrompt = async () => {
    if (await copy(task.prompt)) toast.success('Prompt copied. Paste it into Claude Code.');
    else {
      // The browser refused: show the text so it can be copied by hand.
      setOpen(true);
      toast.error('Could not copy by itself. The prompt is open below: copy it by hand.');
    }
  };
  return (
    <Panel as="article" aria-label={`Task ${task.number}: ${task.title}`} className={cn('space-y-3 p-4', over && 'opacity-75')}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-slate-600">
        <span className="font-semibold tabular-nums text-slate-800">#{task.number}</span>
        <span>· {taskOrigin(task)}</span>
        <span>· {formatRelative(task.createdAt, now)}</span>
        {task.status === 'doing' && <span className="ml-auto rounded-full bg-sky-100 px-2 py-0.5 font-medium text-sky-800">{task.statusBy ? `${task.statusBy} is on it` : 'Being built'}</span>}
        {task.status === 'done' && <span className="ml-auto rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-800">Done{task.statusBy ? ` by ${task.statusBy}` : ''}</span>}
        {task.status === 'dropped' && <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">Dropped{task.statusBy ? ` by ${task.statusBy}` : ''}</span>}
      </div>
      <div>
        <h3 className="font-display text-[17px] font-semibold leading-snug text-slate-950">{task.title}</h3>
        {task.what && <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{task.what}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={over ? 'outline' : 'default'} onClick={() => void copyPrompt()}>
          <Copy className="mr-1.5 h-4 w-4" /> Copy the prompt
        </Button>
        <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <ChevronDown className={cn('mr-1.5 h-4 w-4 transition', open && 'rotate-180')} /> {open ? 'Hide the prompt' : 'Read the prompt'}
        </Button>
        <span className="flex-1" />
        {task.status === 'open' && (
          <Button size="sm" variant="outline" disabled={set.isPending} onClick={() => move('doing')}>
            {set.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Hand className="mr-1.5 h-4 w-4" />} I am doing it
          </Button>
        )}
        {task.status === 'doing' && (
          <>
            <Button size="sm" variant="outline" disabled={set.isPending} onClick={() => move('done')}>
              {set.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />} Done
            </Button>
            <Button size="sm" variant="ghost" disabled={set.isPending} onClick={() => move('open')}>
              <RotateCcw className="mr-1.5 h-4 w-4" /> Put back
            </Button>
          </>
        )}
        {!over && (
          <Button size="sm" variant="ghost" disabled={set.isPending} onClick={() => move('dropped')}>
            <X className="mr-1.5 h-4 w-4" /> Drop
          </Button>
        )}
        {over && (
          <Button size="sm" variant="ghost" disabled={set.isPending} onClick={() => move('open')}>
            {set.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-1.5 h-4 w-4" />} Put back on the list
          </Button>
        )}
      </div>

      {open && (
        <pre tabIndex={0} aria-label={`The prompt for task ${task.number}`} className="max-h-[28rem] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-[12.5px] leading-relaxed text-slate-800">
          {task.prompt}
        </pre>
      )}
    </Panel>
  );
}

function Pile({ tasks, empty }: { tasks: HarnessEngTask[]; empty: string }) {
  if (tasks.length === 0) return <EmptyState>{empty}</EmptyState>;
  return (
    <div className="space-y-3">
      {tasks.map((t) => (
        <TaskCard key={t.id} task={t} />
      ))}
    </div>
  );
}

export default function EngineeringPage() {
  const { data, error, isLoading, refetch } = useHarnessEngineering();
  const piles = pileTasks(data?.tasks);
  return (
    <div className={HQ_PAGE}>
      <Hero
        eyebrow="Built by hand"
        title="Engineering"
        glow={GLOW}
        description="Ideas that need the game itself changed: a new mode, the store, a daily game. No agent builds these. Each task comes with a prompt: take the task, give the prompt to Claude Code, and mark it done when it is live."
      >
        <div className="grid grid-cols-3 gap-x-6 gap-y-4">
          <HeroStat label="To do" value={data ? piles.todo.length : '…'} tone={data && piles.todo.length > 0 ? 'attention' : undefined} />
          <HeroStat label="Being built" value={data ? piles.doing.length : '…'} />
          <HeroStat label="Done in 30 days" value={data ? piles.done : '…'} tone={data && piles.done > 0 ? 'good' : undefined} />
        </div>
      </Hero>

      {error && !data ? (
        <LoadErrorState error={error} fallback="Could not load the tasks" onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading the tasks…
        </div>
      ) : (
        <>
          {error && <RefreshErrorBanner />}
          <Section title="To do" count={piles.todo.length} countTone="attention" description="Nobody has these yet. Newest first.">
            <Pile tasks={piles.todo} empty="Nothing waiting. When an idea needs the game changed, accepting it in Content → Ideas puts a task here." />
          </Section>
          {piles.doing.length > 0 && (
            <Section title="Being built" count={piles.doing.length}>
              <Pile tasks={piles.doing} empty="" />
            </Section>
          )}
          {piles.finished.length > 0 && (
            <Section title="Finished lately" description="Done or dropped in the last 30 days.">
              <Pile tasks={piles.finished} empty="" />
            </Section>
          )}
        </>
      )}
    </div>
  );
}
