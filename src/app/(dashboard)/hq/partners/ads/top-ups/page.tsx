'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useAdsPendingTopups, useMarkAdsTopupPaid } from '@/hooks/use-ads';
import { shortDay, usd } from '@/lib/ads';
import { cn } from '@/lib/utils';
import type { AdsTopup } from '@/types/ads';
import { EmptyState, errorMessage, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../../../hq-ui';
import { AdsFrame, ConfirmDialog, Loading, SMALL_BUTTON, TD, TH } from '../ads-ui';

// Bank transfers a company said it would send. Each has a reference the company puts on the transfer; when the
// money is in the bank with that reference, it is marked paid here and the balance is added.

function PaidDialog({ topup, onClose }: { topup: AdsTopup; onClose: () => void }) {
  const paid = useMarkAdsTopupPaid();
  const who = topup.advertiserName ?? 'the advertiser';
  return (
    <ConfirmDialog
      title={`Mark ${usd(topup.amountCents)} from ${who} as paid?`}
      description={
        <>
          <p>
            Only do this after the transfer with reference <b className="font-mono text-slate-900">{topup.reference || '(none)'}</b> has arrived in the bank account, for the full {usd(topup.amountCents)}.
          </p>
          <p>
            It adds <b className="text-slate-900">{usd(topup.amountCents)} cash</b> to {who}&apos;s balance straight away. If this is their first paid top-up, the matching credit is added with it, dollar for dollar up to the cap on the rate card. It cannot be undone from this screen.
          </p>
        </>
      }
      confirmLabel={`The money arrived: add ${usd(topup.amountCents)}`}
      busy={paid.isPending}
      onClose={onClose}
      onConfirm={() =>
        paid.mutate(topup.id, {
          onSuccess: () => { toast.success(`${usd(topup.amountCents)} added to ${who}'s balance.`); onClose(); },
          onError: (e) => toast.error(errorMessage(e, 'The top-up was not marked paid. Try again.')),
        })
      }
    />
  );
}

export default function AdsTopupsPage() {
  const topups = useAdsPendingTopups();
  const [marking, setMarking] = useState<AdsTopup | null>(null);
  const rows = topups.data;
  const total = rows?.reduce((a, t) => a + t.amountCents, 0) ?? 0;

  return (
    <AdsFrame title="Top-ups" description="Bank transfers that companies have announced and the bank has not confirmed yet. Card payments add themselves; a transfer waits for a person to see it in the bank.">
      <Section title="Waiting for the bank" count={rows?.length} countTone="attention" description={rows && rows.length > 0 ? `${usd(total)} announced in all. Match each one by its reference before marking it paid.` : undefined}>
        {topups.error && !rows ? (
          <LoadErrorState error={topups.error} fallback="Could not load the top-ups" onRetry={() => void topups.refetch()} />
        ) : !rows ? (
          <Loading what="the top-ups" />
        ) : (
          <>
            {topups.error && <RefreshErrorBanner />}
            {rows.length === 0 ? (
              <EmptyState>No bank transfer is waiting. When a company chooses to pay by transfer, it appears here with its reference.</EmptyState>
            ) : (
              <Panel className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th scope="col" className={TH}>Company</th>
                      <th scope="col" className={TH}>Reference on the transfer</th>
                      <th scope="col" className={cn(TH, 'text-right')}>Amount</th>
                      <th scope="col" className={TH}>Announced</th>
                      <th scope="col" className={cn(TH, 'text-right')}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((t) => (
                      <tr key={t.id} className="border-b border-slate-100 last:border-0">
                        <th scope="row" className={cn(TD, 'text-left font-medium text-slate-900')}>{t.advertiserName ?? 'Unknown company'}</th>
                        <td className={TD}>
                          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[13px] font-semibold text-slate-950">{t.reference || '—'}</code>
                        </td>
                        <td className={cn(TD, 'text-right font-display text-base font-semibold tabular-nums text-slate-950')}>{usd(t.amountCents)}</td>
                        <td className={cn(TD, 'whitespace-nowrap text-slate-700')}>{shortDay(t.createdAt, true)}</td>
                        <td className={cn(TD, 'text-right')}>
                          <button type="button" className={cn(SMALL_BUTTON, 'border-slate-950 bg-slate-950 text-white hover:bg-slate-800')} onClick={() => setMarking(t)} aria-label={`Mark the top-up ${t.reference} as paid`}>
                            Mark paid
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            )}
          </>
        )}
      </Section>

      {marking && <PaidDialog topup={marking} onClose={() => setMarking(null)} />}
    </AdsFrame>
  );
}
