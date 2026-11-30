'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Download, Loader2, RotateCw, Search, SlidersHorizontal, User } from 'lucide-react';
import { toast } from 'sonner';
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AnalyticsShell } from '@/components/analytics/board/analytics-shell';
import { useAnalyticsPersons } from '@/hooks/use-analytics-board';
import { analyticsBoardService } from '@/services/analytics-board.service';
import { countryLabel } from '@/lib/audience-labels';
import { georgiaDateTime, relativeTime } from '@/lib/analytics/format';
import type { PersonKind, PersonRow } from '@/lib/analytics/types';
import { cn } from '@/lib/utils';

const PAGE = 100;
const KINDS: { key: PersonKind; label: string }[] = [
  { key: 'member', label: 'Members' }, { key: 'guest', label: 'Guests' }, { key: 'freecroco', label: 'Freecroco' },
];
const COLUMNS = ['person', 'id', 'country', 'firstSeen', 'lastSeen'] as const;
type Column = (typeof COLUMNS)[number];
const COLUMN_LABEL: Record<Column, string> = { person: 'Person', id: 'ID', country: 'Country', firstSeen: 'First seen', lastSeen: 'Last seen' };
const AVATAR = ['#E0533D', '#9FDFC2', '#D7E36A', '#D9488F', '#D6B0EA', '#8E9BE0', '#A68F5E', '#5BC0C9', '#7A2E52', '#4FA3C7'];

function avatarColor(s: string) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR[h % AVATAR.length];
}

function display(p: PersonRow): string {
  return p.email ?? p.name ?? (p.kind === 'guest' ? `Guest ${p.id.slice(0, 8)}` : p.id);
}

function detailHref(p: PersonRow): string | null {
  if (p.kind === 'member') return `/analytics/persons/registered/${p.id}`;
  if (p.kind === 'guest') return `/analytics/persons/guest/${p.id}`;
  return null;
}

