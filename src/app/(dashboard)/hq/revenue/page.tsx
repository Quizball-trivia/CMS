'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Wallet } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useHqMoney } from '@/hooks';
import { countryFlag, countryName } from '@/lib/hq-analytics';
import { cn } from '@/lib/utils';
import type { HqMoney } from '@/types';
import { Delta, EmptyState, Hero, HeroStat, HQ_LABEL, HQ_PAGE, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../hq-ui';
import { at, count, longDay, money, onDate, plural, shortDay } from './money';
import { Purchases } from './purchases';
import { StripeSection } from './stripe';

// Real money in HQ (owner, 2026-12-21): what players paid, who bought what, and what Stripe holds and charges.
// Sales come from our own records (web, App Store and Google Play); the Stripe section is read from Stripe.

const PERIODS = [7, 30, 90] as const;
const BEFORE_MEASURED = { width: 1, height: 1 };

export default function RevenuePage() {
  const [days, setDays] = useState<number>(30);
  const { data, error, refetch } = useHqMoney(days);
  const period = data?.totals.period;

  return (
    <div className={HQ_PAGE}>
      <Hero
        eyebrow="Real money"
        icon={<Wallet className="size-7 shrink-0 opacity-90" aria-hidden />}
        title="Revenue"
        description="What players pay us and who bought what. Refunds and disputes are already taken off; Stripe's fees are not. Georgia time."
        aside={
          <div className="flex rounded-lg border border-white/15 bg-white/10 p-0.5" role="group" aria-label="Period">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={days === p}
                onClick={() => setDays(p)}
                className={cn('h-8 rounded-md px-3 text-[13px] font-medium tabular-nums transition', days === p ? 'bg-white text-slate-950' : 'text-white/80 hover:text-white')}
              >
                {p} days
              </button>
            ))}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <HeroStat label="Today" value={data ? money(data.totals.today.netCents) : '…'} note={data ? plural(data.totals.today.sales, 'sale') : undefined} />
          <HeroStat label={`Last ${days} days`} value={period ? money(period.netCents) : '…'} note={period ? plural(period.sales, 'sale') : undefined} />
          <HeroStat label="Buyers" value={period ? count(period.buyers) : '…'} note={`last ${days} days`} />
          <HeroStat label="All time" value={data ? money(data.totals.ever.netCents) : '…'} note={data?.totals.ever.since ? `since ${longDay(data.totals.ever.since)}` : 'no sales yet'} />
        </div>
      </Hero>

      {error && (data ? <RefreshErrorBanner /> : <LoadErrorState error={error} fallback="Could not load the sales" onRetry={() => void refetch()} />)}
      {data && <Notices data={data} />}
      {data && <PerDay data={data} />}
      <Purchases />
      {data && period!.sales > 0 && <Breakdown data={data} />}
      <StripeSection days={days} />
      {data && <CoinSpending data={data} />}
    </div>
  );
}

function Notices({ data }: { data: HqMoney }) {
  const { disputed, refundOwed } = data.attention;
  return (
    <>
      {!data.live && <Notice>These are Stripe test payments, not real money. The real figures are in the production CMS.</Notice>}
      {!data.selling && <Notice>Sales are switched off here: players cannot buy anything for money right now.</Notice>}
      {disputed > 0 && <Notice bad>{plural(disputed, 'sale is', 'sales are')} disputed: a buyer asked their bank for the money back and it is not decided yet. Check in Stripe whether we have to answer.</Notice>}
      {refundOwed > 0 && <Notice bad>{plural(refundOwed, 'buyer', 'buyers')} paid but got nothing new, and still {refundOwed === 1 ? 'has' : 'have'} to get the money back.</Notice>}
    </>
  );
}

