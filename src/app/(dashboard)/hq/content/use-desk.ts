import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { harnessKeys } from '@/hooks/use-harness';
import { harnessApi } from '@/lib/harness-api';
import { skyShotApi } from '@/lib/sky-shot-api';
import type { AskContentBody, AskedContent } from '@/types';
import { errorMessage } from '../hq-ui';

const KEY = [...harnessKeys.all, 'desk'] as const;
export const isRunning = (a: Pick<AskedContent, 'status'>): boolean => a.status === 'planned' || a.status === 'writing';

/** What can be asked for in every game, and what was asked for. What is on its way moves by itself, unless the page does not `follow` it. */
export const useDesk = (follow = true) => useQuery({ queryKey: KEY, queryFn: () => harnessApi.desk(), staleTime: 30_000, retry: 1, refetchInterval: (q) => (follow && q.state.data?.asked.some(isRunning) ? 30_000 : false) });
/** What was asked for one country: read when it is opened and after an order. */
export const useCountryAsked = (market: string | null) => useQuery({ queryKey: [...KEY, 'asked', market], queryFn: () => harnessApi.countryAsked(market!), enabled: market !== null, staleTime: 30_000, retry: 1, refetchOnWindowFocus: false });
export const useAskCategories = (order: 'kick-off' | 'quiz' | null) => useQuery({ queryKey: [...KEY, 'categories', order], queryFn: () => harnessApi.askCategories(order!), enabled: order !== null, staleTime: 5 * 60_000 });

export function useAskForContent() {
  const client = useQueryClient();
  // Nobody waits for the lists to be read again.
  const again = () => { void client.invalidateQueries({ queryKey: KEY }); void client.invalidateQueries({ queryKey: [...harnessKeys.all, 'countries'] }); };
  return {
    // Said here, so it is also heard when the window was closed meanwhile.
    ask: useMutation({
      mutationFn: (body: AskContentBody) => harnessApi.askForContent(body),
      onSuccess: (a) => { toast.success(a.kind === 'days' ? 'Asked. The new days are played from three days on.' : 'Asked. The agents make it next.'); again(); },
      // Refused because something changed since: the choices are read again.
      onError: (e) => { toast.error(errorMessage(e, 'It was not sent. Ask again.')); void client.invalidateQueries({ queryKey: KEY }); },
    }),
    cancel: useMutation({ mutationFn: (id: string) => harnessApi.cancelAsked(id), onSuccess: again }),
  };
}

/** Questions the Sky Shot builder is asked for at a time: one day. */
const SKY_SHOT_DAY = 7;
/** Starts what fills a game's days now, and says in one sentence what it did, also when its button is gone by then. */
export function useFillNow() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ key: game }: { key: string; name: string }): Promise<string> => {
      if (game === 'sky-shot') {
        await skyShotApi.askBuilder(SKY_SHOT_DAY);
        return `the builder writes ${SKY_SHOT_DAY} more questions. It starts within ten minutes.`;
      }
      const { built, ordered } = await harnessApi.buildDays(game);
      if (built.length) return `${built.length} new ${built.length === 1 ? 'day is' : 'days are'} in the game.`;
      return ordered ? 'it is being made. New days come in as soon as they are checked.' : 'no day could be added now. One may be in the making already, or nothing good enough was found. Click the game to see more.';
    },
    onSuccess: (says, { name }) => { toast.success(`${name}: ${says}`); void client.invalidateQueries({ queryKey: harnessKeys.all }); },
    onError: (e, { name }) => { toast.error(`${name}: ${errorMessage(e, 'it could not be started. Try again.')}`); },
  });
}
