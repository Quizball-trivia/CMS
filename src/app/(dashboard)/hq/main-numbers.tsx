'use client';

import { Freshness } from '@/components/analytics/freshness';
import Link from 'next/link';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useHqMainNumbers } from '@/hooks';
import type { HqMainNumbers } from '@/types';
import { ByCountry, type CountryCount } from './by-country';
import { EmptyState, Panel, Section, Stat } from './hq-ui';

// The main numbers, at the top of the HQ home page: how many people ever came, how many of them played, how many
// registered and how many played lately, each with its countries one click away. Everything else is one click away in Analytics.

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

/** Who played but is in no country: only an account has one. */
const PLAYED_REST = 'Guests, partner players, and accounts with no country';

/**
 * One count by country; empty when it is not known for every country, because whoever is missing would be shown as
 * having no country. An answer saved before `visitorCountries` existed holds only the ten biggest countries.
 */
function countryCounts(m: HqMainNumbers | undefined, key: 'registered' | 'played' | 'active30' | 'active7'): CountryCount[] {
  if (!m || m.visitorCountries === undefined) return [];
  const rows = m.countries.map((c) => ({ country: c.country, count: c[key] }));
  return rows.every((r): r is CountryCount => typeof r.count === 'number') ? rows : [];
}

export function MainNumbers() {
  const q = useHqMainNumbers();
  const m = q.data;
  const by = (key: 'registered' | 'played' | 'active30' | 'active7') => countryCounts(m, key);
  const playedShare = m ? playedShareOf(m) : null;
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
              <ByCountry of="Unique visitors" rows={(m.visitorCountries ?? []).map((c) => ({ country: c.country, count: c.visitors }))} note="Visitors of the last 30 days, the 15 biggest countries. Visitors of all time are not kept by country." />
            </Panel>
            <Panel>
              <Stat
                label="Played at least one game"
                value={n(m.played.total)}
                hint={[playedShare && `${playedShare} of visitors`, m.played.since && `since ${longDay(m.played.since)}`].filter(Boolean).join(' · ') || undefined}
              />
              <ByCountry of="Played at least one game" rows={by('played')} total={m.played.total} rest={PLAYED_REST} />
            </Panel>
            <Panel>
              <Stat label="Registered" value={n(m.registered)} hint="accounts" />
              <ByCountry of="Registered" rows={by('registered')} total={m.registered} rest="Partner players, and accounts with no country" />
            </Panel>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Panel>
              <Stat label="Played in 30 days" value={n(m.active.last30Days)} />
              <ByCountry of="Played in 30 days" rows={by('active30')} total={m.active.last30Days} rest={PLAYED_REST} />
            </Panel>
            <Panel>
              <Stat label="Played in 7 days" value={n(m.active.last7Days)} />
              <ByCountry of="Played in 7 days" rows={by('active7')} total={m.active.last7Days} rest={PLAYED_REST} />
            </Panel>
            <Panel>
              <Stat label="Played today" value={n(m.active.last24Hours)} />
            </Panel>
          </div>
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
