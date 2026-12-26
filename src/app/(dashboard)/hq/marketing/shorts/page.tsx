'use client';

import { useState } from 'react';
import { Clapperboard, Loader2 } from 'lucide-react';
import { useAddShortVideo, useShorts, useShortSettings } from '@/hooks';
import { DEPARTMENT_LOOK } from '@/lib/hq-departments';
import { formatRelative, formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HqShort, HqShorts, ShortAsk, ShortsSocial } from '@/types';
import { EmptyState, Hero, HeroStat, HQ_PAGE, LoadErrorState, ON_HERO, Panel, RefreshErrorBanner, Section } from '../../hq-ui';
import { answered, ShortCard } from './short-card';
import { VideoList } from './videos';

// The Shorts Maker's page. The videos come from the YouTube watch, or from a link somebody pastes; the maker cuts Shorts out of
// them. A person watches each one, asks for changes in their own words, and approves. What is approved goes out on our own accounts (posts/page.tsx) or is downloaded.

const FIELD = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none';

function PasteVideo({ closedUntil }: { closedUntil: string | null }) {
  const add = useAddShortVideo();
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await answered(add.mutateAsync({ url: url.trim(), note: note.trim() || undefined }), 'Could not take this video', 'The maker has the video. Its Shorts appear here one by one.'))) return;
    setUrl('');
    setNote('');
  };
  return (
    <Panel className="p-4 sm:p-5">
      <form onSubmit={send} className="space-y-3">
        {closedUntil && <p className="text-sm text-amber-800">YouTube asked the maker to slow down. Paste links as usual: they start by themselves after {formatTbilisi(closedUntil)}.</p>}
        <div className="grid gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_auto] lg:items-end">
          <label>
            <span className="mb-1 block text-sm font-medium text-slate-900">YouTube link</span>
            <input className={FIELD} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" maxLength={300} disabled={add.isPending} required />
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium text-slate-900">
              What do you want from it? <span className="font-normal text-slate-500">Optional</span>
            </span>
            <input className={FIELD} value={note} onChange={(e) => setNote(e.target.value)} placeholder="The part where he loses in the last second" maxLength={500} disabled={add.isPending} />
          </label>
          <button type="submit" disabled={!url.trim() || add.isPending} className="inline-flex h-[42px] items-center justify-center gap-2 rounded-lg bg-slate-950 px-5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40">
            {add.isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Make Shorts
          </button>
        </div>
      </form>
    </Panel>
  );
}

function AutoSwitch({ maker }: { maker: HqShorts['maker'] }) {
  const settings = useShortSettings();
  return (
    <button type="button" role="switch" aria-checked={maker.auto} disabled={settings.isPending} onClick={() => void answered(settings.mutateAsync({ auto: !maker.auto }), 'Could not change it')} className={ON_HERO}>
      <span className={cn('relative h-5 w-9 rounded-full transition', maker.auto ? 'bg-brand' : 'bg-white/25')} aria-hidden>
        <span className={cn('absolute top-0.5 size-4 rounded-full bg-white transition-all', maker.auto ? 'left-[18px]' : 'left-0.5')} />
      </span>
      Makes Shorts by itself
    </button>
  );
}

const ASKED: Record<string, string> = { videos: 'Shorts from', comment: 'Change', 'take-back': 'Take a comment back', decide: 'Mark as', posted: 'Posted at', post: 'Post', unpost: 'Take out of the line', names: 'Name tags', settings: 'Makes Shorts by itself', creators: 'Use of the creator' };
const STATE: Record<string, string> = { approved: 'approved', unused: 'not using', check: 'open again' };

/** What the maker has not done yet, and what it could not do after the person was gone. */
function Asks({ asks }: { asks: ShortAsk[] }) {
  if (!asks.length) return null;
  return (
    <ul className="space-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm" aria-label="Asked for" aria-live="polite">
      {asks.map((a) => (
        <li key={a.id} className={a.refused ? 'text-amber-900' : 'text-slate-700'}>
          <span className="font-medium">{a.by}:</span> {ASKED[a.what] ?? a.what} {a.what === 'decide' ? STATE[a.text ?? ''] : a.text && `“${a.text}”`}{a.about && <span className="text-slate-500"> on {a.about}</span>}
          <span className={a.refused ? undefined : 'text-slate-500'}>{a.refused ? `. Not done: ${a.refused}` : '. Waiting for the maker'}</span>
        </li>
      ))}
    </ul>
  );
}

function Shorts({ items, empty, social }: { items: HqShort[]; empty: string; social?: ShortsSocial }) {
  if (!items.length) return <EmptyState>{empty}</EmptyState>;
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      {items.map((s) => (
        <ShortCard key={s.id} short={s} social={social} />
      ))}
    </div>
  );
}

export default function ShortsPage() {
  const q = useShorts();
  const [showUnused, setShowUnused] = useState(false);
  const look = DEPARTMENT_LOOK.marketing;
  const d = q.data;
  const by = (state: HqShort['state']) => (d?.shorts ?? []).filter((s) => s.state === state);
  const [check, approved, unused] = [by('check'), by('approved'), by('unused')];

  return (
    <div className={HQ_PAGE}>
      <Hero
        eyebrow="Marketing"
        icon={<Clapperboard className="size-7 shrink-0 opacity-90" aria-hidden />}
        title="Shorts"
        description="The Shorts Maker turns videos of people playing QuizBall into Shorts. You watch, ask for changes and approve. Nothing goes out that nobody approved."
        glow={look.hex}
        aside={d && <AutoSwitch maker={d.maker} />}
      >
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <HeroStat label="To check" value={d ? check.length : '…'} tone={check.length ? 'attention' : undefined} />
          <HeroStat label="Approved" value={d ? approved.length : '…'} tone={approved.length ? 'good' : undefined} />
          <HeroStat label="Our videos" value={d ? d.videos.filter((v) => v.state !== 'refused').length : '…'} />
          <HeroStat label="YouTube searched" value={d ? (d.maker.searchedAt ? formatRelative(d.maker.searchedAt) : 'Never') : '…'} />
        </div>
      </Hero>

      {q.error && !d ? (
        <LoadErrorState error={q.error} fallback="Could not load the Shorts" onRetry={() => void q.refetch()} />
      ) : (
        <>
          {q.error && <RefreshErrorBanner />}
          {d && !d.maker.on && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">The computer that makes the Shorts is off. What you ask for waits and starts when it is back.</p>
          )}
          {d && <Asks asks={d.asks} />}
          {d?.maker.searchProblem && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{d.maker.searchProblem}</p>}
          <Section title="Make Shorts from a video">
            <PasteVideo closedUntil={d?.maker.youtubeClosedUntil ?? null} />
          </Section>

          {d && (
            <>
              <VideoList videos={d.videos} />
              <Section title="To check" count={check.length} countTone="attention">
                <Shorts items={check} social={d.social} empty="Nothing to check. Paste a link above and new Shorts appear here." />
              </Section>
              <Section title="Approved" count={approved.length}>
                <Shorts items={approved} social={d.social} empty="Shorts you approve stay here, with where they are posted." />
              </Section>
              {unused.length > 0 && (
                <Section
                  title="Not using"
                  count={unused.length}
                  actions={
                    <button type="button" className="font-medium text-slate-700 underline-offset-4 hover:underline" onClick={() => setShowUnused((v) => !v)}>
                      {showUnused ? 'Hide' : 'Show'}
                    </button>
                  }
                >
                  {showUnused && <Shorts items={unused} social={d.social} empty="" />}
                </Section>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
