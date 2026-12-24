'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAppProblems } from '@/hooks/use-app-health';
import { georgiaDateTime, relativeTime } from '@/lib/analytics/format';
import { count, problemTitle, screenLabel } from '@/lib/app-health/words';
import type { AppHealthFilters, ProblemGroup, ProblemStateFilter } from '@/lib/app-health/types';
import { cn } from '@/lib/utils';
import { BUTTON, CARD, Empty, KindPill, LoadFailed, PlatformPill, problemHref, Spinner, StatePill } from './parts';

const PAGE = 50;
const STATES: { key: ProblemStateFilter; label: string }[] = [
  { key: 'active', label: 'To look at' }, { key: 'new', label: 'New' }, { key: 'came_back', label: 'Came back' },
  { key: 'fixed', label: 'Fixed' }, { key: 'ignored', label: 'Ignored' }, { key: 'all', label: 'All' },
];

export function ProblemsTab({ filters }: { filters: AppHealthFilters }) {
  const [state, setState] = useState<ProblemStateFilter>('active');
  // A page number belongs to one list; other filters start over.
  const list = JSON.stringify([filters, state]);
  const [page, setPage] = useState({ list, offset: 0 });
  const offset = page.list === list ? page.offset : 0;
  const q = useAppProblems({ ...filters, state, limit: PAGE, offset });
  const total = q.data?.total ?? 0;

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Which problems">
        {STATES.map((s) => (
          <button key={s.key} type="button" aria-pressed={state === s.key} onClick={() => setState(s.key)}
            className={cn('h-8 rounded-md border px-2.5 text-sm font-medium',
              state === s.key ? 'border-[#1E1F23] bg-[#1E1F23] text-white' : 'border-[#D0D1C9] bg-white text-[#1E1F23] hover:bg-[#F7F8F5]')}>{s.label}</button>
        ))}
      </div>
      {q.isLoading ? <Spinner />
        : !q.data ? <LoadFailed what="the problems" retry={() => void q.refetch()} />
          : !q.data.groups.length ? <Empty>{state === 'active' ? 'Nothing to look at in this period.' : 'No such problems in this period.'}</Empty>
            : (
              <ul className={CARD}>
                {q.data.groups.map((g) => <ProblemRow key={g.fingerprint} g={g} includeTest={filters.includeTest} />)}
              </ul>
            )}
      {(total > PAGE || offset > 0) && (
        <div className="mt-3 flex items-center justify-end gap-3 text-sm text-[#5B5E6B]">
          <span>{offset + 1}–{Math.min(offset + PAGE, total)} of {total}</span>
          <button type="button" disabled={offset === 0} onClick={() => setPage({ list, offset: Math.max(0, offset - PAGE) })} className={BUTTON}>Previous</button>
          <button type="button" disabled={offset + PAGE >= total} onClick={() => setPage({ list, offset: offset + PAGE })} className={BUTTON}>Next</button>
        </div>
      )}
    </>
  );
}

function ProblemRow({ g, includeTest }: { g: ProblemGroup; includeTest: boolean }) {
  const where = [
    g.screens[0] && screenLabel(g.screens[0].name),
    g.versions[0] && `version ${g.versions[0].name}${g.versions.length > 1 ? ` +${g.versions.length - 1}` : ''}`,
    g.phones[0] && `${g.phones[0].name}${g.phones.length > 1 ? ` +${g.phones.length - 1}` : ''}`,
  ].filter(Boolean).join(' · ');
  return (
    <li className="border-b border-[#EFF0EB] last:border-0">
      <Link href={problemHref(g.fingerprint, includeTest)} className="flex flex-col gap-2 px-4 py-3 hover:bg-[#F7F8F5] sm:flex-row sm:items-center sm:gap-6">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5"><StatePill state={g.state} /><KindPill kind={g.kind} />{g.platforms.map((p) => <PlatformPill key={p.name} platform={p.name} />)}</span>
          <span className="mt-1.5 line-clamp-2 break-words text-[15px] font-medium text-[#1E1F23]">{problemTitle(g)}</span>
          <span className="mt-0.5 block text-[13px] text-[#5B5E6B]">{where}</span>
        </span>
        <span className="flex shrink-0 items-baseline gap-3 text-sm sm:w-44 sm:flex-col sm:items-end sm:gap-0.5">
          <span className="text-[17px] font-semibold tabular-nums text-[#1E1F23]">{count(g.players, 'player')}</span>
          <span className="text-[13px] text-[#5B5E6B]">{count(g.count, 'time')} · <span title={georgiaDateTime(g.lastSeen)}>{relativeTime(g.lastSeen)}</span></span>
        </span>
      </Link>
    </li>
  );
}
