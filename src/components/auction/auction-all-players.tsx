'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useAuctionPackDetails, useAuctionPacks } from '@/hooks';
import { getErrorFeedback } from '@/lib/error-feedback';
import { cn } from '@/lib/utils';
import type { AuctionPackStatus } from '@/types';
import { mergePacks, type ExplorerRow, type PackRef } from './auction-pack-explore';
import { ExplorerBreakdown, ExplorerMore, ExplorerToolbar, SortHeader, usePackExplorer } from './auction-pack-explorer';
import { BAND_LABEL, BAND_STYLE, PlayerPhoto } from './auction-packs';

type Scope = 'ranked' | 'active' | 'all';
const SCOPE_LABEL: Record<Scope, string> = { ranked: 'Packs in ranked', active: 'Active packs', all: 'Every pack' };

function PlayerRow({ row }: { row: ExplorerRow }) {
  return (
    <tr className={cn('border-b border-slate-100 last:border-0', row.problems.length > 0 ? 'bg-red-50/40' : '')}>
      <td className="px-3 py-2">
        <div className="flex items-center gap-3">
          <PlayerPhoto player={row} />
          <div className="min-w-0">
            <div className="truncate font-medium text-slate-900">{row.name}</div>
            <div className="truncate text-xs text-slate-500">{[row.current_club, row.nationality, row.birth_year].filter(Boolean).join(' · ')}</div>
          </div>
        </div>
      </td>
      <td className="px-3 py-2 font-medium text-slate-700">{row.position_group ?? '—'}</td>
      <td className="px-3 py-2">
        {row.position ? (
          <span className="flex flex-wrap items-center gap-1">
            <span className="rounded bg-slate-900 px-1.5 py-0.5 text-xs font-semibold text-white">{row.position}</span>
            {row.alt_positions.map((value) => <span key={value} className="rounded border border-slate-300 px-1.5 py-0.5 text-xs font-medium text-slate-600">{value}</span>)}
          </span>
        ) : <span className="text-xs font-semibold text-red-600">Missing</span>}
      </td>
      <td className="px-3 py-2">
        <span className="flex flex-wrap gap-1">
          {row.cards.length === 0 ? <span className="text-xs font-semibold text-red-600">None</span> : row.cards.map((entry) => (
            <Badge key={entry.version} variant="outline" className={BAND_STYLE[entry.band]} title={BAND_LABEL[entry.band]}>
              {entry.rating} {entry.version}
            </Badge>
          ))}
        </span>
      </td>
      <td className="px-3 py-2">
        <span className="flex flex-wrap gap-1">
          {(row.packs ?? []).map((pack) => (
            <Link key={pack.id} href={`/auction/packs/${pack.id}`} className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs font-medium text-slate-700 hover:border-slate-400 hover:bg-white" title={`Open ${pack.title}`}>
              {pack.title}
            </Link>
          ))}
        </span>
      </td>
      <td className="px-3 py-2">
        {row.problems.length === 0
          ? <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"><Check className="h-3.5 w-3.5" /> Ready</span>
          : <span className="text-xs font-semibold text-red-600">Not ready</span>}
      </td>
    </tr>
  );
}

/** Every footballer of the packs once, with the same search, filters, sort and breakdown as a pack's own list. */
export function AuctionAllPlayers() {
  const list = useAuctionPacks();
  const [scope, setScope] = useState<Scope>('ranked');
  const chosen = useMemo(() => {
    const keep = (status: AuctionPackStatus, ranked: boolean) => (scope === 'all' ? true : scope === 'active' ? status === 'active' : status === 'active' && ranked);
    return (list.data?.data ?? []).filter((pack) => keep(pack.status, pack.in_ranked_rotation));
  }, [list.data, scope]);
  const ids = useMemo(() => chosen.map((pack) => pack.id), [chosen]);
  const details = useAuctionPackDetails(ids);
  const bands = list.data?.bands;
  const rows = useMemo(() => mergePacks(details.packs, bands ?? []), [details.packs, bands]);
  const refs: PackRef[] = useMemo(() => chosen.map((pack) => ({ id: pack.id, slug: pack.slug, title: pack.title.en ?? pack.slug })), [chosen]);
  // Until every pack is in, a footballer's list of packs may be short: nothing that reads it is offered or applied.
  const complete = !details.loading && details.failed === 0 && details.packs.length === ids.length;
  const explorer = usePackExplorer(rows, { key: 'rating', dir: 'desc' }, complete);

  if (list.isLoading) return <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading packs</div>;
  if (list.isError || !list.data) {
    return <div className="text-sm text-red-600">{getErrorFeedback(list.error, 'Could not load the packs').description ?? 'Could not load the packs'}</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/auction/packs" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"><ArrowLeft className="h-3.5 w-3.5" /> All packs</Link>
        <div className="flex items-center gap-2 text-sm text-slate-600">
          {details.loading ? <span className="inline-flex items-center gap-1 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading {details.packs.length} of {ids.length} packs</span> : null}
          <span>Counting</span>
          <select
            aria-label="Which packs to count"
            className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-800"
            value={scope}
            onChange={(event) => {
              setScope(event.target.value as Scope);
              explorer.set({ pack: '', notInPack: '', packCount: '' });
              if (explorer.sort.key === 'packs') explorer.setSort({ key: 'rating', dir: 'desc' });
            }}
          >
            {(Object.keys(SCOPE_LABEL) as Scope[]).map((value) => <option key={value} value={value}>{SCOPE_LABEL[value]}</option>)}
          </select>
        </div>
      </div>

      {details.failed > 0 ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {details.failed === 1 ? 'One pack' : `${details.failed} packs`} could not be loaded. Players only in {details.failed === 1 ? 'it' : 'them'} are missing below, and the packs shown for the others may be incomplete,
          so the pack filters, the sort by packs and the download are off until it loads.
          {' '}{getErrorFeedback(details.error, '').description ?? ''}
        </div>
      ) : null}

      {details.stale > 0 ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {details.stale === 1 ? 'One pack' : `${details.stale} packs`} could not be refreshed and {details.stale === 1 ? 'is' : 'are'} shown as last loaded, so this list and its download may be out of date. Reload the page to try again.
        </div>
      ) : null}

      <ExplorerToolbar explorer={explorer} fileName="auction-players-all-packs.csv" packs={refs} packsComplete={complete} />
      <ExplorerBreakdown explorer={explorer} />

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
              <SortHeader explorer={explorer} sortKey="name">Player</SortHeader>
              <SortHeader explorer={explorer} sortKey="line">Line</SortHeader>
              <SortHeader explorer={explorer} sortKey="position">Position · also plays</SortHeader>
              <SortHeader explorer={explorer} sortKey="rating">Ratings</SortHeader>
              <SortHeader explorer={explorer} sortKey="packs" disabled={!complete}>Packs</SortHeader>
              <th className="px-3 py-2 font-semibold">In matches</th>
            </tr>
          </thead>
          <tbody>
            {explorer.rows.slice(0, explorer.shown).map((row) => <PlayerRow key={row.id} row={row} />)}
          </tbody>
        </table>
        {explorer.rows.length === 0 ? (
          <div className="px-4 py-8 text-sm text-slate-500">
            {details.loading ? 'Loading the players' : ids.length === 0 ? 'No pack to count here.' : rows.length === 0 ? 'These packs have no players yet.' : 'No player matches these filters.'}
          </div>
        ) : null}
      </div>
      <ExplorerMore explorer={explorer} />
    </div>
  );
}
