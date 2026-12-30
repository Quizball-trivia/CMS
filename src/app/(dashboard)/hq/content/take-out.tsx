'use client';

import { useEffect, useRef, useState } from 'react';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { harnessKeys } from '@/hooks/use-harness';
import { harnessApi } from '@/lib/harness-api';
import { formatTbilisi } from '@/lib/hq-time';
import { questionsService } from '@/services/questions.service';
import type { QuestionByHand } from '@/types';

export const isQuestionId = (id: string | null | undefined): id is string => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id ?? '');
const failed = (error: unknown): string => (error instanceof Error && error.message ? error.message : 'It did not work.');
const keyOf = (id: string | null) => [...harnessKeys.all, 'question-by-hand', id] as const;

/** Whether a person took this question out, or may. Unknown while the server does not know the call. */
export const useQuestionByHand = (id: string | null) => useQuery({ queryKey: keyOf(id), queryFn: () => harnessApi.questionByHand(id!), enabled: id !== null, retry: false, staleTime: 0 });

/** The question and its right answer as players read them now: it may have been corrected since it was written. */
interface Reads { title: string; right: string }
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
async function readsNow(id: string): Promise<Reads | null> {
  const q = await questionsService.getById(id);
  const options = (q.payload as { options?: Array<{ text?: { en?: string }; is_correct?: boolean }> } | null)?.options ?? [];
  return { title: q.prompt?.en ?? '', right: options.find((o) => o.is_correct)?.text?.en ?? '' };
}

/** Takes one question out of the games, and puts back exactly what this took out. Nothing at all while the server does not say that it can. */
export function TakeOut({ id, shown }: { id: string; /** What the window above shows. */ shown: Reads }) {
  const queryClient = useQueryClient();
  const { data, isFetching, isError, refetch } = useQuestionByHand(id);
  const now = useQuery({ queryKey: [...harnessKeys.all, 'question-reads-now', id], queryFn: () => readsNow(id), enabled: data !== undefined, retry: 1, staleTime: 0 });
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [acted, setActed] = useState(false);
  // One call at a time for a question, also after walking away from it and back.
  const mutationKey = [...keyOf(id), 'act'];
  const acting = useIsMutating({ mutationKey }) > 0;
  const settled = async () => { setActed(true); await refetch(); void queryClient.invalidateQueries({ queryKey: [...harnessKeys.all, 'made'] }); };
  const out = useMutation({
    mutationKey, mutationFn: () => harnessApi.takeQuestionOut(id), onMutate: () => setSaid(null),
    onSuccess: (is) => { queryClient.setQueryData(keyOf(id), is); setSaid({ text: 'It is out of the games.' }); },
    onError: (e) => setSaid({ text: failed(e), bad: true }), onSettled: settled,
  });
  const back = useMutation({
    mutationKey, mutationFn: (removedAt: string) => harnessApi.undoTakeQuestionOut(id, removedAt), onMutate: () => setSaid(null),
    onSuccess: ({ left }) => {
      queryClient.setQueryData<QuestionByHand>(keyOf(id), (was) => was && { ...was, status: 'published', can: true, why: null, taken: null });
      setSaid({ text: left ? `It is back, but ${left}.` : 'It is back in the games.' });
    },
    onError: (e) => setSaid({ text: failed(e), bad: true }), onSettled: settled,
  });
  const busy = acting || isFetching;
  // The pressed button is gone or was shut: the keyboard goes on from the one that took its place.
  useEffect(() => {
    if (acted && !busy && (document.activeElement === document.body || document.activeElement === null)) button.current?.focus();
  }, [acted, busy]);
  if (!data || (!data.can && !data.taken && !said)) return null;
  const spin = acting && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />;
  const changed = now.data && (!same(now.data.title, shown.title) || !same(now.data.right, shown.right)) ? now.data : null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-100 pt-3">
      {changed && <p className="w-full text-sm text-amber-900"><b className="font-semibold">It was corrected since.</b> Players read now: {changed.title} <span className="whitespace-nowrap">Right answer: {changed.right}</span></p>}
      {(isError && !isFetching) || (data.can && now.isError && !now.isFetching) ? (
        <p className="text-sm text-slate-800">What is true now could not be loaded. <Button type="button" size="sm" variant="outline" className="ml-1" onClick={() => { void refetch(); void now.refetch(); }}>Try again</Button></p>
      ) : data.taken ? (
        <>
          <p className="text-sm text-slate-800"><b className="font-semibold text-red-700">Out of the games.</b> Taken out by {data.taken.by}, {formatTbilisi(data.taken.at)}.</p>
          <Button ref={button} type="button" size="sm" variant="outline" disabled={busy} onClick={() => back.mutate(data.taken!.at)}>{spin}Put it back</Button>
        </>
      ) : data.can && now.data && (
        <>
          <Button ref={button} type="button" size="sm" variant="outline" className="border-red-300 text-red-700 hover:bg-red-50 hover:text-red-800" disabled={busy} onClick={() => out.mutate()}>{spin}Take it out</Button>
          <p className="min-w-0 flex-1 basis-60 text-[13px] text-slate-600">For a wrong question. New games stop asking it. A game or a daily puzzle that is already made can still show it.</p>
        </>
      )}
      <p role="status" className={said ? `w-full text-[13px] ${said.bad ? 'text-red-700' : 'text-slate-700'}` : 'sr-only'}>{said?.text}</p>
    </div>
  );
}
