'use client';

import { use, useMemo, useState } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { AnalyticsShell, TagPill } from '@/components/analytics/board/analytics-shell';
import { DashboardGrid } from '@/components/analytics/board/dashboard-grid';
import { useAnalyticsTileIds } from '@/hooks/use-analytics-board';
import { DASHBOARDS } from '@/lib/analytics/dashboards.generated';

export default function DashboardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const dashboard = DASHBOARDS.find((d) => d.slug === slug);
  const [refreshKey, setRefreshKey] = useState(0);
  const ids = useAnalyticsTileIds();
  const data = ids.data;
  const available = useMemo(() => new Set(data?.ids ?? []), [data]);
  if (!dashboard) notFound();

  const insights = dashboard.tiles.filter((t) => t.kind === 'insight');
  const ready = insights.filter((t) => available.has(t.id)).length;

  return (
    <AnalyticsShell>
      <div className="mb-1 flex items-center gap-1 text-sm text-[#5B5E6B]">
        <Link href="/analytics" className="hover:text-[#1d4aff]">Dashboards</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="truncate text-[#1E1F23]">{dashboard.name}</span>
      </div>
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] font-bold text-[#1E1F23]">{dashboard.name}</h1>
          {dashboard.description && <p className="mt-0.5 max-w-4xl text-sm text-[#5B5E6B]">{dashboard.description}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {dashboard.tags.map((t) => <TagPill key={t} tag={t} />)}
            {data && <span className="text-xs text-[#9A9CA6]">{ready} of {insights.length} charts live</span>}
          </div>
        </div>
        <button type="button" onClick={() => { setRefreshKey((k) => k + 1); if (ids.isError) void ids.refetch(); }}
          className="flex h-9 items-center gap-1.5 rounded-md border border-[#D0D1C9] bg-white px-3 text-sm font-medium text-[#1E1F23] hover:bg-[#F7F8F5]">
          <RefreshCw className="h-4 w-4" />Refresh
        </button>
      </div>
      {ids.isError && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          Could not load which charts are live, so every chart shows as waiting. Press Refresh to try again.
        </div>
      )}
      <DashboardGrid tiles={dashboard.tiles} availableIds={available} refreshKey={refreshKey} />
    </AnalyticsShell>
  );
}
