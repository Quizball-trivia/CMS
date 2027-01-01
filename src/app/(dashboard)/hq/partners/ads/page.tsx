'use client';

import { useState } from 'react';
import { AlertTriangle, Check, ExternalLink, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAdsQueue, useApproveAdsCampaign, useRejectAdsCampaign } from '@/hooks/use-ads';
import { flightDays, isCardPlacement, marketName, placementName, REJECT_REASONS, REVIEW_CHECKS, safeUrl, shortDay, usd } from '@/lib/ads';
import { cn } from '@/lib/utils';
import type { AdsCell, AdsQueueItem } from '@/types/ads';
import { EmptyState, errorMessage, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../../hq-ui';
import { AdsFrame, BoardPanels, ConfirmDialog, type Freshness, Loading, useOpeningRead, Pill, SMALL_BUTTON, TD, TH } from './ads-ui';

// QuizBall Ads, first screen: the numbers of the business and the orders waiting for a person. Nothing an
// advertiser books goes into the game before someone here says yes; a refusal gives the money back with the reason.
// An order is a budget spent at the CPM of each placement and country it names: the card shows what the budget is
// planned to buy, cell by cell, and says so when the audience is too small to use all of it.

const n = (v: number) => v.toLocaleString('en-US');

/** The advertiser behind an order, as the reviewer has to see it: an order from a blocked company cannot be approved. */
const ADVERTISER_STATUS = {
  active: { label: 'Active advertiser', tone: 'good', note: null },
  pending: { label: 'Business check not passed yet', tone: 'attention', note: 'This company has not passed the business check. Check it on the Advertisers screen before approving its order.' },
  blocked: { label: 'Blocked advertiser', tone: 'bad', note: 'This company is blocked, so its order cannot be approved. Send the order back (the money is returned), or lift the block on the Advertisers screen first.' },
} as const;

/** How the held money splits, when the server says: "$80 credit + $160 cash". */
function heldSplit(o: AdsQueueItem): string | null {
  if (o.creditCents === null && o.cashCents === null) return null;
  const parts = [o.creditCents ? `${usd(Math.abs(o.creditCents))} credit` : null, o.cashCents ? `${usd(Math.abs(o.cashCents))} cash` : null].filter(Boolean);
  return parts.length ? parts.join(' + ') : null;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className={HQ_LABEL}>{label}</dt>
      <dd className="mt-0.5 break-words text-[13.5px] leading-relaxed text-slate-900">{children}</dd>
    </div>
  );
}

/** What the budget is planned to buy: one row per placement and country, at the CPM locked when the order was sent in. */
/** The split table sits in a card half the page wide: tighter cells, so the last column is not pushed out of it. */
const CELL = 'px-2.5 sm:px-2.5';

