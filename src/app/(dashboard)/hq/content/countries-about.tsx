'use client';

import Link from 'next/link';
import { CircleAlert, CircleCheck, CircleHelp, CircleX, CloudOff, Plus, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { HQ_LABEL, Panel, Section } from '../hq-ui';
import type { AskStart } from './ask-content';
import type { AboutRow, Idea, Much } from './countries-local';

// The first two parts of a country: what each game has about it, and ideas that are ready to ask for.

const MUCH: Record<Much, { word: string; icon: LucideIcon; tone: string }> = {
  good: { word: 'Good', icon: CircleCheck, tone: 'text-emerald-700' },
  little: { word: 'A little', icon: CircleAlert, tone: 'text-amber-700' },
  nothing: { word: 'Nothing', icon: CircleX, tone: 'text-red-700' },
  unread: { word: 'Not read', icon: CloudOff, tone: 'text-slate-600' },
  unknown: { word: 'Not counted', icon: CircleHelp, tone: 'text-slate-600' },
};
const number = (v: number) => v.toLocaleString('en-US');

export function AboutCountry({ place, rows, readAt, off, onAsk }: { place: string; rows: readonly AboutRow[]; /** Set when it could not be read again since. */ readAt: string | null; /** Set while nothing can be asked for: the id of the reason on the page. */ off?: string; onAsk: (start: AskStart) => void }) {
  const empty = rows.filter((r) => r.much === 'nothing').length;
  return (
    <Section title={`About ${place}, by game`} description={`What players see that is about them, the most played game first.${empty ? ` ${empty} ${empty === 1 ? 'game has' : 'games have'} nothing.` : ''}`}>
      {readAt && <p role="status" className="mb-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">Read {readAt}. It could not be read again since, so some of it may have changed.</p>}
      <Panel className="@container overflow-hidden">
        <ul className="divide-y divide-slate-100">
          {rows.map((r) => {
            const { word, icon: Icon, tone } = MUCH[r.much];
            return (
              <li key={r.key} className="grid items-center gap-x-5 gap-y-2.5 px-4 py-3.5 @[44rem]:grid-cols-[11rem_minmax(0,1fr)_12rem]">
                <div className="flex items-start justify-between gap-3 @[44rem]:block">
                  <p className="text-sm font-semibold text-slate-950">{r.name}</p>
                  <p className={cn('flex shrink-0 items-center gap-1.5 text-[13px] font-medium @[44rem]:mt-1', tone)}><Icon className="h-4 w-4" aria-hidden />{word}</p>
                </div>
                <div className="min-w-0 space-y-1 text-sm text-slate-700">
                  <p>{r.says}</p>
                  {r.has.length > 0 && <ul className="flex flex-wrap gap-1.5 py-0.5">{r.has.map((c) => <li key={c.name} className="rounded-md bg-slate-100 px-2 py-0.5 text-[13px] text-slate-800">{c.name}{c.questions !== null && <span className="tabular-nums text-slate-600"> {number(c.questions)}</span>}</li>)}</ul>}
                  {r.also.map((line) => <p key={line} className="text-[13px] text-slate-600">{line}</p>)}
                </div>
                {r.ask && <Button variant="outline" disabled={off !== undefined} aria-describedby={off} aria-label={`${r.button}: ${r.name}`} onClick={() => onAsk(r.ask!)} className="w-full max-sm:h-11"><Plus className="h-4 w-4" aria-hidden />{r.button}</Button>}
                {r.link && <Button asChild variant="outline" className="w-full max-sm:h-11"><Link href={r.link.href}>{r.link.label}</Link></Button>}
              </li>
            );
          })}
        </ul>
      </Panel>
    </Section>
  );
}

export function Ideas({ ideas, note, onAsk }: { ideas: readonly Idea[]; /** What is missing here. */ note: string | null; onAsk: (start: AskStart) => void }) {
  return (
    <Section title="Ideas" description="A button opens the window, already filled in. Nothing is made before you say so there.">
      {note && <p role="status" className="mb-2.5 text-[13px] text-slate-600">{note}</p>}
      <div className="@container">
        <ul className="grid gap-3 @[34rem]:grid-cols-2 @[60rem]:grid-cols-3">
          {ideas.map((i) => (
            <li key={i.key} className="flex">
              <Panel className="flex w-full flex-col p-4">
                <p className={HQ_LABEL}>{i.game}</p>
                <p className="mt-1.5 text-[15px] font-semibold leading-snug text-slate-950">{i.title}</p>
                <p className="mb-4 mt-1 text-sm text-slate-600">{i.why}</p>
                <Button variant="outline" aria-label={`${i.button}: ${i.title}`} onClick={() => onAsk(i.ask)} className="mt-auto w-full max-sm:h-11">{i.button}</Button>
              </Panel>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
