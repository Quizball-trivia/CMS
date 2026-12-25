import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
export const useCountryGame = (market: string, game: string | null, days: number) =>
  useQuery({
    queryKey: gameKey(market, game ?? '', days), queryFn: () => harnessApi.countryGame(market, game!, days), enabled: game !== null, staleTime: 60_000,
    placeholderData: (prev) => (prev?.code === market && prev.key === game ? prev : undefined),
  });

/** Changes how often a country is shown a category: at once on screen, then with the server's own numbers. */
export function useCountryLevels(market: string, game: string, days: number) {
  const client = useQueryClient();
  const key = gameKey(market, game, days);
  // What the server last said, and the clicks it has not answered yet, oldest first.
  const confirmed = useRef<CountryGame | undefined>(undefined);
  const waiting = useRef<Array<{ keys: string[]; level: CountryLevel }>>([]);
  return useMutation({
    mutationFn: ({ keys, level }: { keys: string[]; level: CountryLevel }) => harnessApi.setCountryLevels(market, game, { keys, level }, days),
    // One after another, in the order they were clicked: the last answer holds them all.
    scope: { id: `country-levels-${market}-${game}` },
    onMutate: async (edit) => {
      if (!waiting.current.length) confirmed.current = client.getQueryData<CountryGame>(key);
      waiting.current.push(edit);
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<CountryGame>(key, (old) => old && withLevel(old, edit.keys, edit.level));
      return edit;
    },
    onSuccess: async (now, _v, edit) => {
      waiting.current = waiting.current.filter((w) => w !== edit);
      confirmed.current = now;
      // A read that began before this save must not write the old levels over it.
      await client.cancelQueries({ queryKey: key });
      if (waiting.current.length) return;
      client.setQueryData(key, now);
      for (const part of ['view', 'list']) void client.invalidateQueries({ predicate: (q) => q.queryKey[1] === 'countries' && q.queryKey.includes(part) });
    },
    onError: (e, _v, edit) => {
      toast.error(errorMessage(e, 'Could not save it. Nothing changed for players.'));
      waiting.current = waiting.current.filter((w) => w !== edit);
      const back = confirmed.current && waiting.current.reduce((g, w) => withLevel(g, w.keys, w.level), confirmed.current);
      if (back) client.setQueryData(key, back);
      if (!waiting.current.length) void client.invalidateQueries({ queryKey: key });
    },
  });
}

export function useCountryOrder(market: string) {
  const client = useQueryClient();
  const again = () => client.invalidateQueries({ predicate: (q) => q.queryKey[1] === 'countries' && !q.queryKey.includes('game') });
  return {
    order: useMutation({ mutationFn: (body: CountryOrderBody) => harnessApi.orderForCountry(market, body), onSuccess: again }),
    cancel: useMutation({ mutationFn: (id: string) => harnessApi.cancelCountryOrder(market, id), onSuccess: again }),
  };
}
