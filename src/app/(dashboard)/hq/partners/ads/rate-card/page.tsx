'use client';

import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Loader2, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { adsKeys, useAdsRateCard, useSaveAdsRateCard } from '@/hooks/use-ads';
import { adsApi } from '@/lib/ads-api';
import {
  centsToField, changedElsewhere, changedRows, dollarsToCents, pacingFrom, pacingProblems, type PacingText, pacingText, pricingFrom, pricingProblems, type PricingText, pricingText,
  rateCardChanges, type RateChange, rateProblem, SETTING_LIMITS, settingConflicts, shortDay, TIER_LETTERS, tierLetter, usd,
} from '@/lib/ads';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { AdsPacing, AdsPricing, AdsRateCard, AdsRateCardBody, AdsSettings } from '@/types/ads';
import { EmptyState, errorMessage, HQ_LABEL, LoadErrorState, Panel, Section, Stat } from '../../../hq-ui';
import { AdsFrame, ConfirmDialog, Loading, Pill, SMALL_BUTTON, TD, TH } from '../ads-ui';

// Every price on the advertiser site comes from this table: the CPM (dollars per 1,000 viewable impressions) of a
// placement in a country is the placement's rate for the country's tier. CPMs are typed in dollars and sent as whole
// cents. The limits of an order (budget, length, notice) and the pacing of delivery are edited on the same screen
// and saved with the same Save. Nothing is saved until Save is pressed and the list of changes is confirmed.
//
// Two people can have this screen open. So a save sends only the rows changed here (and, inside such a row, the
// server's current values for what was not edited here), the confirmation is drawn
// against what the server holds at that moment (read again when Save is pressed), and after a save the screen shows
// what is stored. A save that fails changes nothing on the screen: the typed edits stay.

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
  /** Typed text of the order limits and of the pacing; null when the server sent none, so there is nothing to edit. */
  pricing: PricingText | null;
  pacing: PacingText | null;
}

const draftOf = (card: AdsRateCard): Draft => ({
  rates: Object.fromEntries(card.placements.map((p) => [p.id, p.rates.map(centsToField) as [string, string, string]])),
  placementOn: Object.fromEntries(card.placements.map((p) => [p.id, p.enabled])),
  tiers: Object.fromEntries(card.markets.map((m) => [m.code, m.tier])),
  marketOn: Object.fromEntries(card.markets.map((m) => [m.code, m.enabled])),
  pricing: card.settings.pricing ? pricingText(card.settings.pricing) : null,
  pacing: card.settings.pacing ? pacingText(card.settings.pacing) : null,
});

/** The body to save, or null while any CPM or setting is not a valid value. */
function bodyOf(card: AdsRateCard, draft: Draft): AdsRateCardBody | null {
  const placements: AdsRateCardBody['placements'] = [];
  for (const p of card.placements) {
    const texts = draft.rates[p.id]!;
    if (texts.some((t) => rateProblem(t))) return null;
    placements.push({ id: p.id, rates: texts.map((t) => dollarsToCents(t)!) as [number, number, number], enabled: draft.placementOn[p.id]! });
  }
  const body: AdsRateCardBody = { placements, markets: card.markets.map((m) => ({ code: m.code, tier: draft.tiers[m.code]!, enabled: draft.marketOn[m.code]! })) };
  const settings: NonNullable<AdsRateCardBody['settings']> = {};
  if (draft.pricing) {
    const pricing = pricingFrom(draft.pricing);
    if (!pricing) return null;
    settings.pricing = pricing;
  }
  if (draft.pacing) {
    const pacing = pacingFrom(draft.pacing);
    if (!pacing) return null;
    settings.pacing = pacing;
  }
  if (settings.pricing || settings.pacing) body.settings = settings;
  return body;
}

