'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/providers';
import { errorMessage } from '../hq-ui';

const statusOf = (e: unknown) => (e as { status?: number } | null)?.status;

/**
 * A page of an editor: what waits there, and one decision at a time. Nothing is kept from before: the buttons stay shut until
 * the list after a decision is there. A right that was taken is noticed at the next click, and the menu follows.
 */
export function useEditorPage<T, V>(name: string, read: () => Promise<T>, decide: (v: V) => Promise<unknown>, undo: (id: string) => Promise<unknown>) {
  const client = useQueryClient();
  const { refreshEditor } = useAuth();
  const key = ['hq', 'editor', name] as const;
  const page = useQuery({
    queryKey: key,
    queryFn: () => read().catch((e: unknown) => { if (statusOf(e) === 403) void refreshEditor?.(); throw e; }),
    staleTime: 0, gcTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: true, retry: (n, e) => statusOf(e) !== 403 && n < 1,
  });
  const after = {
    onError: (e: unknown) => void toast.error(errorMessage(e, 'That could not be saved')),
    // The one that is decided goes, the next comes, and the numbers in the menu follow.
    onSettled: async () => { await Promise.all([client.refetchQueries({ queryKey: key, exact: true }), refreshEditor?.()]); },
  };
  const deciding = useMutation({ mutationFn: decide, ...after });
  const undoing = useMutation({ mutationFn: undo, ...after });
  return { page, decide: deciding, undo: undoing, busy: deciding.isPending || undoing.isPending };
}
