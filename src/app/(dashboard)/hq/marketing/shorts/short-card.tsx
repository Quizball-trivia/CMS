'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Loader2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { useCommentShort, useDecideShort, usePostedShort, useShortFile, useTakeBackComment } from '@/hooks';
import { formatRelative } from '@/lib/hq-time';
import { shortsApi } from '@/lib/shorts-api';
import { cn } from '@/lib/utils';
import type { HqShort, ShortAnswer, ShortComment, ShortState } from '@/types';
import { errorMessage, Panel } from '../../hq-ui';

/** Says what the maker answered to a click. Awaited, not given to mutate() as callbacks: those are lost when the card moves to another
 * list before the answer is here. → 'done'; 'later': saved, but the maker did not answer in time; null: refused, and said so. */
export async function answered(click: Promise<ShortAnswer>, failed: string, done?: string): Promise<'done' | 'later' | null> {
  try {
    const { waiting } = await click;
    if (waiting) toast.success('Saved. The maker does it as soon as it can.');
    else if (done) toast.success(done);
    return waiting ? 'later' : 'done';
  } catch (e) {
    toast.error(errorMessage(e, failed));
    return null;
  }
}

const QUIET = 'inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[13px] font-medium text-slate-700 transition hover:border-slate-300 hover:text-slate-950 disabled:opacity-40';
const MAIN = 'inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-deep px-3.5 text-[13px] font-semibold text-white transition hover:brightness-110 disabled:opacity-40';

function CopyText({ label, text, big }: { label: string; text: string; big?: boolean }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      toast.error('The browser did not allow copying. Select the text instead.');
    }
  };
  return (
    <div className="flex items-start gap-2">
      <p className={cn('min-w-0 flex-1 whitespace-pre-line break-words', big ? 'font-display text-lg font-semibold leading-snug text-slate-950' : 'text-[13px] leading-relaxed text-slate-600')}>{text}</p>
      <button type="button" onClick={copy} aria-label={`Copy the ${label}`} title={`Copy the ${label}`} className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900">
        {done ? <Check className="size-4 text-brand-deep" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      </button>
    </div>
  );
}

function Player({ id, version, title }: { id: string; version: number; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  // Only what is on the screen asks for its link: there can be a hundred cards.
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); watch.disconnect(); } }, { rootMargin: '300px' });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  const file = useShortFile(id, version, near);
  // The link that did not play: a used-up one, most of the time.
  const [dead, setDead] = useState<string | null>(null);
  const failed = file.error || (!!file.data && file.data === dead && !file.isFetching);
  return (
    <div ref={box} className="relative aspect-[9/16] w-full overflow-hidden rounded-xl bg-[#071013]">
      {file.data && file.data !== dead ? (
        // Its own key: a new version starts from the beginning. No captions exist: the Shorts are made without subtitles.
        <video key={file.data} src={file.data} controls playsInline preload="metadata" onError={() => { setDead(file.data); if (Date.now() - file.dataUpdatedAt > 5 * 60_000) void file.refetch(); }} aria-label={title} className="size-full" />
      ) : (
        <div className="grid size-full place-items-center p-4 text-center text-[13px] text-white/70">
          {failed ? (
            <button type="button" className="underline underline-offset-4" onClick={() => void file.refetch()}>
              The video did not load. Try again
            </button>
          ) : (
            <Loader2 className="size-5 animate-spin" aria-label="Loading" />
          )}
        </div>
      )}
    </div>
  );
}

const ANSWER: Partial<Record<ShortComment['state'], string>> = { cannot: 'text-amber-800', failed: 'text-red-700', dropped: 'text-slate-500' };

function Comments({ comments, step }: { comments: ShortComment[]; step: HqShort['step'] }) {
  if (!comments.length) return null;
  return (
    <ol className="space-y-2.5">
      {comments.map((c) => (
        <li key={c.id} className="text-[13px] leading-relaxed">
          <p className="text-slate-900">
            <span className="font-medium">{c.by}:</span> {c.text}
          </p>
          {c.state === 'waiting' ? (
            <p className="flex items-center gap-1.5 text-slate-500">
              <Loader2 className="size-3.5 animate-spin" aria-hidden /> {step === 'change' ? 'The maker is on it. A new version takes a few minutes.' : 'Waiting for its turn. The maker finishes what it is doing first.'}
            </p>
          ) : (
            <p className={ANSWER[c.state] ?? 'text-slate-600'}>{c.reply}</p>
          )}
        </li>
      ))}
    </ol>
  );
}

function Posted({ short }: { short: HqShort }) {
  const posted = usePostedShort();
  const [url, setUrl] = useState(short.postedUrl ?? '');
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void answered(posted.mutateAsync({ id: short.id, url: url.trim() }), 'Could not save', url.trim() ? 'Marked as posted' : 'Marked as not posted');
  };
  return (
    <form onSubmit={save} className="flex items-end gap-2">
      <label className="min-w-0 flex-1">
        <span className="mb-1 block text-[12px] font-medium text-slate-600">{short.postedUrl ? 'Posted here' : 'Posted it? Paste the link'}</span>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className="h-9 w-full rounded-lg border border-slate-200 px-3 text-[13px] focus:border-slate-400 focus:outline-none" />
      </label>
      <button type="submit" disabled={posted.isPending || url.trim() === (short.postedUrl ?? '')} className={QUIET}>
        Save
      </button>
    </form>
  );
}

