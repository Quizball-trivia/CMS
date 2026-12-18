'use client';

import { ArrowUpRight } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useHqTableDerby } from '@/hooks';
import { useGeorgiaToday } from '@/hooks/use-georgia-today';
import { DEPARTMENT_LOOK } from '@/lib/hq-departments';
import type { HqTableDerby, TableDerbyGame, TableDerbyPeriod } from '@/types';
import { EmptyState, Hero, HeroStat, HQ_LABEL, HQ_PAGE, LoadErrorState, ON_HERO, Panel, RefreshErrorBanner, Section } from '../../hq-ui';
import { tableDerbyCmsUrl } from './links';

// Table Derby (Betsson's quiz game) in HQ → Partners (owner, 2026-12-17): the figures of its own CMS dashboard, so
// nobody has to open two places for analytics. Counts only, synced from Table Derby every 5 minutes; the
// leaderboard (player names) stays in the Table Derby CMS.

const look = DEPARTMENT_LOOK.partners;
const n = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('en-US'));
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '—');
const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const shortDayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const timeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Tbilisi' });
const longDay = (day: string) => dayFormat.format(new Date(`${day}T00:00:00Z`));
const shortDay = (day: unknown) => shortDayFormat.format(new Date(`${String(day)}T00:00:00Z`));
const addDays = (day: string, by: number) => new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
const at = (iso: string | null) => (iso ? timeFormat.format(new Date(iso)) : '—');

const GAMES: { key: TableDerbyGame; label: string }[] = [
  { key: 'statSniper', label: 'Stat Sniper' },
  { key: 'putInOrder', label: 'Put in Order' },
  { key: 'careerPath', label: 'Career Path' },
  // Replaced by Stat Sniper on 26 Oct; listed only while it still has attempts in the last 30 days.
  { key: 'footballLogic', label: 'Football Logic' },
];

type Periods = [TableDerbyPeriod | null, TableDerbyPeriod | null, TableDerbyPeriod | null];

const ROWS: { label: string; hint?: string; of: (p: TableDerbyPeriod) => number | null }[] = [
  { label: 'Players', hint: 'unique people who played', of: (p) => p.players },
  { label: 'New players', of: (p) => p.newPlayers },
  { label: 'Matches played', hint: 'ranked, with a result', of: (p) => p.matchesSettled },
  { label: 'Matches started', of: (p) => p.matchesCreated },
  { label: 'Matches voided', hint: 'ended without a result', of: (p) => p.matchesVoided },
  { label: 'Dailies played', of: (p) => p.dailies?.attempts ?? null },
  { label: 'Dailies finished', of: (p) => p.dailies?.completed ?? null },
  { label: 'Practice runs', of: (p) => p.practiceRuns },
];

