'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useHqClock } from '@/hooks';
import { cn } from '@/lib/utils';
import { kickOffApi, type FactStock, type RankedGame, type RankedRunway as Runway, type WriteKind, type WriteRequest } from '@/lib/kick-off-api';
import { EmptyState, errorMessage, LoadErrorState, Panel, RefreshErrorBanner, Section } from '../hq-ui';

// The ranked games' Runway. They draw from a pool, not a calendar, so this shows how much each pool holds, where it
// comes from and how it is checked, its thinnest parts, and (Kick Off) asks the writer for more. Nothing written goes
// live until both checkers of the daily check get it right.

export const RANKED_KEYS = { runway: ['kick-off', 'runway'] as const, overview: ['kick-off', 'overview'] as const };
const FIELD = 'rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-slate-500';
const KIND_NAME: Record<WriteKind, string> = { mcq: 'four-option questions', stat: 'number questions' };
const STATE: Record<RankedGame['state'], { label: string; chip: string }> = {
  healthy: { label: 'Healthy', chip: 'bg-emerald-50 text-emerald-700' },
  short: { label: 'Getting short', chip: 'bg-amber-50 text-amber-800' },
  empty: { label: 'Empty', chip: 'bg-red-50 text-red-700' },
};
const REQUEST: Record<WriteRequest['status'], { label: string; chip: string }> = {
  waiting: { label: 'Waiting', chip: 'bg-slate-100 text-slate-700' },
  writing: { label: 'Being written', chip: 'bg-sky-50 text-sky-800' },
  checking: { label: 'Being checked', chip: 'bg-amber-50 text-amber-800' },
  done: { label: 'Done', chip: 'bg-emerald-50 text-emerald-700' },
  failed: { label: 'Failed', chip: 'bg-red-50 text-red-700' },
  cancelled: { label: 'Cancelled', chip: 'bg-slate-100 text-slate-600' },
};
const when = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tbilisi' }).format(new Date(iso));
/** The thinnest parts name what they are short of; a request is for one kind. */
const kindOf = (what: string): WriteKind => (what === 'number questions' ? 'stat' : 'mcq');

type WriteBody = { categoryId: string | null; kind: WriteKind; wanted: number };

// One key per request, kept until it is answered: asking again after an answer that never arrived is the same
// request, not a second one. Kept in the tab's session storage, so a reload or the other button asking for the same
// thing still sends the same key.
const KEYS = 'hq.kickoff.writeKeys';
const readKeys = (): Record<string, string> => {
  try { return JSON.parse(sessionStorage.getItem(KEYS) ?? '{}') as Record<string, string>; } catch { return {}; }
};
const writeKeys = (keys: Record<string, string>) => { try { sessionStorage.setItem(KEYS, JSON.stringify(keys)); } catch { /* storage off: keys last this page only */ } };
const bodyId = (b: WriteBody) => JSON.stringify([b.categoryId, b.kind, b.wanted]);
const memory: Record<string, string> = {};
export function writeKey(body: WriteBody): string {
  const keys = { ...memory, ...readKeys() };
  const key = keys[bodyId(body)] ?? crypto.randomUUID();
  memory[bodyId(body)] = key;
  writeKeys({ ...keys, [bodyId(body)]: key });
  return key;
}
export function forgetWriteKey(body: WriteBody) {
  delete memory[bodyId(body)];
  const keys = readKeys();
  delete keys[bodyId(body)];
  writeKeys(keys);
}

function useWrite() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: WriteBody) => kickOffApi.write({ ...body, requestKey: writeKey(body) }),
    onSuccess: (r, body) => {
      forgetWriteKey(body);
      toast.success(`Asked the writer for ${r.wanted} ${KIND_NAME[r.kind]}${r.categoryName ? ` for ${r.categoryName}` : ', thinnest categories first'}. They go live only when both checkers get them right.`);
      void client.invalidateQueries({ queryKey: RANKED_KEYS.runway });
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not ask the writer.')),
  });
}

