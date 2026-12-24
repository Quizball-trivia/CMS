'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, ChevronsUpDown, Download, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  AUCTION_PACK_BANDS,
  AUCTION_PACK_LINES,
  AUCTION_PACK_POSITIONS,
  type AuctionPackBand,
  type AuctionPackCardProblem,
  type AuctionPackLine,
  type AuctionPackPosition,
} from '@/types';
import {
  NO_FILTERS,
  SORT_LABEL,
  activeCount,
  breakdown,
  filterRows,
  firstDir,
  nationalityOptions,
  sortRows,
  toCsv,
  viewAsPack,
  type Breakdown,
  type Career,
  type ExplorerRow,
  type Filters,
  type PackCount,
  type PackRef,
  type Ready,
  type Sort,
  type SortKey,
  type Versions,
} from './auction-pack-explore';

const selectClass = 'h-9 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-800 disabled:opacity-50';
const BAND_LABEL: Record<AuctionPackBand, string> = { superstar: 'Superstar', star: 'Star', good: 'Good', squad: 'Squad' };

export interface Explorer<T extends ExplorerRow> {
  filters: Filters;
  /** Changes some filters and goes back to the first page of the list. */
  set: (patch: Partial<Filters>) => void;
  clear: () => void;
  sort: Sort;
  setSort: (sort: Sort) => void;
  /** A column header: first click sorts by it, the next turns it round. */
  toggleSort: (key: SortKey) => void;
  /** The footballers the filters leave, in the chosen order. */
  rows: T[];
  all: readonly T[];
  /** Every footballer before the filters, as the chosen pack files him (the same as `all` when no pack is chosen). */
  base: readonly T[];
  shown: number;
  showMore: () => void;
}

const PAGE_SIZE = 50;

/**
 * `packsComplete` is false on the list across packs while a pack is still loading or could not be loaded. Who is in which
 * pack is then not fully known, so a pack filter or a sort by packs that is already set is left out until it is.
 */
export function usePackExplorer<T extends ExplorerRow>(all: readonly T[], initialSort: Sort = { key: 'default', dir: 'asc' }, packsComplete = true): Explorer<T> {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSortState] = useState<Sort>(initialSort);
  const [shown, setShown] = useState(PAGE_SIZE);
  // With a pack chosen (the list across packs), every footballer of it is seen in the line that pack files him in.
  const applied = useMemo(() => (packsComplete ? filters : { ...filters, pack: '', notInPack: '', packCount: '' as const }), [filters, packsComplete]);
  const order = useMemo((): Sort => (!packsComplete && sort.key === 'packs' ? { key: 'rating', dir: 'desc' } : sort), [sort, packsComplete]);
  const seen = useMemo(() => viewAsPack(all, applied.pack), [all, applied.pack]);
  const rows = useMemo(() => sortRows(filterRows(seen, applied), order), [seen, applied, order]);
  const setSort = (next: Sort) => { setSortState(next); setShown(PAGE_SIZE); };
  return {
    filters: applied,
    set: (patch) => { setFilters((current) => ({ ...current, ...patch })); setShown(PAGE_SIZE); },
    clear: () => { setFilters(NO_FILTERS); setShown(PAGE_SIZE); },
    sort: order,
    setSort,
    // (From the order in use, which is not the stored one while a sort by packs is held back.)
    toggleSort: (key) => setSort(order.key === key ? { key, dir: order.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: firstDir(key) }),
    rows,
    all,
    base: seen,
    shown,
    showMore: () => setShown((current) => current + PAGE_SIZE),
  };
}