function PeriodTable({ periods, heads }: { periods: Periods; heads: string[] }) {
  return (
    <Panel className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            <th className={`${HQ_LABEL} px-3 py-3 text-left sm:px-4`} scope="col">Figure</th>
            {heads.map((h) => (
              <th key={h} className={`${HQ_LABEL} px-3 py-3 text-right sm:px-4`} scope="col">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.label} className="border-b border-slate-100 last:border-0">
              <th scope="row" className="px-3 py-2.5 text-left font-medium text-slate-900 sm:px-4">
                {row.label}
                {row.hint && <span className="ml-2 hidden text-[13px] font-normal text-slate-500 sm:inline">{row.hint}</span>}
              </th>
              {periods.map((p, i) => (
                <td key={i} className="px-3 py-2.5 text-right font-display text-base font-semibold tabular-nums text-slate-950 sm:px-4">
                  {p ? n(row.of(p)) : '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function DailiesTable({ periods, heads }: { periods: Periods; heads: string[] }) {
  const month = periods[2]?.dailies;
  // Hidden only when the 30 days are known and hold no attempt of it: an unknown figure is not a zero.
  const games = GAMES.filter((g) => g.key !== 'footballLogic' || !month || month.games.footballLogic.attempts > 0);
  return (
    <Panel className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            <th className={`${HQ_LABEL} px-3 py-3 text-left sm:px-4`} scope="col">Game</th>
            {heads.map((h) => (
              <th key={h} className={`${HQ_LABEL} px-3 py-3 text-right sm:px-4`} scope="col">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {games.map((g) => (
            <tr key={g.key} className="border-b border-slate-100 last:border-0">
              <th scope="row" className="px-3 py-2.5 text-left font-medium text-slate-900 sm:px-4">{g.label}</th>
              {periods.map((p, i) => {
                const c = p?.dailies?.games[g.key];
                return (
                  <td key={i} className="px-3 py-2.5 text-right tabular-nums sm:px-4">
                    <span className="font-display text-base font-semibold text-slate-950">{c ? n(c.attempts) : '—'}</span>
                    {c && (
                      <span className="block text-[13px] text-slate-500 sm:ml-2 sm:inline">
                        {pct(c.completed, c.attempts)}
                        <span className="hidden sm:inline"> finished</span>
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

const tick = { fontSize: 12, fill: '#64748b' };
const tooltipStyle = { borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 13 };
// Recharts starts at -1×-1 until it measures its box and warns about it; a 1×1 start is never seen.
const BEFORE_MEASURED = { width: 1, height: 1 };

function Charts({ data }: { data: HqTableDerby }) {
  // Every one of the 30 days: a day never synced is null, a gap in the chart and not a line across it.
  const byDay = new Map(data.days.map((d) => [d.day, d]));
  const points = Array.from({ length: 30 }, (_, i) => {
    const day = addDays(data.day!, i - 29);
    const d = byDay.get(day);
    return { day, players: d?.activePlayers ?? null, matches: d?.matchesSettled ?? null };
  });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel className="p-4">
        <h3 className="font-medium text-slate-900">Players per day</h3>
        <div className="mt-3 h-64">
          <ResponsiveContainer width="100%" height="100%" initialDimension={BEFORE_MEASURED}>
            <AreaChart data={points} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
              <defs>
                <linearGradient id="td-players" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={look.hex} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={look.hex} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="day" tickFormatter={shortDay} tick={tick} tickLine={false} axisLine={false} minTickGap={24} />
              <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} width={52} tickFormatter={(v) => n(Number(v))} />
              <Tooltip contentStyle={tooltipStyle} filterNull={false} labelFormatter={(d) => longDay(String(d))} formatter={(v) => [v == null ? 'Not synced' : n(Number(v)), 'Players']} />
              <Area type="monotone" dataKey="players" stroke={look.hex} strokeWidth={2} fill="url(#td-players)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Panel>
      <Panel className="p-4">
        <h3 className="font-medium text-slate-900">Matches played per day</h3>
        <div className="mt-3 h-64">
          <ResponsiveContainer width="100%" height="100%" initialDimension={BEFORE_MEASURED}>
            <BarChart data={points} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="day" tickFormatter={shortDay} tick={tick} tickLine={false} axisLine={false} minTickGap={24} />
              <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} width={52} tickFormatter={(v) => n(Number(v))} />
              <Tooltip cursor={{ fill: '#f1f5f9' }} contentStyle={tooltipStyle} filterNull={false} labelFormatter={(d) => longDay(String(d))} formatter={(v) => [v == null ? 'Not synced' : n(Number(v)), 'Matches played']} />
              <Bar dataKey="matches" fill="#0f172a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
    </div>
  );
}

function DayByDay({ data }: { data: HqTableDerby }) {
  const days = [...data.days].reverse();
  const heads = ['Day', 'Players', 'New', 'Matches', 'Voided', 'Dailies', 'Practice'];
  return (
    <Panel className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            {heads.map((h, i) => (
              <th key={h} className={`${HQ_LABEL} px-4 py-3 ${i ? 'text-right' : 'text-left'}`} scope="col">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {days.map((d) => (
            <tr key={d.day} className="border-b border-slate-100 last:border-0">
              <th scope="row" className="whitespace-nowrap px-4 py-2 text-left font-medium text-slate-900">{longDay(d.day)}</th>
              <td className="px-4 py-2 text-right font-semibold text-slate-950">{n(d.activePlayers)}</td>
              <td className="px-4 py-2 text-right text-slate-700">{n(d.newPlayers)}</td>
              <td className="px-4 py-2 text-right text-slate-700">{n(d.matchesSettled)}</td>
              <td className="px-4 py-2 text-right text-slate-700">{n(d.matchesVoided)}</td>
              <td className="px-4 py-2 text-right text-slate-700">{n(d.dailies?.attempts)}</td>
              <td className="px-4 py-2 text-right text-slate-700">{n(d.practiceRuns)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

export default function TableDerbyPage() {
  const board = useHqTableDerby();
  const data = board.data;
  const cms = tableDerbyCmsUrl();
  const periods: Periods = [data?.today ?? null, data?.last7Days ?? null, data?.last30Days ?? null];
  // The figures end on the latest synced day: right after midnight, or while the sync is down, that is not today.
  const georgiaToday = useGeorgiaToday();
  const behind = Boolean(data?.day && georgiaToday && data.day < georgiaToday);
  const firstHead = behind && data?.day ? shortDay(data.day) : 'Today';
  const heads = behind && data?.day ? [firstHead, `7 days to ${shortDay(data.day)}`, `30 days to ${shortDay(data.day)}`] : ['Today', '7 days', '30 days'];
  const Icon = look.icon;

  return (
    <div className={HQ_PAGE}>
      <Hero
        eyebrow="Partners · Betsson"
        icon={<Icon className="size-7 shrink-0 opacity-90" aria-hidden />}
        title="Table Derby"
        description="Betsson's quiz game: players, matches, dailies and practice, from Table Derby's own database. Georgia time, updated every 5 minutes."
        glow={look.hex}
        aside={
          cms && (
            <a href={cms} target="_blank" rel="noreferrer" className={ON_HERO}>
              Table Derby CMS <ArrowUpRight className="size-4" aria-hidden />
            </a>
          )
        }
      >
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <HeroStat label="Players ever" value={data ? n(data.totalUsers) : '…'} />
          <HeroStat label={firstHead} value={data ? n(data.today?.players) : '…'} note="unique players" />
          <HeroStat label="Last 7 days" value={data ? n(data.last7Days?.players) : '…'} note="unique players" />
          <HeroStat label="Last 30 days" value={data ? n(data.last30Days?.players) : '…'} note="unique players" />
        </div>
      </Hero>

      {board.error && !data ? (
        <LoadErrorState error={board.error} fallback="Could not load Table Derby's figures" onRetry={() => void board.refetch()} />
      ) : data && !data.day ? (
        <EmptyState>No figures yet: Table Derby has not been synced on this environment.</EmptyState>
      ) : (
        <>
          {board.error && <RefreshErrorBanner />}
          <Section
            title="Today, 7 days and 30 days"
            description={data ? `${longDay(data.day!)} · counts updated ${at(data.countsUpdatedAt)}, dailies, practice and voided matches ${at(data.detailUpdatedAt)}` : 'Loading…'}
          >
            {behind && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
                The latest figures are for {longDay(data!.day!)}: today has not been synced yet (it is every 5 minutes).
              </p>
            )}
            <PeriodTable periods={periods} heads={heads} />
          </Section>
          {data && (
            <>
              <Section title="Last 30 days">
                <Charts data={data} />
              </Section>
              <Section title="Dailies by game" description="Attempts, and how many of them were played to the end.">
                <DailiesTable periods={periods} heads={heads} />
              </Section>
              <Section title="Day by day">
                <DayByDay data={data} />
              </Section>
            </>
          )}
          <p className="text-[13px] leading-relaxed text-slate-500">
            Counts Betsson players only: our own test and QA accounts, bots and load tests are left out, so a figure can
            be a little lower than in the Table Derby CMS. A dash means the figure is not known for every day it covers.
            The leaderboard and content stay in the Table Derby CMS.
          </p>
        </>
      )}
    </div>
  );
}
