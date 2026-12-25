'use client';

import { useState, type FormEvent } from 'react';
import { Check, Copy, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAdsInvites, useCreateAdsInvite } from '@/hooks/use-ads';
import { INVITE_MARKETS, marketName, safeHex, shortDay, usd } from '@/lib/ads';
import { cn } from '@/lib/utils';
import type { AdsInvite, AdsInviteBody, AdsInviteCreated } from '@/types/ads';
import { EmptyState, errorMessage, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../../../hq-ui';
import { AdsFrame, BoardPanels, FIELD, Loading, Pill, SMALL_BUTTON, TD, TH } from '../ads-ui';

// An invite link opens a page prepared for one company: its name in the headline, its country's traffic, and a
// pilot credit waiting (released when the company passes the business check).

const CREDITS = [0, 5000, 10000, 25000, 50000] as const;
const DEFAULT_BG = '#1645FF';
const DEFAULT_FG = '#FFFFFF';

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    // No clipboard (an old browser, or the page is not focused): show it so it can be copied by hand.
    toast.message(text);
  }
}

function CopyButton({ url, label = 'Copy link' }: { url: string; label?: string }) {
  return (
    <button type="button" className={SMALL_BUTTON} onClick={() => void copy(url, 'Link copied.')}>
      <Copy className="size-3.5" aria-hidden /> {label}
    </button>
  );
}