function Notice({ children, bad }: { children: React.ReactNode; bad?: boolean }) {
  return <p className={cn('rounded-lg border px-4 py-2.5 text-sm', bad ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900')}>{children}</p>;
}

const tick = { fontSize: 12, fill: '#64748b' };

function PerDay({ data }: { data: HqMoney }) {
  const { period, before } = data.totals;
  const { opened, paid, cardCountry } = data.checkouts;
  return (
    <Section title="Per day" description={`${shortDay(data.from)} to ${shortDay(data.today)}, after refunds and disputes. Updated ${at(data.generatedAt)}.`}>
      <Panel className="p-4">
        <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
          <Fact label="Revenue">
            {money(period.netCents)} <Delta now={period.netCents} before={before.netCents} title={`${money(before.netCents)} in the ${data.days} days before`} />
          </Fact>
          <Fact label="Refunded or disputed">{money(period.returnedCents)}</Fact>
          <Fact label="Average per buyer">{period.buyers > 0 ? money(Math.round(period.netCents / period.buyers)) : '—'}</Fact>
          <Fact label="Checkouts paid">
            {opened > 0 ? `${count(paid)} of ${count(opened)}` : '—'}
            {cardCountry > 0 && <span className="ml-2 font-sans text-[13px] font-normal text-amber-700">{plural(cardCountry, 'card')} turned away</span>}
          </Fact>
        </dl>
        {period.sales === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No sales in these {data.days} days.</p>
        ) : (
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%" initialDimension={BEFORE_MEASURED}>
              <BarChart data={data.series} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="day" tickFormatter={(d) => shortDay(String(d))} tick={tick} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis tick={tick} tickLine={false} axisLine={false} width={64} tickFormatter={(v) => money(Number(v))} />
                <Tooltip
                  cursor={{ fill: '#f1f5f9' }}
                  contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 13 }}
                  labelFormatter={(d) => longDay(String(d))}
                  formatter={(v, _name, item) => [`${money(Number(v))} from ${plural((item.payload as HqMoney['series'][number]).sales, 'sale')}`, 'Revenue']}
                />
                <Bar dataKey="netCents" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>
    </Section>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className={HQ_LABEL}>{label}</dt>
      <dd className="mt-0.5 font-display text-lg font-semibold tabular-nums text-slate-950">{children}</dd>
    </div>
  );
}

type Row = { key: string; name: React.ReactNode; note?: string; values: string[] };

function Table({ heads, rows }: { heads: string[]; rows: Row[] }) {
  return (
    <Panel className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            {heads.map((h, i) => (
              <th key={h} scope="col" className={cn(HQ_LABEL, 'px-3 py-3 sm:px-4', i ? 'text-right' : 'text-left')}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-slate-100 last:border-0">
              <th scope="row" className="px-3 py-2.5 text-left font-medium text-slate-900 sm:px-4">
                {r.name}
                {r.note && <span className="block text-[13px] font-normal text-slate-500">{r.note}</span>}
              </th>
              {r.values.map((v, i) => (
                <td key={i} className={cn('whitespace-nowrap px-3 py-2.5 text-right tabular-nums sm:px-4', i === r.values.length - 1 ? 'font-semibold text-slate-950' : 'text-slate-700')}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function Breakdown({ data }: { data: HqMoney }) {
  const last = `Last ${data.days} days.`;
  return (
    <>
      <Section title="What sells" description={last}>
        <Table
          heads={['Product', 'Sales', 'Buyers', 'Revenue']}
          rows={data.products.map((p) => ({ key: `${p.slug} ${p.name}`, name: p.name, values: [count(p.sales), count(p.buyers), money(p.netCents)] }))}
        />
      </Section>
      <div className="grid gap-x-4 gap-y-9 lg:grid-cols-2">
        <Section title="Top buyers" description={last}>
          <Table
            heads={['Player', 'Sales', 'Revenue']}
            rows={data.buyers.map((b) => ({
              key: b.userId,
              name: <Link href={`/analytics/persons/registered/${b.userId}`} className="hover:underline">{b.nickname ?? 'No name'}</Link>,
              note: `${countryFlag(b.country)} last bought ${onDate(b.lastAt)}`,
              values: [count(b.sales), money(b.netCents)],
            }))}
          />
        </Section>
        <Section title="Countries" description={`${last} The country on the player's account.`}>
          <Table
            heads={['Country', 'Buyers', 'Revenue']}
            rows={data.countries.map((c) => ({
              key: c.country ?? 'none',
              name: c.country ? `${countryFlag(c.country)} ${countryName(c.country)}` : 'Not known',
              values: [count(c.buyers), money(c.netCents)],
            }))}
          />
        </Section>
      </div>
    </>
  );
}

function CoinSpending({ data }: { data: HqMoney }) {
  const { coins } = data;
  return (
    <Section
      title="Bought with coins"
      description={`Last ${data.days} days: ${plural(coins.buyers, 'player')} spent ${plural(coins.coins, 'coin')} in the store. Not money: most coins are earned by playing.`}
    >
      {coins.items.length === 0 ? (
        <EmptyState>Nothing was bought with coins in these days.</EmptyState>
      ) : (
        <Table
          heads={['Item', 'Bought', 'Players', 'Coins']}
          rows={coins.items.map((i) => ({ key: i.slug, name: i.name, values: [count(i.units), count(i.buyers), count(i.coins)] }))}
        />
      )}
      {coins.items.length === 15 && <p className="text-[13px] text-slate-500">The 15 items the most coins went to.</p>}
    </Section>
  );
}
