'use client';

import { useState } from 'react';
import { Check, CircleAlert, Copy, ExternalLink, Hammer, Loader2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import type { StudioBuild, StudioBuildStepKey, StudioClient, StudioShare, StudioState } from '@/lib/studio-api';
import { cn } from '@/lib/utils';
import { complain } from './chat';

const when = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tbilisi' }).format(new Date(iso));
const STEP: Record<StudioBuildStepKey, string> = {
  prepare: 'Take the latest code', write: 'Claude builds the backend and the real screens', check: 'Test it', codex: 'Codex reviews it',
  open: 'Open the pull requests', review: 'GitHub checks and CodeRabbit', merge: 'Merge into staging',
};

export function ShareDialog({ open, onClose, game, gameName, state, client }: { open: boolean; onClose: () => void; game: string; gameName: string; state: StudioState; client: StudioClient }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const share = async () => {
    setBusy(true);
    try {
      await client.share({ game, gameName, note });
      setNote('');
      onClose();
    } catch (e) {
      complain(e);
    }
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Share {gameName}</DialogTitle>
          <DialogDescription>{state.share === 'local' ? 'Builds this game on its own and opens it on this computer.' : 'Puts this game online on its own.'} Whoever has the link plays it against bots, with no account. Players of QuizBall see nothing.</DialogDescription>
        </DialogHeader>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} rows={4} maxLength={2000} aria-label="What is new" placeholder="What is new, and what should the team look at?" />
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void share()} disabled={busy || state.share === 'off'}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Share</Button>
        </div>
        {state.share === 'off' && <p className="text-[13px] text-amber-800">Sharing is not switched on yet: the owner has to allow the first one.</p>}
      </DialogContent>
    </Dialog>
  );
}

function BuildSteps({ build, canChange, client }: { build: StudioBuild; canChange: boolean; client: StudioClient }) {
  return (
    <div className="mt-3 rounded-xl bg-slate-50 p-3">
      <ol className="space-y-1.5">
        {build.steps.map((s) => (
          <li key={s.key} className={cn('flex items-start gap-2 text-[13px]', s.state === 'waiting' ? 'text-slate-500' : 'text-slate-900')}>
            <span className="mt-0.5 grid size-4 shrink-0 place-items-center">
              {s.state === 'done' ? <Check className="size-4 text-emerald-600" aria-label="Done" /> : s.state === 'running' ? <Loader2 className="size-4 animate-spin" aria-label="Working" /> : s.state === 'failed' ? <CircleAlert className="size-4 text-red-600" aria-label="Stopped here" /> : <span className="size-1.5 rounded-full bg-slate-300" />}
            </span>
            <span className="min-w-0"><span className={cn(s.state === 'running' && 'font-medium')}>{STEP[s.key]}</span>{s.detail && <span className="text-slate-600"> · {s.detail}</span>}</span>
          </li>
        ))}
      </ol>
      {build.prs.length > 0 && <p className="mt-2 flex flex-wrap gap-3 text-[13px]">{build.prs.map((p) => <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">{p.repo === 'web' ? 'Website' : 'Backend'} #{p.number}<ExternalLink className="size-3" /></a>)}</p>}
      {build.reason && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-red-50 px-2.5 py-2 text-[13px] text-red-800 [overflow-wrap:anywhere]">{build.reason}</p>}
      {build.state === 'merged' && <p className="mt-2 text-[13px] font-medium text-emerald-800">Merged into staging. Players get it with the next release, which the owner approves.</p>}
      {canChange && build.state !== 'merged' && (
        <Button size="sm" variant="outline" className="mt-2.5" onClick={() => void (build.state === 'running' ? client.stopBuild(build.id) : client.continueBuild(build.id)).catch(complain)}>{build.state === 'running' ? 'Stop' : 'Continue'}</Button>
      )}
    </div>
  );
}

function Concept({ share, build, state, client }: { share: StudioShare; build?: StudioBuild; state: StudioState; client: StudioClient }) {
  const status = share.state === 'building' ? 'Going online…' : share.state === 'failed' ? 'Did not go online' : share.approved ? `Approved by ${share.approved.by.split('@')[0]}` : 'Waiting for approval';
  return (
    <li className="hq-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-slate-600">{when(share.at)}</p>
        <span className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[12.5px] font-medium', share.state === 'failed' ? 'bg-red-50 text-red-700' : share.approved ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700')}>
          {share.state === 'building' ? <Loader2 className="size-3.5 animate-spin" /> : share.approved ? <Check className="size-3.5" /> : null}{status}
        </span>
      </div>
      {share.note && <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-slate-900">{share.note}</p>}
      <details className="mt-2 text-[13px] text-slate-600">
        <summary className="cursor-pointer">{share.files.length ? `Changes ${share.files.length} ${share.files.length === 1 ? 'file' : 'files'} of this game, nothing else` : 'The game as it is today, nothing changed'}</summary>
        {share.files.length > 0 && <ul className="mt-1 space-y-0.5 pl-4 text-[12.5px]">{share.files.map((f) => <li key={f} className="[overflow-wrap:anywhere]">{f}</li>)}</ul>}
      </details>
      {share.error && <p className="mt-2 text-[13px] text-red-700 [overflow-wrap:anywhere]">{share.error}</p>}
      {share.state === 'ready' && share.url && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button asChild size="sm"><a href={share.url} target="_blank" rel="noreferrer"><ExternalLink className="size-3.5" />Play it</a></Button>
          <Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(share.url!).then(() => toast.success('Link copied'), () => toast.error('Could not copy the link'))}><Copy className="size-3.5" />Copy link</Button>
          {!share.approved && state.you.canApprove && <Button size="sm" variant="outline" onClick={() => void client.approve(share.id).catch(complain)}><Check className="size-3.5" />Approve</Button>}
          {!share.buildId && state.you.canChange && (
            <Button size="sm" variant="outline" disabled={!share.approved || !state.build || !share.files.length} title={!share.approved ? 'An owner approves the concept first' : !state.build ? 'The owner has not switched building on yet' : undefined} onClick={() => void client.build(share.id).catch(complain)}><Hammer className="size-3.5" />Build it for real</Button>
          )}
        </div>
      )}
      {build && <BuildSteps build={build} canChange={state.you.canChange} client={client} />}
    </li>
  );
}

export function Concepts({ game, gameName, state, client, onShare }: { game: string; gameName: string; state: StudioState; client: StudioClient; onShare: (() => void) | null }) {
  const shares = state.shares.filter((s) => s.game === game);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
      <div className="mx-auto max-w-2xl">
        {shares.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-[15px] font-medium text-slate-900">{gameName} has not been shared yet</p>
            <p className="mx-auto mt-1 max-w-sm text-[13.5px] leading-relaxed text-slate-600">Share your version, and the team plays it from a link. When an owner approves it, it can be built for real.</p>
            {state.you.canChange && onShare && <Button size="sm" className="mt-4" onClick={onShare}><Send className="size-3.5" />Share this version</Button>}
          </div>
        ) : <ul className="space-y-3">{shares.map((s) => <Concept key={s.id} share={s} build={state.builds.find((b) => b.id === s.buildId)} state={state} client={client} />)}</ul>}
      </div>
    </div>
  );
}
