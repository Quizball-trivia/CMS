'use client';

import { useState } from 'react';
import { useAdsInventory } from '@/hooks/use-ads';
import { fullness, marketName, PLACEMENT_IDS, placementName, shortDay } from '@/lib/ads';
import { cn } from '@/lib/utils';
import type { AdsInventory } from '@/types/ads';
import { EmptyState, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../../../hq-ui';
import { AdsFrame, Loading } from '../ads-ui';

// What is sold and what is open, by country and week, for one placement at a time. One hue from light to dark:
// the fuller a week, the darker its cell. Every cell also says "sold/capacity", so the colour is never the only cue.

const STEPS = [
  { cell: 'bg-slate-50 text-slate-500', label: 'Nothing sold' },
  { cell: 'bg-cyan-100 text-cyan-950', label: 'Under a third' },
  { cell: 'bg-cyan-300 text-cyan-950', label: 'A third to two thirds' },
  { cell: 'bg-cyan-700 text-white', label: 'Over two thirds' },
  { cell: 'bg-cyan-950 text-white', label: 'Sold out' },
] as const;

function Grid({ data, placement }: { data: AdsInventory; placement: string }) {
  const sold = data.rows.reduce((a, r) => a + r.sold.reduce((x, y) => x + Math.min(y, data.capacity), 0), 0);
  const total = data.capacity * data.weeks.length * data.rows.length;
  return (
    <Panel className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] border-separate border-spacing-0.5 p-2 text-sm">
          <caption className="sr-only">
            {placementName(placement)}: units sold out of {data.capacity} per country per week
          </caption>
          <thead>
            <tr>
              <th scope="col" className={cn(HQ_LABEL, 'px-2 py-2 text-left')}>Country</th>
              {data.weeks.map((w) => (
                <th key={w} scope="col" className={cn(HQ_LABEL, 'px-1 py-2 text-center')} title={`Week of Monday ${shortDay(w, true)}`}>
                  {shortDay(w)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.market}>
                <th scope="row" className="whitespace-nowrap px-2 py-1.5 text-left font-medium text-slate-900">{row.name || marketName(row.market)}</th>
                {row.sold.map((units, i) => {
                  const step = STEPS[fullness(units, data.capacity)];
                  const open = Math.max(0, data.capacity - units);
                  return (
                    <td
                      key={data.weeks[i]}
                      className={cn('rounded-md px-1 py-1.5 text-center text-[13px] font-medium tabular-nums', step.cell)}
                      title={`${row.name || marketName(row.market)}, week of ${shortDay(data.weeks[i], true)}: ${units} of ${data.capacity} sold, ${open} open`}
                    >
                      {units}/{data.capacity}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-[12px] text-slate-600">
        <span className="font-medium text-slate-700">How full</span>
        {STEPS.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span className={cn('inline-block size-3.5 rounded ring-1 ring-slate-900/10', s.cell)} aria-hidden /> {s.label}
          </span>
        ))}
        <span className="ml-auto tabular-nums">
          {sold.toLocaleString('en-US')} of {total.toLocaleString('en-US')} units sold{total > 0 ? ` (${Math.round((sold / total) * 100)}%)` : ''}
        </span>
      </div>
    </Panel>
  );
}

export default function AdsInventoryPage() {
  const [placement, setPlacement] = useState('boards');
  const inventory = useAdsInventory(placement);
  const data = inventory.data;

  return (
    <AdsFrame stats title="Inventory" description="What is sold and what is open, by country and week. Open board time is never empty in the game: QuizBall's own panels fill it.">
      <Section
        title="Sold units by week"
        description={
          data
            ? `${placementName(placement)}: ${data.capacity} ${data.capacity === 1 ? 'brand' : 'units'} per country per week, for the next ${data.weeks.length} weeks. Each cell is sold / capacity.`
            : 'Each cell is sold / capacity for one country in one week (weeks start on Monday).'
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
            {data.rows.length === 0 || data.weeks.length === 0 ? <EmptyState>No countries or weeks are on sale for {placementName(placement).toLowerCase()} yet. Turn them on in the rate card.</EmptyState> : <Grid data={data} placement={placement} />}
          </>
        )}
      </Section>
    </AdsFrame>
  );
}
