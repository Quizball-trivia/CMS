'use client';

import { useMemo } from 'react';
import {
  Bar, CartesianGrid, ComposedChart, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { PALETTE, formatCell, formatNumber, formatX } from '@/lib/analytics/format';
import type { InsightTileDef, SeriesSetting, TileResult, TileValue } from '@/lib/analytics/types';

interface Series { key: string; label: string; color: string; line?: boolean }
interface Pivoted { x: string; data: Record<string, TileValue>[]; series: Series[] }

const AXIS = { fontSize: 11, fill: '#747EA2' };
const GRID = '#E5E7E0';

/** Turn query rows into chart series: explicit y columns, a breakdown column pivoted into series, or every numeric column. */
export function pivot(tile: InsightTileDef, result: TileResult): Pivoted {
  const cols = result.columns;
  const x = tile.x && cols.includes(tile.x) ? tile.x : cols[0];
  if (tile.breakdown && cols.includes(tile.breakdown)) {
    const valueCol = tile.y?.[0]?.column ?? cols.find((c) => c !== x && c !== tile.breakdown) ?? cols[cols.length - 1];
    const keys: string[] = [];
    const byX = new Map<string, Record<string, TileValue>>();
    for (const r of result.rows) {
      const xv = String(r[x]);
      const k = String(r[tile.breakdown] ?? 'Unknown');
      if (!keys.includes(k)) keys.push(k);
      const row = byX.get(xv) ?? { [x]: r[x] };
      row[k] = r[valueCol];
      byX.set(xv, row);
    }
    const data = [...byX.values()].map((row) => Object.fromEntries([...Object.entries(row), ...keys.filter((k) => !(k in row)).map((k) => [k, 0])]));
    return { x, data, series: keys.map((k, i) => ({ key: k, label: k, color: PALETTE[i % PALETTE.length] })) };
  }
  const ys = tile.y?.filter((y) => cols.includes(y.column)) ?? [];
  const settings: SeriesSetting[] = ys.length > 0 ? ys
    : cols.filter((c) => c !== x && result.rows.some((r) => typeof r[c] === 'number')).map((c) => ({ column: c }));
  const series = settings.map((y, i) => ({ key: y.column, label: y.label ?? y.column, color: y.color ?? PALETTE[i % PALETTE.length], line: y.type === 'line' }));
  return { x, data: result.rows, series };
}

function ChartTooltip({ active, payload, label, xKey }: {
  active?: boolean; payload?: { name: string; value: TileValue; color: string }[]; label?: TileValue; xKey: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-40 rounded-md border border-[#D0D1C9] bg-white px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 font-semibold text-[#1E1F23]">{formatX(xKey, label ?? null)}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-[#5B5E6B]">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />{p.name}
          </span>
          <span className="font-semibold tabular-nums text-[#1E1F23]">{formatNumber(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

function BoldNumber({ result }: { result: TileResult }) {
  const row = result.rows[0];
  const col = result.columns.find((c) => typeof row?.[c] === 'number') ?? result.columns[0];
  return (
    <div className="flex h-full items-center justify-center">
      <span className="text-[clamp(2.5rem,6vw,4.5rem)] font-bold leading-none tracking-tight text-[#1E1F23] tabular-nums">
        {formatNumber(row?.[col] ?? null)}
      </span>
    </div>
  );
}

function DataTable({ result }: { result: TileResult }) {
  const numeric = (c: string) => result.rows.some((r) => typeof r[c] === 'number');
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse text-[13px]">
        <thead className="sticky top-0 bg-[#F7F8F5]">
          <tr>
            {result.columns.map((c) => (
              <th key={c} className={`border-b border-[#E5E7E0] px-3 py-2 font-semibold text-[#5B5E6B] ${numeric(c) ? 'text-right' : 'text-left'}`}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.rows.map((r, i) => (
            <tr key={i} className="hover:bg-[#F7F8F5]">
              {result.columns.map((c) => (
                <td key={c} className={`border-b border-[#EFF0EB] px-3 py-1.5 text-[#1E1F23] ${numeric(c) ? 'text-right tabular-nums' : ''}`}>
                  {formatCell(c, r[c])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** PostHog funnel: rows are steps in order (step, users, conversion_pct); bar width = share of step 1. */
function Funnel({ result }: { result: TileResult }) {
  const textCols = result.columns.filter((c) => result.rows.every((r) => typeof r[c] !== 'number'));
  if (textCols.length >= 2) return <FunnelByGroup result={result} stepCol={textCols[0]} groupCol={textCols[1]} />;
  const [stepCol, usersCol, pctCol] = result.columns;
  const first = Number(result.rows[0]?.[usersCol] ?? 0);
  // Time-to-convert tiles reuse this shape with buckets, not steps; "% of previous" only means something for a real funnel.
  // Buckets are numeric (seconds); steps are names. Decreasing counts alone can't tell them apart.
  const isFunnel = result.rows.every((r) => typeof r[stepCol] === 'string')
    && result.rows.every((r, i) => i === 0 || Number(r[usersCol] ?? 0) <= Number(result.rows[i - 1][usersCol] ?? 0));
  return (
    <div className="h-full space-y-2 overflow-auto pr-1">
      {result.rows.map((r, i) => {
        const users = Number(r[usersCol] ?? 0);
        const pct = pctCol ? Number(r[pctCol] ?? 0) : first > 0 ? (100 * users) / first : 0;
        const prev = i > 0 ? Number(result.rows[i - 1][usersCol] ?? 0) : null;
        return (
          <div key={i} className="text-[13px]">
            <div className="mb-0.5 flex items-baseline justify-between gap-3">
              <span className="truncate font-medium text-[#1E1F23]"><span className="mr-1.5 text-[#9A9CA6]">{i + 1}</span>{formatCell(stepCol, r[stepCol])}</span>
              <span className="whitespace-nowrap tabular-nums text-[#5B5E6B]">
                <span className="font-semibold text-[#1E1F23]">{formatNumber(users)}</span> · {pct.toFixed(1)}%
                {isFunnel && prev !== null && prev > 0 && <span className="ml-1.5 text-[#9A9CA6]">({((100 * users) / prev).toFixed(1)}% of previous)</span>}
              </span>
            </div>
            <div className="h-6 rounded-sm bg-[#F0F1EC]">
              <div className="h-6 rounded-sm bg-[#1d4aff]" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** A funnel broken down by a group (country, first game): one row per group, people at each step, overall conversion. */
function FunnelByGroup({ result, stepCol, groupCol }: { result: TileResult; stepCol: string; groupCol: string }) {
  const usersCol = result.columns.find((c) => c !== stepCol && c !== groupCol)!;
  const steps: string[] = [];
  const groups = new Map<string, Map<string, number>>();
  for (const r of result.rows) {
    const step = String(r[stepCol]);
    const group = String(r[groupCol] ?? 'Unknown');
    if (!steps.includes(step)) steps.push(step);
    const g = groups.get(group) ?? new Map<string, number>();
    g.set(step, Number(r[usersCol] ?? 0));
    groups.set(group, g);
  }
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse text-[13px]">
        <thead className="sticky top-0 bg-[#F7F8F5]">
          <tr>
            <th className="border-b border-[#E5E7E0] px-3 py-2 text-left font-semibold text-[#5B5E6B]">{groupCol.replace(/_/g, ' ')}</th>
            {steps.map((st, i) => (
              <th key={st} className="border-b border-[#E5E7E0] px-3 py-2 text-right font-semibold text-[#5B5E6B]">{i + 1}. {st}</th>
            ))}
            <th className="border-b border-[#E5E7E0] px-3 py-2 text-right font-semibold text-[#5B5E6B]">Conversion</th>
          </tr>
        </thead>
        <tbody>
          {[...groups.entries()].map(([group, g]) => {
            const first = g.get(steps[0]) ?? 0;
            const last = g.get(steps[steps.length - 1]) ?? 0;
            const pct = first > 0 ? (100 * last) / first : 0;
            return (
              <tr key={group} className="hover:bg-[#F7F8F5]">
                <td className="border-b border-[#EFF0EB] px-3 py-1.5 text-[#1E1F23]">{formatCell(groupCol, group)}</td>
                {steps.map((st) => (
                  <td key={st} className="border-b border-[#EFF0EB] px-3 py-1.5 text-right tabular-nums">{formatNumber(g.get(st) ?? 0)}</td>
                ))}
                <td className="border-b border-[#EFF0EB] px-3 py-1.5 text-right">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2 w-16 rounded-sm bg-[#F0F1EC]"><span className="block h-2 rounded-sm bg-[#1d4aff]" style={{ width: `${Math.min(100, pct)}%` }} /></span>
                    <span className="w-12 font-semibold tabular-nums">{pct.toFixed(1)}%</span>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** PostHog retention grid: cohort, cohort_size, then p0..pN as % of the cohort; darker = more retained. */
function Retention({ result }: { result: TileResult }) {
  const [cohortCol, sizeCol, ...periods] = result.columns;
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse text-[12px]">
        <thead className="sticky top-0 bg-[#F7F8F5]">
          <tr>
            <th className="border-b border-[#E5E7E0] px-2 py-1.5 text-left font-semibold text-[#5B5E6B]">Cohort</th>
            <th className="border-b border-[#E5E7E0] px-2 py-1.5 text-right font-semibold text-[#5B5E6B]">People</th>
            {periods.map((p) => (
              <th key={p} className="border-b border-[#E5E7E0] px-2 py-1.5 text-center font-semibold text-[#5B5E6B]">{p.replace(/^p/, '')}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.rows.map((r, i) => (
            <tr key={i}>
              <td className="whitespace-nowrap border-b border-[#EFF0EB] px-2 py-1 text-[#1E1F23]">{formatX(cohortCol, r[cohortCol])}</td>
              <td className="border-b border-[#EFF0EB] px-2 py-1 text-right tabular-nums">{formatNumber(r[sizeCol])}</td>
              {periods.map((p) => {
                const v = r[p];
                if (v === null || v === undefined) return <td key={p} className="border-b border-[#EFF0EB]" />;
                const n = Number(v);
                return (
                  <td key={p} className="border-b border-[#EFF0EB] px-2 py-1 text-center tabular-nums"
                    style={{ background: `rgba(29, 74, 255, ${0.08 + 0.8 * Math.min(1, n / 100)})`, color: n > 45 ? '#fff' : '#1E1F23' }}>
                    {n.toFixed(1)}%
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** PostHog "bar value": one horizontal bar per row, ranked, label left and value right. */
function ValueBars({ p }: { p: Pivoted }) {
  const s = p.series[0];
  const rows = [...p.data].sort((a, b) => Number(b[s.key] ?? 0) - Number(a[s.key] ?? 0));
  const max = Math.max(1, ...rows.map((r) => Number(r[s.key] ?? 0)));
  return (
    <div className="h-full space-y-1.5 overflow-auto pr-1">
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,40%)_1fr_auto] items-center gap-2 text-[13px]">
          <span className="truncate text-[#1E1F23]" title={formatCell(p.x, r[p.x])}>{formatCell(p.x, r[p.x])}</span>
          <div className="h-5 rounded-sm bg-[#F0F1EC]">
            <div className="h-5 rounded-sm" style={{ width: `${(Number(r[s.key] ?? 0) / max) * 100}%`, background: s.color }} />
          </div>
          <span className="w-14 text-right font-semibold tabular-nums">{formatNumber(r[s.key])}</span>
        </div>
      ))}
    </div>
  );
}

export function TileChart({ tile, result }: { tile: InsightTileDef; result: TileResult }) {
  const p = useMemo(() => pivot(tile, result), [tile, result]);
  if (result.rows.length === 0) {
    return <div className="flex h-full items-center justify-center text-sm text-[#747EA2]">No data for this period</div>;
  }
  if (tile.display === 'number') return <BoldNumber result={result} />;
  if (tile.display === 'funnel') return <Funnel result={result} />;
  if (tile.display === 'retention') return <Retention result={result} />;
  if (tile.display === 'table' || tile.display === 'worldMap' || tile.display === 'paths' || p.series.length === 0) return <DataTable result={result} />;
  if (tile.display === 'hbar') return <ValueBars p={p} />;

  const legend = tile.legend || p.series.length > 1;
  const tick = (v: TileValue) => formatX(p.x, v);
  const axisY = (v: number) => (v >= 10_000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k` : formatNumber(v));

  if (tile.display === 'pie') {
    const s = p.series[0];
    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={p.data} dataKey={s.key} nameKey={p.x} innerRadius="55%" outerRadius="85%" paddingAngle={1}>
            {p.data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
          </Pie>
          <Tooltip formatter={(v) => formatNumber(v as TileValue)} />
          <Legend formatter={(v) => formatCell(p.x, v as string)} wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  if (tile.display === 'bar' || tile.display === 'stackedBar') {
    const stacked = tile.display === 'stackedBar' || Boolean(tile.breakdown);
    const bars = p.series.filter((s) => !s.line);
    const lines = p.series.filter((s) => s.line);
    // Grouped (unstacked) multi-series daily charts with >48 total bars collapse into 1px hairlines;
    // render them as crisp lines instead.
    const crowdedGrouped = !stacked && bars.length > 1 && lines.length === 0 && p.data.length * bars.length > 48;
    if (!crowdedGrouped) {
      return (
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={p.data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={1} barCategoryGap="16%">
            <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
            <XAxis dataKey={p.x} tickFormatter={tick} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={12} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={axisY} />
            <Tooltip content={<ChartTooltip xKey={p.x} />} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
            {legend && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />}
            {bars.map((s, i) => (
              <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} stackId={stacked ? 'a' : undefined}
                radius={stacked && i < bars.length - 1 ? 0 : [3, 3, 0, 0]} maxBarSize={36} />
            ))}
            {lines.map((s) => (
              <Line key={s.key} type="linear" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      );
    }
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={p.data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
        <XAxis dataKey={p.x} tickFormatter={tick} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={16} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={axisY} />
        <Tooltip content={<ChartTooltip xKey={p.x} />} />
        {legend && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />}
        {p.series.map((s) => (
          <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2.25}
            dot={p.data.length <= 14 ? { r: 2.5 } : false} activeDot={{ r: 4 }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