function InviteForm() {
  const create = useCreateAdsInvite();
  const [company, setCompany] = useState('');
  const [market, setMarket] = useState('tr');
  const [credit, setCredit] = useState<number>(10000);
  const [text, setText] = useState('');
  const [line, setLine] = useState('');
  const [bg, setBg] = useState(DEFAULT_BG);
  const [fg, setFg] = useState(DEFAULT_FG);
  const [made, setMade] = useState<(AdsInviteCreated & { company: string }) | null>(null);
  const withBrand = text.trim().length > 0;
  const ready = company.trim().length >= 2 && !create.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const body: AdsInviteBody = { company: company.trim(), market, creditCents: credit };
    if (withBrand) body.brand = { text: text.trim(), line: line.trim(), bg: safeHex(bg, DEFAULT_BG), fg: safeHex(fg, DEFAULT_FG) };
    create.mutate(body, {
      onSuccess: (result) => {
        setMade({ ...result, company: body.company });
        toast.success(`Invite link made for ${body.company}.`);
        setCompany('');
        setText('');
        setLine('');
      },
      onError: (err) => toast.error(errorMessage(err, 'The invite link was not made. Try again.')),
    });
  };

  return (
    <Panel className="px-4 py-4 sm:px-5">
      <form onSubmit={submit}>
        {/* Switched off while the link is being made: success clears the fields, so nothing typed meanwhile can be lost. */}
        <fieldset disabled={create.isPending} className="grid min-w-0 gap-x-6 gap-y-4 disabled:opacity-60 lg:grid-cols-2">
        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="ads-invite-company">Company</Label>
            <Input id="ads-invite-company" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={80} placeholder="e.g. Anadolu Sportswear" required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ads-invite-market">Their main country</Label>
              <select id="ads-invite-market" className={FIELD} value={market} onChange={(e) => setMarket(e.target.value)}>
                {INVITE_MARKETS.map((code) => (
                  <option key={code} value={code}>{marketName(code)}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ads-invite-credit">Pilot credit</Label>
              <select id="ads-invite-credit" className={FIELD} value={credit} onChange={(e) => setCredit(Number(e.target.value))}>
                {CREDITS.map((c) => (
                  <option key={c} value={c}>{c ? usd(c) : 'None'}</option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-[12.5px] leading-relaxed text-slate-500">The credit is promised on their page and released once, after you pass their business check on the Advertisers screen.</p>
        </div>

        <div className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ads-invite-text">Brand text on the board (optional)</Label>
              <Input id="ads-invite-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={18} placeholder="ANADOLU" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ads-invite-line">Second line (optional)</Label>
              <Input id="ads-invite-line" value={line} onChange={(e) => setLine(e.target.value)} maxLength={28} placeholder="SINCE 1987" disabled={!withBrand} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} disabled={!withBrand} className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-white p-0.5 disabled:opacity-40" /> Board colour
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} disabled={!withBrand} className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-white p-0.5 disabled:opacity-40" /> Text colour
            </label>
          </div>
          {withBrand ? (
            <BoardPanels spec={{ text, line, bg, fg }} />
          ) : (
            <p className="text-[12.5px] leading-relaxed text-slate-500">Type their brand text and their page opens with their name already on the stadium boards. Leave it empty and they set it themselves.</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3.5 lg:col-span-2">
          <button type="submit" disabled={!ready} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 text-[13px] font-medium text-white transition hover:bg-slate-800 disabled:opacity-40">
            {create.isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden />} Make the invite link
          </button>
          <span className="text-[12.5px] text-slate-500">Nothing is sent by this: you get a link to send yourself.</span>
        </div>
        </fieldset>
      </form>

      {made && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3" role="status">
          <Check className="size-4 shrink-0 text-emerald-700" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium text-emerald-900">The link for {made.company}</div>
            {made.url ? <code className="block break-all font-mono text-[13px] text-emerald-950">{made.url}</code> : <span className="text-[13px] text-emerald-900">The server made the invite ({made.slug || 'no address'}) but sent no link. It is in the list below.</span>}
          </div>
          {made.url && <CopyButton url={made.url} />}
        </div>
      )}
    </Panel>
  );
}

function state(i: AdsInvite): { label: string; tone: 'good' | 'info' | 'neutral'; when: string | null } {
  if (i.advertiserId) return { label: 'Signed up', tone: 'good', when: null };
  if (i.openedAt) return { label: 'Opened', tone: 'info', when: i.openedAt };
  return { label: 'Not opened yet', tone: 'neutral', when: null };
}

export default function AdsInvitesPage() {
  const invites = useAdsInvites();
  const rows = invites.data;

  return (
    <AdsFrame title="Invite links" description="A link that opens a page prepared for one company: its name in the headline, its country's traffic, and a pilot credit waiting for it.">
      <Section title="Make an invite link">
        <InviteForm />
      </Section>

      <Section title="Links sent out" count={rows?.length} description="Opened means someone loaded the page. Signed up means a company made its account through the link.">
        {invites.error && !rows ? (
          <LoadErrorState error={invites.error} fallback="Could not load the invite links" onRetry={() => void invites.refetch()} />
        ) : !rows ? (
          <Loading what="the invite links" />
        ) : (
          <>
            {invites.error && <RefreshErrorBanner />}
            {rows.length === 0 ? (
              <EmptyState>No invite links yet. Make the first one above.</EmptyState>
            ) : (
              <Panel className="overflow-x-auto">
                <table className="w-full min-w-[46rem] text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th scope="col" className={TH}>Company</th>
                      <th scope="col" className={TH}>Country</th>
                      <th scope="col" className={cn(TH, 'text-right')}>Pilot credit</th>
                      <th scope="col" className={TH}>Made</th>
                      <th scope="col" className={TH}>State</th>
                      <th scope="col" className={cn(TH, 'text-right')}>Link</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((i) => {
                      const s = state(i);
                      return (
                        <tr key={i.id} className="border-b border-slate-100 last:border-0">
                          <th scope="row" className={cn(TD, 'text-left font-medium text-slate-900')}>
                            {i.company}
                            {i.brand?.text && <div className="text-[12px] font-normal text-slate-500">Board: {i.brand.text}</div>}
                          </th>
                          <td className={cn(TD, 'whitespace-nowrap text-slate-700')}>{marketName(i.market)}</td>
                          <td className={cn(TD, 'text-right tabular-nums text-slate-900')}>{i.creditCents ? usd(i.creditCents) : 'None'}</td>
                          <td className={cn(TD, 'whitespace-nowrap text-slate-700')}>{shortDay(i.createdAt, true)}</td>
                          <td className={cn(TD, 'whitespace-nowrap')}>
                            <Pill tone={s.tone}>{s.label}</Pill>
                            {s.when && <span className="ml-1.5 text-[12px] text-slate-500">{shortDay(s.when)}</span>}
                          </td>
                          <td className={cn(TD, 'text-right')}>
                            {i.url ? <CopyButton url={i.url} label="Copy" /> : <code className="font-mono text-[12.5px] text-slate-600" title="The server sent no full link with the list, only its address">{i.slug}</code>}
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
    </AdsFrame>
  );
}
