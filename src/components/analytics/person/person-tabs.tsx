'use client';

import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Copy, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import type { useAnalyticsPersonEvents } from '@/hooks/use-analytics-board';
import type { JourneyActivity } from '@/hooks/use-admin-persons';
import { countryLabel, gameLabel } from '@/lib/audience-labels';
import { georgiaDateTime, relativeTime } from '@/lib/analytics/format';
import {
  buildFeed, dayLabel, eventLabel, feedColor, formatPropValue, georgiaTime, groupByDay, sortedProperties, winRate,
  type FeedSource,
} from '@/lib/analytics/person';
import type { PersonDetail, PersonEvent, PropValue } from '@/lib/analytics/types';
import { cn } from '@/lib/utils';

type EventsQuery = ReturnType<typeof useAnalyticsPersonEvents>;

const CARD = 'rounded-md border border-[#D0D1C9] bg-white';
const TRACKING_START = 'our own tracking started on 30 Nov 2026';
const nf = new Intl.NumberFormat('en-US');

export function copyText(text: string, what = 'ID') {
  void navigator.clipboard.writeText(text).then(() => toast.success(`${what} copied`), () => toast.error('Could not copy'));
}

function TypePill({ type, label }: { type: string; label: string }) {
  const color = feedColor(type);
  return (
    <span className="inline-flex shrink-0 rounded-md border px-1.5 py-0.5 text-[12px] font-medium leading-tight" style={{ color, borderColor: color }}>
      {label}
    </span>
  );
}

const SOURCE_STYLE: Record<FeedSource, string> = {
  db: 'bg-[#EFF0EB] text-[#5B5E6B]', web: 'bg-[#EAF0FF] text-[#1d4aff]', server: 'bg-[#FFF1EA] text-[#B64B02]',
};

function SourceTag({ source }: { source: FeedSource }) {
  return (
    <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide', SOURCE_STYLE[source])}>
      {source === 'db' ? 'DB' : source}
    </span>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex h-9 cursor-pointer items-center gap-2.5 rounded-md border border-[#D0D1C9] bg-white px-3 text-sm font-medium text-[#1E1F23]">
      {label}
      <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
        className={cn('relative h-5 w-9 rounded-full transition-colors', on ? 'bg-[#1d4aff]' : 'bg-[#D0D1C9]')}>
        <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', on ? 'left-[18px]' : 'left-0.5')} />
      </button>
    </label>
  );
}

function Spinner() {
  return <div className="py-12 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-[#1d4aff]" /></div>;
}

function PropValueText({ v }: { v: PropValue }) {
  if (v == null) return <span className="text-[#9A9CA6]">—</span>;
  if (typeof v === 'boolean') return <span className="font-mono text-[#531DAB]">{String(v)}</span>;
  if (typeof v === 'number') return <span className="font-mono tabular-nums text-[#0958D9]">{String(v)}</span>;
  return <span className="break-all">{formatPropValue(v)}</span>;
}

function PropsGrid({ props }: { props: Record<string, PropValue> }) {
  const rows = sortedProperties(props);
  if (!rows.length) return <p className="px-1 py-2 text-sm text-[#9A9CA6]">No properties.</p>;
  return (
    <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex min-w-0 gap-3 border-b border-[#EFF0EB] py-1.5 text-[13px]">
          <span className={cn('w-2/5 shrink-0 truncate font-mono', k.startsWith('$') ? 'text-[#9A9CA6]' : 'text-[#1E1F23]')} title={k}>{k}</span>
          <span className="min-w-0 flex-1 text-[#1E1F23]"><PropValueText v={v} /></span>
        </div>
      ))}
    </div>
  );
}

