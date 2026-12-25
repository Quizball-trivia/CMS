'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { useAdsRateCard, useSaveAdsRateCard } from '@/hooks/use-ads';
import { centsToField, dollarsToCents, rateCardChanges, rateProblem, shortDay, TIER_LETTERS, tierLetter, usd } from '@/lib/ads';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { AdsRateCard, AdsRateCardBody, AdsSettings } from '@/types/ads';
import { EmptyState, errorMessage, HQ_LABEL, LoadErrorState, Panel, Section, Stat } from '../../../hq-ui';
import { AdsFrame, ConfirmDialog, Loading, SMALL_BUTTON, TD, TH } from '../ads-ui';

// Every price on the advertiser site comes from this table: a placement's weekly viewable impressions in a
// country, times the rate for the country's tier. Rates are typed in dollars and sent as whole cents. Nothing is
// saved until Save is pressed and the list of changes is confirmed.

const n = (v: number | null | undefined) => (v == null ? '—' : Math.round(v).toLocaleString('en-US'));
const pct = (v: number) => `${Math.round(v * 100)}%`;
const BASE_LABELS: Record<string, string> = {
  board: 'Matches on a stadium stage', kickoff: 'Kick Off matches', queue: 'Matchmaking screens shown', result: 'Result screens shown', daily: 'Daily games played', home: 'Play page views',
};

interface Draft {
  /** Typed text of each rate, by placement id. */
  rates: Record<string, [string, string, string]>;
  placementOn: Record<string, boolean>;
  tiers: Record<string, number>;
  marketOn: Record<string, boolean>;
}

const draftOf = (card: AdsRateCard): Draft => ({
  rates: Object.fromEntries(card.placements.map((p) => [p.id, p.rates.map(centsToField) as [string, string, string]])),
  placementOn: Object.fromEntries(card.placements.map((p) => [p.id, p.enabled])),
  tiers: Object.fromEntries(card.markets.map((m) => [m.code, m.tier])),
  marketOn: Object.fromEntries(card.markets.map((m) => [m.code, m.enabled])),
});

/** The body to save, or null while any rate is not a valid amount. */
function bodyOf(card: AdsRateCard, draft: Draft): AdsRateCardBody | null {
  const placements: AdsRateCardBody['placements'] = [];
  for (const p of card.placements) {
    const texts = draft.rates[p.id]!;
    if (texts.some((t) => rateProblem(t))) return null;
    placements.push({ id: p.id, rates: texts.map((t) => dollarsToCents(t)!) as [number, number, number], enabled: draft.placementOn[p.id]! });
  }
  return { placements, markets: card.markets.map((m) => ({ code: m.code, tier: draft.tiers[m.code]!, enabled: draft.marketOn[m.code]! })) };
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-slate-700">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} aria-label={label} className="size-4 accent-slate-950" />
      {on ? 'On sale' : 'Off'}
    </label>
  );
}

