'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Plus, Send, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useShorts, useShortSettings, useShortVisits } from '@/hooks';
import { DEPARTMENT_LOOK } from '@/lib/hq-departments';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HqShort, ShortNetwork, ShortsSocial, ShortVisits } from '@/types';
import { EmptyState, Hero, HeroStat, HQ_LABEL, HQ_PAGE, LoadErrorState, ON_HERO, Panel, RefreshErrorBanner, Section } from '../../../hq-ui';
import { count, NAME, names, NETWORKS } from '../networks';
import { answered, CopyText, QUIET } from '../short-card';

// What goes out on our own accounts and what it brings: the numbers each network gives, and from our own site who came
// through the links, who played and who made an account.

const COLOR: Partial<Record<ShortNetwork, string>> = { facebook: '#257de0', youtube: '#f47230', instagram: '#00b894' };
const tick = { fontSize: 12, fill: '#475569' };
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const shortDay = (day: unknown) => dayFormat.format(new Date(`${String(day)}T00:00:00Z`));

const sum = (list: Array<number | null | undefined>) => {
  const known = list.filter((v): v is number => v != null);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
};

function PostingSwitch({ social }: { social: ShortsSocial }) {
  const settings = useShortSettings();
  return (
    <button type="button" role="switch" aria-checked={social.on} disabled={settings.isPending} onClick={() => void answered(settings.mutateAsync({ posting: !social.on }), 'Could not change it', social.on ? 'Nothing goes out now' : 'Posting is on')} className={ON_HERO}>
      <span className={cn('relative h-5 w-9 rounded-full transition', social.on ? 'bg-brand' : 'bg-white/25')} aria-hidden>
        <span className={cn('absolute top-0.5 size-4 rounded-full bg-white transition-all', social.on ? 'left-[18px]' : 'left-0.5')} />
      </span>
      {social.on ? 'Posting is on' : 'Posting is off'}
    </button>
  );
}

function Times({ social }: { social: ShortsSocial }) {
  const settings = useShortSettings();
  const [draft, setDraft] = useState<string[] | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const times = draft ?? social.times;
  const clean = [...new Set(times.filter(Boolean))].sort();
  // Nothing can be typed while it is saved, and what was typed goes once the page has it.
  const save = async () => {
    const said = await answered(settings.mutateAsync({ times: clean }), 'Could not save the times', 'Saved');
    if (said === 'done') setDraft(null);
    if (said === 'later') setSent(clean.join());
  };
  const have = [...social.times].sort().join();
  const same = clean.join() === have;
  // Saved while the maker did not answer: the draft goes when the page has it, unless it was changed since.
  if (sent !== null && sent === have) {
    setSent(null);
    if (same) setDraft(null);
  }
  return (
    <Panel className="flex flex-wrap items-center gap-3 p-4">
      {times.map((t, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          <input type="time" aria-label={`Posting time ${i + 1}`} disabled={settings.isPending} value={t} onChange={(e) => setDraft(times.map((x, j) => (j === i ? e.target.value : x)))} className="h-9 rounded-lg border border-slate-200 px-2 text-sm tabular-nums focus:border-slate-400 focus:outline-none" />
          {times.length > 1 && (
            <button type="button" aria-label={`Remove ${t}`} disabled={settings.isPending} onClick={() => setDraft(times.filter((_, j) => j !== i))} className="grid size-7 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"><X className="size-4" aria-hidden /></button>
          )}
        </span>
      ))}
      {times.length < 6 && <button type="button" className={QUIET} disabled={settings.isPending} onClick={() => setDraft([...times, '16:00'])}><Plus className="size-4" aria-hidden /> Add a time</button>}
      {!same && <button type="button" className={QUIET} disabled={!clean.length || settings.isPending} onClick={() => void save()}>Save</button>}
    </Panel>
  );
}

function Accounts({ social }: { social: ShortsSocial }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {social.accounts.map((a) => (
        <Panel key={a.network} className="min-w-0 space-y-2 p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-medium text-slate-950">{NAME[a.network]}</h3>
            <span className={cn('text-[13px]', a.problem ? 'text-red-700' : a.connected ? 'text-emerald-800' : 'text-slate-600')}>{a.problem ?? (a.connected ? `Connected: ${a.name}` : a.byItself ? 'Not connected yet' : 'A person posts here')}</span>
          </div>
          <CopyText label={`${NAME[a.network]} profile link`} text={a.link} />
        </Panel>
      ))}
    </div>
  );
}

