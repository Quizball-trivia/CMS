'use client';

import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import type { EditorLast } from '@/types';
import { LoadErrorState, Panel, RefreshErrorBanner } from '../hq-ui';

/** The top of an editor's page: its name, and in one sentence what a yes does. */
export function EditorTop({ title, yes }: { title: string; yes: string }) {
  return (
    <header>
      <h1 className="font-display text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">{title}</h1>
      <p className="mt-1 max-w-3xl text-sm text-slate-700">{yes}</p>
    </header>
  );
}

/** What they said last, and the way back. */
export function LastDecision({ last, said, busy, onUndo }: { last: EditorLast | null; said: Record<EditorLast['word'], string>; busy: boolean; onUndo: (id: string) => void }) {
  if (!last) return null;
  return (
    <Panel className="flex items-center justify-between gap-3 px-4 py-2.5">
      <p role="status" className="min-w-0 break-words text-sm text-slate-800"><b className="font-semibold text-slate-950">{last.title}</b>: {said[last.word]}</p>
      {last.changed ? <p className="shrink-0 text-right text-[13px] text-slate-600 max-sm:max-w-32">Somebody worked on this since. Ask the team.</p>
        : <button type="button" disabled={busy} onClick={() => onUndo(last.id)} className="min-h-10 shrink-0 rounded px-2 text-sm font-medium text-slate-950 underline decoration-slate-400 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50">Undo</button>}
    </Panel>
  );
}

/** Loading, or why there is nothing to show; the page itself once it is there. A right that was taken closes it at once, whatever is on the screen. */
export function EditorPageState({ loaded, error, onRetry, children }: { loaded: boolean; error: unknown; onRetry: () => void; children: ReactNode }) {
  if ((error as { status?: number } | null)?.status === 403) return <p role="alert" className="text-sm text-slate-700">You cannot open this page any more. Ask an admin if you still need it.</p>;
  if (!loaded && error) return <LoadErrorState error={error} fallback="Could not load this page" onRetry={onRetry} />;
  if (!loaded) return <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden /> Loading…</p>;
  return <>{Boolean(error) && <RefreshErrorBanner />}{children}</>;
}
