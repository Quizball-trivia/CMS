'use client';

import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { harnessKeys, useSetHarnessPolicy } from '@/hooks/use-harness';
import { harnessApi } from '@/lib/harness-api';
import { kickOffApi } from '@/lib/kick-off-api';
import { cn } from '@/lib/utils';
import type { HarnessOverview } from '@/types';
import { errorMessage, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../../hq-ui';

const SWITCH = 'classic.kick_off.on';
const SHOWN = 8;
const n = (v: number) => v.toLocaleString('en-US');
const number = (o: HarnessOverview, key: string, fallback: number) => {
  const v = o.policies.find((p) => p.key === key)?.value;
  return typeof v === 'number' ? v : fallback;
};

/** The question agents, writing for Kick Off or for the old quiz. Not shown by a server that has no such switch yet. */
export function KickOffAgents() {
  const query = useQuery({ queryKey: harnessKeys.overview(), queryFn: () => harnessApi.overview(), staleTime: 60_000 });
  // The page's own daily check reads the same answer.
  const care = useQuery({ queryKey: ['kick-off', 'care'], queryFn: kickOffApi.care });
  const setPolicy = useSetHarnessPolicy();
  const data = query.data;
  const own = data?.policies.find((p) => p.key === SWITCH);
  if (data && !own) return null;
  const on = own?.value === true;
  const short = on ? data!.classic.categories.filter((c) => c.shortage > 0 && c.priority !== 'hold').sort((a, b) => Number(b.priority === 'boost') - Number(a.priority === 'boost') || b.shortage - a.shortage) : [];
  return (
    <Section title="Agents that write new questions" description="Six agents, one after another: plan, write, check the facts, judge the quality, translate, check the languages.">
      {query.isError && !data ? <LoadErrorState error={query.error} fallback="Could not load the agents." onRetry={() => void query.refetch()} />
        : !data ? <p className="text-sm text-slate-600">Loading…</p>
        : (
          <>
            {query.isError && <RefreshErrorBanner />}
            <Panel className="px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className={cn('font-semibold', on ? 'text-emerald-700' : 'text-amber-800')}>
                    {on
                      ? `On: up to ${n(number(data, 'classic.kick_off.per_day', 60))} new questions a day, until every category has ${n(number(data, 'classic.kick_off.target', 120))}`
                      : 'Off: they write for the old quiz, so Kick Off gets nothing from them'}
                  </p>
                  <p className="max-w-3xl text-slate-700">A new question reaches players only when both checkers of the daily check get it right.</p>
                  {on && care.data && !care.data.on && <p className="font-medium text-amber-800">The daily check below is off, so nothing they write reaches players yet.</p>}
                </div>
                <Button
                  size="sm" variant={on ? 'outline' : 'default'} disabled={setPolicy.isPending}
                  onClick={() => setPolicy.mutate({ key: SWITCH, value: !on }, {
                    onSuccess: () => toast.success(on ? 'Off. They write for the old quiz again.' : 'On. The next orders are for Kick Off.'),
                    onError: (e) => toast.error(errorMessage(e, 'Only a founder can change this.')),
                  })}
                >
                  {on ? 'Switch off' : 'Switch on'}
                </Button>
              </div>
              {on && (
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <p className="font-medium text-slate-900">{short.length ? 'What they fill first' : 'Every category is full, or on hold'}</p>
                  {short.length > 0 && (
                    <ul className="mt-1.5 grid gap-x-6 gap-y-1 text-slate-700 sm:grid-cols-2">
                      {short.slice(0, SHOWN).map((c) => (
                        <li key={c.categoryId} className="flex items-baseline justify-between gap-3 tabular-nums">
                          <span className="min-w-0 truncate">{c.name}</span>
                          <span className="shrink-0">{n(c.pool)} of {n(c.needed)}{c.inPipeline > 0 ? `, ${n(c.inPipeline)} being made` : ''}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {short.length > SHOWN && <p className="mt-1.5 text-slate-600">And {n(short.length - SHOWN)} more.</p>}
                </div>
              )}
            </Panel>
          </>
        )}
    </Section>
  );
}
