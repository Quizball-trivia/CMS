'use client';

import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAdsAdvertisers, useBlockAdvertiser, useCreditAdvertiser, useUnblockAdvertiser, useVerifyAdvertiser } from '@/hooks/use-ads';
import { dollarsToCents, marketName, MAX_CREDIT_CENTS, safeUrl, shortDay, usd } from '@/lib/ads';
import { cn } from '@/lib/utils';
import type { AdsAdvertiser } from '@/types/ads';
import { EmptyState, errorMessage, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../../../hq-ui';
import { AdsFrame, ConfirmDialog, Loading, Pill, SMALL_BUTTON, TD, TH } from '../ads-ui';

// Every company with an advertiser account: whether it passed the business check, what it has booked and what is
// on its balance. Four actions, each confirmed: pass the check, grant a goodwill credit, block, unblock.
//
// A dialog never works from the row as it was when it was opened: opening one reads the list again, the dialog
// shows the row as it is in the list now, and a money figure is held back until that fresh read has arrived.

const STATUS = {
  pending: { label: 'Waiting for business check', tone: 'attention' },
  active: { label: 'Active', tone: 'good' },
  blocked: { label: 'Blocked', tone: 'bad' },
} as const;

const countryNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
/** The company's country by name; its ads market when no country was given. */
function countryOf(a: AdsAdvertiser): string {
  if (a.country && /^[A-Za-z]{2}$/.test(a.country)) {
    try {
      return countryNames?.of(a.country.toUpperCase()) ?? a.country.toUpperCase();
    } catch {
      return a.country.toUpperCase();
    }
  }
  return a.market ? marketName(a.market) : '—';
}

type Action = 'verify' | 'credit' | 'block' | 'unblock';
type Acting = { id: string; action: Action };
interface DialogProps {
  advertiser: AdsAdvertiser;
  /** The list is being read again: the figures on `advertiser` may be a moment old. */
  checking: boolean;
  onClose: () => void;
}

/** A money figure in a dialog: shown only once it is the freshly read one. */
function Fresh({ checking, children }: { checking: boolean; children: ReactNode }) {
  return checking ? <span className="text-slate-500">(reading the latest…)</span> : <>{children}</>;
}

function VerifyDialog({ advertiser, checking, onClose }: DialogProps) {
  const verify = useVerifyAdvertiser();
  return (
    <ConfirmDialog
      title={`Pass the business check for ${advertiser.name}?`}
      description={
        <>
          <p>
            Do this once you have checked that the company is real and its category is allowed. {advertiser.name} becomes active, can submit campaigns from then on, and is told by email
            {advertiser.ownerEmail ? <> at <b className="text-slate-900">{advertiser.ownerEmail}</b></> : null}.
          </p>
          <p>
            {advertiser.pendingPilotCreditCents > 0 ? (
              <><b className="text-slate-900">It also releases their {usd(advertiser.pendingPilotCreditCents)} pilot credit</b>: the amount on the invite link they signed up with, or the default if they came without one.</>
            ) : (
              <><b className="text-slate-900">No pilot credit is released</b>: their invite link carried none.</>
            )}{' '}
            It is added to their credit balance once, and is valid for a limited time (see the rate card).
          </p>
        </>
      }
      confirmLabel={advertiser.pendingPilotCreditCents > 0 ? `Pass the check and release ${usd(advertiser.pendingPilotCreditCents)}` : 'Pass the check'}
      busy={verify.isPending}
      // The amount on the button is released for real: wait for the fresh read before it can be pressed.
      disabled={checking}
      onClose={onClose}
      onConfirm={() =>
        verify.mutate(advertiser.id, {
          onSuccess: () => { toast.success(advertiser.pendingPilotCreditCents > 0 ? `${advertiser.name} passed the business check. Their ${usd(advertiser.pendingPilotCreditCents)} pilot credit is released.` : `${advertiser.name} passed the business check.`); onClose(); },
          onError: (e) => toast.error(errorMessage(e, 'The business check was not saved. Try again.')),
        })
      }
    />
  );
}

function CreditDialog({ advertiser, checking, onClose }: DialogProps) {
  const credit = useCreditAdvertiser();
  // One key for this dialog, so one grant: if the answer to the request is lost and Grant is pressed again, the
  // server sees the same key and does not credit a second time. A new dialog is a new grant with a new key.
  const [key] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState('50');
  const [note, setNote] = useState('');
  const cents = dollarsToCents(amount);
  const problem = cents === null ? 'Type an amount in dollars, like 50 or 12.50.' : cents <= 0 ? 'The credit has to be more than $0.' : cents > MAX_CREDIT_CENTS ? `One credit cannot be more than ${usd(MAX_CREDIT_CENTS)}.` : null;
  const ready = !problem && note.trim().length >= 3;
  return (
    <ConfirmDialog
      title={`Grant a goodwill credit to ${advertiser.name}?`}
      description={
        <>
          <p>
            {cents !== null && !problem ? <b className="text-slate-900">{usd(cents)}</b> : 'The amount'} is added to {advertiser.name}&apos;s credit balance, which is now <Fresh checking={checking}>{usd(advertiser.creditCents)}</Fresh>. Credit pays for orders before cash does and expires; it cannot be paid out.
          </p>
          <p>The note is kept with the entry on their billing page, so write why.</p>
        </>
      }
      confirmLabel={cents !== null && !problem ? `Grant ${usd(cents)} credit` : 'Grant the credit'}
      busy={credit.isPending}
      disabled={!ready}
      onClose={onClose}
      onConfirm={() => {
        if (cents === null) return;
        credit.mutate({ id: advertiser.id, amountCents: cents, note: note.trim(), key }, {
          onSuccess: () => { toast.success(`${usd(cents)} credit granted to ${advertiser.name}.`); onClose(); },
          onError: (e) => toast.error(errorMessage(e, 'No answer that the credit was granted. Press Grant again here: it cannot be granted twice from this dialog.')),
        });
      }}
    >
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="ads-credit-amount">Amount, in dollars</Label>
          <Input id="ads-credit-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!problem} aria-describedby="ads-credit-problem" />
          <p id="ads-credit-problem" className={cn('text-[12px]', problem ? 'text-red-700' : 'text-slate-500')}>{problem ?? `Up to ${usd(MAX_CREDIT_CENTS)} at a time.`}</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ads-credit-note">Why (required)</Label>
          <Textarea id="ads-credit-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="e.g. Sorry for the late approval of the January order." />
        </div>
      </div>
    </ConfirmDialog>
  );
}

function BlockDialog({ advertiser, checking, onClose }: DialogProps) {
  const block = useBlockAdvertiser();
  return (
    <ConfirmDialog
      title={`Block ${advertiser.name}?`}
      description={
        <>
          <p>
            {advertiser.name}&apos;s account is marked blocked, and their running campaigns stop being shown in the game within a minute. Use this for a company that turned out not to be real, or whose category is not accepted.
          </p>
          <p>
            Blocking does not move money. What they hold right now:{' '}
            <Fresh checking={checking}>
              {usd(advertiser.cashCents)} cash and {usd(advertiser.creditCents)} credit on their balance, and {usd(advertiser.bookedCents)} booked
            </Fresh>
            . Their orders in review stay in the review queue, where they cannot be approved while the block is on. A block can be lifted again from this screen.
          </p>
        </>
      }
      confirmLabel="Block this advertiser"
      destructive
      busy={block.isPending}
      onClose={onClose}
      onConfirm={() =>
        block.mutate(advertiser.id, {
          onSuccess: () => { toast.success(`${advertiser.name} is blocked.`); onClose(); },
          onError: (e) => toast.error(errorMessage(e, 'The advertiser was not blocked. Try again.')),
        })
      }
    />
  );
}

function UnblockDialog({ advertiser, onClose }: DialogProps) {
  const unblock = useUnblockAdvertiser();
  return (
    <ConfirmDialog
      title={`Lift the block on ${advertiser.name}?`}
      description={
        <>
          <p>Do this only when the reason for the block is gone. {advertiser.name} can use their account again, their orders in review can be approved again, and campaigns of theirs that are still inside their dates can be shown in the game again.</p>
          <p>It moves no money. The list is read again afterwards and shows the status the account is left in.</p>
        </>
      }
      confirmLabel="Lift the block"
      busy={unblock.isPending}
      onClose={onClose}
      onConfirm={() =>
        unblock.mutate(advertiser.id, {
          onSuccess: () => { toast.success(`The block on ${advertiser.name} is lifted.`); onClose(); },
          onError: (e) => toast.error(errorMessage(e, 'The block was not lifted. Try again.')),
        })
      }
    />
  );
}

const DIALOGS: Record<Action, (props: DialogProps) => ReactNode> = { verify: VerifyDialog, credit: CreditDialog, block: BlockDialog, unblock: UnblockDialog };

export default function AdsAdvertisersPage() {
  const list = useAdsAdvertisers();
  const [acting, setActing] = useState<Acting | null>(null);
  const rows = list.data;
  // The dialog shows the row as the list has it now, not a copy taken when the button was pressed.
  const subject = acting ? rows?.find((a) => a.id === acting.id) : undefined;
  const Dialog = acting ? DIALOGS[acting.action] : null;
  const open = (id: string, action: Action) => {
    setActing({ id, action });
    void list.refetch();
  };
  const waiting = rows?.filter((a) => a.status === 'pending').length ?? 0;

  return (
    <AdsFrame title="Advertisers" description="Every company with an account: whether it passed the business check, what it has booked, and the cash and credit on its balance.">
      <Section title="Companies" count={rows?.length} description={waiting > 0 ? `${waiting} ${waiting === 1 ? 'is' : 'are'} waiting for the business check. Until it passes, their pilot credit is not released.` : undefined}>
        {list.error && !rows ? (
          <LoadErrorState error={list.error} fallback="Could not load the advertisers" onRetry={() => void list.refetch()} />
        ) : !rows ? (
          <Loading what="the advertisers" />
        ) : (
          <>
            {list.error && <RefreshErrorBanner />}
            {rows.length === 0 ? (
              <EmptyState>No company has an account yet. Send an invite link to the first one.</EmptyState>
            ) : (
              <Panel className="overflow-x-auto">
                <table className="w-full min-w-[56rem] text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th scope="col" className={TH}>Company</th>
                      <th scope="col" className={TH}>Country</th>
                      <th scope="col" className={TH}>Status</th>
                      <th scope="col" className={cn(TH, 'text-right')}>Booked</th>
                      <th scope="col" className={cn(TH, 'text-right')}>Cash</th>
                      <th scope="col" className={cn(TH, 'text-right')}>Credit</th>
                      <th scope="col" className={cn(TH, 'text-right')}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((a) => {
                      const site = safeUrl(a.website);
                      return (
                        <tr key={a.id} className="border-b border-slate-100 last:border-0">
                          <th scope="row" className={cn(TD, 'text-left font-medium text-slate-900')}>
                            {a.name}
                            <div className="text-[12px] font-normal text-slate-500">
                              {[a.industry, a.createdAt ? `since ${shortDay(a.createdAt, true)}` : null].filter(Boolean).join(' · ')}
                              {site && (
                                <>
                                  {' · '}
                                  <a href={site} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-slate-900">
                                    website
                                  </a>
                                </>
                              )}
                            </div>
                          </th>
                          <td className={cn(TD, 'whitespace-nowrap text-slate-700')}>{countryOf(a)}</td>
                          <td className={TD}>
                            <Pill tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Pill>
                          </td>
                          <td className={cn(TD, 'text-right font-semibold tabular-nums text-slate-950')}>{usd(a.bookedCents)}</td>
                          <td className={cn(TD, 'text-right tabular-nums text-slate-700')}>{usd(a.cashCents)}</td>
                          <td className={cn(TD, 'text-right tabular-nums text-slate-700')}>{usd(a.creditCents)}</td>
                          <td className={cn(TD, 'text-right')}>
                            <div className="flex justify-end gap-1.5">
                              {a.status === 'pending' && (
                                <button type="button" className={cn(SMALL_BUTTON, 'border-slate-950 bg-slate-950 text-white hover:bg-slate-800')} onClick={() => open(a.id, 'verify')}>
                                  Pass business check
                                </button>
                              )}
                              {a.status !== 'blocked' && (
                                <>
                                  <button type="button" className={SMALL_BUTTON} onClick={() => open(a.id, 'credit')} aria-label={`Grant credit to ${a.name}`}>
                                    Grant credit
                                  </button>
                                  <button type="button" className={cn(SMALL_BUTTON, 'text-red-700')} onClick={() => open(a.id, 'block')} aria-label={`Block ${a.name}`}>
                                    Block
                                  </button>
                                </>
                              )}
                              {a.status === 'blocked' && (
                                <button type="button" className={SMALL_BUTTON} onClick={() => open(a.id, 'unblock')} aria-label={`Lift the block on ${a.name}`}>
                                  Unblock
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Panel>
            )}
          </>
        )}
      </Section>

      {acting && subject && Dialog && <Dialog key={`${acting.action}-${acting.id}`} advertiser={subject} checking={list.isFetching} onClose={() => setActing(null)} />}
    </AdsFrame>
  );
}
