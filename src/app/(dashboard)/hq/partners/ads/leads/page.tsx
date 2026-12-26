'use client';

import { useState } from 'react';
import { Loader2, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAdsAdvertisers, useAdsLeads, useSendAdsProposal, useSetAdsLeadStage } from '@/hooks/use-ads';
import { AMOUNT_HINT, dollarsToCents, MAX_PROPOSAL_CENTS, proposalItems, shortDay, usd, wantLabel } from '@/lib/ads';
import { cn } from '@/lib/utils';
import type { AdsLead, AdsLeadStage } from '@/types/ads';
import { CountPill, EmptyState, errorMessage, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../../../hq-ui';
import { AdsFrame, FIELD, Loading, SMALL_BUTTON } from '../ads-ui';

// Custom requests (a cup, a question pack, a kit, a season partnership) come in through the advertiser site's
// form. They move through four stages here, and a proposal is written to the company's advertiser account.

const STAGES: ReadonlyArray<{ key: AdsLeadStage; label: string; move: string; empty: string }> = [
  { key: 'new', label: 'New', move: 'Back to new', empty: 'No unanswered requests.' },
  { key: 'proposal', label: 'Proposal sent', move: 'Mark proposal sent', empty: 'No proposal is out.' },
  { key: 'won', label: 'Won', move: 'Mark won', empty: 'Nothing won yet.' },
  { key: 'lost', label: 'Lost', move: 'Mark lost', empty: 'Nothing lost.' },
];

/** An email address safe to put in a mailto link, or null. */
const mailable = (email: string): string | null => (/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(email) ? email : null);

function LeadCard({ lead, busy, onMove, onPropose }: { lead: AdsLead; busy: boolean; onMove: (stage: AdsLeadStage) => void; onPropose: () => void }) {
  const email = mailable(lead.email);
  return (
    <Panel as="article" aria-label={`Request from ${lead.company}`} className="space-y-2 px-3.5 py-3">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 break-words font-display text-[15px] font-semibold leading-snug text-slate-950">{lead.company || 'Unnamed company'}</h3>
        {lead.createdAt && <time dateTime={lead.createdAt} className="shrink-0 text-[12px] text-slate-500">{shortDay(lead.createdAt)}</time>}
      </div>
      {lead.wants.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-4 text-[13px] leading-snug text-slate-700 marker:text-slate-300">
          {lead.wants.map((w) => (
            <li key={w}>{wantLabel(w)}</li>
          ))}
        </ul>
      )}
      {lead.budget && <p className="text-[13px] text-slate-700">Budget: <span className="font-medium text-slate-900">{lead.budget}</span></p>}
      {lead.notes && <p className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 px-2.5 py-2 text-[13px] leading-relaxed text-slate-700">“{lead.notes}”</p>}
      {lead.email &&
        (email ? (
          <a href={`mailto:${encodeURIComponent(email).replace('%40', '@')}`} className="inline-flex max-w-full items-center gap-1 text-[13px] font-medium text-slate-900 underline-offset-2 hover:underline">
            <Mail className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{email}</span>
          </a>
        ) : (
          <span className="break-all text-[13px] text-slate-600">{lead.email}</span>
        ))}
      {!lead.advertiserId && <p className="text-[12px] text-amber-700">No advertiser account yet: a proposal needs one to be sent to.</p>}
      <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
        {(lead.stage === 'new' || lead.stage === 'proposal') && (
          <button type="button" className={cn(SMALL_BUTTON, 'border-slate-950 bg-slate-950 text-white hover:bg-slate-800')} onClick={onPropose} disabled={busy}>
            {lead.stage === 'new' ? 'Write a proposal' : 'Send another proposal'}
          </button>
        )}
        {STAGES.filter((s) => s.key !== lead.stage).map((s) => (
          <button key={s.key} type="button" className={SMALL_BUTTON} onClick={() => onMove(s.key)} disabled={busy}>
            {s.move}
          </button>
        ))}
      </div>
    </Panel>
  );
}

function ProposalDialog({ lead, onSent, onClose }: { lead: AdsLead; /** After the proposal went out: the page moves the request on and closes this. */ onSent: () => void; onClose: () => void }) {
  const advertisers = useAdsAdvertisers();
  const send = useSendAdsProposal();
  const [advertiserId, setAdvertiserId] = useState(lead.advertiserId ?? '');
  const [title, setTitle] = useState('');
  const [rows, setRows] = useState('');
  const [price, setPrice] = useState('');
  const items = proposalItems(rows);
  const cents = dollarsToCents(price);
  const priceProblem = price.trim() === '' ? null : cents === null ? AMOUNT_HINT : cents <= 0 ? 'The price has to be more than $0.' : cents > MAX_PROPOSAL_CENTS ? `A proposal cannot be more than ${usd(MAX_PROPOSAL_CENTS)}.` : null;
  const options = (advertisers.data ?? []).filter((a) => a.status !== 'blocked');
  // The request's own account is offered while the list loads, and if the list leaves it out, but not once the
  // list says it is blocked.
  const ownBlocked = (advertisers.data ?? []).some((a) => a.id === lead.advertiserId && a.status === 'blocked');
  const ownOffered = !!lead.advertiserId && !ownBlocked && !options.some((a) => a.id === lead.advertiserId);
  // The list is read again every minute: an account picked here can be blocked meanwhile and leave it. Only an
  // account the select can still show may be sent to.
  const selectable = !!advertiserId && (options.some((a) => a.id === advertiserId) || (ownOffered && advertiserId === lead.advertiserId));
  const left = !!advertiserId && !selectable && !!advertisers.data;
  const to = options.find((a) => a.id === advertiserId);
  const busy = send.isPending;
  const ready = selectable && title.trim().length >= 3 && items.length > 0 && cents !== null && cents > 0 && !priceProblem && !busy;

  const submit = () => {
    if (!ready || cents === null) return;
    send.mutate({ leadId: lead.id, advertiserId, title: title.trim(), items, priceCents: cents }, {
      onSuccess: () => {
        toast.success(`Proposal sent to ${to?.name ?? lead.company}. It is waiting on their Custom deals page.`);
        onSent();
      },
      onError: (e) => toast.error(errorMessage(e, 'The proposal was not sent. Try again.')),
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Proposal for {lead.company || 'this request'}</DialogTitle>
          <DialogDescription>
            The company sees the title, every line and the price on their Custom deals page, and accepts by paying the price from their balance. Nothing is charged until they accept.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="ads-proposal-to">Send to (advertiser account)</Label>
            {advertisers.error && !advertisers.data ? (
              <p className="text-[13px] text-red-700" role="alert">Could not load the advertiser accounts, so the proposal has nowhere to go. Close this and try again.</p>
            ) : (
              <select id="ads-proposal-to" className={FIELD} value={selectable ? advertiserId : ''} aria-invalid={left} onChange={(e) => setAdvertiserId(e.target.value)} disabled={!advertisers.data}>
                <option value="">{advertisers.data ? 'Choose the company’s account' : 'Loading the accounts…'}</option>
                {/* The request's own account stays selectable while the list loads, and if the list leaves it out. */}
                {ownOffered && <option value={lead.advertiserId!}>{lead.company} (the account that asked)</option>}
                {options.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.id === lead.advertiserId ? ' (the account that asked)' : ''}
                  </option>
                ))}
              </select>
            )}
            {left && <p className="text-[12px] text-red-700" role="alert">The account that was chosen is no longer available (it has been blocked). Choose another to send the proposal.</p>}
            {!lead.advertiserId && <p className="text-[12px] text-amber-700">This request came without an account. If the company is not in the list, send them an invite link first.</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ads-proposal-title">Title</Label>
            <Input id="ads-proposal-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="e.g. The Anadolu Cup" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ads-proposal-items">What they get, one item per row</Label>
            <Textarea
              id="ads-proposal-items"
              value={rows}
              onChange={(e) => setRows(e.target.value)}
              rows={6}
              className="min-h-[9rem]"
              placeholder={'A weekend knockout in your name on the events page\nTakeover of the stadium boards in every cup tie\nA results page with every item above ticked off'}
            />
            <p className="text-[12px] text-slate-500">{items.length} {items.length === 1 ? 'item' : 'items'}. Empty rows are left out.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ads-proposal-price">Price, in dollars</Label>
            <Input id="ads-proposal-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={!!priceProblem} placeholder="1500" className="max-w-[12rem]" />
            {priceProblem && <p className="text-[12px] text-red-700">{priceProblem}</p>}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="button" onClick={submit} disabled={!ready}>
            {busy && <Loader2 className="animate-spin" aria-hidden />}
            {cents !== null && cents > 0 && !priceProblem ? `Send the ${usd(cents)} proposal` : 'Send the proposal'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function AdsLeadsPage() {
  const leads = useAdsLeads();
  const move = useSetAdsLeadStage();
  const [proposing, setProposing] = useState<AdsLead | null>(null);
  const all = leads.data;

  const moveTo = (lead: AdsLead, stage: AdsLeadStage) =>
    move.mutate({ id: lead.id, stage }, {
      onSuccess: () => toast.success(`${lead.company || 'The request'} moved to “${STAGES.find((s) => s.key === stage)!.label}”.`),
      onError: (e) => toast.error(errorMessage(e, 'The request was not moved. Try again.')),
    });

  return (
    <AdsFrame title="Leads and proposals" description="Companies that asked for something built, not booked: a cup in their name, a question pack, a kit, a season partnership. Answer each with a proposal; they accept it from their own account.">
      <Section title="Pipeline" count={all?.length} description="A request starts as new. Sending a proposal moves it on; mark it won or lost when the company answers.">
        {leads.error && !all ? (
          <LoadErrorState error={leads.error} fallback="Could not load the leads" onRetry={() => void leads.refetch()} />
        ) : !all ? (
          <Loading what="the leads" />
        ) : (
          <>
            {leads.error && <RefreshErrorBanner />}
            {all.length === 0 ? (
              <EmptyState>No custom requests yet. They arrive from the “Custom deals” form on the advertiser site.</EmptyState>
            ) : (
              <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
                {STAGES.map((stage) => {
                  const inStage = all.filter((l) => l.stage === stage.key);
                  return (
                    <div key={stage.key} className="space-y-2.5">
                      <h3 className={cn(HQ_LABEL, 'flex items-center gap-2')}>
                        {stage.label} <CountPill n={inStage.length} tone={stage.key === 'new' ? 'attention' : 'neutral'} />
                      </h3>
                      {inStage.length === 0 ? (
                        <EmptyState className="py-4">{stage.empty}</EmptyState>
                      ) : (
                        inStage.map((lead) => <LeadCard key={lead.id} lead={lead} busy={move.isPending} onMove={(s) => moveTo(lead, s)} onPropose={() => setProposing(lead)} />)
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </Section>

      {proposing && (
        <ProposalDialog
          lead={proposing}
          onClose={() => setProposing(null)}
          // The server moves a new request to “Proposal sent” in the same step as it stores the proposal (and to
          // “Won” when the company accepts), so nothing more is sent from here; the lists re-read themselves.
          onSent={() => setProposing(null)}
        />
      )}
    </AdsFrame>
  );
}
