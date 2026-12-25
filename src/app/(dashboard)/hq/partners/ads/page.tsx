'use client';

import { useState } from 'react';
import { Check, ExternalLink, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAdsQueue, useApproveAdsCampaign, useRejectAdsCampaign } from '@/hooks/use-ads';
import { isCardPlacement, marketName, placementName, REJECT_REASONS, REVIEW_CHECKS, safeUrl, shortDay, slotsLabel, usd } from '@/lib/ads';
import { cn } from '@/lib/utils';
import type { AdsQueueItem } from '@/types/ads';
import { EmptyState, errorMessage, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../../hq-ui';
import { AdsFrame, BoardPanels, ConfirmDialog, type Freshness, Loading, useOpeningRead, Pill, SMALL_BUTTON } from './ads-ui';

// QuizBall Ads, first screen: the numbers of the business and the orders waiting for a person. Nothing an
// advertiser books goes into the game before someone here says yes; a refusal gives the money back with the reason.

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

function OrderCard({ order, onApprove, onReject }: { order: AdsQueueItem; onApprove: () => void; onReject: () => void }) {
  const split = heldSplit(order);
  const cardLines = order.lines.filter((l) => isCardPlacement(l.placementId));
  const link = safeUrl(order.card?.url);
  const status = ADVERTISER_STATUS[order.advertiser.status];
  const blocked = order.advertiser.status === 'blocked';
  const onBoards = order.lines.some((l) => !isCardPlacement(l.placementId));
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
        <div className="text-right">
          <div className="font-display text-2xl font-semibold tabular-nums text-slate-950">{usd(order.priceCents)}</div>
          <div className="text-[12px] text-slate-500">{split ? `held: ${split}` : 'held until you decide'}</div>
        </div>
      </div>

      {status.note && (
        <p role="note" className={cn('rounded-lg border px-3 py-2 text-[13px] leading-relaxed', blocked ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900')}>
          {status.note}
        </p>
      )}

      <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
        <Fact label="Placements">
          {order.lines.length === 0
            ? '—'
            : order.lines.map((l) => `${placementName(l.placementId)}${l.placementId === 'boards' ? ` (${slotsLabel(l.slots)})` : ''}`).join(', ')}
        </Fact>
        <Fact label="Countries">{order.markets.length ? order.markets.map(marketName).join(', ') : '—'}</Fact>
        <Fact label="Dates">
          {shortDay(order.startsOn)} – {shortDay(order.endsOn, true)}
          {order.weeks.length > 0 && <span className="text-slate-500"> · {order.weeks.length} {order.weeks.length === 1 ? 'week' : 'weeks'}</span>}
        </Fact>
        <Fact label="Promised">{order.promiseImpressions === null ? '—' : `${n(order.promiseImpressions)} viewable impressions`}</Fact>
      </dl>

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
          <p>The {usd(order.priceCents)} already held from their balance stays held and pays for the order. The creative is marked approved and goes into the game on the first day.</p>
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
      onConfirm={() =>
        approve.mutate(order.id, {
          onSuccess: () => { toast.success(`Approved. ${order.advertiser.name || 'The advertiser'} is told by email.`); onClose(); },
          onError: (e) => toast.error(errorMessage(e, 'The order was not approved. Try again.')),
        })
      }
    />
  );
}

function RejectDialog({ order, onClose }: { order: AdsQueueItem; onClose: () => void }) {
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
          <p>The {usd(order.priceCents)} held for this order goes back to their balance in full, and the weeks they booked are open to others again.</p>
        </>
      }
      confirmLabel="Send it back and return the money"
      destructive
      busy={reject.isPending}
      disabled={text.length < 3}
      onClose={onClose}
      onConfirm={() =>
        reject.mutate({ id: order.id, reason: text }, {
          onSuccess: () => { toast.success(`Sent back with the reason. ${usd(order.priceCents)} is returned to ${order.advertiser.name || 'the advertiser'}.`); onClose(); },
          onError: (e) => toast.error(errorMessage(e, 'The order was not sent back. Try again.')),
        })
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

  return (
    <AdsFrame
      stats
      title="QuizBall Ads"
      description="Companies book sponsor placements in the game by country and week. Every order waits here until a person says yes: the advertiser's money is only held until then, and a refusal returns it with the reason."
    >
      <Section title="Review queue" count={orders?.length} countTone="attention" description="The promise to advertisers is an answer within one working day.">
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

      {acting?.action === 'approve' && subject && <ApproveDialog order={subject} freshness={opening.freshness} onRetry={() => void opening.start()} onClose={() => setActing(null)} />}
      {acting?.action === 'reject' && subject && <RejectDialog order={subject} onClose={() => setActing(null)} />}
    </AdsFrame>
  );
}
