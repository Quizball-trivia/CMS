'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, ArrowUpDown, Pin, PinOff, Search } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { AnalyticsShell, TagPill } from '@/components/analytics/board/analytics-shell';
import {
  useAnalyticsTileIds,
  usePrefetchAnalyticsDashboard,
  usePreloadPinnedDashboards,
} from '@/hooks/use-analytics-board';
import { DASHBOARDS } from '@/lib/analytics/dashboards.generated';
import { georgiaDateTime, relativeTime } from '@/lib/analytics/format';
import { cn } from '@/lib/utils';

const PIN_KEY = 'qb.analytics.pins';

function readPins(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(PIN_KEY) ?? '{}') as Record<string, boolean>;
  } catch {
    return {};
  }
}

type SortKey = 'name' | 'created';

export default function DashboardsPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 });
  // The CMS renders behind the auth gate on the client, so reading browser storage at first render is safe.
  const [pins, setPins] = useState<Record<string, boolean>>(() => (typeof window === 'undefined' ? {} : readPins()));
  const { data: ids } = useAnalyticsTileIds();
  const live = useMemo(() => new Set(ids?.ids ?? []), [ids]);
  const prefetchDashboard = usePrefetchAnalyticsDashboard();
  const effectiveDashboards = useMemo(
    () => DASHBOARDS.map((d) => ({ ...d, pinned: pins[d.slug] ?? d.pinned })),
    [pins],
  );
  usePreloadPinnedDashboards(effectiveDashboards);

  const isPinned = (slug: string, fallback: boolean) => pins[slug] ?? fallback;
  const togglePin = (slug: string, current: boolean) => {
    const next = { ...pins, [slug]: !current };
    setPins(next);
    try { localStorage.setItem(PIN_KEY, JSON.stringify(next)); } catch { /* private mode: pin lasts this visit */ }
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return DASHBOARDS
      .map((d) => ({ ...d, isPinned: pins[d.slug] ?? d.pinned }))
      .filter((d) => (!pinnedOnly || d.isPinned)
        && (!q || d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q) || d.tags.some((t) => t.includes(q))))
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return sort.key === 'name'
          ? sort.dir * a.name.localeCompare(b.name)
          : sort.dir * (Date.parse(a.createdAt) - Date.parse(b.createdAt));
      });
  }, [search, pinnedOnly, sort, pins]);

  const sortIcon = (key: SortKey) => sort.key !== key ? <ArrowUpDown className="h-4 w-4 text-[#9A9CA6]" />
    : sort.dir === 1 ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />;
  const toggleSort = (key: SortKey) => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : 1 }));

  return (
    <AnalyticsShell>
      <div className="mb-4">
        <h1 className="text-[22px] font-bold text-[#1E1F23]">Dashboards</h1>
        <p className="text-sm text-[#5B5E6B]">
          Every PostHog dashboard, answered from our own data. Georgia time.
        </p>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="flex h-9 w-full max-w-sm items-center gap-2 rounded-md border border-[#D0D1C9] bg-white px-3 focus-within:border-[#1d4aff]">
          <Search className="h-4 w-4 text-[#9A9CA6]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search for dashboards"
            className="h-full w-full bg-transparent text-sm outline-none placeholder:text-[#9A9CA6]" />
        </label>
        <button type="button" onClick={() => setPinnedOnly((v) => !v)}
          className={cn('flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium',
            pinnedOnly ? 'border-[#1E1F23] bg-[#1E1F23] text-white' : 'border-[#D0D1C9] bg-white text-[#1E1F23] hover:bg-[#F7F8F5]')}>
          <Pin className="h-4 w-4" />Pinned
        </button>
      </div>

      <div className="overflow-x-auto rounded-md border border-[#D0D1C9] bg-white">
        <table className="w-full min-w-[860px] border-collapse">
          <thead>
            <tr className="border-b border-[#D0D1C9] text-left text-[13px] font-semibold uppercase tracking-wide text-[#5B5E6B]">
              <th className="w-12 px-4 py-3"><Checkbox aria-label="Select all" disabled /></th>
              <th className="w-10" />
              <th className="px-2 py-3">
                <button type="button" onClick={() => toggleSort('name')} className="flex items-center gap-1 uppercase">Name {sortIcon('name')}</button>
              </th>
              <th className="px-3 py-3">Tags</th>
              <th className="px-3 py-3">Folder</th>
              <th className="px-3 py-3">Created by</th>
              <th className="px-4 py-3 text-right">
                <button type="button" onClick={() => toggleSort('created')} className="ml-auto flex items-center gap-1 uppercase">Created {sortIcon('created')}</button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => {
              const insights = d.tiles.filter((t) => t.kind === 'insight');
              const insightIds = insights.map((t) => t.id);
              const ready = insights.filter((t) => live.has(t.id)).length;
              const warm = () => prefetchDashboard(d.slug, insightIds);
              return (
                <tr key={d.slug} onClick={() => router.push(`/analytics/${d.slug}`)} onMouseEnter={warm} onFocus={warm}
                  className="cursor-pointer border-b border-[#EFF0EB] last:border-0 hover:bg-[#F7F8F5]">
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}><Checkbox aria-label={`Select ${d.name}`} /></td>
                  <td className="py-3" onClick={(e) => e.stopPropagation()}>
                    <button type="button" aria-label={d.isPinned ? 'Unpin' : 'Pin'} onClick={() => togglePin(d.slug, isPinned(d.slug, d.pinned))}
                      className="rounded p-1 text-[#1E1F23] hover:bg-[#F0F1EC]">
                      {d.isPinned ? <Pin className="h-5 w-5 fill-current" /> : <PinOff className="h-5 w-5 text-[#9A9CA6]" />}
                    </button>
                  </td>
                  <td className="max-w-[520px] px-2 py-3">
                    <Link href={`/analytics/${d.slug}`} className="text-[17px] font-semibold text-[#1E1F23] hover:text-[#1d4aff]" onClick={(e) => e.stopPropagation()}>
                      {d.name}
                    </Link>
                    <p className="truncate text-[15px] text-[#5B5E6B]">{d.description}</p>
                    {ids && (
                      <p className={cn('mt-0.5 text-xs', ready === insights.length ? 'text-[#389E0D]' : 'text-[#9A9CA6]')}>
                        {ready} of {insights.length} charts live
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {d.tags.length ? <div className="flex max-w-[190px] flex-wrap gap-1">{d.tags.map((t) => <TagPill key={t} tag={t} />)}</div> : <span className="text-[#5B5E6B]">—</span>}
                  </td>
                  <td className="px-3 py-3 text-[#5B5E6B]">—</td>
                  <td className="px-3 py-3">
                    <span className="flex items-center gap-2 text-[15px] text-[#1E1F23]">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#DDB8EE] text-sm font-semibold text-[#3B1F4F]">T</span>you
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-[15px] text-[#1E1F23]">
                    <span className="border-b border-dashed border-[#9A9CA6]" title={georgiaDateTime(d.createdAt)}>{relativeTime(d.createdAt)}</span>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-sm text-[#747EA2]">No dashboards match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </AnalyticsShell>
  );
}
