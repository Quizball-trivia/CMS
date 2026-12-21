'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { useHqPurchases, useHqStripeMoney } from '@/hooks';
import { countryFlag, countryName } from '@/lib/hq-analytics';
import { cn } from '@/lib/utils';
import type { HqPurchase, PurchaseFilter } from '@/types';
import { EmptyState, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../hq-ui';
import { at, count, FILTERS, gotLine, money, PLATFORM, STATES } from './money';

/** Every purchase, newest first: who, what they got, how much, and what became of it. */
export function Purchases() {
  const [filter, setFilter] = useState<PurchaseFilter>('all');
  const [page, setPage] = useState(1);
  const { data, error, refetch, isPlaceholderData } = useHqPurchases(filter, page);
  const dashboardUrl = useHqStripeMoney(30).data?.dashboardUrl ?? null;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  // The list got shorter while an older page was open (an unpaid checkout was paid): show its last page.
  if (data && !isPlaceholderData && page > pages) setPage(pages);

  return (
    <Section
      title="Who bought what"
      description="Every checkout a player started, newest first."
      actions={
        <div className="flex flex-wrap gap-1" role="group" aria-label="Which purchases">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => { setFilter(f.key); setPage(1); }}
              className={cn('rounded-md px-3 py-1.5 text-[13px] font-medium transition', filter === f.key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900')}
            >
              {f.label}
            </button>
          ))}
        </div>
      }
    >
      {error && data && <RefreshErrorBanner />}
      {error && !data ? (
        <LoadErrorState error={error} fallback="Could not load the purchases" onRetry={() => void refetch()} />
      ) : !data ? (
        <EmptyState>Loading…</EmptyState>
      ) : data.items.length === 0 ? (
        <EmptyState>{filter === 'all' ? 'Nobody has started a checkout yet.' : 'None.'}</EmptyState>
      ) : (
        <>
          <Panel className={cn('overflow-x-auto transition-opacity', isPlaceholderData && 'opacity-60')}>
            <table className="w-full text-sm sm:min-w-[46rem]">
              <thead>
                <tr className="border-b border-slate-200">
                  {['Player', 'Bought', 'Price', 'Status', 'When'].map((h) => (
                    <th key={h} scope="col" className={cn(HQ_LABEL, 'px-3 py-3 sm:px-4', h === 'Price' ? 'text-right' : 'text-left', (h === 'Status' || h === 'When') && 'hidden sm:table-cell')}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((p) => <PurchaseLine key={p.id} p={p} dashboardUrl={dashboardUrl} />)}
              </tbody>
            </table>
          </Panel>
          {pages > 1 && (
            <nav className="flex items-center justify-between text-sm text-slate-600" aria-label="Pages">
              <span className="tabular-nums">Page {page} of {pages} · {count(data.total)} in all</span>
              <span className="flex gap-2">
                <PageButton disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</PageButton>
                <PageButton disabled={page >= pages} onClick={() => setPage(page + 1)}>Older</PageButton>
              </span>
            </nav>
          )}
        </>
      )}
    </Section>
  );
}

function PageButton({ children, ...props }: React.ComponentProps<'button'>) {
  return <button type="button" {...props} className="rounded-md border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-40">{children}</button>;
}

function PurchaseLine({ p, dashboardUrl }: { p: HqPurchase; dashboardUrl: string | null }) {
  const state = STATES[p.state];
  const got = gotLine(p.got);
  // A sale nobody was charged for shows its price quietly.
  const charged = p.paidAt !== null;
  const when = at(p.paidAt ?? p.openedAt);
  // On a phone the status and time sit under the product instead of in columns of their own.
  const status = <span className={cn('inline-flex whitespace-nowrap rounded px-2 py-0.5 text-[13px] font-medium', state.tone)} title={state.hint}>{state.label}</span>;
  return (
    <tr className="border-b border-slate-100 align-top last:border-0">
      <th scope="row" className="px-3 py-3 text-left font-normal sm:px-4">
        <Link href={`/analytics/persons/registered/${p.userId}`} className="break-words font-medium text-slate-900 [overflow-wrap:anywhere] hover:underline">
          <span title={p.country ? countryName(p.country) : 'Country not known'}>{countryFlag(p.country)}</span> {p.nickname ?? 'No name'}
        </Link>
        {p.email && <span className="block max-w-[7.5rem] truncate sm:max-w-[16rem] text-[13px] text-slate-500" title={p.email}>{p.email}</span>}
      </th>
      <td className="max-w-[22rem] px-3 py-3 sm:px-4">
        <span className="font-medium text-slate-900">{p.product.name}</span>
        {p.platform !== 'web' && <span className="ml-2 text-[13px] text-slate-500">{PLATFORM[p.platform]}</span>}
        {got && got.toLowerCase() !== p.product.name.toLowerCase() && <span className="block text-[13px] text-slate-500">{got}</span>}
        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 sm:hidden">{status}<span className="text-[13px] text-slate-500">{when}</span></span>
      </td>
      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums sm:px-4">
        <span className={cn('font-display text-base', charged ? 'font-semibold text-slate-950' : 'text-slate-400')}>{money(p.priceCents)}</span>
        {p.returnedCents > 0 && <span className="block text-[13px] text-slate-500">{money(p.returnedCents)} back</span>}
        {p.reducedPrice && p.returnedCents === 0 && <span className="block text-[13px] text-slate-500">lower price</span>}
      </td>
      <td className="hidden px-4 py-3 sm:table-cell">
        {status}
        {p.state === 'card_country' && p.cardCountry && <span className="mt-0.5 block text-[13px] text-slate-500">{countryName(p.cardCountry)} card</span>}
      </td>
      <td className="hidden whitespace-nowrap px-4 py-3 text-slate-600 sm:table-cell">
        {when}
        {p.paymentIntent && dashboardUrl && (
          <a href={`${dashboardUrl}payments/${encodeURIComponent(p.paymentIntent)}`} target="_blank" rel="noreferrer" className="mt-0.5 flex items-center gap-0.5 text-[13px] text-slate-500 hover:text-slate-900 hover:underline">
            Open in Stripe <ArrowUpRight className="size-3.5" aria-hidden />
          </a>
        )}
      </td>
    </tr>
  );
}
