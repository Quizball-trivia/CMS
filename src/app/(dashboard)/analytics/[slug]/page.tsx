'use client';

import { use, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { notFound, useRouter } from 'next/navigation';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { AnalyticsShell, TagPill } from '@/components/analytics/board/analytics-shell';
import { oldestTimestamp } from '@/lib/analytics/freshness';
import { Freshness } from '@/components/analytics/freshness';
import { DashboardGrid } from '@/components/analytics/board/dashboard-grid';
import {
  useAnalyticsDashboardTiles,
  useRefreshAnalyticsDashboard,
  useRefreshAnalyticsTile,
} from '@/hooks/use-analytics-board';
import { DASHBOARDS, LEGACY_DASHBOARD_REDIRECTS } from '@/lib/analytics/dashboards';
import { cn } from '@/lib/utils';

export default function DashboardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const router = useRouter();
  const redirectTarget = LEGACY_DASHBOARD_REDIRECTS[slug];

  useEffect(() => {
    if (redirectTarget) router.replace(`/analytics/${redirectTarget}`);
  }, [redirectTarget, router]);

  const dashboard = DASHBOARDS.find((d) => d.slug === slug);

  const insights = useMemo(
    () => (dashboard ? dashboard.tiles.filter((t) => t.kind === 'insight') : []),
    [dashboard],
  );
  const insightIds = useMemo(() => insights.map((t) => t.id), [insights]);

  const batch = useAnalyticsDashboardTiles(slug, insightIds);
  const { refresh, isRefreshing, refreshError } = useRefreshAnalyticsDashboard(slug, insightIds);
  const { refreshTile, refreshingIds, tileErrors } = useRefreshAnalyticsTile(slug);

  const missingIds = useMemo(() => new Set(batch.data?.missing ?? []), [batch.data]);
  const mergedErrors = useMemo(
    () => ({ ...(batch.data?.errors ?? {}), ...tileErrors }),
    [batch.data, tileErrors],
  );

  if (redirectTarget) return null;
  if (!dashboard) notFound();

  const loaded = insightIds.map((id) => batch.data?.tiles[id]).filter((tile) => tile !== undefined);
  const oldest = oldestTimestamp(loaded.map((tile) => tile.computedAt));
  const label = loaded.every((tile) => tile.engine === 'clickhouse') ? 'ClickHouse · oldest chart' : 'Oldest chart';
  const ready = batch.data ? insights.filter((t) => batch.data.tiles[t.id]).length : null;
  const busy = isRefreshing || batch.isFetching;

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
            {ready !== null && <span className="text-xs text-[#9A9CA6]">{ready} of {insights.length} charts loaded</span>}
            {oldest && <Freshness label={label} asOf={oldest} />}
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => { void refresh(); }}
          className="flex h-9 items-center gap-1.5 rounded-md border border-[#D0D1C9] bg-white px-3 text-sm font-medium text-[#1E1F23] hover:bg-[#F7F8F5] disabled:opacity-60"
        >
          <RefreshCw className={cn('h-4 w-4', busy && 'animate-spin')} />Refresh
        </button>
      </div>
      {((batch.isError && !batch.data) || refreshError) && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {refreshError ?? 'Could not load this dashboard. Press Refresh to try again.'}
        </div>
      )}
      <DashboardGrid
        tiles={dashboard.tiles}
        results={batch.data?.tiles ?? {}}
        missingIds={missingIds}
        errors={mergedErrors}
        isInitialLoading={batch.isFetching}
        isBatchError={batch.isError}
        refreshingIds={refreshingIds}
        onRefreshTile={(id) => { void refreshTile(id); }}
      />
    </AnalyticsShell>
  );
}
