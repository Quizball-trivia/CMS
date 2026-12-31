import { useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PageKey } from './pages';
import { standLine, type StandRow } from './stand';
import { FixBadge, ToneMark } from './top';
import { whoFixes } from './who-fixes';

const LINK = 'inline-flex min-h-9 items-center gap-1 rounded text-[13px] font-medium text-slate-950 underline decoration-slate-400 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

/** One line on Today: is all the rest all right? It opens to what was looked at, each with its number. */
export function AllRight({ rows, now, onPage }: { rows: readonly StandRow[]; now?: number; onPage: (page: PageKey, more?: Record<string, string>) => void }) {
  const [open, setOpen] = useState(false);
  const { tone, lines } = standLine(rows);
  const isWarning = (r: StandRow) => r.tone === 'bad' || r.tone === 'soon';
  const groups = [{ name: 'Look here', rows: rows.filter(isWarning) }, { name: 'Checked, all right', rows: rows.filter((r) => !isWarning(r)) }].filter((g) => g.rows.length > 0);
  // An AI at its limit comes back by itself, and a number that did not load is asked again: nobody has to mend it.
  const mends = (r: { key: string }) => !['codex', 'claude', 'limited'].includes(r.key) && !(r.key === 'players' && !rows.some((x) => x.key === 'players' && x.tone === 'bad'));
  const rowMark = (r: StandRow) => whoFixes(`${r.key} ${r.name} ${r.head ?? ''} ${r.text}`, now);
  return (
    <section aria-label="Is everything all right?" className={cn('hq-card overflow-hidden', tone === 'bad' && 'border-red-200')}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cn('flex min-h-12 w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand', tone === 'bad' && 'bg-red-50/60 hover:bg-red-50')}>
        <ToneMark tone={tone} />
        <span className="min-w-0 flex-1 space-y-2 text-sm leading-snug text-slate-800">{lines.map(({ key = '', head, text }) => <span key={head} className="block">{head && <b className={cn('font-semibold', tone === 'bad' ? 'text-red-700' : 'text-slate-950')}>{head} </b>}{(!open || !head) && text}{!open && head && mends({ key }) && <FixBadge mark={whoFixes(`${head} ${text}`, now)} className="mt-1 flex" />}</span>)}</span>
        <ChevronDown className={cn('mt-0.5 h-4 w-4 shrink-0 text-slate-500 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (<>
        {groups.map((g) => <div key={g.name}>
        <p className="border-t border-slate-200 px-4 pb-1 pt-3 text-[13px] font-semibold text-slate-700">{g.name}</p>
        <ul className="divide-y divide-slate-100">
          {g.rows.map((r) => (
            <li key={r.key} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 px-4 py-2.5 sm:grid-cols-[1.25rem_minmax(0,1fr)_auto]">
              <ToneMark tone={r.tone} />
              <div className="min-w-0 text-sm leading-snug text-slate-800">
                <p><b className={cn('font-semibold', r.tone === 'bad' ? 'text-red-700' : 'text-slate-950')}>{r.name}:</b> {r.text}{r.then && <span className="mt-0.5 block text-[13px] text-slate-700">{r.then}</span>}</p>
                {isWarning(r) && mends(r) && <FixBadge mark={rowMark(r)} className="mt-1" />}
              </div>
              {(r.tone === 'bad' || r.tone === 'soon' || r.key === 'old') && r.to && r.act && <button type="button" onClick={() => onPage(r.to!, r.more)} className={cn(LINK, 'max-sm:col-start-2 max-sm:w-fit sm:-my-1.5')}>{r.act}<ArrowRight className="h-3.5 w-3.5" aria-hidden /></button>}
            </li>
          ))}
        </ul></div>)}
      </>)}
    </section>
  );
}
