'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { harnessKeys } from '@/hooks/use-harness';
import { harnessApi } from '@/lib/harness-api';
import { formatTbilisi } from '@/lib/hq-time';

export const isQuestionId = (id: string | null | undefined): id is string => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id ?? '');
const failed = (error: unknown): string => (error instanceof Error && error.message ? error.message : 'It did not work. Try again.');

/** Takes one question out of the games, and puts back exactly what this took out. Nothing at all while the server does not say that it can. */
export function TakeOut({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const key = [...harnessKeys.all, 'question-by-hand', id] as const;
  const { data, isFetching, refetch } = useQuery({ queryKey: key, queryFn: () => harnessApi.questionByHand(id), retry: false, staleTime: 0 });
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const settled = async () => { await refetch(); void queryClient.invalidateQueries({ queryKey: [...harnessKeys.all, 'made'] }); };
  const out = useMutation({
    mutationFn: () => harnessApi.takeQuestionOut(id),
    onMutate: () => setSaid(null), onError: (e) => setSaid({ text: failed(e), bad: true }), onSettled: settled,
  });
  const back = useMutation({
    mutationFn: (removedAt: string) => harnessApi.undoTakeQuestionOut(id, removedAt),
    onMutate: () => setSaid(null), onSuccess: ({ left }) => setSaid({ text: left ? `It is back, but ${left}.` : 'It is back in the games.' }), onError: (e) => setSaid({ text: failed(e), bad: true }), onSettled: settled,
  });
  if (!data || (!data.can && !data.taken && !said)) return null;
  const busy = out.isPending || back.isPending || isFetching;
  const spin = (out.isPending || back.isPending) && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-100 pt-3">
      {data.taken ? (
        <>
          <p className="text-sm text-slate-800"><b className="font-semibold text-red-700">Out of the games.</b> Taken out by {data.taken.by}, {formatTbilisi(data.taken.at)}.</p>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => back.mutate(data.taken!.at)}>{spin}Put it back</Button>
        </>
      ) : data.can && (
        <>
          <Button type="button" size="sm" variant="outline" className="border-red-300 text-red-700 hover:bg-red-50 hover:text-red-800" disabled={busy} onClick={() => out.mutate()}>{spin}Take it out</Button>
          <p className="min-w-0 flex-1 basis-60 text-[13px] text-slate-600">For a wrong question. New games stop asking it. A game or a daily puzzle that is already made can still show it.</p>
        </>
      )}
      {said && <p role={said.bad ? 'alert' : 'status'} className={said.bad ? 'w-full text-[13px] text-red-700' : 'w-full text-[13px] text-slate-700'}>{said.text}</p>}
    </div>
  );
}