const FIGURES: Array<{ key: 'views' | 'reach' | 'likes' | 'comments' | 'shares'; label: string }> = [{ key: 'views', label: 'Views' }, { key: 'reach', label: 'People reached' }, { key: 'likes', label: 'Likes' }, { key: 'comments', label: 'Comments' }, { key: 'shares', label: 'Shares' }];
const CELL = 'px-3 py-2.5 text-right tabular-nums';

function ByNetwork({ social, visits }: { social: ShortsSocial; visits: ShortVisits[] | undefined }) {
  return (
    <Panel className="overflow-x-auto">
      <table className="w-full min-w-[52rem] text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            {['Network', 'Posts', ...FIGURES.map((f) => f.label), 'Came to the site', 'Played', 'New accounts'].map((h, i) => <th key={h} scope="col" className={cn(HQ_LABEL, 'px-3 py-3', i ? 'text-right' : 'text-left')}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {NETWORKS.map((n) => {
            const total = social.totals[n];
            const came = visits?.filter((v) => v.network === n);
            return (
              <tr key={n} className="border-b border-slate-100 last:border-0">
                <th scope="row" className="px-3 py-2.5 text-left font-medium text-slate-900">{NAME[n]}</th>
                <td className={CELL}>{count(total.posts)}</td>
                {FIGURES.map((f) => <td key={f.key} className={CELL}>{count(total[f.key])}</td>)}
                {(['visitors', 'players', 'accounts'] as const).map((k) => <td key={k} className={cn(CELL, 'font-semibold text-slate-950')}>{came ? count(sum(came.map((v) => v[k])) ?? 0) : '…'}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}

function EachPost({ shorts, visits }: { shorts: HqShort[]; visits: ShortVisits[] | undefined }) {
  const rows = shorts.flatMap((s) => NETWORKS.flatMap((n) => (s.posts?.[n]?.state === 'posted' ? [{ s, n, p: s.posts[n] }] : []))).sort((a, b) => b.p.at.localeCompare(a.p.at));
  if (!rows.length) return <EmptyState>Nothing is posted yet. Approve a Short and put it in the line.</EmptyState>;
  return (
    <Panel className="max-h-[36rem] overflow-auto">
      <table className="w-full min-w-[56rem] text-sm">
        <thead className="sticky top-0 bg-white">
          <tr className="border-b border-slate-200">
            {['Short', 'Where', 'Posted', ...FIGURES.map((f) => f.label), 'Clicked its link'].map((h, i) => <th key={h} scope="col" className={cn(HQ_LABEL, 'px-3 py-3', i > 2 ? 'text-right' : 'text-left')}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ s, n, p }) => (
            <tr key={s.id + n} className="border-b border-slate-100 last:border-0">
              <th scope="row" className="max-w-[18rem] truncate px-3 py-2.5 text-left font-medium text-slate-900" title={s.title}>{s.title}</th>
              <td className="whitespace-nowrap px-3 py-2.5">{p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline underline-offset-2">{NAME[n]} <ArrowUpRight className="size-3.5" aria-hidden /></a> : NAME[n]}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">{formatTbilisi(p.at)}</td>
              {FIGURES.map((f) => <td key={f.key} className={CELL}>{count(p.stats?.[f.key])}</td>)}
              <td className={CELL}>{n === 'facebook' && visits ? count(visits.find((v) => v.network === n && v.link === s.id)?.visitors ?? 0) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function ViewsByDay({ social }: { social: ShortsSocial }) {
  if (!social.days.length) return <EmptyState>The first numbers come about an hour after the first post.</EmptyState>;
  const shown = (['facebook', 'youtube', 'instagram'] as const).filter((n) => social.days.some((d) => d[n] != null));
  return (
    <Panel className="p-4">
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 800, height: 256 }}>
          <BarChart data={social.days} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="day" tickFormatter={shortDay} tick={tick} tickLine={false} axisLine={false} minTickGap={24} />
            <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} width={56} tickFormatter={(v) => count(Number(v))} />
            <Tooltip cursor={{ fill: '#f1f5f9' }} contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 13 }} itemStyle={{ color: '#0f172a' }} labelFormatter={shortDay} formatter={(v, n) => [count(Number(v)), n]} />
            {shown.length > 1 && <Legend iconType="circle" iconSize={9} formatter={(v) => <span className="text-[13px] text-slate-700">{v}</span>} />}
            {shown.map((n, i) => <Bar key={n} dataKey={n} name={NAME[n]} stackId="views" fill={COLOR[n]} stroke="#ffffff" strokeWidth={1} maxBarSize={36} radius={i === shown.length - 1 ? [4, 4, 0, 0] : 0} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

function Line({ shorts }: { shorts: HqShort[] }) {
  if (!shorts.length) return <EmptyState>The line is empty. <Link className="underline underline-offset-2" href="/hq/marketing/shorts">Approve a Short</Link> to put it here.</EmptyState>;
  return (
    <Panel>
      <ol className="divide-y divide-slate-100 text-sm">
        {shorts.map((s) => (
          <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
            <span className="font-medium text-slate-900">{s.title}</span>
            <span className="text-slate-600">{names(NETWORKS.filter((n) => s.posts?.[n]?.state === 'queued'))}, {s.goesOut ? formatTbilisi(s.goesOut) : 'when posting is on'}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

export default function PostsPage() {
  const q = useShorts();
  const visits = useShortVisits();
  const d = q.data;
  const social = d?.social;
  const shorts = d?.shorts ?? [];
  const line = shorts.filter((s) => NETWORKS.some((n) => s.posts?.[n]?.state === 'queued')).sort((a, b) => (a.goesOut ?? '').localeCompare(b.goesOut ?? ''));
  const look = NETWORKS.filter((n) => shorts.some((s) => ['failed', 'unsure'].includes(s.posts?.[n]?.state ?? '')));
  const totals = social ? NETWORKS.map((n) => social.totals[n]) : [];
  const all = (k: 'visitors' | 'players' | 'accounts') => (visits.data ? count(sum(visits.data.map((v) => v[k])) ?? 0) : visits.error ? '–' : '…');
  return (
    <div className={HQ_PAGE}>
      <Hero
        eyebrow="Marketing"
        icon={<Send className="size-7 shrink-0 opacity-90" aria-hidden />}
        title="Posts"
        description="Approved Shorts go out on our own accounts, one at each posting time. Here is what they bring."
        glow={DEPARTMENT_LOOK.marketing.hex}
        aside={social && <PostingSwitch social={social} />}
      >
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <HeroStat label="Views, all posts" value={d ? (totals.some((t) => t.posts) ? count(sum(totals.map((t) => t.views))) : '0') : '…'} />
          <HeroStat label="Came to the site" value={all('visitors')} note="30 days, through our links" />
          <HeroStat label="Played" value={all('players')} note="of those" />
          <HeroStat label="New accounts" value={all('accounts')} note="of those" />
        </div>
      </Hero>
      {q.error && !d ? (
        <LoadErrorState error={q.error} fallback="Could not load the posts" onRetry={() => void q.refetch()} />
      ) : !d ? null : !social ? (
        <EmptyState>The maker does not post yet.</EmptyState>
      ) : (
        <>
          {q.error && <RefreshErrorBanner />}
          {look.length > 0 && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Something did not go out on {names(look)}. <Link className="underline underline-offset-2" href="/hq/marketing/shorts">Open the Shorts</Link> to see why.</p>}
          <Section title="In the line" count={line.length}><Line shorts={line} /></Section>
          <Section title="Posting times" description="Georgian time. One Short goes out at each."><Times social={social} /></Section>
          <Section title="What it brings" description="Views and likes come from each network, for all posts. Visits, games and accounts are counted on our site for the last 30 days.">
            {visits.error && <p className="text-sm text-amber-800">The visits could not be loaded.</p>}
            <ByNetwork social={social} visits={visits.data} />
          </Section>
          <Section title="Views each day"><ViewsByDay social={social} /></Section>
          <Section title="Each post" description="Only on Facebook can people click a link under a video, so only there a click belongs to one Short."><EachPost shorts={shorts} visits={visits.data} /></Section>
          <Section title="Our accounts" description="Put each link in that account’s profile. It tells us how many people came from there."><Accounts social={social} /></Section>
        </>
      )}
    </div>
  );
}
