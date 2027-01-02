'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import { Panel, Section } from '../hq-ui';
import { some } from './numbers';
import { FixBadge } from './top';
import { jobImpact, oldSources, type Job, type JobState } from './trouble';
import { healSays } from './heal';
import { whoFixes } from './who-fixes';

// HQ → Content → Football data: what the watchman found at each job. What needs a person is open and red; what was
// solved, is known or switched off stands grey behind one line each, with the same counts as on Today.

const QUIET: ReadonlyArray<{ key: JobState; says: (v: number) => string }> = [
  { key: 'known', says: (v) => `${some(v, 'source is', 'sources are')} out of date` },
  { key: 'solved', says: (v) => `${v} solved by a person` },
  { key: 'off', says: (v) => `${v} switched off` },
  { key: 'fine', says: (v) => `${v} did ${v === 1 ? 'its' : 'their'} work` },
];
const LONG = 140;
const Detail = ({ text, fold = false }: { text: string; fold?: boolean }) =>
  fold || text.length > LONG ? (
    <details className="mt-1">
      <summary className="w-fit cursor-pointer rounded text-[13px] font-medium text-slate-700 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Details</summary>
      <p className="mt-1 text-[13px] leading-relaxed text-slate-600 [overflow-wrap:anywhere]">{text}</p>
    </details>
  ) : (
    <p className="mt-0.5 text-[13px] leading-relaxed text-slate-600 [overflow-wrap:anywhere]">{text}</p>
  );

const Line = ({ job, now }: { job: Job; now?: number }) => {
  const impact = jobImpact(job);
  return (
    <li className={cn('px-4 py-2.5', job.state === 'new' && !healSays(job.detail) && 'bg-red-50/60')}>
      <p className="text-sm font-semibold text-slate-950">{impact.name}</p>
      <p className="text-[13px] leading-relaxed text-slate-800">{impact.forPlayers}</p>
      <p className={cn('text-[13px] leading-relaxed', impact.needsAction ? 'font-medium text-red-700' : 'text-slate-600')}>{impact.action}</p>
      {job.detail && <Detail text={job.detail} />}
      {job.state === 'new' && <FixBadge mark={whoFixes(`${job.id} ${job.title} ${job.detail}`, now)} className="mt-1.5" />}
    </li>
  );
};

const OldLine = ({ s, now }: { s: ReturnType<typeof oldSources>[number]; now?: number }) => (
  <li className="px-4 py-2.5">
    <p className="text-sm font-semibold text-slate-950">{s.name}</p>
    {s.means && <p className="text-[13px] leading-relaxed text-slate-800">{s.means}</p>}
    <p className={cn('text-[13px] leading-relaxed', s.needsAction ? 'font-medium text-red-700' : 'text-slate-600')}>{s.action}</p>
    {s.detail && <Detail text={s.detail} fold={s.log} />}
    <FixBadge mark={whoFixes(`${s.id} ${s.name} ${s.detail}`, now)} className="mt-1.5" />
  </li>
);

export function Jobs({ jobs, at, now }: { jobs: readonly Job[]; at: string; now?: number }) {
  const [open, setOpen] = useState<ReadonlySet<JobState>>(new Set(['known']));
  const news = jobs.filter((j) => j.state === 'new');
  const flip = (key: JobState) => setOpen((s) => new Set(s.has(key) ? [...s].filter((x) => x !== key) : [...s, key]));
  return (
    <Section title="Is every source all right?" description={`The sites and programs our football data comes from. A program looks every day at what each one brought. Last look ${formatTbilisi(at)}.`}>
      <Panel className="overflow-hidden">
        {news.length > 0 && <p className="px-4 py-3 text-sm font-semibold text-slate-950"><span className="mr-2.5 inline-block h-2 w-2 rounded-full bg-red-600" aria-hidden />{news.length} of our {jobs.length} sources {news.length === 1 ? 'is' : 'are'} broken</p>}
        {news.length > 0 && <ul className="divide-y divide-slate-100 border-t border-slate-100">{news.map((j) => <Line key={j.id} job={j} now={now} />)}</ul>}
        {QUIET.map(({ key, says }) => {
          const mine = jobs.filter((j) => j.state === key);
          if (mine.length === 0) return null;
          const on = open.has(key);
          return (
            <div key={key}>
              <button type="button" aria-expanded={on} onClick={() => flip(key)} className={cn('flex min-h-11 w-full items-center gap-1.5 border-t border-slate-100 px-4 text-left text-[13px] first:border-t-0 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand', key === 'known' ? 'font-semibold text-slate-950' : 'text-slate-700 hover:text-slate-950')}>{says(mine.length)}<ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', on && 'rotate-180')} aria-hidden /></button>
              {on && <ul className="divide-y divide-slate-100 border-t border-slate-100">{key === 'known' ? oldSources(jobs).map((s) => <OldLine key={s.id} s={s} now={now} />) : mine.map((j) => <Line key={j.id} job={j} now={now} />)}</ul>}
            </div>
          );
        })}
      </Panel>
    </Section>
  );
}
