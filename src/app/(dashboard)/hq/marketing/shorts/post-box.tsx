'use client';

import { useState } from 'react';
import { ArrowUpRight, Loader2, Send, Undo2 } from 'lucide-react';
import { usePostedShort, usePostShort, useUnpostShort } from '@/hooks';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HqShort, ShortNetwork, ShortsSocial } from '@/types';
import { count, NAME, names, networkOf, NETWORKS, ready } from './networks';
import { answered, QUIET } from './short-card';

/** Where one Short is out, where it is going, and where it could go. */
export function PostBox({ short: s, social }: { short: HqShort; social: ShortsSocial }) {
  const post = usePostShort();
  const unpost = useUnpostShort();
  const posted = usePostedShort();
  const [left, setLeft] = useState<ShortNetwork[]>([]);
  const [url, setUrl] = useState('');
  const posts = s.posts ?? {};
  const open = s.state === 'approved' ? ready(social, s) : [];
  // What gave no clear answer is never chosen for a person: it may be out already. A tick is for that one try, not for a later one.
  const [again, setAgain] = useState<string[]>([]);
  const tried = (n: ShortNetwork) => `${n} ${posts[n]?.at}`;
  const chosen = open.filter((n) => (posts[n]?.state === 'unsure' ? again.includes(tried(n)) : !left.includes(n)));
  const flip = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  const toggle = (n: ShortNetwork) => (posts[n]?.state === 'unsure' ? setAgain((v) => flip(v, tried(n))) : setLeft((v) => flip(v, n)));
  const queued = NETWORKS.filter((n) => posts[n]?.state === 'queued');
  const line = queued.filter((n) => !posts[n]?.now);
  const next = queued.filter((n) => posts[n]?.now);
  const send = (now: boolean) => {
    // A tick after looking counts once.
    setAgain([]);
    return answered(post.mutateAsync({ id: s.id, version: s.version, networks: chosen, now, looked: Object.fromEntries(chosen.flatMap((n) => (posts[n]?.state === 'unsure' ? [[n, posts[n].at]] : []))) }), 'Could not post it', now ? 'It is going out now' : 'It is in the line');
  };
  const net = networkOf(url);
  const byHand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (net && (await answered(posted.mutateAsync({ id: s.id, network: net, url: url.trim() }), 'Could not save', `Marked as posted on ${NAME[net]}`))) setUrl('');
  };

  return (
    <div className="space-y-2.5 rounded-lg border border-slate-200 px-3 py-2.5 text-[13px]">
      {NETWORKS.map((n) => {
        const p = posts[n];
        if (!p || p.state === 'queued') return null;
        return (
          <div key={n} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-medium text-slate-900">{NAME[n]}</span>
            {p.state === 'posting' && <span className="inline-flex items-center gap-1.5 text-slate-600"><Loader2 className="size-3.5 animate-spin" aria-hidden /> Going out now</span>}
            {p.state === 'posted' && (
              <>
                {p.url ? (
                  <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-slate-700 underline underline-offset-2">Posted <ArrowUpRight className="size-3.5" aria-hidden /></a>
                ) : <span className="text-slate-700">Posted</span>}
                {p.stats?.views != null && <span className="tabular-nums text-slate-600">{count(p.stats.views)} views</span>}
                {p.byHand && <button type="button" className="text-slate-500 underline-offset-2 hover:underline" disabled={posted.isPending} onClick={() => void answered(posted.mutateAsync({ id: s.id, network: n, url: '' }), 'Could not change it')}>Remove</button>}
              </>
            )}
            {p.state === 'failed' && <span className="text-red-700">Not posted: {p.problem}</span>}
            {p.state === 'unsure' && p.settling && <span className="text-slate-700">{p.problem}.</span>}
            {p.state === 'unsure' && !p.settling && <span className="text-amber-800">{p.problem}. Look at our {NAME[n]}: if it is there, paste its link below. If not, tick {NAME[n]} and post it again.</span>}
          </div>
        );
      })}

      {queued.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-slate-900">
            {!social.on ? <>In the line for {names(queued)}. Posting is switched off.</> : (
              <>
                {next.length > 0 && <>Going out now on {names(next)}. </>}
                {line.length > 0 && <>Goes out {s.goesOut && <span className="font-medium">{formatTbilisi(s.goesOut)}</span>} on {names(line)}</>}
              </>
            )}
          </p>
          <button type="button" className={QUIET} disabled={unpost.isPending} onClick={() => void answered(unpost.mutateAsync(s.id), 'Could not take it out')}>
            <Undo2 className="size-4" aria-hidden /> Take out
          </button>
        </div>
      )}

      {open.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {open.map((n) => (
            <label key={n} className="inline-flex items-center gap-1.5 text-slate-800">
              <input type="checkbox" className="size-4 accent-emerald-700" disabled={post.isPending} checked={chosen.includes(n)} onChange={() => toggle(n)} /> {NAME[n]}
            </label>
          ))}
          <span className="flex gap-2">
            <button type="button" className={QUIET} disabled={!chosen.length || post.isPending} onClick={() => void send(false)}><Send className="size-4" aria-hidden /> Put in the line</button>
            {social.on && <button type="button" className={QUIET} disabled={!chosen.length || post.isPending} onClick={() => void send(true)}>Post now</button>}
          </span>
        </div>
      )}

      {s.state === 'approved' && (
        <form onSubmit={byHand} className="flex items-end gap-2">
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-[12px] font-medium text-slate-600">Posted it yourself, for example on TikTok? Paste the link</span>
            <input value={url} onChange={(e) => setUrl(e.target.value)} maxLength={300} placeholder="https://www.tiktok.com/…" className={cn('h-9 w-full rounded-lg border px-3 text-[13px] focus:outline-none', url && !net ? 'border-amber-400' : 'border-slate-200 focus:border-slate-400')} />
          </label>
          <button type="submit" disabled={!net || posted.isPending} className={QUIET}>Save</button>
        </form>
      )}
    </div>
  );
}
