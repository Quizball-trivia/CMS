'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Copy, History, RotateCw } from 'lucide-react';
import { useAnalyticsPerson, useAnalyticsPersonEvents } from '@/hooks/use-analytics-board';
import { usePersonJourney } from '@/hooks/use-admin-persons';
import { ApiClientError } from '@/services/api-client';
import { countryLabel } from '@/lib/audience-labels';
import { avatarColor, georgiaDateTime, relativeTime } from '@/lib/analytics/format';
import { dayLabel, formatMoney, trustedAvatar, winRate } from '@/lib/analytics/person';
import type { PersonDetail, PersonDetailKind } from '@/lib/analytics/types';
import { cn } from '@/lib/utils';
import { copyText, EventsTab, FeedTab, GamesTab, PropertiesTab } from './person-tabs';

const TABS = [
  { key: 'feed', label: 'Feed' }, { key: 'events', label: 'Events' },
  { key: 'properties', label: 'Properties' }, { key: 'games', label: 'Games' },
] as const;
type Tab = (typeof TABS)[number]['key'];

const nf = new Intl.NumberFormat('en-US');

function personLabel(p: PersonDetail): string {
  return p.name ?? p.email ?? (p.kind === 'guest' ? `Guest ${p.id.slice(0, 8)}` : p.id);
}