/** One number of the order limits or the pacing: what it is called, the unit typed, and what it does in plain words. */
function SettingField({ id, label, unit, text, problem, was, disabled, onChange, children }: {
  id: string;
  label: string;
  unit: '$' | 'days' | '%';
  text: string;
  problem: string | undefined;
  /** The stored value, shown when the typed one differs from it. */
  was: string | null;
  disabled: boolean;
  onChange: (text: string) => void;
  /** What the setting does. */
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-x-4 gap-y-1.5 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
      <div className="min-w-0">
        <label htmlFor={id} className="text-[13.5px] font-medium text-slate-900">{label}</label>
        <p id={`${id}-help`} className="mt-0.5 text-[12.5px] leading-relaxed text-slate-500">{children}</p>
      </div>
      <div>
        <div className="relative">
          {unit === '$' && <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-slate-400" aria-hidden>$</span>}
          <input
            id={id}
            inputMode={unit === 'days' ? 'numeric' : 'decimal'}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            aria-invalid={!!problem}
            aria-describedby={problem ? `${id}-help ${id}-problem` : `${id}-help`}
            className={cn(
              'h-9 w-full rounded-lg border bg-white text-right text-sm tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-60',
              unit === '$' ? 'pl-6 pr-2.5' : unit === 'days' ? 'pl-2.5 pr-12' : 'pl-2.5 pr-7',
              problem ? 'border-red-400 bg-red-50' : was !== null ? 'border-amber-400 bg-amber-50' : 'border-slate-300'
            )}
          />
          {unit !== '$' && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-slate-400" aria-hidden>{unit}</span>}
        </div>
        {problem ? <p id={`${id}-problem`} className="mt-1 text-[12px] leading-snug text-red-700">{problem}</p> : was !== null && <p className="mt-1 text-right text-[12px] text-amber-700">was {was}</p>}
      </div>
    </div>
  );
}

const days = (v: number) => `${v} ${v === 1 ? 'day' : 'days'}`;
/** Whether what is typed is another number than the stored one ("50.00" and "1,250" are the numbers 50 and 1250). */
const differs = (typed: string, stored: string) => Number(typed.trim().replace(/[$,%]/g, '')) !== Number(stored);
const percentOf = (share: number) => `${Math.round(share * 10_000) / 100}%`;

/** The limits an order has to keep. Checked by the server when an advertiser asks for a quote and again on submit. */
function PricingEditor({ stored, text, disabled, onChange }: { stored: AdsPricing; text: PricingText; disabled: boolean; onChange: (key: keyof AdsPricing, text: string) => void }) {
  const problems = pricingProblems(text);
  const now = pricingText(stored);
  const field = (key: keyof AdsPricing, show: (v: number) => string) => ({
    id: `ads-pricing-${key}`, text: text[key], problem: problems[key], was: !problems[key] && differs(text[key], now[key]) ? show(stored[key]) : null, disabled, onChange: (t: string) => onChange(key, t),
  });
  return (
    <Panel>
      <h3 className={cn(HQ_LABEL, 'px-4 pt-3.5')}>Order limits</h3>
      <div className="mt-1 divide-y divide-slate-100">
        <SettingField label="Smallest budget" unit="$" {...field('minBudgetCents', usd)}>
          An order with a smaller budget is refused. At least {usd(SETTING_LIMITS.minBudgetCents)}.
        </SettingField>
        <SettingField label="Largest budget" unit="$" {...field('maxBudgetCents', usd)}>
          An order with a larger budget is refused: bigger deals go through a proposal. At most {usd(SETTING_LIMITS.maxBudgetCents)}.
        </SettingField>
        <SettingField label="Shortest campaign" unit="days" {...field('minDays', days)}>
          The fewest days an order can run, first and last day included.
        </SettingField>
        <SettingField label="Longest campaign" unit="days" {...field('maxDays', days)}>
          The most days an order can run. At most {SETTING_LIMITS.maxDays}.
        </SettingField>
        <SettingField label="Notice before the first day" unit="days" {...field('leadDays', days)}>
          The earliest first day is this many days after today. It is the time the review has. From 0 to {SETTING_LIMITS.leadDays}.
        </SettingField>
        <SettingField label="How far ahead a campaign can end" unit="days" {...field('horizonDays', days)}>
          The last day can be at most this many days after today. At most {SETTING_LIMITS.horizonDays}.
        </SettingField>
      </div>
    </Panel>
  );
}

/** How the game spreads a campaign's impressions over its dates, and how much of the audience is offered for sale. */
function PacingEditor({ stored, text, disabled, onChange }: { stored: AdsPacing; text: PacingText; disabled: boolean; onChange: (key: keyof AdsPacing, text: string) => void }) {
  const problems = pacingProblems(text);
  const now = pacingText(stored);
  const field = (key: keyof AdsPacing, was: string) => ({
    id: `ads-pacing-${key}`, text: text[key], problem: problems[key], was: !problems[key] && differs(text[key], now[key]) ? was : null, disabled, onChange: (t: string) => onChange(key, t),
  });
  return (
    <Panel>
      <h3 className={cn(HQ_LABEL, 'px-4 pt-3.5')}>Pacing</h3>
      <div className="mt-1 divide-y divide-slate-100">
        <SettingField label="Headroom" unit="%" {...field('headroom', percentOf(stored.headroom - 1))}>
          How far ahead of an even pace a campaign is shown. At 15% it aims to deliver 15% faster than spreading its impressions evenly over its dates, so a quiet last day does not leave budget unspent. 0% is an exactly even pace. From 0 to {SETTING_LIMITS.headroomPercent}.
        </SettingField>
        <SettingField label="Sellable share of the forecast" unit="%" {...field('sellableShare', percentOf(stored.sellableShare))}>
          The part of the forecast audience that orders can plan on. The rest is a margin for weeks that turn out quieter than forecast. Lower it and an advertiser is told sooner that a budget is larger than the audience. From {SETTING_LIMITS.minSellablePercent} to 100.
        </SettingField>
        <SettingField label="Lowest chance of being shown" unit="%" {...field('minChance', percentOf(stored.minChance))}>
          The lowest chance that a campaign with budget left is shown in a match or on a screen, however far ahead of its pace it is. It keeps a campaign from disappearing for hours. From 0 to {SETTING_LIMITS.maxMinChancePercent}.
        </SettingField>
      </div>
    </Panel>
  );
}

function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled: boolean }) {
  return (
    <label className={cn('inline-flex items-center gap-2 text-[13px] text-slate-700', disabled ? 'opacity-60' : 'cursor-pointer')}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} disabled={disabled} aria-label={label} className="size-4 accent-slate-950" />
      {on ? 'On sale' : 'Off'}
    </label>
  );
}

