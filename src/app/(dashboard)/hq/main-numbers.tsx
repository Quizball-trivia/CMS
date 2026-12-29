'use client';

import { Freshness } from '@/components/analytics/freshness';
import Link from 'next/link';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useHqMainNumbers } from '@/hooks';
import { countryFlag, countryName } from '@/lib/hq-analytics';
import type { HqMainNumbers } from '@/types';
import { EmptyState, HQ_LABEL, Panel, Section, Stat } from './hq-ui';

// The main numbers, at the top of the HQ home page: how many people ever came, how many of them played, how many
// registered, how many played lately, and the ten biggest countries. Everything else is one click away in Analytics.

const n = (v: number) => v.toLocaleString('en-US');
/** "1 May 2026" from a YYYY-MM-DD day. */
const longDay = (d: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
/** A share as a whole percent ("32%"), one decimal under 10%, or null when there is nothing to divide by or it is not a part. */
export function shareOf(part: number, whole: number): string | null {
  if (whole <= 0 || part > whole) return null;
  const pct = (part / whole) * 100;
  return `${pct >= 10 ? Math.round(pct) : Math.round(pct * 10) / 10}%`;
}

/** What goes under the visitors number: how far back the count goes, and a warning when it is not the whole history. */
export function visitorsHint(v: NonNullable<HqMainNumbers['visitors']>): string {
  const since = v.since ? `since ${longDay(v.since)}` : 'all time';
  return v.source === 'own' ? `${since} only, from our own tracking` : since;
}

/**
 * The players as a share of the visitors, only when the two can be compared: the whole visitor history (PostHog),
 * reaching back at least as far as the players. Our own tracking starts later than the plays, so no share from it.
 */
export function playedShareOf(m: Pick<HqMainNumbers, 'visitors' | 'played'>): string | null {
  const v = m.visitors;
  if (!v || v.source !== 'posthog') return null;
  if (v.since && (!m.played.since || v.since > m.played.since)) return null;
  return shareOf(m.played.total, v.total);
}

export function MainNumbers() {
  const q = useHqMainNumbers();
  const m = q.data;
  const playedShare = m ? playedShareOf(m) : null;
  const most = m ? Math.max(1, ...m.countries.map((c) => c.registered)) : 1;
  return (
    <Section
      title="Main numbers"
      description="Everyone who has come to QuizBall, how many of them played and registered, and how many played lately."
      actions={
        <Link href="/analytics" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 shadow-sm transition hover:border-slate-300">
          View all <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      }
    >
      {m ? (
        <div className="space-y-3">
          {m.engine === 'clickhouse' && <Freshness label="ClickHouse" asOf={m.generatedAt} />}
          <div className="grid gap-3 sm:grid-cols-3">
            <Panel>
              <Stat label="Unique visitors" value={m.visitors ? n(m.visitors.total) : '—'} hint={m.visitors ? visitorsHint(m.visitors) : 'could not be counted right now'} />
            </Panel>
            <Panel>
              <Stat
                label="Played at least one game"
                value={n(m.played.total)}
                hint={[playedShare && `${playedShare} of visitors`, m.played.since && `since ${longDay(m.played.since)}`].filter(Boolean).join(' · ') || undefined}
              />
            </Panel>
            <Panel>
              <Stat label="Registered" value={n(m.registered)} hint="accounts" />
            </Panel>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Panel>
              <Stat label="Played in 30 days" value={n(m.active.last30Days)} />
            </Panel>
            <Panel>
              <Stat label="Played in 7 days" value={n(m.active.last7Days)} />
            </Panel>
            <Panel>
              <Stat label="Played today" value={n(m.active.last24Hours)} />
            </Panel>
          </div>
          <Panel className="overflow-hidden" as="section" aria-label="Top 10 countries">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pt-3">
              <h3 className="font-display text-[15px] font-semibold text-slate-950">Top 10 countries</h3>
              <p className="text-[12px] text-slate-500">
                Counts accounts only. Guests are not in this table{m.countriesCount > m.countries.length ? ` (out of ${m.countriesCount} countries)` : ''}.
              </p>
            </div>
            {m.countries.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">No country data yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="mt-2 w-full min-w-[520px] text-sm tabular-nums">
                  <thead>
                    <tr className={HQ_LABEL}>
                      <th scope="col" className="px-4 py-2 text-left font-semibold">
                        Country
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">
                        Registered
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">
                        Played
                      </th>
                      <th scope="col" className="px-4 py-2 text-right font-semibold">
                        Played in 30 days
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 border-t border-slate-100">
                    {m.countries.map((c, i) => (
                      <tr key={c.country}>
                        <th scope="row" className="px-4 py-2 text-left font-normal">
                          <span className="flex items-center gap-2.5">
                            <span className="w-4 shrink-0 text-right text-[12px] text-slate-400">{i + 1}</span>
                            <span className="text-base leading-none" aria-hidden>
                              {countryFlag(c.country)}
                            </span>
                            <span className="w-28 shrink-0 truncate text-slate-900 sm:w-36">{countryName(c.country)}</span>
                            <span className="hidden h-1.5 min-w-8 flex-1 overflow-hidden rounded bg-slate-100 sm:block" aria-hidden>
                              <span className="block h-full rounded bg-emerald-500" style={{ width: `${(c.registered / most) * 100}%` }} />
                            </span>
                          </span>
                        </th>
                        <td className="px-3 py-2 text-right font-semibold text-slate-950">{n(c.registered)}</td>
                        <td className="px-3 py-2 text-right text-slate-700">{n(c.played)}</td>
                        <td className="px-4 py-2 text-right text-slate-700">{n(c.active30)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="border-t border-slate-100 px-4 py-2.5 text-[12px] leading-relaxed text-slate-500">
              Guests have no account, so they are in the numbers above but not in a country.
              {m.noCountry > 0 && ` ${n(m.noCountry)} registered players have no country set.`}
            </p>
          </Panel>
        </div>
      ) : q.error ? (
        <EmptyState>Could not load the main numbers.</EmptyState>
      ) : (
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading the main numbers…
        </div>
      )}
    </Section>
  );
}