export function FeedTab({ activity, events, kind }: { activity: JourneyActivity; events: EventsQuery; kind: 'registered' | 'guest' }) {
  const [hidePageviews, setHidePageviews] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const firstPage = events.data?.pages[0]?.events;
  const days = useMemo(
    () => groupByDay(buildFeed(activity.entries, firstPage ?? [], { hidePageviews })),
    [activity.entries, firstPage, hidePageviews],
  );
  // Nothing to show yet while linked guest journeys are still on their way.
  const loading = activity.isLoading || events.isLoading || (activity.pendingGuests && days.length === 0);
  const trackingOff = events.data?.pages[0]?.tracked === false;
  // Failed with nothing cached; a refetch error over a loaded page still shows that page.
  const eventsFailed = events.isError && !events.data;
  const unavailable = activity.allFailed && (eventsFailed || trackingOff);
  const onlyPageviews = hidePageviews && days.length === 0 && (firstPage ?? []).some((e) => e.event === '$pageview');

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Toggle on={hidePageviews} onChange={setHidePageviews} label="Hide page views" />
        <span className="text-[13px] text-[#5B5E6B]">
          Database journey (latest 200{kind === 'registered' ? ', with linked guest play' : ''})
          {' '}+ tracked events (latest 100{kind === 'guest' ? ', server events only' : ''}), Georgia time
          {activity.skippedGuests > 0 && ` · ${activity.skippedGuests} older guest journeys not shown`}
          {activity.pendingGuests && days.length > 0 && ' · loading linked guest journeys…'}
        </span>
      </div>
      {unavailable
        ? <Warning>Could not load this person&apos;s history.</Warning>
        : (
          <>
            {activity.isError && <Warning>Part of the database journey did not load; showing what did.</Warning>}
            {eventsFailed && <Warning>Could not load tracked events; showing the database journey only.</Warning>}
            {trackingOff && <Warning>Event tracking isn&apos;t available on this server; showing the database journey only.</Warning>}
          </>
        )}
      <div className={CARD}>
        {loading && <Spinner />}
        {!loading && days.length === 0 && (
          <p className="py-12 text-center text-sm text-[#5B5E6B]">
            {unavailable ? 'History unavailable.'
              : onlyPageviews ? 'Only page views here; turn off “Hide page views” to see them.'
                : activity.isError || events.isError || trackingOff ? 'Nothing in the part of the history that loaded.'
                  : 'No activity recorded for this person.'}
          </p>
        )}
        {!loading && days.map((d) => (
          <section key={d.day}>
            <h3 className="sticky top-0 z-[1] border-b border-[#EFF0EB] bg-[#F7F8F5] px-4 py-2 text-[13px] font-semibold text-[#1E1F23]">
              {d.label} <span className="font-normal text-[#9A9CA6]">· {d.items.length}</span>
            </h3>
            <ul>
              {d.items.map((item) => {
                const expandable = !!item.event;
                const isOpen = open === item.key;
                const panelId = `feed-props-${item.key}`;
                const Row = expandable ? 'button' : 'div';
                return (
                  <li key={item.key} className="border-b border-[#EFF0EB] last:border-0">
                    <Row {...(expandable ? {
                      type: 'button' as const, 'aria-expanded': isOpen, 'aria-controls': panelId,
                      onClick: () => setOpen(isOpen ? null : item.key),
                    } : {})}
                      className={cn('flex w-full items-center gap-3 px-4 py-2 text-left text-sm',
                        expandable && 'cursor-pointer hover:bg-[#F7F8F5] focus-visible:bg-[#F7F8F5] focus-visible:outline-none')}>
                      <span className="w-11 shrink-0 font-mono text-[13px] tabular-nums text-[#5B5E6B]" title={georgiaDateTime(item.at)}>
                        {georgiaTime(item.at)}
                      </span>
                      <TypePill type={item.type} label={item.label} />
                      <span className="min-w-0 flex-1 truncate text-[#1E1F23]" title={item.summary}>{item.summary}</span>
                      <SourceTag source={item.source} />
                      <span className="w-4 shrink-0 text-[#9A9CA6]">
                        {expandable && (isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />)}
                      </span>
                    </Row>
                    {isOpen && item.event && <div id={panelId} className="bg-[#FAFAF8] px-4 pb-3 pl-[72px]"><PropsGrid props={item.event.props} /></div>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{children}</div>;
}

function browserOs(e: PersonEvent): string {
  return [e.browser, e.os].filter(Boolean).join(' / ') || (e.deviceType ?? '—');
}

export function EventsTab({ events, kind }: { events: EventsQuery; kind: 'registered' | 'guest' }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = useMemo(() => events.data?.pages.flatMap((p) => p.events) ?? [], [events.data]);

  if (events.isLoading) return <div className={CARD}><Spinner /></div>;
  if (events.isError && !rows.length) return <Warning>Could not load tracked events.</Warning>;
  if (events.data?.pages[0]?.tracked === false) {
    return <div className={cn(CARD, 'py-12 text-center text-sm text-[#5B5E6B]')}>Event tracking isn&apos;t available on this server.</div>;
  }
  if (!rows.length) {
    return (
      <div className={cn(CARD, 'py-12 text-center text-sm text-[#5B5E6B]')}>
        No tracked events yet — {TRACKING_START}.
        {kind === 'guest' && <span className="mt-1 block">For guests only server events show; their browsers can&apos;t be linked.</span>}
      </div>
    );
  }

  return (
    <div>
      <div className="overflow-x-auto rounded-md border border-[#D0D1C9] bg-white">
        <table className="w-full min-w-[900px] border-collapse">
          <thead>
            <tr className="border-b border-[#D0D1C9] text-left text-[12px] font-semibold uppercase tracking-wide text-[#5B5E6B]">
              <th className="w-8 py-3 pl-4" />
              <th className="px-3 py-3">Event</th>
              <th className="px-3 py-3">URL / screen</th>
              <th className="px-3 py-3">Source</th>
              <th className="px-3 py-3">Browser / OS</th>
              <th className="px-3 py-3">Country</th>
              <th className="px-3 py-3 text-right">Time</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              const rowKey = `${e.source}:${e.id}`;
              const isOpen = open === rowKey;
              const url = `${e.host ?? ''}${e.path ?? ''}`;
              return (
                <Fragment key={rowKey}>
                  <tr onClick={() => setOpen(isOpen ? null : rowKey)}
                    className={cn('cursor-pointer border-b border-[#EFF0EB] text-sm text-[#1E1F23] hover:bg-[#F7F8F5]', isOpen && 'bg-[#F7F8F5]')}>
                    <td className="py-2 pl-4 text-[#9A9CA6]">
                      <button type="button" aria-expanded={isOpen} aria-controls={`event-props-${rowKey}`}
                        aria-label={`${isOpen ? 'Hide' : 'Show'} properties of ${eventLabel(e.event)} at ${georgiaDateTime(e.at)}`}
                        onClick={(ev) => { ev.stopPropagation(); setOpen(isOpen ? null : rowKey); }}
                        className="rounded p-0.5 hover:text-[#1E1F23] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1d4aff]">
                        {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-2">
                        <TypePill type={e.event} label={eventLabel(e.event)} />
                        {eventLabel(e.event) !== e.event && <span className="truncate font-mono text-[12px] text-[#9A9CA6]">{e.event}</span>}
                      </span>
                    </td>
                    <td className="max-w-[320px] truncate px-3 py-2" title={url}>{url || <span className="text-[#9A9CA6]">—</span>}</td>
                    <td className="px-3 py-2"><SourceTag source={e.source} /></td>
                    <td className="whitespace-nowrap px-3 py-2">{browserOs(e)}</td>
                    <td className="whitespace-nowrap px-3 py-2">{e.country ? countryLabel(e.country.toUpperCase()) : '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                      <span className="border-b border-dashed border-[#9A9CA6]" title={relativeTime(e.at)}>{georgiaDateTime(e.at)}</span>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr id={`event-props-${rowKey}`} className="border-b border-[#EFF0EB] bg-[#FAFAF8]">
                      <td />
                      <td colSpan={6} className="px-3 pb-3 pt-1">
                        <PropsGrid props={e.props} />
                        <p className="mt-2 font-mono text-[11px] text-[#9A9CA6]">event id {e.id}</p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between text-sm text-[#5B5E6B]">
        <span>{nf.format(rows.length)} events loaded</span>
        {events.hasNextPage
          ? <button type="button" disabled={events.isFetchingNextPage} onClick={() => void events.fetchNextPage()}
              className="flex h-9 items-center gap-1.5 rounded-md border border-[#D0D1C9] bg-white px-3 font-medium text-[#1E1F23] hover:bg-[#F7F8F5] disabled:opacity-50">
              {events.isFetchingNextPage && <Loader2 className="h-4 w-4 animate-spin" />}Load more
            </button>
          : <span className="text-[#9A9CA6]">That is everything since tracking started (30 Nov 2026)</span>}
      </div>
      {events.isFetchNextPageError && <p className="mt-2 text-right text-sm text-red-600">Could not load more events.</p>}
    </div>
  );
}

export function PropertiesTab({ p }: { p: PersonDetail }) {
  const [search, setSearch] = useState('');
  const rows = useMemo(() => sortedProperties(p.properties, search), [p.properties, search]);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div>
        <label className="mb-3 flex h-10 w-full max-w-md items-center gap-2 rounded-md border border-[#D0D1C9] bg-white px-3 focus-within:border-[#1d4aff]">
          <Search className="h-4 w-4 shrink-0 text-[#5B5E6B]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search properties"
            className="h-full w-full bg-transparent text-[15px] outline-none placeholder:text-[#9A9CA6]" />
        </label>
        <div className="overflow-hidden rounded-md border border-[#D0D1C9] bg-white">
          <table className="w-full table-fixed border-collapse">
            <thead>
              <tr className="border-b border-[#D0D1C9] text-left text-[12px] font-semibold uppercase tracking-wide text-[#5B5E6B]">
                <th className="w-2/5 px-4 py-3">Key</th>
                <th className="px-4 py-3">Value</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([k, v]) => (
                <tr key={k} className="border-b border-[#EFF0EB] text-sm last:border-0">
                  <td className={cn('truncate px-4 py-2 font-mono text-[13px]', k.startsWith('$') ? 'text-[#9A9CA6]' : 'text-[#1E1F23]')} title={k}>{k}</td>
                  <td className="px-4 py-2 text-[#1E1F23]"><PropValueText v={v} /></td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={2} className="py-10 text-center text-sm text-[#5B5E6B]">{search ? 'No properties match.' : 'No properties.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className={cn(CARD, 'h-fit')}>
        <h3 className="border-b border-[#EFF0EB] px-4 py-3 text-[13px] font-semibold uppercase tracking-wide text-[#5B5E6B]">
          Distinct IDs <span className="font-normal normal-case text-[#9A9CA6]">· {p.distinctIds.length}</span>
        </h3>
        <ul>
          {p.distinctIds.map((d) => (
            <li key={d} className="flex items-center gap-1.5 border-b border-[#EFF0EB] px-4 py-2 last:border-0">
              <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-[#1E1F23]" title={d}>{d}</span>
              <button type="button" aria-label="Copy distinct ID" onClick={() => copyText(d, 'Distinct ID')}
                className="rounded p-1 text-[#F54E00] hover:bg-[#FFF1EA]"><Copy className="h-3.5 w-3.5" /></button>
            </li>
          ))}
          {p.distinctIds.length === 0 && <li className="px-4 py-6 text-center text-sm text-[#9A9CA6]">None yet</li>}
        </ul>
      </div>
    </div>
  );
}

export function GamesTab({ p }: { p: PersonDetail }) {
  const maxPlays = Math.max(1, ...p.games.map((g) => g.plays));
  return (
    <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
      <div className={CARD}>
        <h3 className="border-b border-[#EFF0EB] px-4 py-3 text-[15px] font-semibold text-[#1E1F23]">Games played</h3>
        {p.games.length === 0
          ? <p className="py-10 text-center text-sm text-[#5B5E6B]">No games played yet.</p>
          : (
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-[#EFF0EB] text-left text-[12px] font-semibold uppercase tracking-wide text-[#5B5E6B]">
                  <th className="px-4 py-2">Game</th>
                  <th className="w-[38%] px-4 py-2">Plays</th>
                  <th className="px-4 py-2 text-right">Active days</th>
                  <th className="px-4 py-2 text-right">Last played</th>
                </tr>
              </thead>
              <tbody>
                {p.games.map((g) => (
                  <tr key={g.mode} className="border-b border-[#EFF0EB] text-sm text-[#1E1F23] last:border-0">
                    <td className="px-4 py-2" title={g.mode}>{gameLabel(g.mode)}</td>
                    <td className="px-4 py-2">
                      <span className="flex items-center gap-2">
                        <span className="h-2 rounded-sm bg-[#1d4aff]" style={{ width: `${Math.max(2, (g.plays / maxPlays) * 100)}%` }} />
                        <span className="tabular-nums">{nf.format(g.plays)}</span>
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{nf.format(g.days)}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-right">
                      <span className="border-b border-dashed border-[#9A9CA6]" title={`${dayLabel(g.lastDay)} (Georgia)`}>{relativeTime(g.lastDay, true)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
      <div className={cn(CARD, 'h-fit')}>
        <h3 className="border-b border-[#EFF0EB] px-4 py-3 text-[15px] font-semibold text-[#1E1F23]">Matches</h3>
        {p.matchModes.length === 0
          ? <p className="py-10 text-center text-sm text-[#5B5E6B]">No matches played yet.</p>
          : (
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-[#EFF0EB] text-left text-[12px] font-semibold uppercase tracking-wide text-[#5B5E6B]">
                  <th className="px-4 py-2">Mode</th>
                  <th className="px-4 py-2 text-right">Matches</th>
                  <th className="px-4 py-2 text-right">Wins</th>
                  <th className="px-4 py-2 text-right">Win %</th>
                </tr>
              </thead>
              <tbody>
                {p.matchModes.map((m) => (
                  <tr key={m.mode} className="border-b border-[#EFF0EB] text-sm text-[#1E1F23] last:border-0">
                    <td className="px-4 py-2" title={m.mode}>{gameLabel(m.mode)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{nf.format(m.matches)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{nf.format(m.wins)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{winRate(m.wins, m.matches)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
    </div>
  );
}
