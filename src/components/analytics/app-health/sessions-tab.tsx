'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { useAppSessions } from '@/hooks/use-app-health';
import { countryLabel } from '@/lib/audience-labels';
import { georgiaDateTime, relativeTime } from '@/lib/analytics/format';
import { count, duration, platformLabel, sessionPlayer } from '@/lib/app-health/words';
import type { AppHealthFilters, AppSession } from '@/lib/app-health/types';
import { cn } from '@/lib/utils';
import { BUTTON, CARD, Empty, LoadFailed, sessionHref, Spinner } from './parts';

export interface SessionFilter { user: string; install: string; problems: boolean }

export function SessionsTab({ filters, value, onChange }: { filters: AppHealthFilters; value: SessionFilter; onChange: (v: SessionFilter) => void }) {
  const [input, setInput] = useState(value.user);
  useEffect(() => {
    if (input.trim() === value.user) return;
    const t = setTimeout(() => onChange({ ...value, user: input.trim() }), 400);
    return () => clearTimeout(t);
  }, [input, value, onChange]);

  const q = useAppSessions({
    user: value.user || undefined, install: value.install || undefined, problems: value.problems,
    platform: filters.platform, version: filters.version, includeTest: filters.includeTest,
  });
  const sessions = q.data?.pages.flatMap((p) => p.sessions) ?? [];

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="flex h-9 w-full items-center gap-2 rounded-md border border-[#D0D1C9] bg-white px-3 focus-within:border-[#1d4aff] sm:max-w-xs">
          <Search className="h-4 w-4 shrink-0 text-[#9A9CA6]" />
          <input value={input} maxLength={60} onChange={(e) => setInput(e.target.value)} aria-label="Find a player" placeholder="Player’s full nickname or ID"
            className="h-full w-full bg-transparent text-sm outline-none placeholder:text-[#9A9CA6]" />
        </label>
        <button type="button" aria-pressed={value.problems} onClick={() => onChange({ ...value, problems: !value.problems })}
          className={cn(BUTTON, value.problems && 'border-[#1E1F23] bg-[#1E1F23] text-white hover:bg-[#1E1F23]')}>Only with problems</button>
        {value.install && (
          <button type="button" onClick={() => onChange({ ...value, install: '' })} className={BUTTON}>Only phone {value.install.slice(0, 8)} ✕</button>
        )}
        <span className="text-[13px] text-[#5B5E6B]">Newest first, any day</span>
      </div>
      {q.isLoading ? <Spinner />
        : !q.data ? <LoadFailed what="the sessions" retry={() => void q.refetch()} />
          : !sessions.length ? <Empty>No sessions found.</Empty>
            : <ul className={CARD}>{sessions.map((s) => <SessionRow key={s.id} s={s} />)}</ul>}
      {q.hasNextPage && (
        <div className="mt-3 text-center">
          <button type="button" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} className={BUTTON}>
            {q.isFetchingNextPage && <Loader2 className="h-4 w-4 animate-spin" />}Load more
          </button>
          {q.isFetchNextPageError && <p className="mt-2 text-sm text-red-600">Could not load more.</p>}
        </div>
      )}
    </>
  );
}

function SessionRow({ s }: { s: AppSession }) {
  const seconds = (Date.parse(s.lastAt) - Date.parse(s.startedAt)) / 1000;
  return (
    <li className="border-b border-[#EFF0EB] last:border-0">
      <Link href={sessionHref(s.id)} className="flex flex-col gap-1 px-4 py-2.5 hover:bg-[#F7F8F5] sm:flex-row sm:items-center sm:gap-6">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-[15px] font-medium text-[#1E1F23]">{sessionPlayer(s)}</span>
            {s.crashed && <span className="rounded-md border border-red-600 bg-red-50 px-1.5 py-0.5 text-[12px] font-medium leading-tight text-red-700">Crashed</span>}
            {!s.crashed && s.problems > 0 && <span className="rounded-md border border-[#e4a604] px-1.5 py-0.5 text-[12px] font-medium leading-tight text-[#8A5A00]">{count(s.problems, 'problem')}</span>}
            {s.test && <span className="rounded-md border border-[#9A9CA6] px-1.5 py-0.5 text-[12px] font-medium leading-tight text-[#5B5E6B]">Test</span>}
          </span>
          <span className="mt-0.5 block text-[13px] text-[#5B5E6B]">
            {[platformLabel(s.platform), s.model, `version ${s.appVersion}`, s.country && countryLabel(s.country)].filter(Boolean).join(' · ')}
          </span>
        </span>
        <span className="shrink-0 text-[13px] text-[#5B5E6B] sm:w-56 sm:text-right">
          <span className="text-sm text-[#1E1F23]" title={georgiaDateTime(s.startedAt)}>{relativeTime(s.startedAt)}</span>
          {' · '}{duration(seconds)}
          <span className="sm:block"><span className="sm:hidden"> · </span>{count(s.screens, 'screen')}, {count(s.taps, 'tap')}</span>
        </span>
      </Link>
    </li>
  );
}
