'use client';

import { useState } from 'react';
import { useAdsInventory, useAdsSellableShare } from '@/hooks/use-ads';
import { compact, fillShare, fullness, marketName, PLACEMENT_IDS, placementName, shortDay, usd } from '@/lib/ads';
import { cn } from '@/lib/utils';
import type { AdsInventory } from '@/types/ads';
import { EmptyState, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../../../hq-ui';
import { AdsFrame, Loading } from '../ads-ui';

// What the audience is expected to be and how much of it orders already plan to use, by country and week, for one
// placement at a time. Each cell reads "planned of forecast" in viewable impressions, with a bar for the share of
// the sellable audience that is planned. One hue from light to dark: the fuller a week, the darker its cell. The
// numbers are always in the cell, so the colour is never the only cue.

const STEPS = [
  { cell: 'bg-slate-50 text-slate-600', bar: 'bg-slate-300', label: 'Nothing planned' },
  { cell: 'bg-cyan-100 text-cyan-950', bar: 'bg-cyan-700', label: 'Under a third' },
  { cell: 'bg-cyan-300 text-cyan-950', bar: 'bg-cyan-900', label: 'A third to two thirds' },
  { cell: 'bg-cyan-700 text-white', bar: 'bg-white', label: 'Over two thirds' },
  { cell: 'bg-cyan-950 text-white', bar: 'bg-white', label: 'All of it planned' },
] as const;

const n = (v: number) => Math.round(v).toLocaleString('en-US');
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

function Grid({ data, placement, sellableShare }: { data: AdsInventory; placement: string; /** The share of the forecast orders may plan on; null when it is not known. */ sellableShare: number | null }) {
  const share = sellableShare ?? 1;
  const planned = sum(data.rows.map((r) => sum(r.planned)));
  const forecast = sum(data.rows.map((r) => sum(r.forecast)));
  const sellable = forecast * share;
  // Not `fillShare`, which stops at 100% for the width of a bar: orders may plan past what can be sold, and this says by how much.
  const taken = sellable > 0 ? ` (${Math.round((planned / sellable) * 100)}% of ${sellableShare === null ? 'the forecast' : 'what can be sold'})` : '';
  return (
    <Panel className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[56rem] border-separate border-spacing-0.5 p-2 text-sm">
          <caption className="sr-only">
            {placementName(placement)}: viewable impressions planned by orders, out of the forecast, per country per week
          </caption>
          <thead>
            <tr>
              <th scope="col" className={cn(HQ_LABEL, 'px-2 py-2 text-left')}>Country</th>
              <th scope="col" className={cn(HQ_LABEL, 'px-2 py-2 text-right')} title="Price per 1,000 viewable impressions">CPM</th>
              {data.weeks.map((w) => (
                <th key={w} scope="col" className={cn(HQ_LABEL, 'px-1 py-2 text-center')} title={`Week of Monday ${shortDay(w, true)}`}>
                  {shortDay(w)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => {
              const name = row.name || marketName(row.market);
              return (
                <tr key={row.market}>
                  <th scope="row" className="whitespace-nowrap px-2 py-1.5 text-left font-medium text-slate-900">{name}</th>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-slate-700">{row.cpmCents > 0 ? usd(row.cpmCents) : '—'}</td>
                  {data.weeks.map((week, i) => {
                    const p = row.planned[i] ?? 0;
                    const f = row.forecast[i] ?? 0;
                    const canSell = f * share;
                    const step = STEPS[fullness(p, canSell)];
                    const open = Math.max(0, Math.floor(canSell - p));
                    return (
                      <td
                        key={week}
                        className={cn('rounded-md px-1.5 py-1.5 text-center tabular-nums', step.cell)}
                        title={`${name}, week of ${shortDay(week, true)}: ${n(p)} planned of ${n(f)} forecast. ${sellableShare === null ? `${n(open)} of the forecast is not planned yet.` : `${n(canSell)} can be sold, ${n(open)} still open.`}`}
                      >
                        <div className="text-[13px] font-semibold leading-tight">{compact(p)}</div>
                        <div className="text-[11.5px] leading-tight opacity-80">of {compact(f)}</div>
                        <div className="mx-auto mt-1 h-1 w-full max-w-[4.5rem] overflow-hidden rounded-full bg-slate-900/15" aria-hidden>
                          <div className={cn('h-full rounded-full', step.bar)} style={{ width: `${Math.round(fillShare(p, canSell) * 100)}%` }} />
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-[12px] text-slate-600">
        <span className="font-medium text-slate-700">{sellableShare === null ? 'Planned, of the forecast' : 'Planned, of what can be sold'}</span>
        {STEPS.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span className={cn('inline-block size-3.5 rounded ring-1 ring-slate-900/10', s.cell)} aria-hidden /> {s.label}
          </span>
        ))}
        <span className="ml-auto tabular-nums">
          {n(planned)} planned of {n(forecast)} forecast{taken}
        </span>
      </div>
    </Panel>
  );
}

export default function AdsInventoryPage() {
  const [placement, setPlacement] = useState('boards');
  const inventory = useAdsInventory(placement);
  const shareRead = useAdsSellableShare();
  const sellableShare = shareRead.data ?? null;
  const data = inventory.data;
  const sold = sellableShare === null ? '' : ` Orders may plan on up to ${Math.round(sellableShare * 100)}% of the forecast (the sellable share on the rate card); the bar and the colour show how much of that is taken.`;

  return (
    <AdsFrame stats title="Inventory" description="The audience each country is expected to bring, and how much of it orders already plan to use. Board time no sponsor uses is never empty in the game: QuizBall's own panels fill it.">
      <Section
        title="Forecast and planned impressions by week"
        description={
          data
            ? `${placementName(placement)}, the next ${data.weeks.length} weeks. Each cell is the viewable impressions orders plan to use, of the forecast for that country and week (weeks start on Monday).${sold}`
            : 'Each cell is the viewable impressions orders plan to use, of the forecast for one country in one week (weeks start on Monday).'
        }
      >
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Placement">
          {PLACEMENT_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={placement === id}
              onClick={() => setPlacement(id)}
              className={cn('inline-flex h-8 items-center rounded-full border px-3 text-[13px] font-medium transition', placement === id ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50')}
            >
              {placementName(id)}
            </button>
          ))}
        </div>

        {inventory.error && !data ? (
          <LoadErrorState error={inventory.error} fallback="Could not load the inventory" onRetry={() => void inventory.refetch()} />
        ) : !data ? (
          <Loading what="the inventory" />
        ) : (
          <>
            {inventory.error && <RefreshErrorBanner />}
            {/* Not the same as a rate card without the setting: there is a limit, and this screen does not know it. */}
            {shareRead.isError && shareRead.data === undefined && (
              <RefreshErrorBanner>Could not read how much of the forecast can be sold, retrying. Until then everything is measured against the whole forecast, so weeks look emptier than they are.</RefreshErrorBanner>
            )}
            {data.rows.length === 0 || data.weeks.length === 0 ? (
              <EmptyState>No countries or weeks are on sale for {placementName(placement).toLowerCase()} yet. Turn them on in the rate card.</EmptyState>
            ) : (
              <>
                <Grid data={data} placement={placement} sellableShare={sellableShare} />
                <p className="text-[13px] leading-relaxed text-slate-500">
                  The forecast is an estimate from last week&apos;s traffic. Orders are allowed to plan past what can be sold: the part of a budget that finds no audience is returned to the advertiser when the order ends.
                </p>
              </>
            )}
          </>
        )}
      </Section>
    </AdsFrame>
  );
}
