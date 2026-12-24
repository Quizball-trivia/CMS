'use client';

import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { harnessKeys } from '@/hooks/use-harness';
import { harnessApi } from '@/lib/harness-api';
import { cn } from '@/lib/utils';
import type { MarketMix, MarketMixLevel } from '@/types';
import { errorMessage, HQ_LABEL, LoadErrorState, Meter, Panel, RefreshErrorBanner, Section } from '../hq-ui';

// Countries: what the players of each one see more or less of in Kick Off, and what that does to a match.

const KEY = [...harnessKeys.all, 'market-mix'] as const;
const LEVELS: Array<{ key: MarketMixLevel; label: string }> = [
  { key: 'never', label: 'Never' },
  { key: 'less', label: 'Less' },
  { key: 'normal', label: 'Normal' },
  { key: 'more', label: 'More' },
  { key: 'most', label: 'Much more' },
];
type Category = MarketMix['categories'][number];
const n = (v: number) => v.toLocaleString('en-US');

/** Pure: the answer as it will be once the server has it (its chances come with its reply). */
export function withLevel(mix: MarketMix, market: string, ids: string[], level: MarketMixLevel): MarketMix {
  const rest = mix.set.filter((s) => s.market !== market || !ids.includes(s.categoryId));
  return { ...mix, set: level === 'normal' ? rest : [...rest, ...ids.map((categoryId) => ({ market, categoryId, level, by: null, at: mix.at }))] };
}

function useMarketMix() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: KEY, queryFn: () => harnessApi.marketMix(), staleTime: 60_000 });
  // What the server last said, and the clicks it has not answered yet, oldest first.
  const confirmed = useRef<MarketMix | undefined>(undefined);
  const waiting = useRef<Array<{ market: string; ids: string[]; level: MarketMixLevel }>>([]);
  const change = useMutation({
    mutationFn: ({ market, ids, level }: { market: string; ids: string[]; level: MarketMixLevel }) => harnessApi.setMarketMix({ market, categoryIds: ids, level }),
    // One after another, in the order they were clicked: the last answer holds them all.
    scope: { id: 'market-mix' },
    onMutate: async (edit) => {
      if (!waiting.current.length) confirmed.current = client.getQueryData<MarketMix>(KEY);
      waiting.current.push(edit);
      await client.cancelQueries({ queryKey: KEY });
      client.setQueryData<MarketMix>(KEY, (old) => old && withLevel(old, edit.market, edit.ids, edit.level));
      return edit;
    },
    onSuccess: async (mix, _v, edit) => {
      waiting.current = waiting.current.filter((w) => w !== edit);
      confirmed.current = mix;
      // A read that began before this save must not write the old levels over it.
      await client.cancelQueries({ queryKey: KEY });
      if (!waiting.current.length) client.setQueryData(KEY, mix);
    },
    onError: (e, _v, edit) => {
      toast.error(errorMessage(e, 'Could not save it. Nothing changed for players.'));
      waiting.current = waiting.current.filter((w) => w !== edit);
      const back = confirmed.current && waiting.current.reduce((m, w) => withLevel(m, w.market, w.ids, w.level), confirmed.current);
      if (back) client.setQueryData(KEY, back);
      if (!waiting.current.length) void client.invalidateQueries({ queryKey: KEY });
    },
  });
  return { query, change };
}

function Level({ category, level, onPick }: { category: Category; level: MarketMixLevel; onPick: (level: MarketMixLevel) => void }) {
  // The World Cup card is in every match already: it can only be shown less.
  const options = category.worldCup === 'card' ? LEVELS.filter((l) => l.key !== 'more' && l.key !== 'most') : LEVELS;
  return (
    <div role="group" aria-label={`How often ${category.name} is offered`} className="inline-flex overflow-hidden rounded-lg border border-slate-300 bg-white">
      {options.map((l) => (
        <button
          key={l.key}
          type="button"
          aria-pressed={level === l.key}
          onClick={() => level !== l.key && onPick(l.key)}
          className={cn(
            'border-l border-slate-200 px-2.5 py-1.5 text-[13px] font-medium first:border-l-0',
            level !== l.key
              ? 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              : l.key === 'normal'
                ? 'bg-slate-200 text-slate-900'
                : l.key === 'more' || l.key === 'most'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-500 text-slate-950'
          )}
        >
          {category.worldCup === 'card' && l.key === 'normal' ? 'Always' : l.label}
        </button>
      ))}
    </div>
  );
}