export function PersonDetailView({ kind, id }: { kind: PersonDetailKind; id: string }) {
  const [tab, setTab] = useState<Tab>('feed');
  const person = useAnalyticsPerson(kind, id);
  const events = useAnalyticsPersonEvents(kind, id);
  const activity = usePersonJourney(kind, id, person.data?.linkedGuests ?? []);
  const router = useRouter();
  const mergedInto = person.data?.mergedInto ?? null;
  // A guest who became a member: their play is counted under the member since the link, so open the member.
  useEffect(() => {
    if (mergedInto) router.replace(`/analytics/persons/registered/${encodeURIComponent(mergedInto)}`);
  }, [mergedInto, router]);

  const back = (
    <Link href="/analytics/persons" className="mb-3 inline-flex items-center gap-1.5 text-sm text-[#5B5E6B] hover:text-[#1d4aff]">
      <ArrowLeft className="h-4 w-4" />Persons
    </Link>
  );

  if (person.isLoading) return <>{back}<PersonSkeleton /></>;
  if (person.isError) {
    const notFound = person.error instanceof ApiClientError && person.error.status === 404;
    return (
      <>
        {back}
        <div className="rounded-md border border-[#D0D1C9] bg-white px-6 py-12 text-center">
          <p className="text-[17px] font-semibold text-[#1E1F23]">{notFound ? 'Person not found' : 'Could not load this person'}</p>
          <p className="mt-1 text-sm text-[#5B5E6B]">
            {notFound ? `No ${kind === 'guest' ? 'guest' : 'member'} has the ID ${id}.` : 'The analytics API did not answer.'}
          </p>
          {!notFound && (
            <button type="button" onClick={() => void person.refetch()}
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-md border border-[#D0D1C9] bg-white px-3 text-sm font-medium text-[#1E1F23] hover:bg-[#F7F8F5]">
              <RotateCw className="h-4 w-4" />Try again
            </button>
          )}
        </div>
      </>
    );
  }
  const p = person.data;
  if (!p) return null;
  if (p.mergedInto) {
    return <>{back}<p className="text-sm text-[#5B5E6B]">This guest became a member; opening their profile…</p></>;
  }

  return (
    <>
      {back}
      <PersonHeader p={p} />
      {p.identityTruncated && (
        <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          This person has more linked guest journeys or browsers than one profile reads; totals are a lower bound.
        </p>
      )}
      <StatCards p={p} />
      <div role="tablist" aria-label="Person details" className="mb-4 mt-6 flex gap-6 border-b border-[#D0D1C9]"
        onKeyDown={(e) => {
          const i = TABS.findIndex((t) => t.key === tab);
          const next = e.key === 'ArrowRight' ? (i + 1) % TABS.length : e.key === 'ArrowLeft' ? (i - 1 + TABS.length) % TABS.length
            : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1;
          if (next < 0) return;
          e.preventDefault();
          setTab(TABS[next]!.key);
          document.getElementById(`person-tab-${TABS[next]!.key}`)?.focus();
        }}>
        {TABS.map((t) => (
          <button key={t.key} id={`person-tab-${t.key}`} type="button" role="tab" aria-selected={tab === t.key}
            aria-controls={`person-panel-${t.key}`} tabIndex={tab === t.key ? 0 : -1} onClick={() => setTab(t.key)}
            className={cn('-mb-px border-b-2 px-0.5 py-2.5 text-[15px]',
              tab === t.key ? 'border-[#F54E00] font-medium text-[#F54E00]' : 'border-transparent text-[#5B5E6B] hover:text-[#1E1F23]')}>
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`person-panel-${tab}`} aria-labelledby={`person-tab-${tab}`}>
        {tab === 'feed' && <FeedTab activity={activity} events={events} kind={kind} />}
        {tab === 'events' && <EventsTab events={events} kind={kind} />}
        {tab === 'properties' && <PropertiesTab p={p} />}
        {tab === 'games' && <GamesTab p={p} />}
      </div>
    </>
  );
}

function PersonHeader({ p }: { p: PersonDetail }) {
  const label = personLabel(p);
  const colorKey = p.email ?? p.name ?? (p.kind === 'guest' ? `Guest ${p.id.slice(0, 8)}` : p.id);
  const avatar = trustedAvatar(p.avatarUrl);
  // Initials when the image fails; keyed by URL so a new avatar gets a fresh try.
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-start gap-4">
      {avatar && failed !== avatar
        // eslint-disable-next-line @next/next/no-img-element -- avatars come from several provider hosts
        ? <img src={avatar} alt="" referrerPolicy="no-referrer" onError={() => setFailed(avatar)}
            className="h-14 w-14 shrink-0 rounded-full object-cover" />
        : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-xl font-semibold text-[#1E1F23]"
            style={{ background: avatarColor(colorKey) }}>{label.charAt(0).toUpperCase()}</span>}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[24px] font-bold leading-tight text-[#1E1F23]">{label}</h1>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-[#5B5E6B]">
          {p.email && p.email !== label && <span className="truncate">{p.email}</span>}
          <span className={cn('rounded-md border px-1.5 py-0.5 text-[13px] font-medium leading-tight',
            p.kind === 'guest' ? 'border-[#9A9CA6] text-[#5B5E6B]' : 'border-[#30A46C] text-[#30A46C]')}>
            {p.kind === 'guest' ? 'Guest' : 'Member'}
          </span>
          {p.country && <span>{countryLabel(p.country.toUpperCase())}</span>}
          <span className="flex items-center gap-1">
            Person ID <span className="font-mono text-[13px] text-[#1E1F23]">{p.id}</span>
            <button type="button" aria-label="Copy Person ID" onClick={() => copyText(p.id)}
              className="rounded p-1 text-[#F54E00] hover:bg-[#FFF1EA]"><Copy className="h-3.5 w-3.5" /></button>
          </span>
        </div>
      </div>
      <Link href={`/persons/${p.kind}/${encodeURIComponent(p.id)}`}
        className="flex h-9 items-center gap-1.5 rounded-md border border-[#D0D1C9] bg-white px-3 text-sm font-medium text-[#1E1F23] hover:bg-[#F7F8F5]">
        <History className="h-4 w-4" />Old journey view
      </Link>
    </div>
  );
}

function StatCard({ label, value, sub, title }: { label: string; value: React.ReactNode; sub?: React.ReactNode; title?: string }) {
  return (
    <div className="rounded-md border border-[#D0D1C9] bg-white px-4 py-3" title={title}>
      <div className="text-[12px] font-semibold uppercase tracking-wide text-[#5B5E6B]">{label}</div>
      <div className="mt-1 truncate text-[20px] font-semibold tabular-nums text-[#1E1F23]">{value}</div>
      {sub != null && <div className="mt-0.5 truncate text-[13px] text-[#5B5E6B]">{sub}</div>}
    </div>
  );
}

const dash = <span className="text-[#9A9CA6]">—</span>;

function StatCards({ p }: { p: PersonDetail }) {
  const s = p.stats;
  const member = p.kind === 'registered';
  return (
    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <StatCard label="First seen" value={s.firstSeen ? dayLabel(s.firstSeen, false) : dash}
        sub={s.firstPlayed && s.firstPlayed !== s.firstSeen ? `first game ${dayLabel(s.firstPlayed, false)}` : s.firstSeen ? relativeTime(s.firstSeen, true) : undefined}
        title={p.createdAt ? `Created ${georgiaDateTime(p.createdAt)}` : undefined} />
      <StatCard label="Last seen" value={s.lastSeen ? dayLabel(s.lastSeen, false) : dash}
        sub={s.lastSeen ? relativeTime(s.lastSeen, true) : undefined} title="Georgia day of the last activity" />
      <StatCard label="Active days" value={<>{nf.format(s.activeDays30)} <span className="text-[15px] font-normal text-[#5B5E6B]">/ {nf.format(s.activeDays)}</span></>}
        sub="last 30 days / all time" />
      <StatCard label="Games played" value={nf.format(s.gamesPlayed)}
        sub={p.games.length ? `${p.games.length} different game${p.games.length === 1 ? '' : 's'}` : 'none yet'} />
      <StatCard label="Matches" value={nf.format(s.matches)} sub={`${nf.format(s.wins)} wins · ${winRate(s.wins, s.matches)} win rate`} />
      {member && (
        <StatCard label="Ranked" value={s.rankedTier ?? dash} sub={s.rankedRp != null ? `${nf.format(s.rankedRp)} RP` : 'no ranked rating'} />
      )}
      {member && (
        <StatCard label="Coins & XP" value={s.coins != null ? `${nf.format(s.coins)} coins` : dash}
          sub={s.xp != null ? `${nf.format(s.xp)} XP` : 'no XP'} />
      )}
      {member && (
        <StatCard label="Store purchases" value={nf.format(s.purchases)}
          sub={s.purchases
            ? [...s.money.filter((m) => m.cents).map((m) => `${formatMoney(m.cents, m.currency)} paid`),
              s.coinsSpent ? `${nf.format(s.coinsSpent)} coins spent` : null].filter(Boolean).join(' · ') || 'free items'
            : 'never purchased'} />
      )}
      {p.tracked && s.pageviews != null ? (
        <StatCard label="Web" value={<>{nf.format(s.pageviews)} <span className="text-[15px] font-normal text-[#5B5E6B]">views</span></>}
          sub={`${nf.format(s.sessions ?? 0)} sessions · ${s.lastTracked ? `tracked ${relativeTime(s.lastTracked)}` : 'not tracked yet'}`}
          title={s.lastTracked ? `Last tracked ${georgiaDateTime(s.lastTracked)}` : 'Our own tracking started on 30 Nov 2026'} />
      ) : (
        <StatCard label="Web" value={dash} sub={member ? 'tracking not available' : 'guest browsers are not linked'}
          title="Our own web tracking can't attribute this person's visits" />
      )}
    </div>
  );
}

function PersonSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="flex items-center gap-4">
        <div className="h-14 w-14 rounded-full bg-[#E4E5DE]" />
        <div className="space-y-2">
          <div className="h-6 w-64 rounded bg-[#E4E5DE]" />
          <div className="h-4 w-96 max-w-[70vw] rounded bg-[#E4E5DE]" />
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 10 }, (_, i) => <div key={i} className="h-[86px] rounded-md border border-[#D0D1C9] bg-white" />)}
      </div>
      <div className="mt-6 h-64 rounded-md border border-[#D0D1C9] bg-white" />
    </div>
  );
}
