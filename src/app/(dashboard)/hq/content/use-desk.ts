import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { harnessKeys } from '@/hooks/use-harness';
import { harnessApi } from '@/lib/harness-api';
import { skyShotApi } from '@/lib/sky-shot-api';
import type { AskContentBody, AskedContent } from '@/types';

const KEY = [...harnessKeys.all, 'desk'] as const;
export const isRunning = (a: Pick<AskedContent, 'status'>): boolean => a.status === 'planned' || a.status === 'writing';

/** What can be asked for in every game, and what was asked for. What is on its way moves by itself. */
export const useDesk = () => useQuery({ queryKey: KEY, queryFn: () => harnessApi.desk(), staleTime: 30_000, retry: 1, refetchInterval: (q) => (q.state.data?.asked.some(isRunning) ? 30_000 : false) });
export const useAskCategories = (order: 'kick-off' | 'quiz' | null) => useQuery({ queryKey: [...KEY, 'categories', order], queryFn: () => harnessApi.askCategories(order!), enabled: order !== null, staleTime: 5 * 60_000 });

export function useAskForContent() {
  const client = useQueryClient();
  const again = () => Promise.all([client.invalidateQueries({ queryKey: KEY }), client.invalidateQueries({ queryKey: [...harnessKeys.all, 'countries'] })]);
  return {
    ask: useMutation({ mutationFn: (body: AskContentBody) => harnessApi.askForContent(body), onSuccess: again }),
    cancel: useMutation({ mutationFn: (id: string) => harnessApi.cancelAsked(id), onSuccess: again }),
  };
}

/** Questions the Sky Shot builder is asked for at a time: one day. */
const SKY_SHOT_DAY = 7;
/** Starts what fills a game's days now, and says in one sentence what it did. */
export function useFillNow() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (game: string): Promise<string> => {
      if (game === 'sky-shot') {
        await skyShotApi.askBuilder(SKY_SHOT_DAY);
        return `The builder writes ${SKY_SHOT_DAY} more questions. It starts within ten minutes.`;
      }
      const { built, ordered } = await harnessApi.buildDays(game);
      if (built.length) return `${built.length} new ${built.length === 1 ? 'day is' : 'days are'} in the game.`;
      return ordered ? 'It is being made. New days come in as soon as they are checked.' : 'Nothing to add now: all its days are there, or it is already being made.';
    },
    onSuccess: () => client.invalidateQueries({ queryKey: harnessKeys.all }),
  });
}