function Rows({ categories, mix, market, onPick }: { categories: Category[]; mix: MarketMix; market: string; onPick: (ids: string[], level: MarketMixLevel) => void }) {
  const levels = new Map(mix.set.filter((s) => s.market === market).map((s) => [s.categoryId, s]));
  return (
    <ul className="divide-y divide-slate-100">
      {categories.map((c) => {
        const own = levels.get(c.id);
        const chance = Math.round((mix.chance[market]?.[c.id] ?? 0) * 100);
        return (
          <li key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5">
            <div className="min-w-44 flex-1">
              <p className="text-sm font-medium text-slate-950">{c.name}</p>
              <p className="text-[13px] text-slate-600">
                {n(c.questions)} questions{own?.by ? `, set by ${own.by}` : ''}
              </p>
            </div>
            <Level category={c} level={own?.level ?? 'normal'} onPick={(level) => onPick([c.id], level)} />
            <div className="w-40">
              <p className="text-[13px] tabular-nums text-slate-700">In {chance} of 100 matches</p>
              <Meter pct={chance} tone={own?.level === 'never' || own?.level === 'less' ? 'attention' : 'good'} className="mt-1" />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Country({ mix, code, onPick }: { mix: MarketMix; code: string; onPick: (ids: string[], level: MarketMixLevel) => void }) {
  const [search, setSearch] = useState('');
  const market = mix.markets.find((m) => m.code === code)!;
  const place = code === 'other' ? 'everywhere else' : market.name;
  const levels = new Map(mix.set.filter((s) => s.market === code).map((s) => [s.categoryId, s.level]));
  const text = search.trim().toLowerCase();
  const found = mix.categories.filter((c) => c.name.toLowerCase().includes(text));
  const cards = found.filter((c) => c.worldCup !== 'part');
  const own = cards.filter((c) => c.home === code);
  const rest = cards.filter((c) => c.home !== code);
  const parts = found.filter((c) => c.worldCup === 'part');
  const untouched = mix.categories.filter((c) => c.home === code && c.worldCup !== 'card' && !levels.has(c.id));
  const share = Math.round((market.players / Math.max(1, mix.markets.reduce((sum, m) => sum + m.players, 0))) * 100);
  const group = (title: string, items: Category[]) => items.length > 0 && (
    <div>
      <p className={cn(HQ_LABEL, 'border-t border-slate-100 bg-slate-50 px-4 py-2')}>{title}</p>
      <Rows categories={items} mix={mix} market={code} onPick={onPick} />
    </div>
  );
  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-semibold text-slate-950">{market.name}</h3>
          <p className="text-sm text-slate-600">
            {n(market.players)} people played Kick Off in the last 7 days, {share} in 100 of all players.{' '}
            {levels.size === 0 ? 'Nothing is changed: they see the same as everyone.' : `${levels.size} ${levels.size === 1 ? 'category is' : 'categories are'} changed.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {untouched.length > 0 && (
            <Button size="sm" onClick={() => onPick(untouched.map((c) => c.id), 'more')}>
              Show more of its own ({untouched.length})
            </Button>
          )}
          {levels.size > 0 && (
            <Button size="sm" variant="outline" onClick={() => onPick([...levels.keys()], 'normal')}>
              Back to normal
            </Button>
          )}
          <input
            type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a category" aria-label="Find a category"
            className="h-9 w-44 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-slate-500"
          />
        </div>
      </div>
      {group(`About ${place}`, own)}
      {group(own.length > 0 ? 'Everything else' : 'All categories', rest)}
      {found.length === 0 && <p className="border-t border-slate-100 px-4 py-4 text-sm text-slate-600">No category has that name.</p>}
      {parts.length > 0 && (
        <details className="group border-t border-slate-200" open={text !== ''}>
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium text-slate-900 hover:bg-slate-50">
            <ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" aria-hidden />
            Inside the World Cup card ({parts.length})
            <span className="font-normal text-slate-600">Each match, the card takes its questions from a few of these.</span>
          </summary>
          <Rows categories={parts} mix={mix} market={code} onPick={onPick} />
        </details>
      )}
    </Panel>
  );
}

export function Countries() {
  const { query, change } = useMarketMix();
  const [picked, setPicked] = useState<string | null>(null);
  const mix = query.data;
  if (query.isError && !mix) return <LoadErrorState error={query.error} fallback="Could not load the countries." onRetry={() => void query.refetch()} />;
  if (!mix) return <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…</p>;
  const code = mix.markets.some((m) => m.code === picked) ? picked! : mix.markets[0].code;
  const changed = (market: string) => mix.set.filter((s) => s.market === market).length;
  return (
    <Section
      title="What each country sees in Kick Off"
      description={`Before each match, players get ${mix.offered} categories to choose from. Here you decide what a country sees more or less of. When two countries play each other, both count the same.`}
    >
      {query.isError && <RefreshErrorBanner />}
      <div role="group" aria-label="Country" className="flex flex-wrap gap-1.5">
        {mix.markets.map((m) => {
          const on = m.code === code;
          const count = changed(m.code);
          return (
            <button
              key={m.code}
              type="button"
              aria-pressed={on}
              onClick={() => setPicked(m.code)}
              className={cn('rounded-lg border px-3 py-1.5 text-left text-sm font-medium', on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-800 hover:border-slate-400')}
            >
              {m.name}
              <span className={cn('ml-1.5 text-[13px] font-normal tabular-nums', on ? 'text-white/75' : 'text-slate-600')}>{n(m.players)}</span>
              {count > 0 && <span className={cn('ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums', on ? 'bg-emerald-400 text-slate-950' : 'bg-emerald-100 text-emerald-800')}>{count} changed</span>}
            </button>
          );
        })}
      </div>
      <Country key={code} mix={mix} code={code} onPick={(ids, level) => change.mutate({ market: code, ids, level })} />
      <p className="text-[13px] text-slate-600">
        A change reaches new matches within two minutes. The numbers are for two players of the same country. Against another country each side counts half, so something set to “Never” here can still come up then. The daily puzzles are the same for every country.
      </p>
    </Section>
  );
}
