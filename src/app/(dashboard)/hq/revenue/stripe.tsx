'use client';

import { ArrowUpRight } from 'lucide-react';
import { useHqStripeMoney } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HqStripeMoney, StripeAmount, StripePart } from '@/types';
import { EmptyState, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../hq-ui';
import { at, money, onDate, plural } from './money';

const PAYOUT: Record<string, string> = { paid: 'Paid out', pending: 'On its way', in_transit: 'On its way', canceled: 'Canceled', failed: 'Failed' };
const amounts = (list: StripeAmount[]) => (list.length ? list.map((m) => money(m.amount, m.currency)).join(' + ') : money(0));

/** Stripe's own figures: what it charges us, what it holds, and what reached the bank. */
export function StripeSection({ days }: { days: number }) {
  const { data, error, refetch } = useHqStripeMoney(days);
  return (
    <Section
      title="Stripe"
      description={data ? `Everything on our Stripe account, read at ${at(data.fetchedAt)}. App Store and Google Play sales are not in it.` : 'Everything on our Stripe account.'}
      actions={
        data?.dashboardUrl && (
          <a href={data.dashboardUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-slate-900 hover:underline">
            Open Stripe <ArrowUpRight className="size-4" aria-hidden />
          </a>
        )
      }
    >
      {error && data && <RefreshErrorBanner />}
      {error && !data ? (
        <LoadErrorState error={error} fallback="Could not read Stripe" onRetry={() => void refetch()} />
      ) : !data ? (
        <EmptyState>Reading Stripe…</EmptyState>
      ) : data.mode === null ? (
        <EmptyState>Stripe is not connected on this environment.</EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Activity part={data.activity} days={days} />
          <Panel className="p-4">
            <h3 className="font-medium text-slate-900">On the Stripe balance</h3>
            <Read part={data.balance} needs="Balance">
              {(b) => (
                <dl className="mt-3 space-y-2 text-sm">
                  <Line label="Ready to pay out">{amounts(b.available)}</Line>
                  <Line label="Still clearing">{amounts(b.pending)}</Line>
                </dl>
              )}
            </Read>
          </Panel>
          <Panel className="p-4">
            <h3 className="font-medium text-slate-900">Sent to the bank</h3>
            <Read part={data.payouts} needs="Payouts">
              {(p) =>
                p.items.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">No payouts yet.</p>
                ) : (
                  <dl className="mt-3 space-y-2 text-sm">
                    {p.items.map((o) => (
                      <Line key={o.id} label={`${onDate(o.arrivesAt)} · ${PAYOUT[o.status] ?? o.status}`} tone={o.status === 'failed' ? 'bad' : undefined}>{money(o.amount, o.currency)}</Line>
                    ))}
                  </dl>
                )
              }
            </Read>
          </Panel>
        </div>
      )}
    </Section>
  );
}

function Activity({ part, days }: { part: HqStripeMoney['activity']; days: number }) {
  return (
    <Panel className="p-4">
      <h3 className="font-medium text-slate-900">Last {days} days</h3>
      <Read part={part} needs="Balance transactions">
        {(a) => (
          <>
            {a.currencies.length === 0 && <p className="mt-3 text-sm text-slate-500">No card payments in these days.</p>}
            {a.currencies.map((c) => (
              <dl key={c.currency} className="mt-3 space-y-2 text-sm">
                <Line label={plural(c.payments, 'payment')}>{money(c.charged, c.currency)}</Line>
                {c.refunded !== 0 && <Line label="Refunds">{money(c.refunded, c.currency)}</Line>}
                {c.disputed !== 0 && <Line label="Disputes">{money(c.disputed, c.currency)}</Line>}
                <Line label="Stripe's fees">{money(0 - c.fees, c.currency)}</Line>
                {c.other !== 0 && <Line label="Other">{money(c.other, c.currency)}</Line>}
                <div className="border-t border-slate-200 pt-2"><Line label="Left for us" strong>{money(c.net, c.currency)}</Line></div>
              </dl>
            ))}
            {a.partial && <p className="mt-3 text-[13px] text-amber-800">Only the newest 2,000 entries are counted. Pick a shorter period for exact figures.</p>}
          </>
        )}
      </Read>
    </Panel>
  );
}

function Read<T extends object>({ part, needs, children }: { part: StripePart<T>; needs: string; children: (value: T) => React.ReactNode }) {
  if (part.status === 'ok') return children(part as T);
  return (
    <p className="mt-3 text-sm text-amber-800">
      {part.status === 'no_permission'
        ? `Our Stripe key may not read this. In Stripe, open Developers → API keys, edit the key and set "${needs}" to Read.`
        : 'Stripe did not answer. Reload the page in a minute.'}
    </p>
  );
}

function Line({ label, children, strong, tone }: { label: string; children: React.ReactNode; strong?: boolean; tone?: 'bad' }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className={cn(strong ? HQ_LABEL : 'text-slate-600', tone === 'bad' && 'text-red-700')}>{label}</dt>
      <dd className={cn('whitespace-nowrap font-display font-semibold tabular-nums text-slate-950', strong ? 'text-xl' : 'text-base')}>{children}</dd>
    </div>
  );
}