function GameRow({ game, onWrite, writing }: { game: RankedGame; onWrite: (categoryId: string | null, kind: WriteKind) => void; writing: boolean }) {
  const state = STATE[game.state];
  return (
    <div className="space-y-2 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="w-32 shrink-0 font-semibold text-slate-950">{game.label}</div>
        <div className="tabular-nums">
          <span className="text-lg font-semibold text-slate-950">{game.live.toLocaleString('en-US')}</span> <span className="text-slate-600">{game.unit}</span>
        </div>
        <span className={cn('rounded px-1.5 py-0.5 text-[12px] font-medium', state.chip)}>{state.label}</span>
        <div className="text-[12px] text-slate-600">{game.detail.join(' · ')}</div>
        {game.key === 'zone-match' && (
          <Button size="sm" variant="outline" asChild>
            <Link href="/hq/content/kick-off">Open Kick Off: categories, questions and answers</Link>
          </Button>
        )}
        {game.added7d !== null && (
          <div className="text-[12px] text-slate-600">Last 7 days: <span className="text-emerald-700">+{game.added7d.toLocaleString('en-US')}</span> in, <span className="text-red-700">−{(game.off7d ?? 0).toLocaleString('en-US')}</span> out</div>
        )}
      </div>
      <div className="grid gap-x-8 gap-y-1 text-[13px] text-slate-700 lg:grid-cols-2">
        <p><span className="font-medium text-slate-900">Comes from:</span> {game.source}</p>
        <p><span className="font-medium text-slate-900">Checked by:</span> {game.how}</p>
      </div>
      {game.facts !== undefined && <FactLine facts={game.facts} />}
      {game.thinnest.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <span className="text-[12px] font-medium text-slate-600">Thinnest:</span>
          {game.thinnest.map((t) => (
            <span key={`${t.name}-${t.what}`} className={cn('inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[12px]', t.need && t.have < t.need ? 'border-red-200 bg-red-50 text-red-800' : t.need && t.have < t.need * 1.25 ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-slate-200 bg-slate-50 text-slate-700')}>
              <span className="font-medium">{t.name}</span>
              <span className="tabular-nums">{t.need ? `${t.have}/${t.need}` : t.have.toLocaleString('en-US')} {t.what}</span>
              {game.canWrite && t.id && (
                <button type="button" disabled={writing} className="font-medium text-slate-950 underline underline-offset-2 disabled:opacity-50" onClick={() => onWrite(t.id, kindOf(t.what))}>Write 10</button>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// Counted every night; a count older than a day and a half means the nightly job stopped.
const STALE_MS = 36 * 60 * 60 * 1000;

function FactLine({ facts }: { facts: FactStock | null }) {
  const now = useHqClock().getTime();
  if (!facts) return <p className="text-[12px] text-slate-600">Number facts: not counted yet. The nightly count on the facts server reports here once it runs.</p>;
  const stale = now - new Date(facts.built).getTime() > STALE_MS;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-700">
      <span title="Distinct number questions the facts writer can word from the counted match data (each wording once: categories share facts), less those in the pool or handed in already. A few may still be skipped when a four-option question gives the number away. 'Nearly out' is per category, where a shared wording counts for each.">
        <span className="font-medium text-slate-900">Number questions the facts can still give:</span> <span className="tabular-nums">about {facts.left.toLocaleString('en-US')} of {facts.total.toLocaleString('en-US')}</span>
      </span>
      <span className={cn(stale && 'rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800')}>{stale ? 'Not counted since' : 'Counted'} {when(facts.built)}</span>
      {facts.sources.length > 0 && <span className="text-slate-500">from {facts.sources.map((s) => `${s.name} ${s.version}`).join(', ')}</span>}
      {facts.thin.length > 0 && (
        <span><span className="font-medium text-slate-900">Nearly out:</span> {facts.thin.map((t) => `${t.name} (${t.left})`).join(', ')}</span>
      )}
    </div>
  );
}

function Requests({ requests }: { requests: WriteRequest[] }) {
  const client = useQueryClient();
  const cancel = useMutation({
    mutationFn: kickOffApi.cancelWrite,
    onSuccess: () => { toast.success('Request cancelled.'); void client.invalidateQueries({ queryKey: RANKED_KEYS.runway }); },
    onError: (error) => toast.error(errorMessage(error, 'Could not cancel the request.')),
  });
  if (requests.length === 0) return <EmptyState className="px-4 py-3">Nothing asked for yet.</EmptyState>;
  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {requests.map((r) => {
        // Written and waiting for a daily check that is switched off: nobody is checking them.
        const s = r.checkOff ? { label: 'Waiting for the daily check', chip: 'bg-slate-100 text-slate-700' } : REQUEST[r.status];
        return (
          <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
            <span className={cn('rounded px-1.5 py-0.5 text-[12px] font-medium', s.chip)}>{s.label}</span>
            <span className="font-medium text-slate-950">{r.wanted} {KIND_NAME[r.kind]} · {r.categoryName ?? 'thinnest category'}</span>
            {(r.written > 0 || r.status === 'done') && <span className="tabular-nums text-slate-700">{r.written} written, {r.passed} passed both checks</span>}
            {r.checkOff ? <span className="text-slate-600">The daily check cannot run now, so nobody checks these yet</span> : r.note && <span className="text-slate-600">{r.note}</span>}
            <span className="text-[12px] text-slate-500">{r.requestedBy}, {when(r.requestedAt)}</span>
            {r.status === 'waiting' && (
              <button type="button" disabled={cancel.isPending} className="ml-auto text-[13px] text-slate-700 underline underline-offset-2 hover:text-slate-950 disabled:opacity-50" onClick={() => cancel.mutate(r.id)}>Cancel</button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Writer({ data }: { data: Runway }) {
  const client = useQueryClient();
  const write = useWrite();
  const overview = useQuery({ queryKey: RANKED_KEYS.overview, queryFn: kickOffApi.overview });
  const [kind, setKind] = useState<WriteKind>('stat');
  const [categoryId, setCategoryId] = useState('');
  const [wanted, setWanted] = useState(10);
  const daily = useMutation({
    mutationFn: kickOffApi.setDailyWriter,
    onSuccess: (r) => { toast.success(r.on ? 'The daily writer is on.' : 'The daily writer is off.'); void client.invalidateQueries({ queryKey: RANKED_KEYS.runway }); },
    onError: (error) => toast.error(errorMessage(error, 'Could not change the daily writer.')),
  });
  const categories = [...(overview.data?.categories ?? [])].sort((a, b) => (a.name.en ?? '').localeCompare(b.name.en ?? ''));
  const perDay = data.writer.perDay;
  const facts = data.games.find((g) => g.key === 'zone-match')?.facts;
  return (
    <Panel className="divide-y divide-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
        <div className="min-w-0">
          <p className={cn('font-semibold', data.writer.on && data.writer.checkOn ? 'text-emerald-700' : 'text-amber-800')}>
            {!data.writer.on ? `Daily writer off: new Kick Off questions are written only when you ask${data.writer.checkOn === false && data.writer.checkWhy ? `; nothing you ask for is checked now: ${data.writer.checkWhy}` : ''}`
              : !data.writer.checkOn ? `Daily writer on, but nothing is written each day while the daily check cannot run (${data.writer.checkWhy ?? 'it is off'}): nobody would check it`
              : `Daily writer on: ${perDay.mcq ?? 0} four-option questions a day for the thinnest category, and ${Math.min(perDay.stat ?? 0, 3)} number question${Math.min(perDay.stat ?? 0, 3) === 1 ? '' : 's'} a day for every category with facts left`}
          </p>
          <p className="max-w-3xl text-slate-700">
            Four-option questions are written by the Kick Off Writer in all 12 languages, each with the page its answer comes from. Number questions are not written by AI: new ones are counted from match data in the shared facts database (some older ones come from the question bank). Everything written waits for the daily check: two checkers of different AI families work out each answer without seeing ours (each number too, which has to be exactly ours), and only what both agree with goes live.
          </p>
        </div>
        <Button size="sm" variant={data.writer.on ? 'outline' : 'default'} disabled={daily.isPending} onClick={() => daily.mutate(!data.writer.on)}>{data.writer.on ? 'Switch off' : 'Switch on'}</Button>
      </div>
      {facts !== undefined && <div className="px-4 py-3"><FactLine facts={facts} /></div>}
      {data.writer.runsHere === false ? <p className="px-4 py-3 text-sm text-slate-700">The writer is not running here: it runs on the live site once Kick Off is on there.</p> : <form
        className="flex flex-wrap items-end gap-3 px-4 py-3 text-sm"
        onSubmit={(e) => { e.preventDefault(); write.mutate({ categoryId: categoryId || null, kind, wanted }); }}
      >
        <label className="flex flex-col gap-1"><span className="text-[12px] font-medium text-slate-600">Write</span>
          <select className={FIELD} value={kind} onChange={(e) => setKind(e.target.value as WriteKind)}>
            <option value="stat">Number questions</option>
            <option value="mcq">Four-option questions</option>
          </select>
        </label>
        <label className="flex flex-col gap-1"><span className="text-[12px] font-medium text-slate-600">For</span>
          <select className={FIELD} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">The thinnest category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name.en ?? c.id}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1"><span className="text-[12px] font-medium text-slate-600">How many</span>
          <select className={FIELD} value={wanted} onChange={(e) => setWanted(Number(e.target.value))}>
            {[5, 10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <Button type="submit" size="sm" disabled={write.isPending}>Write more</Button>
        {overview.isError && <p className="basis-full text-[12px] text-amber-800">Could not load the categories: the thinnest one is used.</p>}
      </form>}
      <div>
        <p className="px-4 pt-3 text-sm font-semibold text-slate-900">Requests</p>
        <Requests requests={data.requests} />
      </div>
    </Panel>
  );
}

/** `writerOnly`: just the Kick Off writer and its requests (the Kick Off page, which shows its own counts above). */
export function RankedRunway({ writerOnly = false }: { writerOnly?: boolean }) {
  const query = useQuery({ queryKey: RANKED_KEYS.runway, queryFn: kickOffApi.runway, refetchInterval: 60_000 });
  const write = useWrite();
  const data = query.data;
  return (
    <Section
      title={writerOnly ? 'Write more' : 'Ranked games'}
      count={writerOnly ? data?.requests.filter((r) => r.status === 'waiting' || r.status === 'writing' || r.status === 'checking').length ?? 0 : data?.games.filter((g) => g.state !== 'healthy').length ?? 0}
      countTone="attention"
      description={writerOnly
        ? 'Ask for new Kick Off questions for a category, or let the daily writer ask every day for the thinnest ones.'
        : 'Ranked games draw from a pool, not a calendar: how much each pool holds, where it comes from, and its thinnest parts.'}
    >
      {query.isError && !data ? <LoadErrorState error={query.error} fallback={writerOnly ? 'Could not load the writer.' : 'Could not load the ranked games.'} onRetry={() => void query.refetch()} />
        : !data ? <p className="text-sm text-slate-600">Loading…</p>
        : (
          <>
            {query.isError && <RefreshErrorBanner />}
            {!writerOnly && (data.games.length === 0
              ? <EmptyState>No ranked game reports its pool yet.</EmptyState>
              : (
                <Panel className="divide-y divide-slate-100">
                  {data.games.map((g) => <GameRow key={g.key} game={g} writing={write.isPending} onWrite={(categoryId, kind) => write.mutate({ categoryId, kind, wanted: 10 })} />)}
                </Panel>
              ))}
            <Writer data={data} />
          </>
        )}
    </Section>
  );
}