function Cells({ cells, order }: { cells: AdsCell[]; order: AdsQueueItem }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full min-w-[24rem] text-[13px]">
        <caption className="sr-only">Budget of {order.name || 'this order'} by placement and country</caption>
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/70">
            <th scope="col" className={cn(TH, CELL, 'py-2')}>Placement</th>
            <th scope="col" className={cn(TH, CELL, 'py-2')}>Country</th>
            <th scope="col" className={cn(TH, CELL, 'py-2 text-right')}>CPM</th>
            <th scope="col" className={cn(TH, CELL, 'py-2 text-right')}>Budget</th>
            <th scope="col" className={cn(TH, CELL, 'py-2 text-right')}>Planned impressions</th>
          </tr>
        </thead>
        <tbody>
          {cells.map((c) => (
            <tr key={`${c.placementId}-${c.market}`} className="border-b border-slate-100 last:border-0">
              <td className={cn(TD, CELL, 'py-2 text-slate-900')}>{placementName(c.placementId)}</td>
              <td className={cn(TD, CELL, 'py-2 text-slate-700')}>{marketName(c.market)}</td>
              <td className={cn(TD, CELL, 'py-2 text-right tabular-nums text-slate-700')}>{usd(c.cpmCents)}</td>
              <td className={cn(TD, CELL, 'py-2 text-right tabular-nums text-slate-900')}>{usd(c.budgetCents)}</td>
              <td className={cn(TD, CELL, 'py-2 text-right tabular-nums text-slate-900')}>{n(c.plannedImpressions)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-slate-200 bg-slate-50/70 font-semibold text-slate-950">
            <th scope="row" colSpan={2} className={cn(TD, CELL, 'py-2 text-left')}>Whole order</th>
            <td className={cn(TD, CELL, 'py-2 text-right tabular-nums')}>{order.blendedCpmCents > 0 ? usd(order.blendedCpmCents) : '—'}</td>
            <td className={cn(TD, CELL, 'py-2 text-right tabular-nums')}>{usd(order.budgetCents)}</td>
            <td className={cn(TD, CELL, 'py-2 text-right tabular-nums')}>{n(order.plannedImpressions)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function OrderCard({ order, onApprove, onReject }: { order: AdsQueueItem; onApprove: () => void; onReject: () => void }) {
  const split = heldSplit(order);
  const cardLines = order.lines.filter((l) => isCardPlacement(l.placementId));
  const link = safeUrl(order.card?.url);
  const status = ADVERTISER_STATUS[order.advertiser.status];
  const blocked = order.advertiser.status === 'blocked';
  const onBoards = order.lines.some((l) => !isCardPlacement(l.placementId));
  const days = flightDays(order.startsOn, order.endsOn);
  return (
    <Panel as="article" aria-label={`Order ${order.name || order.id}`} className="flex flex-col gap-4 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={HQ_LABEL}>{order.advertiser.name || 'Unknown advertiser'}</span>
            <Pill tone={status.tone}>{status.label}</Pill>
          </div>
          <h3 className="mt-0.5 break-words font-display text-lg font-semibold leading-snug text-slate-950">{order.name || 'Untitled order'}</h3>
        </div>
        <div className="ml-auto text-right">
          <div className="font-display text-2xl font-semibold tabular-nums text-slate-950">{usd(order.budgetCents)}</div>
          <div className="text-[12px] text-slate-500">{split ? `budget, held: ${split}` : 'budget, held until you decide'}</div>
        </div>
      </div>

      {status.note && (
        <p role="note" className={cn('rounded-lg border px-3 py-2 text-[13px] leading-relaxed', blocked ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900')}>
          {status.note}
        </p>
      )}

      {order.limited && (
        <p role="alert" className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] leading-relaxed text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <b>This budget is larger than the audience can use.</b> The countries and dates chosen are expected to deliver about {n(order.plannedImpressions)} viewable impressions, which is under 90% of what {usd(order.budgetCents)} would pay for. The order can still be approved: whatever is not spent goes back to the advertiser&apos;s balance when it ends.
          </span>
        </p>
      )}

      <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
        <Fact label="Placements">{order.lines.length === 0 ? '—' : order.lines.map((l) => placementName(l.placementId)).join(', ')}</Fact>
        <Fact label="Countries">{order.markets.length ? order.markets.map(marketName).join(', ') : '—'}</Fact>
        <Fact label="Dates">
          {shortDay(order.startsOn)} – {shortDay(order.endsOn, true)}
          {days !== null && <span className="text-slate-500"> · {days} {days === 1 ? 'day' : 'days'}</span>}
        </Fact>
        <Fact label="Budget">{usd(order.budgetCents)}</Fact>
        <Fact label="Planned impressions">
          {n(order.plannedImpressions)} viewable <span className="text-slate-500">· an estimate, charged only as counted</span>
        </Fact>
        <Fact label="Blended CPM">
          {order.blendedCpmCents > 0 ? <>{usd(order.blendedCpmCents)} <span className="text-slate-500">per 1,000 viewable impressions</span></> : '—'}
        </Fact>
      </dl>

      <div>
        <div className={cn(HQ_LABEL, 'mb-1.5')}>How the budget is split</div>
        {order.cells.length > 0 ? <Cells cells={order.cells} order={order} /> : <EmptyState className="py-4">The server sent no breakdown by placement and country for this order.</EmptyState>}
      </div>

      <div>
        <div className={cn(HQ_LABEL, 'mb-1.5')}>{onBoards ? 'On the boards' : 'The creative, as a board panel'}{order.creative?.name ? ` · ${order.creative.name}` : ''}</div>
        {order.creative ? <BoardPanels spec={order.creative.spec} imageUrl={order.creative.imageUrl} /> : <EmptyState className="py-4">This order has no creative attached. Ask for one before approving.</EmptyState>}
      </div>

      {cardLines.length > 0 && (
        <div>
          <div className={cn(HQ_LABEL, 'mb-1.5')}>On the card · {cardLines.map((l) => placementName(l.placementId)).join(', ')}</div>
          {order.card ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Sponsored · {order.advertiser.name || order.creative?.spec.text}</div>
              {order.card.headline && <div className="mt-1 break-words font-display text-[15px] font-semibold text-slate-950">{order.card.headline}</div>}
              {order.card.line && <p className="mt-0.5 break-words text-[13.5px] leading-relaxed text-slate-700">{order.card.line}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
                {order.card.code && (
                  <span className="text-slate-600">
                    Code <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[12.5px] font-semibold text-slate-950 ring-1 ring-slate-200">{order.card.code}</code>
                  </span>
                )}
                {order.card.url &&
                  (link ? (
                    <a href={link} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-w-0 items-center gap-1 font-medium text-slate-900 underline underline-offset-2">
                      <span className="truncate">{order.card.url}</span> <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                    </a>
                  ) : (
                    <span className="break-all text-red-700">Not a web link: {order.card.url}</span>
                  ))}
              </div>
            </div>
          ) : (
            <EmptyState className="py-4">A card placement is booked but no headline, line, code or link was given.</EmptyState>
          )}
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={onApprove}
          disabled={blocked}
          title={blocked ? 'A blocked advertiser’s order cannot be approved' : undefined}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 text-[13px] font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Check className="size-3.5" aria-hidden /> Approve
        </button>
        <button type="button" onClick={onReject} className={cn(SMALL_BUTTON, 'h-9 px-3.5')}>
          <Undo2 className="size-3.5" aria-hidden /> Ask for changes
        </button>
        {order.submittedAt && <span className="ml-auto text-[12px] text-slate-500">Sent in {shortDay(order.submittedAt)}</span>}
      </div>
    </Panel>
  );
}

function ApproveDialog({ order, freshness, onRetry, onClose }: { order: AdsQueueItem; /** Whether the queue has been read successfully since this dialog opened. */ freshness: Freshness; onRetry: () => void; onClose: () => void }) {
  const approve = useApproveAdsCampaign();
  const blocked = order.advertiser.status === 'blocked';
  return (
    <ConfirmDialog
      title={`Approve “${order.name || 'this order'}”?`}
      description={
        <>
          <p>
            <b className="text-slate-900">{order.advertiser.name || 'The advertiser'}</b> gets an email that the order is approved. It runs {shortDay(order.startsOn)} – {shortDay(order.endsOn, true)} in{' '}
            {order.markets.map(marketName).join(', ') || 'the countries booked'}.
          </p>
          <p>
            The {usd(order.budgetCents)} budget already held from their balance stays held. They are charged only for viewable impressions that are counted, and whatever is left of the budget goes back to their balance when the order ends. The creative is marked approved and goes into the game on the first day.
          </p>
          {order.limited && <p><b className="text-slate-900">The budget is larger than the audience can use</b>, so part of it is expected to come back to them unspent.</p>}
        </>
      }
      confirmLabel={blocked ? 'Blocked advertiser: cannot approve' : 'Approve the order'}
      busy={approve.isPending}
      // Never for a company that has been blocked, and not until a read made after this dialog opened has
      // succeeded: after a failed read the status shown is an older one, and the company may be blocked by now.
      disabled={blocked}
      freshness={freshness}
      needsFresh
      onRetry={onRetry}
      onClose={onClose}
      // The promise, not `mutate` callbacks: the decided order leaves the queue, and this dialog with it, before the
      // mutation ends, and callbacks given to `mutate` are dropped once the component that gave them is gone.
      onConfirm={() =>
        void approve.mutateAsync(order.id).then(
          () => { toast.success(`Approved. ${order.advertiser.name || 'The advertiser'} is told by email.`); onClose(); },
          (e: unknown) => { toast.error(errorMessage(e, 'The order was not approved. Try again.')); },
        )
      }
    />
  );
}

function RejectDialog({ order, freshness, onRetry, onClose }: { order: AdsQueueItem; freshness: Freshness; onRetry: () => void; onClose: () => void }) {
  const reject = useRejectAdsCampaign();
  const [reason, setReason] = useState('');
  const text = reason.trim();
  return (
    <ConfirmDialog
      title={`Send “${order.name || 'this order'}” back?`}
      description={
        <>
          <p>
            <b className="text-slate-900">{order.advertiser.name || 'The advertiser'}</b> gets an email with the reason below, word for word.
          </p>
          <p>The {usd(order.budgetCents)} budget held for this order goes back to their balance in full, and the impressions it planned on are open to other orders again.</p>
        </>
      }
      confirmLabel="Send it back and return the money"
      destructive
      busy={reject.isPending}
      disabled={text.length < 3}
      // Not before a read made after this dialog opened has succeeded: the server also takes back an order that was
      // approved and has not started, so a stale queue would cancel what a colleague has just approved.
      freshness={freshness}
      needsFresh
      onRetry={onRetry}
      onClose={onClose}
      onConfirm={() =>
        void reject.mutateAsync({ id: order.id, reason: text }).then(
          () => { toast.success(`Sent back with the reason. ${usd(order.budgetCents)} is returned to ${order.advertiser.name || 'the advertiser'}.`); onClose(); },
          (e: unknown) => { toast.error(errorMessage(e, 'The order was not sent back. Try again.')); },
        )
      }
    >
      <div className="space-y-3">
        <div role="group" aria-label="Usual reasons" className="flex flex-col gap-1.5">
          {REJECT_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={text === r}
              onClick={() => setReason(r)}
              className={cn('rounded-lg border px-3 py-2 text-left text-[13px] leading-snug transition', text === r ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50')}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ads-reject-reason">Reason the advertiser reads (required)</Label>
          <Textarea id="ads-reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Pick one above or write your own. Say what to change so the next version passes." />
        </div>
      </div>
    </ConfirmDialog>
  );
}

export default function AdsReviewPage() {
  const queue = useAdsQueue();
  const [acting, setActing] = useState<{ id: string; action: 'approve' | 'reject'} | null>(null);
  const orders = queue.data;
  const opening = useOpeningRead(queue);
  // A dialog works on the order as the queue has it now: opening one reads the queue again, so an order a colleague
  // has just decided, or an advertiser who has just been blocked, is seen before anything is sent.
  const subject = acting ? orders?.find((o) => o.id === acting.id) : undefined;
  const decide = (id: string, action: 'approve' | 'reject') => {
    setActing({ id, action });
    void opening.start().then((fresh) => {
      // Only a read that succeeded says anything about who is still waiting.
      if (!fresh || fresh.some((o) => o.id === id)) return;
      // A colleague decided it between this screen's last read and the click.
      setActing((now) => (now?.id === id ? null : now));
      toast.message('That order is no longer waiting: someone has already decided it.');
    });
  };

  /** Closes the dialog of this order only: its decision can finish after another order's dialog was opened. */
  const closeFor = (id: string) => () => setActing((now) => (now?.id === id ? null : now));

  return (
    <AdsFrame
      stats
      title="QuizBall Ads"
      description="Companies set a budget for sponsor placements in the game, by country and dates, and pay a public price per 1,000 viewable impressions. Every order waits here until a person says yes: the budget is only held until then, and a refusal returns it with the reason."
    >
      <Section title="Review queue" count={orders?.length} countTone="attention" description="Advertisers are told to expect an answer within one working day.">
        {queue.error && !orders ? (
          <LoadErrorState error={queue.error} fallback="Could not load the review queue" onRetry={() => void queue.refetch()} />
        ) : !orders ? (
          <Loading what="the review queue" />
        ) : (
          <>
            {queue.error && <RefreshErrorBanner />}
            {orders.length === 0 ? (
              <EmptyState>All clear: nothing is waiting. A new order appears here the moment a company submits it.</EmptyState>
            ) : (
              <div className="grid items-start gap-4 xl:grid-cols-2">
                {orders.map((o) => (
                  <OrderCard key={o.id} order={o} onApprove={() => decide(o.id, 'approve')} onReject={() => decide(o.id, 'reject')} />
                ))}
              </div>
            )}
          </>
        )}
      </Section>

      <Section title="What the reviewer checks">
        <Panel className="px-4 py-3.5 sm:px-5">
          <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-slate-700 marker:text-slate-300">
            {REVIEW_CHECKS.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </Panel>
      </Section>

      {acting?.action === 'approve' && subject && <ApproveDialog key={subject.id} order={subject} freshness={opening.freshness} onRetry={() => void opening.start()} onClose={closeFor(subject.id)} />}
      {acting?.action === 'reject' && subject && <RejectDialog key={subject.id} order={subject} freshness={opening.freshness} onRetry={() => void opening.start()} onClose={closeFor(subject.id)} />}
    </AdsFrame>
  );
}
