'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAddShortVideo, useShortCreator, useShortFace, useShortNames } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HqShortVideo } from '@/types';
import { errorMessage, Panel, Section } from '../../hq-ui';
import { LATER } from './short-card';

const SMALL = 'inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] font-medium text-slate-700 transition hover:border-slate-300 hover:text-slate-950 disabled:opacity-40';
const link = (id: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
const minutes = (s: number | null) => (s ? `${Math.max(1, Math.round(s / 60))} min` : null);
const views = (n: number | null) => (n ? `${new Intl.NumberFormat('en', { notation: 'compact' }).format(n)} views` : null);

function status(v: HqShortVideo): { text: string; tone: string } {
  if (v.blocked) return { text: 'We do not use this creator', tone: 'text-slate-500' };
  if (v.state === 'working') return { text: v.doing ?? 'Working on it', tone: 'text-sky-700' };
  if (v.state === 'waiting') return { text: v.doing ?? 'Waiting for its turn', tone: 'text-slate-600' };
  if (v.state === 'found') return { text: 'No Shorts made yet', tone: 'text-slate-600' };
  if (v.state === 'done') return { text: v.problem ?? `${v.shorts} Short${v.shorts === 1 ? '' : 's'}`, tone: v.problem ? 'text-amber-800' : 'text-brand-deep' };
  return { text: v.problem ?? 'It did not work', tone: v.state === 'refused' ? 'text-amber-800' : 'text-red-700' };
}

function Face({ videoId, id, looks }: { videoId: string; id: string; looks: string }) {
  const face = useShortFace(videoId, id);
  // A signed address of one small picture: next/image would only add a second trip.
  // eslint-disable-next-line @next/next/no-img-element
  return face.data ? <img src={face.data} alt={looks} className="size-11 shrink-0 rounded-lg object-cover" /> : <span className="size-11 shrink-0 rounded-lg bg-slate-100" aria-hidden />;
}

/** The maker does not guess names: a wrong name tag is worse than none. A person says once per video who is who. */
function Names({ video }: { video: HqShortVideo }) {
  const save = useShortNames();
  const people = video.people ?? [];
  const now = Object.fromEntries(people.map((p) => [p.id, video.names?.[p.id] ?? p.name ?? '']));
  const [edits, setEdits] = useState<Record<string, string>>({});
  const names = { ...now, ...edits };
  const dirty = people.some((p) => names[p.id].trim() !== now[p.id]);
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ videoId: video.id, names }, { onSuccess: (r) => { setEdits({}); toast.success(r.waiting ? LATER : 'Saved. The Shorts you have not approved yet get these names.'); }, onError: (err) => toast.error(errorMessage(err, 'Could not save the names')) });
      }}
    >
      {people.map((p) => (
        <label key={p.id} className="flex items-center gap-2">
          <Face videoId={video.id} id={p.id} looks={p.looks} />
          <span>
            <span className="block text-[12px] text-slate-600">Name on the Short</span>
            <input aria-label={`Name of: ${p.looks}`} value={names[p.id]} maxLength={24} disabled={save.isPending} placeholder="No name tag" onChange={(e) => setEdits((x) => ({ ...x, [p.id]: e.target.value }))} className="h-8 w-40 rounded-lg border border-slate-200 px-2.5 text-[13px] placeholder:text-slate-400 focus:border-slate-400 focus:outline-none" />
          </span>
        </label>
      ))}
      <button type="submit" disabled={!dirty || save.isPending} className={SMALL}>
        Save names
      </button>
    </form>
  );
}

