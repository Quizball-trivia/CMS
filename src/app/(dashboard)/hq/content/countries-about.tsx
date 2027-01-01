'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Panel, Section } from '../hq-ui';
import type { AskStart } from './ask-content';
import type { AboutRow, Idea } from './countries-local';

// What each game has about a country, with what can be asked for there.

const number = (v: number) => v.toLocaleString('en-US');

/** The row an idea belongs to: one about the daily puzzle stands with its game. */
const rowOf = (i: Idea) => (i.ask.game === 'grid-daily' ? 'football-grid' : i.ask.game);
const ASK = 'relative z-10 h-10 shrink-0 sm:h-9';

export function IdeaList({ ideas, named, onAsk }: { ideas: readonly Idea[]; /** Say which game gets it. */ named?: boolean; onAsk: (start: AskStart) => void }) {
  return (
    <ul aria-label="Ideas" className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
      {ideas.map((i) => (
        <li key={i.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5">
          <span className="min-w-0 flex-1 basis-64"><b className="block text-sm font-semibold text-slate-950">{named ? `${i.title}, for ${i.game}` : i.title}</b><span className="text-[13px] text-slate-600">{i.why}</span></span>
          <Button variant="outline" aria-label={`${i.button}: ${i.title}`} onClick={() => onAsk(i.ask)} className="h-10 max-sm:w-full sm:h-9">{i.button}</Button>
        </li>
      ))}
    </ul>
  );
}

export interface AboutProps {
  place: string;
  rows: readonly AboutRow[];
  ideas: readonly Idea[];
  /** Set when it could not be read again since. */
  readAt: string | null;
  /** Set while nothing can be asked for: the id of the reason on the page. */
  off?: string;
  onAsk: (start: AskStart) => void;
  /** The games where a person sets how often the country sees a category, and the way there. */
  steered: ReadonlySet<string>;
  onSteer: (row: string) => void;
}
/** What our games have about a country, in two groups: nothing yet, and what is there. */
export function AboutCountry({ place, rows, ideas, readAt, off, onAsk, steered, onSteer }: AboutProps) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const flip = (key: string) => setOpen((was) => { const now = new Set(was); if (!now.delete(key)) now.add(key); return now; });
  const counted = rows.filter((r) => r.much !== 'unknown');
  const unsure = rows.filter((r) => r.much === 'unknown');
  const bothQuizEmpty = counted.some((r) => r.key === 'party-quiz' && r.much === 'nothing') && counted.some((r) => r.key === 'daily-challenges' && r.much === 'nothing');
  const nothingRows = counted.filter((r) => r.much === 'nothing' && !(bothQuizEmpty && r.key === 'daily-challenges'));
  const line = (r: AboutRow) => {
    const on = open.has(r.key);
    const mine = ideas.filter((i) => rowOf(i) === r.key);
    const bare = r.much === 'nothing' || r.much === 'unknown';
    const act = r.button || 'Ask for content';
    // Without a button the line itself says how something gets in.
    const short = r.short !== 'Nothing yet' ? r.short : (bothQuizEmpty && r.key === 'party-quiz' ? 'No content yet. Its questions go into Daily challenges too' : r.ask ? 'No content yet' : (r.also[0] ?? ''));
    return (
      <li key={r.key}>
        <div className="relative flex min-h-13 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 hover:bg-slate-50 sm:flex-nowrap">
          <button type="button" aria-expanded={on} aria-controls={`about-${r.key}`} onClick={() => flip(r.key)} className="grid min-w-0 flex-1 rounded text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand @[44rem]:grid-cols-[13rem_minmax(0,1fr)] @[44rem]:items-center">
            <span className="text-sm font-semibold text-slate-950">{r.name}</span>
            {short && <span className={cn('text-[13px]', r.much === 'nothing' ? 'text-slate-500' : 'text-slate-700')}>{short}</span>}
          </button>
          {r.much === 'making' ? null : bare && r.ask ? (
            <Button variant="outline" disabled={off !== undefined} aria-describedby={off} aria-label={`${act}: ${r.name}`} onClick={() => onAsk(r.ask!)} className={cn(ASK, 'max-sm:order-last max-sm:w-full')}>{act}</Button>
          ) : null}
          <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-500 transition-transform motion-reduce:transition-none', on && 'rotate-180')} aria-hidden />
        </div>
        <div id={`about-${r.key}`} hidden={!on} className="space-y-2 bg-slate-50 px-4 pb-3.5 pt-2.5 text-sm text-slate-700">
          <p className="max-w-[44rem]">{r.says}</p>
          {r.has.length > 0 && <ul className="flex flex-wrap gap-1.5">{r.has.map((c) => <li key={c.name} className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[13px] text-slate-800">{c.name}{c.questions !== null && <span className="tabular-nums text-slate-600"> {number(c.questions)}</span>}</li>)}</ul>}
          {r.also.map((text) => <p key={text} className="max-w-[44rem] text-[13px] text-slate-600">{text}</p>)}
          {mine.length > 0 && !bare && <IdeaList ideas={mine} onAsk={onAsk} />}
          <div className="flex flex-wrap gap-2 empty:hidden">
            {!bare && r.ask && <Button variant="outline" disabled={off !== undefined} aria-describedby={off} aria-label={`${act}: ${r.name}`} onClick={() => onAsk(r.ask!)} className="h-10"><Plus className="h-4 w-4" aria-hidden />{act}</Button>}
            {steered.has(r.key) && <Button variant="outline" onClick={() => onSteer(r.key)} className="h-auto min-h-10 max-sm:whitespace-normal">{`Choose what ${place} sees more of in ${r.name}`}</Button>}
            {r.link && <Button asChild variant="outline" className="h-10"><Link href={r.link.href}>{r.link.label}</Link></Button>}
          </div>
        </div>
      </li>
    );
  };
  const group = (title: string, list: readonly AboutRow[]) => list.length > 0 && (
    <Section title={title}><Panel className="@container overflow-hidden"><ul className="divide-y divide-slate-100">{list.map(line)}</ul></Panel></Section>
  );
  return (
    <div className="space-y-6">
      {readAt && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">Read {readAt}. It could not be read again since, so some of it may have changed.</p>}
      {group('Needs content', nothingRows)}
      {group('New questions waiting to go live', counted.filter((r) => r.much === 'making'))}
      {group('Ready', counted.filter((r) => r.much === 'good' || r.much === 'little'))}
      {group('Could not be read', counted.filter((r) => r.much === 'unread'))}
      {group('Not counted by country', unsure)}
    </div>
  );
}