/** What a read of the server found: what would be sent, and how that differs from what is stored at that read. */
interface Pending {
  sending: AdsRateCardBody;
  list: RateChange[];
  /** Values being saved that someone else also changed after this screen read them. */
  elsewhere: string[];
  /** Why these limits cannot be stored together with what a colleague has saved meanwhile; empty when they can. */
  conflicts: string[];
  /** The stored rate card changed between the list being shown and Save being confirmed: this is the new list. */
  moved?: boolean;
}

/** The request for these edits, built from one read of the stored rate card. */
function planFrom(opened: AdsRateCard, body: AdsRateCardBody, stored: AdsRateCard): Pending {
  // Inside a row being saved, what was not edited here is sent as the server holds it at this read.
  const sending = changedRows(opened, body, stored);
  return { sending, list: rateCardChanges(stored, sending), elsewhere: changedElsewhere(opened, stored, body), conflicts: settingConflicts(sending) };
}
const samePlan = (a: Pending, b: Pending) => JSON.stringify([a.sending, a.list, a.elsewhere]) === JSON.stringify([b.sending, b.list, b.elsewhere]);

function Editor({ card, onSaved }: { card: AdsRateCard; /** The stored rate card is on screen: start a fresh editor from it. */ onSaved: () => void }) {
  const queryClient = useQueryClient();
  const save = useSaveAdsRateCard();
  // The rate card as it was when this editor opened. Edits are measured against it, whatever is read later.
  const [opened] = useState(card);
  const [draft, setDraft] = useState<Draft>(() => draftOf(card));
  const [checking, setChecking] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [turningOn, setTurningOn] = useState<string | null>(null);
  const body = useMemo(() => bodyOf(opened, draft), [opened, draft]);
  const mine = useMemo(() => (body ? changedRows(opened, body) : null), [opened, body]);
  const changes = useMemo(() => (mine ? rateCardChanges(opened, mine) : []), [opened, mine]);
  const problems =
    opened.placements.reduce((a, p) => a + draft.rates[p.id]!.filter((t) => rateProblem(t)).length, 0) +
    (draft.pricing ? Object.keys(pricingProblems(draft.pricing)).length : 0) +
    (draft.pacing ? Object.keys(pacingProblems(draft.pacing)).length : 0);
  const touched = body === null || changes.length > 0;
  const [confirming, setConfirming] = useState(false);
  const busy = checking || confirming || save.isPending;

  const setRate = (id: string, tier: number, text: string) =>
    setDraft((d) => {
      const next = [...d.rates[id]!] as [string, string, string];
      next[tier] = text;
      return { ...d, rates: { ...d.rates, [id]: next } };
    });
  const setPlacementOn = (id: string, on: boolean) => setDraft((d) => ({ ...d, placementOn: { ...d.placementOn, [id]: on } }));

  /** Someone stored the very same values in the meantime: there is nothing left to save. */
  const alreadyStored = (stored: AdsRateCard) => {
    queryClient.setQueryData(adsKeys.rateCard(), stored);
    setPending(null);
    toast.message('These values are already stored: someone saved the same changes. The screen now shows what is stored.');
    onSaved();
  };

  /**
   * The list was confirmed. It was drawn from a read made when Save was pressed, and a colleague may have saved
   * since. So the stored rate card is read once more and the request is built from THAT read. If it comes out
   * different from what was confirmed (a row being sent has changed), nothing is sent: the new list is shown with a
   * warning, to be confirmed again. The time between this read and the write itself is not covered: only a version
   * check on the server can close it, and the server has none yet.
   */
  const confirm = async (shown: Pending) => {
    if (!body) return;
    setConfirming(true);
    let plan: Pending;
    try {
      const stored = await adsApi.rateCard();
      plan = planFrom(opened, body, stored);
      if (plan.list.length === 0) return alreadyStored(stored);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not check the stored rate card, so nothing was saved. Your edits are still here: try again.'));
      return;
    } finally {
      setConfirming(false);
    }
    if (!samePlan(plan, shown)) {
      setPending({ ...plan, moved: true });
      return;
    }
    save.mutate(plan.sending, {
      onSuccess: () => { toast.success(`Rate card saved: ${plan.list.length} ${plan.list.length === 1 ? 'change' : 'changes'} stored. The screen shows what is stored now.`); setPending(null); onSaved(); },
      // The editor is left exactly as it is: fix or retry without typing anything again.
      onError: (e) => toast.error(errorMessage(e, 'The rate card was not saved. Nothing changed, and your edits are still here.')),
    });
  };

  /** Save was pressed: read what is stored now, and confirm against that, not against what this screen read earlier. */
  const review = async () => {
    if (!body) return;
    setChecking(true);
    try {
      const stored = await adsApi.rateCard();
      const plan = planFrom(opened, body, stored);
      if (plan.list.length === 0) return alreadyStored(stored);
      setPending(plan);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not check the stored rate card, so nothing was saved. Your edits are still here: try again.'));
    } finally {
      setChecking(false);
    }
  };

  return (
    <>
      <Section title="CPM by tier" description="The price in dollars per 1,000 viewable impressions, by the tier of the country. An advertiser pays it only for impressions that were counted. A placement that is off cannot be booked.">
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
              {opened.placements.map((p) => (
                <tr key={p.id} className={cn('border-b border-slate-100 align-top last:border-0', !draft.placementOn[p.id] && 'bg-slate-50/80')}>
                  <th scope="row" className={cn(TD, 'text-left font-medium text-slate-900')}>
                    <span className={cn(!draft.placementOn[p.id] && 'text-slate-500')}>{p.name}</span>
                    {!draft.placementOn[p.id] && <span className="ml-2"><Pill tone="attention">Not on sale</Pill></span>}
                    <div className="text-[12px] font-normal text-slate-500">
                      {p.mode === 'assist' ? 'Sold with our help' : 'Self-serve'}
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
                            disabled={busy}
                            aria-label={`${p.name}, tier ${t}, dollars per 1,000 viewable impressions`}
                            aria-invalid={!!problem}
                            aria-describedby={problem ? `${id}-problem` : undefined}
                            className={cn(
                              'h-9 w-full rounded-lg border bg-white pl-6 pr-2.5 text-right text-sm tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-60',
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
                    {/* Putting a placement that is off on sale is asked about first: advertisers can pay for it from then on. */}
                    <Toggle on={draft.placementOn[p.id]!} onChange={(on) => (on && !p.enabled ? setTurningOn(p.id) : setPlacementOn(p.id, on))} label={`${p.name} on sale`} disabled={busy} />
                    {draft.placementOn[p.id] !== p.enabled && <p className="mt-1 text-[12px] text-amber-700">was {p.enabled ? 'on sale' : 'off'}</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </Section>

      <Section title="Countries" description="The tier decides which CPM a country pays. A country that is off is not offered to advertisers.">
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
              {opened.markets.map((m) => {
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
                            disabled={busy}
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
                      <Toggle on={draft.marketOn[m.code]!} onChange={(on) => setDraft((d) => ({ ...d, marketOn: { ...d.marketOn, [m.code]: on } }))} label={`${m.name} on sale`} disabled={busy} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      </Section>

      <Section title="CPM by country" description="What an advertiser pays per 1,000 viewable impressions in each country, from the CPMs and tiers as they are typed above. Nothing here is saved until you press Save.">
        <Panel className="overflow-x-auto">
          <table className="w-full min-w-[46rem] text-sm">
            <caption className="sr-only">Preview of the CPM of each placement in each country</caption>
            <thead>
              <tr className="border-b border-slate-200">
                <th scope="col" className={TH}>Country</th>
                {opened.placements.map((p) => (
                  <th key={p.id} scope="col" className={cn(TH, 'text-right', !draft.placementOn[p.id] && 'text-slate-400')}>{p.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {opened.markets.map((m) => {
                const tier = draft.tiers[m.code]!;
                const on = draft.marketOn[m.code]!;
                return (
                  <tr key={m.code} className={cn('border-b border-slate-100 last:border-0', !on && 'bg-slate-50/80')}>
                    <th scope="row" className={cn(TD, 'whitespace-nowrap text-left font-medium', on ? 'text-slate-900' : 'text-slate-500')}>
                      {m.name} <span className="font-normal text-slate-500">· tier {tierLetter(tier)}{on ? '' : ' · off'}</span>
                    </th>
                    {opened.placements.map((p) => {
                      const text = draft.rates[p.id]![tier] ?? '';
                      const cents = rateProblem(text) ? null : dollarsToCents(text);
                      const changed = cents !== null && cents !== p.rates[m.tier];
                      return (
                        <td key={p.id} className={cn(TD, 'text-right tabular-nums', !on || !draft.placementOn[p.id] ? 'text-slate-400' : 'text-slate-900')}>
                          {cents === null ? '—' : <span className={cn(changed && 'rounded bg-amber-50 px-1 font-semibold text-amber-800')}>{usd(cents)}</span>}
                          {changed && <span className="sr-only"> (was {usd(p.rates[m.tier])})</span>}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      </Section>

      <Section title="Order limits and pacing" description="What an order has to keep to be accepted, and how the game spreads a campaign over its dates. They are saved with the same Save as the CPMs.">
        {!opened.settings.pricing && !opened.settings.pacing ? (
          <EmptyState>The server sent no order limits and no pacing, so they cannot be edited here.</EmptyState>
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {opened.settings.pricing && draft.pricing ? (
              <PricingEditor stored={opened.settings.pricing} text={draft.pricing} disabled={busy} onChange={(key, text) => setDraft((d) => (d.pricing ? { ...d, pricing: { ...d.pricing, [key]: text } } : d))} />
            ) : (
              <EmptyState>The server sent no order limits, so they cannot be edited here.</EmptyState>
            )}
            {opened.settings.pacing && draft.pacing ? (
              <PacingEditor stored={opened.settings.pacing} text={draft.pacing} disabled={busy} onChange={(key, text) => setDraft((d) => (d.pacing ? { ...d, pacing: { ...d.pacing, [key]: text } } : d))} />
            ) : (
              <EmptyState>The server sent no pacing, so it cannot be edited here.</EmptyState>
            )}
          </div>
        )}
      </Section>

      {/* Stays in view while editing, so the way to save (or undo) is never off screen. */}
      <div className="sticky bottom-3 z-10">
        <Panel className="flex flex-wrap items-center gap-3 px-4 py-3 shadow-lg">
          <p className="min-w-[12rem] flex-1 text-[13px] text-slate-700" role="status">
            {problems > 0
              ? `${problems} ${problems === 1 ? 'value is' : 'values are'} not valid. Fix ${problems === 1 ? 'it' : 'them'} to save.`
              : changes.length > 0
                ? `${changes.length} unsaved ${changes.length === 1 ? 'change' : 'changes'}. New quotes use the new values as soon as you save.`
                : 'No unsaved changes.'}
          </p>
          <button type="button" className={cn(SMALL_BUTTON, 'h-9 px-3')} disabled={!touched || busy} onClick={() => setDraft(draftOf(opened))}>
            <RotateCcw className="size-3.5" aria-hidden /> Undo my edits
          </button>
          <button
            type="button"
            disabled={!mine || changes.length === 0 || busy}
            onClick={() => void review()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-4 text-[13px] font-medium text-white transition hover:bg-slate-800 disabled:opacity-40"
          >
            {checking && <Loader2 className="size-3.5 animate-spin" aria-hidden />} Save…
          </button>
        </Panel>
      </div>

      {turningOn && (
        <ConfirmDialog
          title={`Put “${opened.placements.find((p) => p.id === turningOn)?.name ?? turningOn}” on sale?`}
          description={
            <>
              <p>
                <b className="text-slate-900">Only do this once the game shows this placement.</b> From the moment it is saved, advertisers can book and pay for it; if the game does not render it yet, their budget is held for something nobody sees, and it only comes back to them when the order ends.
              </p>
              <p>This only ticks the box. It is stored with your other changes when you press Save.</p>
            </>
          }
          confirmLabel="The game shows it: put it on sale"
          busy={false}
          onClose={() => setTurningOn(null)}
          onConfirm={() => { setPlacementOn(turningOn, true); setTurningOn(null); }}
        />
      )}

      {pending && (
        <ConfirmDialog
          title={`Save ${pending.list.length} ${pending.list.length === 1 ? 'change' : 'changes'} to the rate card?`}
          description={<p>New quotes on the advertiser site use these values at once. Orders already submitted keep the CPMs they were sent in with. Only the rows listed are written; the left value is what is stored right now.</p>}
          confirmLabel="Save the rate card"
          busy={confirming || save.isPending}
          disabled={pending.conflicts.length > 0}
          onClose={() => setPending(null)}
          onConfirm={() => void confirm(pending)}
        >
          <div className="space-y-3">
            {pending.moved && (
              <p className="flex gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] leading-relaxed text-red-800" role="alert">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  <b>Nothing was saved.</b> Someone else saved the rate card while this list was open, and it touched a row you are changing. This is the list as it stands now: check it, then press Save again.
                </span>
              </p>
            )}
            {pending.conflicts.length > 0 && (
              <p className="flex gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] leading-relaxed text-red-800" role="alert">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  <b>These cannot be saved together.</b> Someone else changed the order limits after you opened this page, and with your change they contradict each other: {pending.conflicts.join(' ')} Press Cancel and change your value, or reload the page to see theirs.
                </span>
              </p>
            )}
            {pending.elsewhere.length > 0 && (
              <p className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] leading-relaxed text-amber-900" role="alert">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  Someone else also changed <b>{pending.elsewhere.join('; ')}</b> after you opened this page. Saving puts your value in place of theirs (theirs is the crossed-out one below). Their other changes are kept.
                </span>
              </p>
            )}
            <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 text-[13px]" aria-label="What changes">
              {pending.list.map((c) => (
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
          </div>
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
  const { loop, credits, estimate, blockedIndustries } = settings;
  const blocked = blockedIndustries && blockedIndustries.length > 0 ? blockedIndustries : null;
  const boards = !!loop || !!estimate;
  const rest = !!credits || !!blocked;
  if (!boards && !rest) return <EmptyState>The server sent no settings.</EmptyState>;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {boards && (
      <Panel>
        <h3 className={cn(HQ_LABEL, 'px-4 pt-3.5')}>Board loop and estimates</h3>
        <dl className="mt-1 divide-y divide-slate-100">
          {loop && <Rule label="Board loop">{loop.slots} panels of {loop.seconds} seconds (a message returns every {loop.slots * loop.seconds}s)</Rule>}
          {loop && <Rule label="Panels sponsors can share">{loop.sponsorSlots} of {loop.slots}; the rest are QuizBall&apos;s own</Rule>}
          {estimate && <Rule label="Estimates shown to advertisers">{pct(estimate.low)} to 100% of the planned impressions</Rule>}
          {estimate && <Rule label="Share of shows counted as viewable">{pct(estimate.inViewRate)}</Rule>}
        </dl>
      </Panel>
      )}
      {rest && (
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
          {blocked && <Rule label="Categories refused at sign-up">{blocked.join(', ')}</Rule>}
        </dl>
      </Panel>
      )}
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
          These are the built-in figures, not live ones: the server has not been able to read the analytics snapshot yet. Forecasts are worked out from them until it can.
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
                <th scope="col" className={TH}>Placements forecast from it</th>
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
  // A new editor after every save, opened from what the server stored. A failed save, or anything read in the
  // background, never replaces the editor: typed edits are only ever dropped by Undo or by a save that went through.
  const [saves, setSaves] = useState(0);

  return (
    <AdsFrame title="Rate card" description="Every price an advertiser sees comes from this table: the CPM, in dollars per 1,000 viewable impressions, of each placement for the tier of the country. Change a CPM and every new quote uses it; orders already sent in keep theirs.">
      {rateCard.error && !card ? (
        <LoadErrorState error={rateCard.error} fallback="Could not load the rate card" onRetry={() => void rateCard.refetch()} />
      ) : !card ? (
        <Loading what="the rate card" />
      ) : card.placements.length === 0 && card.markets.length === 0 ? (
        <EmptyState>The rate card is empty: no placements or countries are set up on the server yet.</EmptyState>
      ) : (
        <>
          <Editor key={saves} card={card} onSaved={() => setSaves((n) => n + 1)} />
          <Section title="Other rules" description="Fixed for now: these are changed by the team that runs the backend, not here.">
            <Rules settings={card.settings} />
          </Section>
          <Section title="Traffic the forecasts are worked out from" description="The inventory snapshot: what the server last read from QuizBall's own analytics.">
            <Snapshot card={card} />
          </Section>
        </>
      )}
    </AdsFrame>
  );
}