function Row({ video: v }: { video: HqShortVideo }) {
  const add = useAddShortVideo();
  const creator = useShortCreator();
  const s = status(v);
  const start = (force?: boolean) => add.mutate({ url: link(v.id), force }, { onSuccess: (r) => r.waiting && toast.success(LATER), onError: (e) => toast.error(errorMessage(e, 'Could not start it')) });
  const unnamed = v.state === 'done' && !!v.people?.length && !v.people.some((p) => v.names?.[p.id] ?? p.name);
  const [open, setOpen] = useState(false);
  return (
    <li className="space-y-3 px-4 py-3.5 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-64">
          <a href={link(v.id)} target="_blank" rel="noreferrer" className="block truncate text-sm font-medium text-slate-950 underline-offset-2 hover:underline">
            {v.title ?? link(v.id)}
          </a>
          <p className="truncate text-[13px] text-slate-500">{[v.channel, minutes(v.duration), views(v.views), v.by === 'agent' ? 'found by the YouTube watch' : null].filter(Boolean).join(', ')}</p>
        </div>
        <p className={cn('flex max-w-md items-center gap-1.5 text-[13px] font-medium', s.tone)} aria-live="polite">
          {v.state === 'working' && <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />}
          {s.text}
        </p>
        <div className="flex gap-2">
          {!v.blocked && v.state === 'found' && <button type="button" className={SMALL} disabled={add.isPending} onClick={() => start()}>Make Shorts</button>}
          {!v.blocked && v.state === 'done' && <button type="button" className={SMALL} disabled={add.isPending} onClick={() => start()}>More Shorts</button>}
          {!v.blocked && v.state === 'failed' && <button type="button" className={SMALL} disabled={add.isPending} onClick={() => start()}>Try again</button>}
          {!v.blocked && v.state === 'refused' && v.canTry && <button type="button" className={SMALL} disabled={add.isPending} onClick={() => start(true)}>It is QuizBall, make them</button>}
          {!!v.people?.length && !unnamed && !v.blocked && <button type="button" className={SMALL} aria-expanded={open} onClick={() => setOpen((x) => !x)}>Names</button>}
          {v.channel && (v.blocked || v.shorts > 0 || v.state === 'done' || v.state === 'found') && (
            <button type="button" className={SMALL} disabled={creator.isPending} title={v.blocked ? `Use videos of ${v.channel} again` : `Stop using videos of ${v.channel} and hide their Shorts`} onClick={() => creator.mutate({ channel: v.channel!, blocked: !v.blocked }, { onSuccess: (r) => r.waiting && toast.success(LATER), onError: (e) => toast.error(errorMessage(e, 'Could not save')) })}>
              {v.blocked ? 'Use them again' : 'Stop using creator'}
            </button>
          )}
        </div>
      </div>
      {!v.blocked && (unnamed || open) && (
        <div className={cn(unnamed && 'rounded-xl bg-amber-50 p-3')}>
          {unnamed && <p className="mb-2 text-[13px] font-medium text-amber-900">Who is who? Until you say it, the Shorts have no name tags.</p>}
          <Names video={v} />
        </div>
      )}
    </li>
  );
}

const FIRST = 6;

export function VideoList({ videos }: { videos: HqShortVideo[] }) {
  const [all, setAll] = useState(false);
  if (!videos.length) return null;
  const rank = { working: 0, waiting: 1, found: 2, failed: 3, done: 4, refused: 5 } as const;
  // Most watched first: the order in which the maker takes them.
  const sorted = [...videos].sort((a, b) => rank[a.state] - rank[b.state] || (b.views ?? 0) - (a.views ?? 0));
  const shown = all ? sorted : sorted.slice(0, FIRST);
  return (
    <Section title="Videos" count={videos.length}>
      <Panel>
        <ul className="divide-y divide-slate-100">
          {shown.map((v) => (
            <Row key={v.id} video={v} />
          ))}
        </ul>
        {sorted.length > FIRST && (
          <button type="button" className="w-full border-t border-slate-100 py-3 text-[13px] font-medium text-slate-700 hover:bg-slate-50" onClick={() => setAll((x) => !x)}>
            {all ? 'Show fewer' : `Show all ${sorted.length}`}
          </button>
        )}
      </Panel>
    </Section>
  );
}
