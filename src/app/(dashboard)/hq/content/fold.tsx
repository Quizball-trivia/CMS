'use client';

import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/** One closed line that opens. What is inside is only asked for then. */
export function Fold({ title, says, children, open: held, onOpen, flat, start = false }: { title: ReactNode; says: ReactNode; children: ReactNode; /** Set: somebody else keeps it open or closed. */ open?: boolean; onOpen?: (open: boolean) => void; /** A list goes to the edges. */ flat?: boolean; start?: boolean }) {
  const [own, setOwn] = useState(start);
  const open = held ?? own;
  const setOpen = onOpen ?? setOwn;
  return (
    <div className="border-b border-slate-200 last:border-b-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 w-full flex-wrap items-center gap-x-4 px-4 py-2.5 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
        <span className="text-sm font-semibold text-slate-950 md:w-52">{title}</span>
        <span className="min-w-0 flex-1 text-[13px] text-slate-600 max-md:order-last max-md:w-full max-md:flex-none">{says}</span>
        <ChevronDown className={cn('ml-auto h-4 w-4 shrink-0 text-slate-500 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && <div className={cn('border-t border-slate-100', !flat && 'bg-slate-50 p-4')}>{children}</div>}
    </div>
  );
}