function Editor({ card }: { card: AdsRateCard }) {
  const save = useSaveAdsRateCard();
  const [draft, setDraft] = useState<Draft>(() => draftOf(card));
  const [confirming, setConfirming] = useState(false);
  const body = useMemo(() => bodyOf(card, draft), [card, draft]);
  const changes = useMemo(() => (body ? rateCardChanges(card, body) : []), [card, body]);
  const problems = card.placements.reduce((a, p) => a + draft.rates[p.id]!.filter((t) => rateProblem(t)).length, 0);
  const touched = body === null || changes.length > 0;

  const setRate = (id: string, tier: number, text: string) =>
    setDraft((d) => {
      const next = [...d.rates[id]!] as [string, string, string];
      next[tier] = text;
      return { ...d, rates: { ...d.rates, [id]: next } };
    });

  return (
    <>
      <Section title="Rates" description="Dollars per 1,000 weekly viewable impressions, by the tier of the country. A placement that is off cannot be booked.">
        <Panel className="overflow-x-auto">
          <table className="w-full min-w-[46rem] text-sm">
            <thead>
              <tr className="border-b border-slate-200">
                <th scope="col" className={TH}>Placement</th>
                {TIER_LETTERS.map((t) => (
                  <th key={t} scope="col" className={cn(TH, 'text-right')}>Tier {t}</th>
                ))}
                <th scope="col" className={TH}>Booking</th>
              </tr>
            </thead>
            <tbody>
              {card.placements.map((p) => (
                <tr key={p.id} className="border-b border-slate-100 align-top last:border-0">
                  <th scope="row" className={cn(TD, 'text-left font-medium text-slate-900')}>
                    {p.name}
                    <div className="text-[12px] font-normal text-slate-500">
                      {p.capacity} per country per week · {p.mode === 'assist' ? 'sold with our help' : 'self-serve'}
                    </div>
                  </th>
                  {TIER_LETTERS.map((t, tier) => {
                    const text = draft.rates[p.id]![tier]!;
                    const problem = rateProblem(text);
                    const changed = !problem && dollarsToCents(text) !== p.rates[tier];
                    const id = `ads-rate-${p.id}-${tier}`;
                    return (
                      <td key={t} className={cn(TD, 'text-right')}>
                        <div className="relative ml-auto w-24">
                          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-slate-400" aria-hidden>$</span>
                          <input
                            id={id}
                            inputMode="decimal"
                            value={text}
                            onChange={(e) => setRate(p.id, tier, e.target.value)}
                            aria-label={`${p.name}, tier ${t}, dollars per 1,000 viewable impressions`}
                            aria-invalid={!!problem}
                            aria-describedby={problem ? `${id}-problem` : undefined}
                            className={cn(
                              'h-9 w-full rounded-lg border bg-white pl-6 pr-2.5 text-right text-sm tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-brand',
                              problem ? 'border-red-400 bg-red-50' : changed ? 'border-amber-400 bg-amber-50' : 'border-slate-300'
                            )}
                          />
                        </div>
                        {problem ? (
                          <p id={`${id}-problem`} className="ml-auto mt-1 max-w-[11rem] text-[12px] leading-snug text-red-700">{problem}</p>
                        ) : (
                          changed && <p className="mt-1 text-[12px] text-amber-700">was {usd(p.rates[tier])}</p>
                        )}
                      </td>
                    );
                  })}
                  <td className={TD}>
                    <Toggle on={draft.placementOn[p.id]!} onChange={(on) => setDraft((d) => ({ ...d, placementOn: { ...d.placementOn, [p.id]: on } }))} label={`${p.name} on sale`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </Section>

      <Section title="Countries" description="The tier decides which rate a country pays. A country that is off is not offered to advertisers.">
        <Panel className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm">
            <thead>
              <tr className="border-b border-slate-200">
                <th scope="col" className={TH}>Country</th>
                <th scope="col" className={TH}>Tier</th>
                <th scope="col" className={TH}>Booking</th>
              </tr>
            </thead>
            <tbody>
              {card.markets.map((m) => {
                const tier = draft.tiers[m.code]!;
                return (
                  <tr key={m.code} className="border-b border-slate-100 last:border-0">
                    <th scope="row" className={cn(TD, 'text-left font-medium text-slate-900')}>{m.name}</th>
                    <td className={TD}>
                      <div role="group" aria-label={`Tier of ${m.name}`} className="inline-flex rounded-lg bg-slate-100 p-0.5">
                        {TIER_LETTERS.map((t, i) => (
                          <button
                            key={t}
                            type="button"
                            aria-pressed={tier === i}
                            onClick={() => setDraft((d) => ({ ...d, tiers: { ...d.tiers, [m.code]: i } }))}
                            className={cn('h-8 w-10 rounded-md text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-brand', tier === i ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-950')}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                      {tier !== m.tier && <span className="ml-2 text-[12px] text-amber-700">was {tierLetter(m.tier)}</span>}
                    </td>
                    <td className={TD}>
                      <Toggle on={draft.marketOn[m.code]!} onChange={(on) => setDraft((d) => ({ ...d, marketOn: { ...d.marketOn, [m.code]: on } }))} label={`${m.name} on sale`} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      </Section>

      {/* Stays in view while editing, so the way to save (or undo) is never off screen. */}
      <div className="sticky bottom-3 z-10">
        <Panel className="flex flex-wrap items-center gap-3 px-4 py-3 shadow-lg">
          <p className="min-w-[12rem] flex-1 text-[13px] text-slate-700" role="status">
            {problems > 0
              ? `${problems} ${problems === 1 ? 'rate is' : 'rates are'} not a valid amount. Fix ${problems === 1 ? 'it' : 'them'} to save.`
              : changes.length > 0
                ? `${changes.length} unsaved ${changes.length === 1 ? 'change' : 'changes'}. Advertisers see the new prices as soon as you save.`
                : 'No unsaved changes.'}
          </p>
          <button type="button" className={cn(SMALL_BUTTON, 'h-9 px-3')} disabled={!touched || save.isPending} onClick={() => setDraft(draftOf(card))}>
            <RotateCcw className="size-3.5" aria-hidden /> Undo my edits
          </button>
          <button
            type="button"
            disabled={!body || changes.length === 0 || save.isPending}
            onClick={() => setConfirming(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-4 text-[13px] font-medium text-white transition hover:bg-slate-800 disabled:opacity-40"
          >
            Save…
          </button>
        </Panel>
      </div>

      {confirming && body && (
        <ConfirmDialog
          title={`Save ${changes.length} ${changes.length === 1 ? 'change' : 'changes'} to the rate card?`}
          description={<p>New quotes on the advertiser site use these values at once. Orders already submitted keep the price they were booked at.</p>}
          confirmLabel="Save the rate card"
          busy={save.isPending}
          onClose={() => setConfirming(false)}
          onConfirm={() =>
            save.mutate(body, {
              onSuccess: () => { toast.success('Rate card saved.'); setConfirming(false); },
              onError: (e) => toast.error(errorMessage(e, 'The rate card was not saved. Nothing changed.')),
            })
          }
        >
          <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 text-[13px]" aria-label="What changes">
            {changes.map((c) => (
              <li key={c.what} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-3 py-2">
                <span className="text-slate-700">{c.what}</span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <span className="text-slate-500 line-through">{c.from}</span>
                  <ArrowRight className="size-3.5 text-slate-400" aria-label="becomes" />
                  <b className="text-slate-950">{c.to}</b>
                </span>
              </li>
            ))}
          </ul>
        </ConfirmDialog>
      )}
    </>
  );
}

function Rule({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-2.5">
      <dt className="text-[13.5px] text-slate-600">{label}</dt>
      <dd className="text-right text-[13.5px] font-medium tabular-nums text-slate-950">{children}</dd>
    </div>
  );
}

function Rules({ settings }: { settings: AdsSettings }) {
  const { loop, shares, pricing, credits, estimate, blockedIndustries } = settings;
  if (!loop && !shares && !pricing && !credits && !estimate) return <EmptyState>The server sent no settings.</EmptyState>;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel>
        <h3 className={cn(HQ_LABEL, 'px-4 pt-3.5')}>Board loop and prices</h3>
        <dl className="mt-1 divide-y divide-slate-100">
          {loop && <Rule label="Board loop">{loop.slots} slots of {loop.seconds} seconds (a message returns every {loop.slots * loop.seconds}s)</Rule>}
          {shares && shares.length > 0 && <Rule label="Price of a share of the loop">{shares.map((s) => `${s.slots} ${s.slots === 1 ? 'slot' : 'slots'} ×${s.mult}`).join(' · ')}</Rule>}
          {pricing && (
            <>
              <Rule label="Lowest price of a line">{usd(pricing.minCents)}</Rule>
              <Rule label="Prices are rounded to">{usd(pricing.roundCents)}</Rule>
              <Rule label="Discount for many countries">{pct(pricing.multiMarketDiscount)} off from {pricing.multiMarketMin} countries</Rule>
            </>
          )}
          {estimate && <Rule label="Estimates shown to advertisers">{pct(estimate.low)} to {pct(estimate.high)} of the forecast, {pct(estimate.inViewRate)} counted in view</Rule>}
        </dl>
      </Panel>
      <Panel>
        <h3 className={cn(HQ_LABEL, 'px-4 pt-3.5')}>Credits and what is not accepted</h3>
        <dl className="mt-1 divide-y divide-slate-100">
          {credits && (
            <>
              <Rule label="Pilot credit without an invite link">{usd(credits.pilotDefaultCents)}</Rule>
              <Rule label="First top-up is matched up to">{usd(credits.matchCapCents)}</Rule>
              <Rule label="Credit is valid for">{credits.validDays} days</Rule>
            </>
          )}
          {blockedIndustries && blockedIndustries.length > 0 && <Rule label="Categories refused at sign-up">{blockedIndustries.join(', ')}</Rule>}
        </dl>
      </Panel>
    </div>
  );
}

function Snapshot({ card }: { card: AdsRateCard }) {
  const inv = card.inventory;
  if (!inv) return <EmptyState>The server has not read the traffic yet, so there is no snapshot to show.</EmptyState>;
  const read = inv.readAt ? (/^\d{4}-\d{2}-\d{2}$/.test(inv.readAt) ? shortDay(inv.readAt, true) : formatTbilisi(inv.readAt)) : null;
  const bases = Object.entries(inv.bases);
  return (
    <div className="space-y-3">
      {inv.source === 'fallback' && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
          These are the built-in figures, not live ones: the server has not been able to read the analytics snapshot yet. Prices are worked out from them until it can.
        </p>
      )}
      <Panel className="grid grid-cols-2 divide-slate-100 sm:grid-cols-4 sm:divide-x">
        <Stat label="Visitors, 7 days" value={n(inv.visitors7)} />
        <Stat label="Visitors, 30 days" value={n(inv.visitors30)} />
        <Stat label="Page views, 7 days" value={n(inv.views7)} />
        <Stat label="Page views, 30 days" value={n(inv.views30)} />
      </Panel>
      {bases.length > 0 && (
        <Panel className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200">
                <th scope="col" className={TH}>Weekly base</th>
                <th scope="col" className={cn(TH, 'text-right')}>A week</th>
                <th scope="col" className={TH}>Placements priced from it</th>
              </tr>
            </thead>
            <tbody>
              {bases.map(([key, value]) => (
                <tr key={key} className="border-b border-slate-100 last:border-0">
                  <th scope="row" className={cn(TD, 'text-left font-medium text-slate-900')}>{BASE_LABELS[key] ?? key}</th>
                  <td className={cn(TD, 'text-right font-display text-base font-semibold tabular-nums text-slate-950')}>{n(value)}</td>
                  <td className={cn(TD, 'text-slate-600')}>{card.placements.filter((p) => p.base === key).map((p) => (p.coverage < 1 ? `${p.name} (${pct(p.coverage)} of it)` : p.name)).join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
      <p className="text-[13px] text-slate-500">{read ? `Read ${read}.` : 'The server did not say when this was read.'} Visitors are people who opened QuizBall, counted by its own web analytics; nothing here comes from the accounts database.</p>
    </div>
  );
}

export default function AdsRateCardPage() {
  const rateCard = useAdsRateCard();
  const card = rateCard.data;

  return (
    <AdsFrame title="Rate card" description="Every price an advertiser sees comes from this table: weekly viewable impressions in the country, times the rate for its tier. Change a rate and every new quote reprices.">
      {rateCard.error && !card ? (
        <LoadErrorState error={rateCard.error} fallback="Could not load the rate card" onRetry={() => void rateCard.refetch()} />
      ) : !card ? (
        <Loading what="the rate card" />
      ) : card.placements.length === 0 && card.markets.length === 0 ? (
        <EmptyState>The rate card is empty: no placements or countries are set up on the server yet.</EmptyState>
      ) : (
        <>
          {/* A fresh editor for every version read from the server, so a save (or someone else's) is never edited over. */}
          <Editor key={rateCard.dataUpdatedAt} card={card} />
          <Section title="Rules behind the prices" description="Fixed for now: these are changed by the team that runs the backend, not here.">
            <Rules settings={card.settings} />
          </Section>
          <Section title="Traffic the prices are worked out from" description="The inventory snapshot: what the server last read from QuizBall's own analytics.">
            <Snapshot card={card} />
          </Section>
        </>
      )}
    </AdsFrame>
  );
}