export function ShortCard({ short: s }: { short: HqShort }) {
  const [text, setText] = useState('');
  // Another version than the newest is only for watching: comments and approval always belong to the newest.
  const [old, setOld] = useState<number | null>(null);
  const comment = useCommentShort();
  const takeBack = useTakeBackComment();
  const decide = useDecideShort();
  const shown = old && s.versions.some((v) => v.n === old) ? old : s.version;
  const isOld = shown !== s.version;
  const waiting = s.comments.some((c) => c.state === 'waiting');

  const [saving, setSaving] = useState(false);
  const download = async (version: number) => {
    setSaving(true);
    try {
      const a = document.createElement('a');
      a.href = await shortsApi.file(s.id, version, true);
      a.download = '';
      document.body.append(a);
      a.click();
      a.remove();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not download it'));
    } finally {
      setSaving(false);
    }
  };
  const set = (state: ShortState) => answered(decide.mutateAsync({ id: s.id, version: s.version, state }), 'Could not save');
  const approve = async () => {
    if ((await set('approved')) === 'done') await download(s.version);
  };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await answered(comment.mutateAsync({ id: s.id, version: s.version, text: text.trim() }), 'Could not send it'))) return;
    setText('');
    setOld(null);
  };

  return (
    <Panel as="article" aria-label={s.title} className="grid gap-4 p-4 sm:grid-cols-[210px_minmax(0,1fr)] sm:gap-5">
      <div className="mx-auto w-full max-w-[260px] space-y-2 sm:max-w-none">
        <Player id={s.id} version={shown} title={s.title} />
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-500">
          <span className="tabular-nums">{Math.round(s.versions.find((v) => v.n === shown)?.seconds ?? s.seconds)} seconds</span>
          {s.versions.length > 1 && (
            <span className="flex gap-1" role="group" aria-label="Versions">
              {s.versions.slice(-5).map((v) => (
                <button key={v.n} type="button" aria-pressed={v.n === shown} onClick={() => setOld(v.n === s.version ? null : v.n)} className={cn('h-6 rounded-md px-1.5 font-medium tabular-nums', v.n === shown ? 'bg-slate-950 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}>
                  v{v.n}
                </button>
              ))}
            </span>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <CopyText label="title" text={s.title} big />
        <CopyText label="description" text={s.description} />
        {s.faults.length > 0 && (
          <div className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] leading-relaxed text-amber-900">
            <p className="font-medium">Look at this before you approve</p>
            <ul className="list-disc pl-4">
              {s.faults.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}
        <Comments comments={s.comments} step={s.step} />
        {s.step && !waiting && <p className="text-[13px] text-slate-600">New name tags are being put on. You can approve it after that.</p>}

        <div className="mt-auto space-y-3 pt-1">
          {isOld && <p className="text-[13px] text-slate-600">You are watching an old version. Go back to v{s.version} to approve it or ask for a change.</p>}
          {s.state === 'check' && !isOld && (
            <form onSubmit={send} className="flex items-end gap-2">
              <label className="min-w-0 flex-1">
                <span className="mb-1 block text-[12px] font-medium text-slate-600">Ask for a change</span>
                <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={1000} disabled={comment.isPending} placeholder="Start at the question, and end on his reaction" className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-[13px] leading-relaxed placeholder:text-slate-400 focus:border-slate-400 focus:outline-none" />
              </label>
              <button type="submit" disabled={text.trim().length < 3 || comment.isPending} className={QUIET}>
                Send
              </button>
            </form>
          )}
          {s.state === 'approved' && <Posted key={s.postedUrl ?? ''} short={s} />}
          <div className="flex flex-wrap items-center gap-2">
            {isOld ? (
              <button type="button" className={QUIET} disabled={saving} onClick={() => void download(shown)}>
                <Download className="size-4" aria-hidden /> Download v{shown}
              </button>
            ) : waiting ? (
              <button type="button" className={QUIET} disabled={takeBack.isPending} onClick={() => void answered(takeBack.mutateAsync(s.id), 'Could not take it back')}>
                <Undo2 className="size-4" aria-hidden /> Take the comment back
              </button>
            ) : s.state === 'check' ? (
              <>
                <button type="button" className={MAIN} disabled={decide.isPending || saving || s.step !== null} onClick={() => void approve()}>
                  <Download className="size-4" aria-hidden /> Approve and download
                </button>
                <button type="button" className={QUIET} disabled={decide.isPending} onClick={() => void set('unused')}>
                  Not using
                </button>
              </>
            ) : (
              <>
                {s.state === 'approved' && (
                  <button type="button" className={MAIN} disabled={saving} onClick={() => void download(s.version)}>
                    <Download className="size-4" aria-hidden /> Download
                  </button>
                )}
                <button type="button" className={QUIET} disabled={decide.isPending} onClick={() => void set('check')}>
                  <Undo2 className="size-4" aria-hidden /> Open again
                </button>
              </>
            )}
          </div>
          <p className="text-[12px] text-slate-500">
            {formatRelative(s.versions.at(-1)?.at ?? s.at)}, from{' '}
            <a className="underline-offset-2 hover:underline" href={`https://www.youtube.com/watch?v=${encodeURIComponent(s.videoId)}`} target="_blank" rel="noreferrer">{s.videoTitle ?? 'YouTube'}</a>
          </p>
        </div>
      </div>
    </Panel>
  );
}
