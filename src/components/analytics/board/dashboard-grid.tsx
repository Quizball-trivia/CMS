'use client';

import { useEffect, useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Clock3, Loader2, MoreHorizontal, RefreshCw, Smartphone, MousePointerClick, Info } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { relativeTime, georgiaDateTime } from '@/lib/analytics/format';
import type { InsightTileDef, TextTileDef, TileDef, TileLayout, TileResult } from '@/lib/analytics/types';
import { TileChart } from './tile-chart';

const ROW_PX = 72;

function placement(layout: TileLayout | null, fallbackRows: number) {
  const rows = layout?.h ?? fallbackRows;
  return {
    style: {
      '--tile-col': layout ? `${layout.x + 1} / span ${layout.w}` : 'auto / span 6',
      '--tile-row': layout ? `${layout.y + 1} / span ${layout.h}` : `auto / span ${rows}`,
      '--tile-h': `${rows * ROW_PX + (rows - 1) * 16}px`,
    } as React.CSSProperties,
    className: 'min-h-[var(--tile-h)] lg:min-h-0 lg:[grid-column:var(--tile-col)] lg:[grid-row:var(--tile-row)]',
  };
}

/** react-markdown hands each renderer its AST node; keep it off the DOM element. */
function withoutNode<T extends object>(props: T): Omit<T, 'node'> {
  return Object.fromEntries(Object.entries(props).filter(([k]) => k !== 'node')) as Omit<T, 'node'>;
}

const MD: Components = {
  h1: (p) => <h2 className="mb-2 mt-1 text-base font-semibold" {...withoutNode(p)} />,
  h2: (p) => <h2 className="mb-2 mt-1 text-base font-semibold" {...withoutNode(p)} />,
  h3: (p) => <h3 className="mb-1.5 mt-1 text-sm font-semibold" {...withoutNode(p)} />,
  p: (p) => <p className="my-1.5" {...withoutNode(p)} />,
  ul: (p) => <ul className="my-1.5 list-disc space-y-0.5 pl-5" {...withoutNode(p)} />,
  a: (p) => <a className="font-medium text-[#1d4aff] hover:underline" {...withoutNode(p)} />,
  code: (p) => <code className="rounded bg-[#F0F1EC] px-1 py-0.5 text-[12px]" {...withoutNode(p)} />,
  table: (p) => <table className="my-2 w-full border-collapse text-xs" {...withoutNode(p)} />,
  th: (p) => <th className="border-b border-[#E5E7E0] px-2 py-1 text-left font-semibold" {...withoutNode(p)} />,
  td: (p) => <td className="border-b border-[#EFF0EB] px-2 py-1" {...withoutNode(p)} />,
};

function TextTile({ tile }: { tile: TextTileDef }) {
  const p = placement(tile.layout, 3);
  return (
    <div style={p.style} className={`${p.className} overflow-auto rounded-md border border-[#D0D1C9] bg-white px-4 py-3`}>
      <div className="text-[13px] leading-relaxed text-[#1E1F23]">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={MD}>{tile.body}</ReactMarkdown>
      </div>
    </div>
  );
}

function Waiting({ needs }: { needs: InsightTileDef['needs'] }) {
  const Icon = needs === 'mobile' ? Smartphone : MousePointerClick;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 rounded-md bg-[#F7F8F5] px-6 text-center">
      <Icon className="h-5 w-5 text-[#9A9CA6]" />
      <p className="text-sm font-medium text-[#5B5E6B]">
        {needs === 'mobile' ? 'Waiting for app tracking' : 'Waiting for web tracking'}
      </p>
      <p className="max-w-xs text-xs text-[#9A9CA6]">
        {needs === 'mobile'
          ? 'This chart uses events from the Android/iOS app. It fills in once a new app build sends them to us.'
          : 'This chart uses browser events (page views, clicks, errors). It fills in once our own tracking is live.'}
      </p>
    </div>
  );
}

/** One shared interval for the whole dashboard so "Computed 3 minutes ago" keeps counting without 27 timers. */
function useMinuteTick(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

interface InsightTileProps {
  tile: InsightTileDef;
  result?: TileResult;
  missing: boolean;
  error?: string;
  loading: boolean;
  onRefresh: () => void;
  now: number;
}

function InsightTile({ tile, result, missing, error, loading, onRefresh, now }: InsightTileProps) {
  const p = placement(tile.layout, 5);
  const available = !missing;

  return (
    <div style={p.style} className={`${p.className} group flex flex-col rounded-md border border-[#D0D1C9] bg-white`}>
      <div className="flex items-start gap-2 px-4 pb-1 pt-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold leading-snug text-[#1E1F23]" title={tile.name}>{tile.name}</h3>
          {tile.description && (
            <p className="line-clamp-2 text-xs leading-relaxed text-[#747EA2]" title={tile.description}>{tile.description}</p>
          )}
        </div>
        {available && (
          <DropdownMenu>
            <DropdownMenuTrigger aria-label={`Actions for ${tile.name}`} className="rounded p-1 text-[#747EA2] opacity-60 hover:bg-[#F0F1EC] hover:opacity-100">
              <MoreHorizontal className="h-4 w-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onRefresh}>
                <RefreshCw className="mr-2 h-4 w-4" />Refresh
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="relative min-h-0 flex-1 px-4 pb-2 pt-1">
        {missing ? <Waiting needs={tile.needs} />
          : error && !result ? <div className="flex h-full items-center justify-center text-sm text-red-600">{error}</div>
          : result ? <TileChart tile={tile} result={result} />
          : null}
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#1d4aff]" />
          </div>
        )}
      </div>
      {available && result && (
        <div className="flex items-center gap-3 border-t border-[#EFF0EB] px-4 py-1.5 text-[11px] text-[#9A9CA6]">
          {result.note && (
            <span className="flex min-w-0 items-center gap-1 text-[#B66A00]" title={result.note}>
              <Info className="h-3 w-3 shrink-0" /><span className="truncate">{result.note}</span>
            </span>
          )}
          <span className="ml-auto flex shrink-0 items-center gap-1" title={georgiaDateTime(result.computedAt)}>
            <Clock3 className="h-3 w-3" />Computed {relativeTime(result.computedAt, false, now)}
          </span>
        </div>
      )}
    </div>
  );
}

export interface DashboardGridProps {
  tiles: TileDef[];
  results: Record<string, TileResult>;
  missingIds: Set<string>;
  errors: Record<string, string>;
  isInitialLoading: boolean;
  isBatchError: boolean;
  refreshingIds: Set<string>;
  onRefreshTile: (id: string) => void;
}

export function DashboardGrid({
  tiles, results, missingIds, errors, isInitialLoading, isBatchError, refreshingIds, onRefreshTile,
}: DashboardGridProps) {
  const now = useMinuteTick();
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:[grid-auto-rows:72px]">
      {tiles.map((t) => {
        if (t.kind === 'text') return <TextTile key={t.id} tile={t} />;
        const missing = missingIds.has(t.id);
        const result = results[t.id];
        const error = errors[t.id] ?? (isBatchError && !result && !missing ? 'Could not load this chart.' : undefined);
        const loading = !missing && ((isInitialLoading && !result && !error) || refreshingIds.has(t.id));
        return (
          <InsightTile
            key={t.id}
            tile={t}
            result={result}
            missing={missing}
            error={error}
            loading={loading}
            onRefresh={() => onRefreshTile(t.id)}
            now={now}
          />
        );
      })}
    </div>
  );
}
