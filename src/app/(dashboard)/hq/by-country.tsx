'use client';

import { ChevronDown } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { countryFlag, countryName } from '@/lib/hq-analytics';

// The small "By country" list under a main number: every country with its count, biggest first, and at the end the
// people who are in the number but in no country, so the list always adds up to the number it opened from.

const n = (v: number) => v.toLocaleString('en-US');

/** A part of the whole as a percent; "<0.1%" for a sliver. */
function part(v: number, whole: number): string {
  const pct = whole > 0 ? (v / whole) * 100 : 0;
  return pct > 0 && pct < 0.1 ? '<0.1%' : `${pct >= 10 ? Math.round(pct) : Math.round(pct * 10) / 10}%`;
}

export interface CountryCount {
  country: string;
  count: number;
}

export function ByCountry({ of, rows, total, rest, note }: {
  /** The number it belongs to, for the button's name. */
  of: string;
  rows: CountryCount[];
  /** The number the rows are part of. Without it the list stands on its own: no shares and no rest. */
  total?: number;
  /** Who is in the total but in no country. */
  rest?: string;
  note?: string;
}) {
  const list = rows.filter((r) => r.count > 0).sort((a, b) => b.count - a.count || countryName(a.country).localeCompare(countryName(b.country)));
  if (list.length === 0) return null;
  const biggest = list[0]!.count;
  const left = total === undefined ? 0 : total - list.reduce((sum, r) => sum + r.count, 0);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`${of} by country`} className="group mx-3 mb-2 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[12px] font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950">
        By country <ChevronDown className="h-3.5 w-3.5 transition group-data-[state=open]:rotate-180" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" collisionPadding={16} className="max-h-[min(24rem,70dvh)] w-[min(21rem,calc(100vw-2rem))] overflow-y-auto p-1.5">
        {note && <p className="px-2 pb-1.5 pt-1 text-[12px] leading-snug text-slate-500">{note}</p>}
        {list.map((r) => (
          // Items, so the arrow keys walk the list; choosing one does nothing and keeps it open.
          <DropdownMenuItem key={r.country} onSelect={(e) => e.preventDefault()} className="relative cursor-default gap-2.5 overflow-hidden text-sm tabular-nums">
            <span className="absolute inset-y-0.5 left-0 rounded bg-emerald-100/70" style={{ width: `${(r.count / biggest) * 100}%` }} aria-hidden />
            <span className="relative text-base leading-none" aria-hidden>{countryFlag(r.country)}</span>
            <span className="relative min-w-0 flex-1 truncate text-slate-900">{countryName(r.country)}</span>
            <b className="relative font-semibold text-slate-950">{n(r.count)}</b>
            {total !== undefined && <span className="relative w-12 text-right text-[12px] text-slate-500">{part(r.count, total)}</span>}
          </DropdownMenuItem>
        ))}
        {left > 0 && total !== undefined && (
          <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="mt-1 cursor-default gap-2.5 rounded-none border-t border-slate-200 text-[13px] tabular-nums text-slate-600">
            <span className="min-w-0 flex-1 leading-snug">{rest ?? 'No country'}</span>
            <b className="font-semibold text-slate-950">{n(left)}</b>
            <span className="w-12 text-right text-[12px] text-slate-500">{part(left, total)}</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
