'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, CircleAlert, CircleCheck, CircleHelp, CircleX, CloudOff, Plus, type LucideIcon } from 'lucide-react';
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
/** The first word alone where the list is narrow; a screen reader hears its own full name. */
function Words({ children }: { children: string }) {
  const [first, ...rest] = children.split(' ');
  return <span>{first}<span className="hidden @[44rem]:inline"> {rest.join(' ')}</span></span>;
}
const ACT = '@max-[44rem]:h-11 @[44rem]:w-40';
const number = (v: number) => v.toLocaleString('en-US');

export function AboutCountry({ place, rows, readAt, off, onAsk }: { place: string; rows: readonly AboutRow[]; /** Set when it could not be read again since. */ readAt: string | null; /** Set while nothing can be asked for: the id of the reason on the page. */ off?: string; onAsk: (start: AskStart) => void }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const flip = (key: string) => setOpen((was) => { const now = new Set(was); if (!now.delete(key)) now.add(key); return now; });
  const empty = rows.filter((r) => r.much === 'nothing').length;
  return (
    <Section title={`About ${place}, by game`} description={`What is about them, the most played game first. Click a game to read more.${empty ? ` ${empty} ${empty === 1 ? 'game has' : 'games have'} nothing.` : ''}`}>
      {readAt && <p role="status" className="mb-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">Read {readAt}. It could not be read again since, so some of it may have changed.</p>}
      <Panel className="@container overflow-hidden">
        <ul className="divide-y divide-slate-100">
          {rows.map((r) => {
            const { word, icon: Icon, tone } = MUCH[r.much];
            const on = open.has(r.key);
            return (
              <li key={r.key}>
                <div className="flex items-center gap-2 pr-3 hover:bg-slate-50 @[44rem]:pr-4">
                  <button type="button" aria-expanded={on} aria-controls={`about-${r.key}`} onClick={() => flip(r.key)} className="grid min-h-14 min-w-0 flex-1 grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-x-2.5 py-1.5 pl-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand @[44rem]:min-h-11 @[44rem]:grid-cols-[1rem_11.5rem_7rem_minmax(0,1fr)] @[44rem]:pl-4">
                    <ChevronDown className={cn('h-4 w-4 text-slate-500 transition-transform motion-reduce:transition-none', !on && '-rotate-90')} aria-hidden />
                    <span className="truncate text-sm font-semibold text-slate-950">{r.name}</span>
                    <span className={cn('flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium', tone)}><Icon className="h-4 w-4 shrink-0" aria-hidden />{word}</span>
                    <span className="truncate text-[13px] text-slate-700 @max-[44rem]:col-span-2 @max-[44rem]:col-start-2">{r.short}</span>
                  </button>
                  {r.ask && <Button variant="outline" size="sm" disabled={off !== undefined} aria-describedby={off} aria-label={`${r.button}: ${r.name}`} onClick={() => onAsk(r.ask!)} className={ACT}><Plus className="h-4 w-4" aria-hidden /><Words>{r.button}</Words></Button>}
                  {r.link && <Button asChild variant="outline" size="sm" className={ACT}><Link href={r.link.href} aria-label={r.link.label}><Words>{r.link.label}</Words></Link></Button>}
                </div>
                <div id={`about-${r.key}`} hidden={!on} className="space-y-1.5 pb-3.5 pl-9.5 pr-4 text-sm text-slate-700 @[44rem]:pl-10.5">
                  <p className="max-w-[44rem]">{r.says}</p>
                  {r.has.length > 0 && <ul className="flex flex-wrap gap-1.5 py-0.5">{r.has.map((c) => <li key={c.name} className="rounded-md bg-slate-100 px-2 py-0.5 text-[13px] text-slate-800">{c.name}{c.questions !== null && <span className="tabular-nums text-slate-600"> {number(c.questions)}</span>}</li>)}</ul>}
                  {r.also.map((line) => <p key={line} className="max-w-[44rem] text-[13px] text-slate-600">{line}</p>)}
                </div>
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
        <ul className="grid gap-3 @[34rem]:grid-cols-2 @[46rem]:grid-cols-3">
          {ideas.map((i) => (
            <li key={i.key} className="flex">
              <Panel className="flex w-full flex-col p-3.5">
                <p className={HQ_LABEL}>{i.game}</p>
                <p className="mt-1 text-[15px] font-semibold leading-snug text-slate-950">{i.title}</p>
                <p className="mb-3 mt-1 text-[13px] text-slate-600">{i.why}</p>
                <Button variant="outline" aria-label={`${i.button}: ${i.title}`} onClick={() => onAsk(i.ask)} className="mt-auto w-full max-sm:h-11">{i.button}</Button>
              </Panel>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
