'use client';

import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAdsAdvertisers, useBlockAdvertiser, useCreditAdvertiser, useUnblockAdvertiser, useVerifyAdvertiser } from '@/hooks/use-ads';
import { AMOUNT_HINT, centsToField, dollarsToCents, marketName, MAX_CREDIT_CENTS, safeUrl, shortDay, usd } from '@/lib/ads';
import { cn } from '@/lib/utils';
import { ApiClientError } from '@/services/api-client';
import type { AdsAdvertiser } from '@/types/ads';
import { EmptyState, errorMessage, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../../../hq-ui';
import { AdsFrame, ConfirmDialog, type Freshness, Loading, Pill, SMALL_BUTTON, TD, TH, useOpeningRead } from '../ads-ui';

// Every company with an advertiser account: whether it passed the business check, the budgets it has booked, what
// it has been charged for counted impressions, and what is on its balance. Four actions, each confirmed: pass the check, grant a goodwill credit, block, unblock.
//
// A dialog never works from the row as it was when it was opened: opening one reads the list again, the dialog
// shows the row as it is in the list now, and a money figure is held back until that fresh read has succeeded.
// A read that fails is not a fresh read: the figures stay held back, the dialog says so and offers Retry, and the
// business check (which releases the amount shown) stays switched off.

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
  /** Whether the list has been read successfully since this dialog opened. */
  freshness: Freshness;
  /** Read the list again. */
  onRetry: () => void;
  onClose: () => void;
}

/** A money figure in a dialog: shown only once a read made after the dialog opened has succeeded. */
function Fresh({ freshness, children }: { freshness: Freshness; children: ReactNode }) {
  if (freshness === 'ok') return <>{children}</>;
  return <span className="text-slate-500">{freshness === 'reading' ? '(reading the latest…)' : '(could not be read)'}</span>;
}

function VerifyDialog({ advertiser, freshness, onRetry, onClose }: DialogProps) {
  const verify = useVerifyAdvertiser();
  // Passing the check makes the account active whatever it was, so a company a colleague has blocked since this list
  // was read would be let back in.
  const decided = advertiser.status !== 'pending' && !verify.isPending;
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
            {freshness !== 'ok' ? (
              <><b className="text-slate-900">It also releases their pilot credit, if one is waiting</b>: the amount <Fresh freshness={freshness}>—</Fresh>.</>
            ) : advertiser.pendingPilotCreditCents > 0 ? (
              <><b className="text-slate-900">It also releases their {usd(advertiser.pendingPilotCreditCents)} pilot credit</b>: the amount on the invite link they signed up with, or the default if they came without one.</>
            ) : (
              <><b className="text-slate-900">No pilot credit is released</b>: their invite link carried none.</>
            )}{' '}
            It is added to their credit balance once, and is valid for a limited time (see the rate card).
          </p>
          {decided && (
            <p role="alert" className="font-medium text-red-700">
              {advertiser.status === 'blocked' ? 'Someone has blocked this company meanwhile, so the check cannot be passed. Lift the block first if that was a mistake.' : 'Someone has already passed the check for this company.'}
            </p>
          )}
        </>
      }
      confirmLabel={freshness !== 'ok' ? 'Pass the check' : advertiser.pendingPilotCreditCents > 0 ? `Pass the check and release ${usd(advertiser.pendingPilotCreditCents)}` : 'Pass the check'}
      busy={verify.isPending}
      disabled={decided}
      // The amount on the button is released for real: it cannot be pressed until a fresh read has succeeded.
      freshness={freshness}
      needsFresh
      onRetry={onRetry}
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

/** One grant as it was sent. `key` names it: the server credits a key once, however often it is sent. */
interface CreditAttempt {
  key: string;
  amountCents: number;
  note: string;
}
// A grant is written down before it is sent and crossed out once the server has answered. So when an answer is lost,
// closing the dialog or reloading the page does not lose the key, and the next try is still the same grant.
const attemptKey = (advertiserId: string) => `hq-ads-credit-${advertiserId}`;
function readAttempt(advertiserId: string): CreditAttempt | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(attemptKey(advertiserId)) ?? 'null') as Partial<CreditAttempt> | null;
    return v && typeof v.key === 'string' && typeof v.amountCents === 'number' && typeof v.note === 'string' ? { key: v.key, amountCents: v.amountCents, note: v.note } : null;
  } catch {
    return null;
  }
}
function writeAttempt(advertiserId: string, attempt: CreditAttempt | null) {
  try {
    if (attempt) sessionStorage.setItem(attemptKey(advertiserId), JSON.stringify(attempt));
    else sessionStorage.removeItem(attemptKey(advertiserId));
  } catch {
    // Storage is switched off: the open dialog still holds the attempt.
  }
}
/** The server read the request and said no, so nothing was written. Anything else (no answer, a 5xx) leaves it open. */
const refused = (e: unknown) => e instanceof ApiClientError && e.status >= 400 && e.status < 500 && e.status !== 408;