/** A table heading that sorts by its column. */
export function SortHeader<T extends ExplorerRow>({ explorer, sortKey, children, className, disabled = false }: { explorer: Explorer<T>; sortKey: SortKey; children: ReactNode; className?: string; disabled?: boolean }) {
  const active = explorer.sort.key === sortKey;
  const Icon = !active ? ChevronsUpDown : explorer.sort.dir === 'asc' ? ChevronUp : ChevronDown;
  return (
    <th className={cn('px-3 py-2 font-semibold', className)} aria-sort={active ? (explorer.sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        disabled={disabled}
        className={cn('inline-flex items-center gap-1 uppercase tracking-wide hover:text-slate-900 disabled:opacity-50', active ? 'text-slate-900' : '')}
        title={`Sort by ${SORT_LABEL[sortKey].toLowerCase()}`}
        onClick={() => explorer.toggleSort(sortKey)}
      >
        {children}
        <Icon className={cn('h-3.5 w-3.5', active ? '' : 'text-slate-300')} />
      </button>
    </th>
  );
}

const numberFrom = (text: string): number | null => {
  const value = Number.parseInt(text, 10);
  return Number.isFinite(value) ? value : null;
};

function NumberBox({ value, placeholder, label, onChange }: { value: number | null; placeholder: string; label: string; onChange: (value: number | null) => void }) {
  return (
    <input
      type="number"
      inputMode="numeric"
      aria-label={label}
      title={label}
      placeholder={placeholder}
      className="h-9 w-[4.5rem] rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-800 placeholder:text-slate-400"
      value={value ?? ''}
      onChange={(event) => onChange(numberFrom(event.target.value))}
    />
  );
}

const PROBLEM_LABEL: Record<AuctionPackCardProblem, string> = {
  no_photo: 'No photo',
  no_position: 'No exact position',
  position_off_line: 'Position not in his line',
  no_rating: 'No rating for this pack',
  no_line: 'No line',
};

function download(name: string, text: string) {
  // The mark at the start makes a spreadsheet read the accents in names correctly.
  const url = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const SORT_KEYS: SortKey[] = ['default', 'rating', 'prime', 'today', 'name', 'age', 'position', 'line', 'nationality', 'club'];

/**
 * Search, every filter, the sort and the download for a list of footballers. `packs` is given only on the list across
 * packs, where it adds the pack filters.
 */
export function ExplorerToolbar<T extends ExplorerRow>({ explorer, fileName, packs, packsComplete = true, searchPlaceholder = 'Search name, club or country' }: {
  explorer: Explorer<T>;
  fileName: string;
  packs?: readonly PackRef[];
  /** False while a pack is still loading or could not be loaded: who is in which pack is then not fully known, so the pack filters, the sort by packs and the download wait. */
  packsComplete?: boolean;
  searchPlaceholder?: string;
}) {
  const { filters, set, sort } = explorer;
  const nationalities = useMemo(() => nationalityOptions(explorer.all), [explorer.all]);
  const problems = useMemo(() => {
    const counts = new Map<AuctionPackCardProblem, number>();
    for (const row of explorer.all) for (const problem of row.problems) counts.set(problem, (counts.get(problem) ?? 0) + 1);
    return [...counts];
  }, [explorer.all]);
  const ready = useMemo(() => explorer.all.filter((row) => row.problems.length === 0).length, [explorer.all]);
  const active = activeCount(filters);
  const sortKeys = packs ? [...SORT_KEYS.filter((key) => key !== 'default'), 'packs' as const] : SORT_KEYS;
  const waiting = 'Available once every pack has loaded';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input className="pl-8" value={filters.search} onChange={(event) => set({ search: event.target.value })} placeholder={searchPlaceholder} />
        </div>
        <select aria-label="Sort by" className={selectClass} value={sort.key} onChange={(event) => { const key = event.target.value as SortKey; explorer.setSort({ key, dir: firstDir(key) }); }}>
          {sortKeys.map((key) => <option key={key} value={key} disabled={key === 'packs' && !packsComplete}>Sort: {SORT_LABEL[key]}</option>)}
        </select>
        <Button
          variant="outline"
          size="sm"
          className="h-9"
          disabled={sort.key === 'default'}
          title={sort.dir === 'desc' ? 'Highest first. Click for lowest first' : 'Lowest first. Click for highest first'}
          onClick={() => explorer.setSort({ key: sort.key, dir: sort.dir === 'asc' ? 'desc' : 'asc' })}
        >
          {sort.dir === 'desc' ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
          {sort.key === 'default' ? 'Order' : sort.dir === 'desc' ? 'High to low' : 'Low to high'}
        </Button>
        <Button variant="outline" size="sm" className="h-9" disabled={explorer.rows.length === 0 || !packsComplete} title={packsComplete ? 'Download the listed players as a spreadsheet file' : waiting} onClick={() => download(fileName, toCsv(explorer.rows))}>
          <Download className="h-4 w-4" /> Download ({explorer.rows.length})
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {packs ? (
          <>
            <select aria-label="In pack" disabled={!packsComplete} title={packsComplete ? undefined : waiting} className={selectClass} value={filters.pack} onChange={(event) => set({ pack: event.target.value })}>
              <option value="">In any pack</option>
              {packs.map((pack) => <option key={pack.id} value={pack.id}>In {pack.title}</option>)}
            </select>
            <select aria-label="Missing from pack" disabled={!packsComplete} title={packsComplete ? undefined : waiting} className={selectClass} value={filters.notInPack} onChange={(event) => set({ notInPack: event.target.value })}>
              <option value="">Missing from…</option>
              {packs.map((pack) => <option key={pack.id} value={pack.id}>Missing from {pack.title}</option>)}
            </select>
            <select aria-label="Number of packs" disabled={!packsComplete} title={packsComplete ? undefined : waiting} className={selectClass} value={filters.packCount} onChange={(event) => set({ packCount: event.target.value as PackCount })}>
              <option value="">Any number of packs</option>
              <option value="one">In one pack only</option>
              <option value="several">In two or more packs</option>
            </select>
          </>
        ) : null}
        <select aria-label="Line" className={selectClass} value={filters.line} onChange={(event) => set({ line: event.target.value as AuctionPackLine | '' })}>
          <option value="">All lines</option>
          {AUCTION_PACK_LINES.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        <select aria-label="Position" className={selectClass} value={filters.position} onChange={(event) => { const position = event.target.value as AuctionPackPosition | ''; set(position === '' ? { position, withAlt: false } : { position }); }}>
          <option value="">All positions</option>
          {AUCTION_PACK_POSITIONS.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        {filters.position !== '' ? (
          <label className="flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-700" title="Also list footballers who have this position under “also plays”">
            <input type="checkbox" checked={filters.withAlt} onChange={(event) => set({ withAlt: event.target.checked })} />
            or also plays it
          </label>
        ) : null}
        <select aria-label="Tier" className={selectClass} value={filters.band} onChange={(event) => set({ band: event.target.value as AuctionPackBand | '' })}>
          <option value="">All tiers</option>
          {AUCTION_PACK_BANDS.map((value) => <option key={value} value={value}>{BAND_LABEL[value]}</option>)}
        </select>
        <span className="flex items-center gap-1 text-xs text-slate-500">
          Rating
          <NumberBox label="Lowest rating" placeholder="from" value={filters.ratingMin} onChange={(ratingMin) => set({ ratingMin })} />
          <NumberBox label="Highest rating" placeholder="to" value={filters.ratingMax} onChange={(ratingMax) => set({ ratingMax })} />
        </span>
        <select aria-label="Nationality" className={cn(selectClass, 'max-w-[190px]')} value={filters.nationality} onChange={(event) => set({ nationality: event.target.value })}>
          <option value="">All nationalities</option>
          {nationalities.map((entry) => <option key={entry.nationality} value={entry.nationality}>{entry.nationality} ({entry.count})</option>)}
        </select>
        <select aria-label="Still playing or retired" className={selectClass} value={filters.career} onChange={(event) => set({ career: event.target.value as Career })}>
          <option value="">Playing and retired</option>
          <option value="playing">Still playing</option>
          <option value="retired">Retired</option>
        </select>
        <select aria-label="Cards" className={selectClass} value={filters.versions} onChange={(event) => set({ versions: event.target.value as Versions })}>
          <option value="">Any cards</option>
          <option value="two">Two cards: today and prime</option>
          <option value="today_only">Today card only</option>
          <option value="prime_only">Prime card only</option>
        </select>
        <span className="flex items-center gap-1 text-xs text-slate-500">
          Born
          <NumberBox label="Born in or after" placeholder="from" value={filters.bornFrom} onChange={(bornFrom) => set({ bornFrom })} />
          <NumberBox label="Born in or before" placeholder="to" value={filters.bornTo} onChange={(bornTo) => set({ bornTo })} />
        </span>
        <select aria-label="Ready for matches" className={selectClass} value={filters.ready} onChange={(event) => set({ ready: event.target.value as Ready })}>
          <option value="all">All {explorer.all.length} players</option>
          <option value="ready">Ready ({ready})</option>
          <option value="not_ready">Not ready ({explorer.all.length - ready})</option>
          {problems.map(([problem, count]) => <option key={problem} value={problem}>{PROBLEM_LABEL[problem]} ({count})</option>)}
        </select>
        {active > 0 ? (
          <Button variant="outline" size="sm" className="h-9 border-slate-300" onClick={explorer.clear}><X className="h-4 w-4" /> Clear {active} {active === 1 ? 'filter' : 'filters'}</Button>
        ) : null}
      </div>
    </div>
  );
}

function Bars({ title, items, onPick }: { title: string; items: { key: string; label: string; count: number; active: boolean }[]; onPick: (key: string) => void }) {
  const top = Math.max(1, ...items.map((item) => item.count));
  return (
    <div className="min-w-0">
      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</div>
      <div className="space-y-1">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            disabled={item.count === 0 && !item.active}
            title={item.active ? 'Click to drop this filter' : 'Click to list only these'}
            className={cn('group flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-xs disabled:opacity-40', item.active ? 'bg-slate-900 text-white' : 'hover:bg-slate-100')}
            onClick={() => onPick(item.key)}
          >
            <span className="w-[4.5rem] shrink-0 truncate font-medium">{item.label}</span>
            <span className={cn('h-2 rounded-sm', item.active ? 'bg-white/70' : 'bg-slate-400 group-hover:bg-slate-600')} style={{ width: `${Math.max(item.count > 0 ? 2 : 0, (item.count / top) * 100) * 0.55}%` }} />
            <span className={cn('tabular-nums', item.active ? 'text-white' : 'text-slate-600')}>{item.count}</span>
          </button>
        ))}
        {items.length === 0 ? <div className="text-xs text-slate-400">Nothing to count</div> : null}
      </div>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="text-lg font-bold leading-tight text-slate-900 tabular-nums">{value}</div>
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
    </div>
  );
}

/** What the listed footballers are made of. Every bar is also a filter: click it to list only those, click again to drop it. */
export function ExplorerBreakdown<T extends ExplorerRow>({ explorer }: { explorer: Explorer<T> }) {
  const [open, setOpen] = useState(true);
  const data: Breakdown = useMemo(() => breakdown(explorer.rows), [explorer.rows]);
  const { filters, set } = explorer;
  const dash = (value: number | null) => (value === null ? '—' : value);
  // A bar must count what clicking it lists. Clicking replaces that group's own filter and keeps the others, so each
  // group is counted with its own filter taken off.
  const bars = useMemo(() => {
    const without = (patch: Partial<Filters>) => breakdown(filterRows(explorer.base, { ...filters, ...patch }));
    return {
      ratings: without({ ratingMin: null, ratingMax: null }).ratings,
      lines: without({ line: '' }).lines,
      positions: without({ position: '', withAlt: false }).positions,
      nationalities: without({ nationality: '' }).nationalities,
      decades: without({ bornFrom: null, bornTo: null }).decades,
    };
  }, [explorer.base, filters]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <button type="button" className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="text-sm font-semibold text-slate-900">
          {data.total === explorer.all.length ? `All ${data.total} players` : `${data.total} of ${explorer.all.length} players`}
          <span className="ml-2 font-normal text-slate-500">
            average {dash(data.average)} · {data.ready} ready · {data.playing} still playing · {data.retired} retired
          </span>
        </span>
        {open ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
      </button>
      {open ? (
        <div className="space-y-4 border-t border-slate-100 px-4 py-3">
          <div className="flex flex-wrap gap-x-8 gap-y-2">
            <Figure label="Players" value={data.total} />
            <Figure label="Average rating" value={dash(data.average)} />
            <Figure label="Middle rating" value={dash(data.median)} />
            <Figure label="Highest" value={dash(data.highest)} />
            <Figure label="Lowest" value={dash(data.lowest)} />
            <Figure label="Ready for matches" value={data.ready} />
            <Figure label="With two cards" value={data.twoCards} />
          </div>
          <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-5">
            <Bars
              title="Rating"
              items={bars.ratings.map((bucket) => ({ key: bucket.label, label: bucket.label, count: bucket.count, active: filters.ratingMin === bucket.min && filters.ratingMax === bucket.max }))}
              onPick={(key) => {
                const bucket = bars.ratings.find((entry) => entry.label === key)!;
                const active = filters.ratingMin === bucket.min && filters.ratingMax === bucket.max;
                set(active ? { ratingMin: null, ratingMax: null } : { ratingMin: bucket.min, ratingMax: bucket.max });
              }}
            />
            <Bars
              title="Line"
              items={bars.lines.map((entry) => ({ key: entry.line, label: entry.line, count: entry.count, active: filters.line === entry.line }))}
              onPick={(key) => set({ line: filters.line === key ? '' : key as AuctionPackLine })}
            />
            <Bars
              title="Position"
              items={bars.positions.map((entry) => ({ key: entry.position, label: entry.position, count: entry.count, active: filters.position === entry.position }))}
              // A bar counts the footballers whose own position it is, so picking it lists exactly those.
              onPick={(key) => set({ position: filters.position === key ? '' : key as AuctionPackPosition, withAlt: false })}
            />
            <Bars
              title="Nationality (top 12)"
              items={bars.nationalities.slice(0, 12).map((entry) => ({ key: entry.nationality, label: entry.nationality, count: entry.count, active: filters.nationality === entry.nationality }))}
              onPick={(key) => set({ nationality: filters.nationality === key ? '' : key })}
            />
            <Bars
              title="Born"
              items={bars.decades.map((entry) => ({ key: String(entry.decade), label: `${entry.decade}s`, count: entry.count, active: filters.bornFrom === entry.decade && filters.bornTo === entry.decade + 9 }))}
              onPick={(key) => {
                const decade = Number(key);
                const active = filters.bornFrom === decade && filters.bornTo === decade + 9;
                set(active ? { bornFrom: null, bornTo: null } : { bornFrom: decade, bornTo: decade + 9 });
              }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** "Showing 50 of 312" with the button for the next 50, under a list. */
export function ExplorerMore<T extends ExplorerRow>({ explorer }: { explorer: Explorer<T> }) {
  if (explorer.rows.length <= explorer.shown) return null;
  return (
    <div className="flex items-center justify-between text-xs text-slate-500">
      <span>Showing {explorer.shown} of {explorer.rows.length}</span>
      <Button variant="outline" size="sm" onClick={explorer.showMore}>Show more</Button>
    </div>
  );
}