/** Quote CSV cells and defuse spreadsheet formulas (a name starting with = + - @ or a control character would run). */
function csvCell(v: string | null) {
  const raw = v ?? '';
  const s = /^[=+\-@\t\r\n]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n']/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function PersonsCatalog() {
  const router = useRouter();
  const [kind, setKind] = useState<PersonKind>('member');
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [hideInternal, setHideInternal] = useState(true);
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [offset, setOffset] = useState(0);
  const [shown, setShown] = useState<Set<Column>>(new Set(['person', 'id', 'firstSeen', 'lastSeen']));
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => { setSearch(input.trim()); setOffset(0); }, 300);
    return () => clearTimeout(t);
  }, [input]);

  const q = useAnalyticsPersons({ kind, search, hideInternal, sort, limit: PAGE, offset });
  const total = q.data?.total ?? 0;

  const exportCsv = async () => {
    setExporting(true);
    try {
      const rows: PersonRow[] = [];
      for (let off = 0; off < 50_000; off += 500) {
        const page = await analyticsBoardService.persons({ kind, search: search || undefined, hideInternal, sort, limit: 500, offset: off });
        rows.push(...page.persons);
        if (page.persons.length < 500) break;
      }
      const lines = [['kind', 'id', 'name', 'email', 'country', 'first_seen', 'last_seen'].join(',')]
        .concat(rows.map((p) => [p.kind, p.id, p.name, p.email, p.country, p.firstSeen, p.lastSeen].map(csvCell).join(',')));
      const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `persons-${kind}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Export failed');
    } finally {
      setExporting(false);
    }
  };

  const copy = (id: string) => {
    void navigator.clipboard.writeText(id).then(() => toast.success('ID copied'), () => toast.error('Could not copy'));
  };

  return (
    <>
      <div className="mb-1 flex items-center gap-2">
        <User className="h-6 w-6 text-[#30A46C]" />
        <h1 className="text-[22px] font-bold text-[#1E1F23]">Persons</h1>
      </div>
      <p className="mb-5 text-[15px] text-[#1E1F23]">A catalog of all the people behind your events</p>

      <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-[#D0D1C9] pb-3">
        <label className="flex h-10 w-full max-w-md items-center gap-2 rounded-md border border-[#D0D1C9] bg-white px-3 focus-within:border-[#1d4aff]">
          <Search className="h-4 w-4 shrink-0 text-[#5B5E6B]" />
          <input value={input} onChange={(e) => setInput(e.target.value)}
            placeholder={kind === 'guest' ? 'Search by guest ID' : 'Search by name, email or Person ID'}
            className="h-full w-full bg-transparent text-[15px] outline-none placeholder:text-[#9A9CA6]" />
        </label>
        <div className="flex h-10 overflow-hidden rounded-md border border-[#D0D1C9] bg-white">
          {KINDS.map((k) => (
            <button key={k.key} type="button" onClick={() => { setKind(k.key); setOffset(0); }}
              className={cn('px-3 text-sm font-medium', kind === k.key ? 'bg-[#1E1F23] text-white' : 'text-[#1E1F23] hover:bg-[#F7F8F5]')}>
              {k.label}
            </button>
          ))}
        </div>
        {kind === 'member' && (
          <label className="ml-auto flex h-10 cursor-pointer items-center gap-3 rounded-md border border-[#D0D1C9] bg-white px-3 text-[15px] font-medium text-[#1E1F23]">
            Filter out internal and test users
            <button type="button" role="switch" aria-checked={hideInternal} onClick={() => { setHideInternal((v) => !v); setOffset(0); }}
              className={cn('relative h-5 w-9 rounded-full transition-colors', hideInternal ? 'bg-[#1d4aff]' : 'bg-[#D0D1C9]')}>
              <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', hideInternal ? 'left-[18px]' : 'left-0.5')} />
            </button>
          </label>
        )}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void q.refetch()}
          className="flex h-10 items-center gap-2 rounded-md border border-[#D0D1C9] bg-white px-3 text-[15px] font-medium text-[#1E1F23] hover:bg-[#F7F8F5]">
          <RotateCw className={cn('h-4 w-4', q.isFetching && 'animate-spin')} />Reload
        </button>
        <span className="text-[15px] text-[#1E1F23]">Total count: {total.toLocaleString('en-US')} persons</span>
        <div className="ml-auto flex gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger className="flex h-10 items-center gap-2 rounded-md border border-[#D0D1C9] bg-white px-3 text-[15px] font-medium text-[#1E1F23] hover:bg-[#F7F8F5]">
              <SlidersHorizontal className="h-4 w-4" />Configure columns
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {COLUMNS.map((c) => (
                <DropdownMenuCheckboxItem key={c} checked={shown.has(c)} disabled={c === 'person'}
                  onCheckedChange={(on) => setShown((s) => { const n = new Set(s); if (on) n.add(c); else n.delete(c); return n; })}>
                  {COLUMN_LABEL[c]}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger disabled={exporting || total === 0 || q.isPlaceholderData || input.trim() !== search}
              className="flex h-10 items-center gap-2 rounded-md border border-[#D0D1C9] bg-white px-3 text-[15px] font-medium text-[#1E1F23] hover:bg-[#F7F8F5] disabled:opacity-50">
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}Export
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => void exportCsv()}>CSV — {total > 50_000 ? 'first 50,000' : `all ${total.toLocaleString('en-US')}`} rows</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-[#D0D1C9] bg-white">
        <table className="w-full min-w-[760px] border-collapse">
          <thead>
            <tr className="border-b border-[#D0D1C9] text-left text-[13px] font-semibold uppercase tracking-wide text-[#5B5E6B]">
              {COLUMNS.filter((c) => shown.has(c)).map((c) => (
                <th key={c} className="px-6 py-3">
                  {c === 'firstSeen'
                    ? <button type="button" onClick={() => { setSort((s) => (s === 'newest' ? 'oldest' : 'newest')); setOffset(0); }} className="uppercase">
                        {COLUMN_LABEL[c]} {sort === 'newest' ? '↓' : '↑'}
                      </button>
                    : COLUMN_LABEL[c]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={cn(q.isFetching && q.isPlaceholderData && 'opacity-60')}>
            {q.data?.persons.map((p) => {
              const href = detailHref(p);
              const label = display(p);
              return (
                <tr key={`${p.kind}:${p.id}`} onClick={() => href && router.push(href)}
                  className={cn('border-b border-[#EFF0EB] last:border-0 text-[15px] text-[#1E1F23]', href && 'cursor-pointer hover:bg-[#F7F8F5]')}>
                  {shown.has('person') && (
                    <td className="px-6 py-2.5">
                      <span className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-[#1E1F23]"
                          style={{ background: avatarColor(label) }}>{label.charAt(0).toUpperCase()}</span>
                        {href
                          ? <Link href={href} onClick={(e) => e.stopPropagation()} className="truncate hover:text-[#1d4aff] hover:underline">{label}</Link>
                          : <span className="truncate">{label}</span>}
                      </span>
                    </td>
                  )}
                  {shown.has('id') && (
                    <td className="px-6 py-2.5">
                      <span className="flex items-center gap-1.5 font-mono text-[14px]">
                        {p.id}
                        <button type="button" aria-label="Copy ID" onClick={(e) => { e.stopPropagation(); copy(p.id); }}
                          className="rounded p-1 text-[#F54E00] hover:bg-[#FFF1EA]"><Copy className="h-4 w-4" /></button>
                      </span>
                    </td>
                  )}
                  {shown.has('country') && <td className="px-6 py-2.5">{p.country ? countryLabel(p.country.toUpperCase()) : '—'}</td>}
                  {shown.has('firstSeen') && (
                    <td className="whitespace-nowrap px-6 py-2.5">
                      <span className="border-b border-dashed border-[#9A9CA6]" title={georgiaDateTime(p.firstSeen)}>{relativeTime(p.firstSeen)}</span>
                    </td>
                  )}
                  {shown.has('lastSeen') && (
                    <td className="whitespace-nowrap px-6 py-2.5">
                      {p.lastSeen
                        ? <span className="border-b border-dashed border-[#9A9CA6]"
                            title={p.lastSeenIsDay ? `Last game started on ${p.lastSeen} (Georgia)` : georgiaDateTime(p.lastSeen)}>
                            {relativeTime(p.lastSeen, p.lastSeenIsDay)}
                          </span>
                        : <span className="text-[#9A9CA6]" title="Has not started a game">—</span>}
                    </td>
                  )}
                </tr>
              );
            })}
            {q.isLoading && <tr><td colSpan={5} className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-[#1d4aff]" /></td></tr>}
            {q.isError && <tr><td colSpan={5} className="py-10 text-center text-sm text-red-600">Could not load persons.</td></tr>}
            {q.data && q.data.persons.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-sm text-[#747EA2]">No persons match.</td></tr>}
          </tbody>
        </table>
      </div>

      {(total > PAGE || offset > 0) && (
        <div className="mt-3 flex items-center justify-end gap-3 text-sm text-[#5B5E6B]">
          <span>{offset < total ? `${(offset + 1).toLocaleString('en-US')}–${Math.min(offset + PAGE, total).toLocaleString('en-US')}` : 'Past the end'} of {total.toLocaleString('en-US')}</span>
          <button type="button" disabled={offset === 0} onClick={() => setOffset((o) => Math.max(0, o - PAGE))}
            className="h-9 rounded-md border border-[#D0D1C9] bg-white px-3 font-medium text-[#1E1F23] disabled:opacity-40">Previous</button>
          <button type="button" disabled={offset + PAGE >= total} onClick={() => setOffset((o) => o + PAGE)}
            className="h-9 rounded-md border border-[#D0D1C9] bg-white px-3 font-medium text-[#1E1F23] disabled:opacity-40">Next</button>
        </div>
      )}
    </>
  );
}

/** The catalog mounts inside the shell, so nothing is fetched while real-data pages are hidden. */
export default function PersonsPage() {
  return <AnalyticsShell><PersonsCatalog /></AnalyticsShell>;
}