function CreditDialog({ advertiser, freshness, onRetry, onClose }: DialogProps) {
  const credit = useCreditAdvertiser();
  // A grant that was sent and never clearly answered. Until it is settled, only that same grant can be sent again.
  const [open, setOpen] = useState(() => readAttempt(advertiser.id));
  const [amount, setAmount] = useState(() => (open ? centsToField(open.amountCents) : '50'));
  const [note, setNote] = useState(open?.note ?? '');
  const cents = dollarsToCents(amount);
  const problem = cents === null ? AMOUNT_HINT : cents <= 0 ? 'The credit has to be more than $0.' : cents > MAX_CREDIT_CENTS ? `One credit cannot be more than ${usd(MAX_CREDIT_CENTS)}.` : null;
  const ready = !problem && note.trim().length >= 3;
  const locked = credit.isPending || open !== null;

  const grant = () => {
    if (cents === null) return;
    const sent = open ?? { key: crypto.randomUUID(), amountCents: cents, note: note.trim() };
    writeAttempt(advertiser.id, sent);
    credit.mutate({ id: advertiser.id, ...sent }, {
      onSuccess: ({ credited }) => {
        writeAttempt(advertiser.id, null);
        if (credited === false) toast.message(`The first try had gone through: ${advertiser.name} has the ${usd(sent.amountCents)} credit, and nothing was added a second time.`);
        else toast.success(`${usd(sent.amountCents)} credit granted to ${advertiser.name}.`);
        onClose();
      },
      onError: (e) => {
        // A refusal settles a first try only: for a repeat, the earlier try may still have gone through.
        const settled = open === null && refused(e);
        if (settled) writeAttempt(advertiser.id, null);
        else setOpen(sent);
        toast.error(settled ? errorMessage(e, 'The credit was not granted.') : 'No clear answer came back, so the credit may or may not have been granted.');
      },
    });
  };
  const startOver = () => {
    writeAttempt(advertiser.id, null);
    setOpen(null);
    setAmount('50');
    setNote('');
  };

  return (
    <ConfirmDialog
      title={`Grant a goodwill credit to ${advertiser.name}?`}
      description={
        <>
          <p>
            {cents !== null && !problem ? <b className="text-slate-900">{usd(cents)}</b> : 'The amount'} is added to {advertiser.name}&apos;s credit balance, which is now <Fresh freshness={freshness}>{usd(advertiser.creditCents)}</Fresh>. Credit pays for orders before cash does and expires; it cannot be paid out.
          </p>
          <p>The note is kept with the entry on their billing page, so write why.</p>
        </>
      }
      confirmLabel={open ? `Try the ${usd(open.amountCents)} credit again` : cents !== null && !problem ? `Grant ${usd(cents)} credit` : 'Grant the credit'}
      freshness={freshness}
      onRetry={onRetry}
      busy={credit.isPending}
      disabled={!ready}
      onClose={onClose}
      onConfirm={grant}
    >
      <div className="space-y-3">
        {open && !credit.isPending && (
          <div role="alert" className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] leading-relaxed text-amber-900">
            <p>
              <b>The last try got no clear answer</b>, so this {usd(open.amountCents)} credit may already be on their balance. Try it again: it is the same credit, and it cannot be added twice.
            </p>
            <button type="button" onClick={startOver} className="font-medium underline underline-offset-2">
              Forget it and start a new credit
            </button>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="ads-credit-amount">Amount, in dollars</Label>
          <Input id="ads-credit-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={locked} aria-invalid={!!problem} aria-describedby="ads-credit-problem" />
          <p id="ads-credit-problem" className={cn('text-[12px]', problem ? 'text-red-700' : 'text-slate-500')}>{problem ?? `Up to ${usd(MAX_CREDIT_CENTS)} at a time.`}</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ads-credit-note">Why (required)</Label>
          <Textarea id="ads-credit-note" value={note} onChange={(e) => setNote(e.target.value)} disabled={locked} maxLength={300} placeholder="e.g. Sorry for the late approval of the January order." />
        </div>
      </div>
    </ConfirmDialog>
  );
}

function BlockDialog({ advertiser, freshness, onRetry, onClose }: DialogProps) {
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
            <Fresh freshness={freshness}>
              {usd(advertiser.cashCents)} cash and {usd(advertiser.creditCents)} credit on their balance, and {usd(advertiser.bookedCents)} held as the budgets of their open orders
            </Fresh>
            . Their orders in review stay in the review queue, where they cannot be approved while the block is on. A block can be lifted again from this screen.
          </p>
        </>
      }
      confirmLabel="Block this advertiser"
      freshness={freshness}
      onRetry={onRetry}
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

function UnblockDialog({ advertiser, freshness, onRetry, onClose }: DialogProps) {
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
      freshness={freshness}
      onRetry={onRetry}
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
    void opening.start();
  };
  // Fresh only when the read started on opening has succeeded; a failed read leaves the older copy in place.
  const opening = useOpeningRead(list);
  const freshness = opening.freshness;
  const waiting = rows?.filter((a) => a.status === 'pending').length ?? 0;

  return (
    <AdsFrame title="Advertisers" description="Every company with an account: whether it passed the business check, the budgets it has booked, what it has spent, and the cash and credit on its balance.">
      <Section
        title="Companies"
        count={rows?.length}
        description={`Booked is the budgets of a company's orders that are in review, scheduled, running or paused. Spent is what it has been charged for impressions that were counted.${waiting > 0 ? ` ${waiting} ${waiting === 1 ? 'is' : 'are'} waiting for the business check. Until it passes, their pilot credit is not released.` : ''}`}
      >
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
                <table className="w-full min-w-[62rem] text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th scope="col" className={TH}>Company</th>
                      <th scope="col" className={TH}>Country</th>
                      <th scope="col" className={TH}>Status</th>
                      <th scope="col" className={cn(TH, 'text-right')}>Booked budgets</th>
                      <th scope="col" className={cn(TH, 'text-right')}>Spent</th>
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
                          <td className={cn(TD, 'text-right tabular-nums text-slate-700')}>{usd(a.spentCents)}</td>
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

      {acting && subject && Dialog && <Dialog key={`${acting.action}-${acting.id}`} advertiser={subject} freshness={freshness} onRetry={() => void opening.start()} onClose={() => setActing(null)} />}
    </AdsFrame>
  );
}
