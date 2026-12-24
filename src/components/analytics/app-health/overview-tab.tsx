'use client';

import { useMemo } from 'react';
import { TileChart } from '@/components/analytics/board/tile-chart';
import { useAppHealthOverview } from '@/hooks/use-app-health';
import { georgiaDateTime } from '@/lib/analytics/format';
import type { InsightTileDef, TileResult } from '@/lib/analytics/types';
import { count, duration, kindColor, kindLabel, PROBLEM_KINDS, screenLabel } from '@/lib/app-health/words';
import type { AppHealthFilters, AppHealthOverview } from '@/lib/app-health/types';
import { cn } from '@/lib/utils';
import { CARD, Empty, LoadFailed, Spinner, StatCard } from './parts';

const nf = new Intl.NumberFormat('en-US');
/** Below this the backend also sends an alert. */
const HEALTHY = 98;

const chart = (display: 'stackedBar', y: InsightTileDef['y']): InsightTileDef =>
  ({ kind: 'insight', id: 'app-health', name: '', description: '', layout: null, display, x: 'day', y, legend: true, needs: 'mobile' });

function result(rows: TileResult['rows'], columns: string[], computedAt: string): TileResult {
  return { id: 'app-health', columns, rows, note: null, computedAt };
}

function Panel({ title, hint, children, className }: { title: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn(CARD, 'min-w-0', className)}>
      <div className="border-b border-[#EFF0EB] px-4 py-3">
        <h2 className="text-[15px] font-semibold text-[#1E1F23]">{title}</h2>
        {hint && <p className="mt-0.5 text-[13px] text-[#5B5E6B]">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

const TH = 'px-3 py-2 text-[12px] font-semibold uppercase tracking-wide text-[#5B5E6B] first:pl-4 last:pr-4';
const TD = 'border-t border-[#EFF0EB] px-3 py-2 text-sm text-[#1E1F23] first:pl-4 last:pr-4';

function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="px-4 py-8 text-center text-sm text-[#5B5E6B]">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead><tr>{head.map((h, i) => <th key={h} className={cn(TH, i ? 'text-right' : 'text-left')}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((cells, r) => (
            <tr key={r} className="hover:bg-[#F7F8F5]">
              {cells.map((c, i) => <td key={i} className={cn(TD, i ? 'whitespace-nowrap text-right tabular-nums' : 'min-w-36 break-words')}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const quiet = (n: number) => (n ? nf.format(n) : <span className="text-[#9A9CA6]">0</span>);
const Screen = ({ path }: { path: string }) => <span title={path}>{screenLabel(path)}</span>;

function without(bad: number, all: number): string {
  return all ? `${(Math.floor((1 - bad / all) * 1000) / 10).toFixed(1)}%` : '—';
}

export function OverviewTab({ filters }: { filters: AppHealthFilters }) {
  const q = useAppHealthOverview(filters);
  if (q.isLoading) return <Spinner />;
  if (!q.data) return <LoadFailed what="the overview" retry={() => void q.refetch()} />;
  if (!q.data.sessions && !q.data.days.some((d) => Object.keys(d.problems).length)) {
    return <Empty>No one used the app in this period{filters.platform || filters.version ? ' with these filters' : ''}.</Empty>;
  }
  return <Overview o={q.data} wholeDays={filters.range === '24h'} />;
}

function Overview({ o, wholeDays }: { o: AppHealthOverview; wholeDays: boolean }) {
  const charts = useMemo(() => {
    const kinds = [...new Set([...PROBLEM_KINDS, ...o.days.flatMap((d) => Object.keys(d.problems))])].filter((k) => o.days.some((d) => d.problems[k]));
    return {
      kinds,
      problems: {
        tile: chart('stackedBar', kinds.map((k) => ({ column: k, label: kindLabel(k), color: kindColor(k) }))),
        result: result(o.days.map((d) => ({ day: d.day, ...Object.fromEntries(kinds.map((k) => [k, d.problems[k] ?? 0])) })), ['day', ...kinds], o.computedAt),
      },
      sessions: {
        tile: chart('stackedBar', [{ column: 'fine', label: 'Without a crash', color: '#1d4aff' }, { column: 'crashed', label: 'With a crash', color: '#f14f58' }]),
        result: result(o.days.map((d) => ({ day: d.day, fine: d.sessions - d.sessionsWithCrash, crashed: d.sessionsWithCrash })), ['day', 'fine', 'crashed'], o.computedAt),
      },
    };
  }, [o]);
  const percent = (v: number | null) => (v === null ? '—' : `${v.toFixed(1)}%`);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Sessions without a crash" value={percent(o.crashFreeSessions)} alarm={o.crashFreeSessions !== null && o.crashFreeSessions < HEALTHY}
          sub={`${nf.format(o.sessionsWithCrash)} of ${nf.format(o.sessions)} had one`} title="A crash = the app closed by itself, froze, or an error closed it" />
        <StatCard label="Players without a crash" value={percent(o.crashFreePlayers)} alarm={o.crashFreePlayers !== null && o.crashFreePlayers < HEALTHY}
          sub={`${nf.format(o.playersWithCrash)} of ${nf.format(o.players)} had one`} title="One phone counts as one player" />
        <StatCard label="Players" value={nf.format(o.players)} sub="phones that opened the app" />
        <StatCard label="Sessions" value={nf.format(o.sessions)} sub={o.players ? `${(o.sessions / o.players).toFixed(1)} per player` : undefined} />
        <StatCard label="Average session" value={o.averageSessionSeconds === null ? '—' : duration(o.averageSessionSeconds)} sub="from opening to leaving" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Problems by day" hint="How many times something went wrong, by what it was">
          <div className="h-64 p-3">
            {charts.kinds.length ? <TileChart tile={charts.problems.tile} result={charts.problems.result} />
              : <div className="flex h-full items-center justify-center text-sm text-[#5B5E6B]">No problems in this period</div>}
          </div>
        </Panel>
        <Panel title="Sessions by day" hint="A session is one visit to the app">
          <div className="h-64 p-3"><TileChart tile={charts.sessions.tile} result={charts.sessions.result} /></div>
        </Panel>
      </div>

      <Panel title="Screens with the most trouble" hint="Problems weigh the most, then angry taps, slow or failed requests, and taps on something that does nothing">
        <Table head={['Screen', 'Problems', 'Angry taps', 'Slow or failed', 'Taps, no effect', 'Opened']} empty="No trouble on any screen."
          rows={o.worstScreens.map((s) => [<Screen key="s" path={s.screen} />, quiet(s.problems), quiet(s.angryTaps), quiet(s.badRequests), quiet(s.deadTaps), quiet(s.opens)])} />
      </Panel>

      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title="Most opened screens">
          <Table head={['Screen', 'Opened']} empty="No screens opened." rows={o.topScreens.map((s) => [<Screen key="s" path={s.screen} />, nf.format(s.opens)])} />
        </Panel>
        <Panel title="Most tapped buttons" hint={`${wholeDays ? 'All of today and yesterday. ' : ''}Numbers inside a button’s text are shown as #`}>
          <Table head={['Button', 'Taps']} empty="No taps."
            rows={o.topButtons.map((b) => [<span key="b">{b.button}<span className="block text-[13px] text-[#5B5E6B]">{b.screen ? screenLabel(b.screen) : 'Unknown screen'}</span></span>, nf.format(b.taps)])} />
        </Panel>
        <Panel title="App versions" className="lg:col-span-2 xl:col-span-1">
          <Table head={['Version', 'Sessions', 'Without a crash']} empty="No sessions."
            rows={o.versions.map((v) => [v.version, nf.format(v.sessions), without(v.sessionsWithCrash, v.sessions)])} />
        </Panel>
      </div>
      <p className="text-[13px] text-[#5B5E6B]">
        {count(o.sessions, 'session')} since {georgiaDateTime(o.from)}. A crash is often told only the next time the player opens the app, so the last hours can still get worse.
      </p>
    </div>
  );
}
