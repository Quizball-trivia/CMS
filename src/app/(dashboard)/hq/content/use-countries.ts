import { useRef } from 'react';
import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { harnessKeys } from '@/hooks/use-harness';
import { harnessApi } from '@/lib/harness-api';
import type { CountryGame, CountryLevel, CountryOrderBody } from '@/types';
import { errorMessage } from '../hq-ui';
import { withLevel } from './countries-plan';

const KEY = [...harnessKeys.all, 'countries'] as const;
const gameKey = (market: string, game: string, days: number) => [...KEY, market, 'game', game, days] as const;

export const useCountries = (days: number) => useQuery({ queryKey: [...KEY, 'list', days], queryFn: () => harnessApi.countries(days), staleTime: 60_000, placeholderData: (prev) => prev });
export const useCountry = (market: string | null, days: number) =>
  useQuery({
    queryKey: [...KEY, market, 'view', days], queryFn: () => harnessApi.country(market!, days), enabled: market !== null, staleTime: 30_000,
    // An order on its way moves by itself.
    refetchInterval: (q) => (q.state.data?.orders.some((o) => o.status === 'planned' || o.status === 'writing') ? 30_000 : false),
    // Other days of the same country stay on screen until the new ones are here; another country never stands in.
    placeholderData: (prev) => (prev?.code === market ? prev : undefined),
  });
const levelsKey = (market: string, game: string) => ['country-levels', market, game];
/** One game of a country, with the clicks on their way: also for days first opened, or a game come back to, during a save. */
export function useCountryGame(market: string, game: string | null, days: number) {
  const q = useQuery({
    queryKey: gameKey(market, game ?? '', days), queryFn: () => harnessApi.countryGame(market, game!, days), enabled: game !== null, staleTime: 60_000,
    placeholderData: (prev) => (prev?.code === market && prev.key === game ? prev : undefined),
  });
  const waiting = useMutationState({ filters: { mutationKey: levelsKey(market, game ?? ''), status: 'pending' }, select: (m) => m.state.variables as LevelEdit });
  return { ...q, data: q.data && waiting.reduce((g, w) => withLevel(g, w.keys, w.level), q.data) };
}

interface LevelEdit { keys: string[]; level: CountryLevel; /** The days on screen when it was clicked: they may change before the answer comes. */ days: number }
/** Changes how often a country is shown a category: at once on screen, then with the server's own numbers. */
export function useCountryLevels(market: string, game: string, days: number) {
  const client = useQueryClient();
  const loaded = { queryKey: [...KEY, market, 'game', game] };
  // What the server last said, by days, and the clicks it has not answered yet, oldest first.
  const confirmed = useRef(new Map<number, CountryGame>());
  const waiting = useRef<LevelEdit[]>([]);
  const withWaiting = (g: CountryGame) => waiting.current.reduce((x, w) => withLevel(x, w.keys, w.level), g);
  const { mutate } = useMutation({
    mutationKey: levelsKey(market, game),
    mutationFn: (edit: LevelEdit) => harnessApi.setCountryLevels(market, game, { keys: edit.keys, level: edit.level }, edit.days),
    // One after another, in the order they were clicked: the last answer holds them all.
    scope: { id: `country-levels-${market}-${game}` },
    onMutate: async (edit) => {
      if (!waiting.current.length) {
        confirmed.current = new Map(client.getQueriesData<CountryGame>(loaded).flatMap(([key, data]) => (data ? [[Number(key.at(-1)), data] as const] : [])));
      }
      waiting.current.push(edit);
      await client.cancelQueries(loaded);
      // The same country under other days shows the same levels.
      client.setQueriesData<CountryGame>(loaded, (old) => old && withLevel(old, edit.keys, edit.level));
      return edit;
    },
    onSuccess: async (now, edit, mine) => {
      waiting.current = waiting.current.filter((w) => w !== mine);
      for (const [d, g] of confirmed.current) confirmed.current.set(d, withLevel(g, edit.keys, edit.level));
      confirmed.current.set(edit.days, now);
      // A read that began before this save must not write the old levels over it.
      await client.cancelQueries(loaded);
      if (waiting.current.length) return;
      client.setQueryData(gameKey(market, game, edit.days), now);
      void client.invalidateQueries({ ...loaded, predicate: (q) => q.queryKey.at(-1) !== edit.days });
      for (const part of ['view', 'list']) void client.invalidateQueries({ predicate: (q) => q.queryKey[1] === 'countries' && q.queryKey.includes(part) });
    },
    onError: (e, _edit, mine) => {
      toast.error(errorMessage(e, 'Could not save it. Nothing changed for players.'));
      waiting.current = waiting.current.filter((w) => w !== mine);
      for (const [d, g] of confirmed.current) client.setQueryData(gameKey(market, game, d), withWaiting(g));
      if (!waiting.current.length) void client.invalidateQueries(loaded);
    },
  });
  return { mutate: (edit: Omit<LevelEdit, 'days'>) => mutate({ ...edit, days }) };
}

export function useCountryOrder(market: string) {
  const client = useQueryClient();
  const again = () => client.invalidateQueries({ predicate: (q) => q.queryKey[1] === 'countries' && !q.queryKey.includes('game') });
  return {
    order: useMutation({ mutationFn: (body: CountryOrderBody) => harnessApi.orderForCountry(market, body), onSuccess: again }),
    cancel: useMutation({ mutationFn: (id: string) => harnessApi.cancelCountryOrder(market, id), onSuccess: again }),
  };
}
