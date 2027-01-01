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

/** The id a copy of a bank question has in Kick Off's list: the server knows the question behind it. */
export const isKickOffCopy = (id: string | null | undefined): id is string => /^zq-[0-9a-f]{16}$/.test(id ?? '');
export const isQuestionId = (id: string | null | undefined): id is string => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id ?? '');
const failed = (error: unknown): string => (error instanceof Error && error.message ? error.message : 'It did not work.');
const keyOf = (id: string | null) => [...harnessKeys.all, 'question-by-hand', id] as const;

/** Whether a person took this question out, or may. Unknown while the server does not know the call. */
export const useQuestionByHand = (id: string | null) => useQuery({ queryKey: keyOf(id), queryFn: () => harnessApi.questionByHand(id!), enabled: id !== null, retry: false, staleTime: 0 });

/** A question with all its options, the right one marked, in one language. */
export interface Reads { title: string; options: Array<{ text: string; right: boolean }> }
const plain = (t: string) => t.trim().toLowerCase();
/** Pure: do players read the same question, option by option in any order? */
export const readsSame = (a: Reads, b: Reads): boolean => {
  const key = (r: Reads) => JSON.stringify([plain(r.title), ...r.options.map((o) => `${o.right ? '+' : '-'}${plain(o.text)}`).sort()]);
  return key(a) === key(b);
};
type Text = Record<string, string | undefined>;
interface Stored { prompt: Text; options: Array<{ text?: Text; is_correct?: boolean }> }
/** Pure: the stored question in a language, in English where it is not written in it. */
export const readIn = (q: Stored, lang: string): Reads => {
  const say = (t?: Text) => t?.[lang]?.trim() || t?.en || '';
  return { title: say(q.prompt), options: q.options.map((o) => ({ text: say(o.text), right: Boolean(o.is_correct) })) };
};
async function storedNow(id: string): Promise<Stored> {
  const q = await questionsService.getById(id);
  return { prompt: (q.prompt ?? {}) as Text, options: (q.payload as { options?: Stored['options'] } | null)?.options ?? [] };
}

const asOptions = (r: Reads) => r.options.map((o, i) => <span key={i} className={o.right ? 'font-semibold' : undefined}>{i > 0 && ' · '}{o.text}{o.right && ' (right)'}</span>);

/** Takes one question out of the games, and puts back exactly what this took out. Nothing at all while the server does not say that it can. */
export function TakeOut({ id, shown, lang, live = true, waits = false }: { /** Not in the game yet. */ waits?: boolean; id: string; /** Shown as in the game. What the list has as switched off is only put back here. */ live?: boolean; /** What the window above shows, in `lang`. */ shown: Reads; lang: string }) {
  const queryClient = useQueryClient();
  const { data, isFetching, isError, refetch } = useQuestionByHand(id);
  const now = useQuery({ queryKey: [...harnessKeys.all, 'question-reads-now', id, data?.version ?? ''], queryFn: () => storedNow(data!.id), enabled: data !== undefined, retry: 1, staleTime: 0 });
  // `out`: what the message is about. Somebody else may have turned it round since: then it is not said any more.
  const [word, setSaid] = useState<{ text: string; bad?: boolean; out?: boolean } | null>(null);
  const over = word !== null && word.out !== undefined && data !== undefined && word.out !== (data.status === 'archived');
  if (over) setSaid(null);
  const said = over ? null : word;
  const button = useRef<HTMLButtonElement>(null);
  const [acted, setActed] = useState(false);
  // One call at a time for a question, also after walking away from it and back.
  const mutationKey = [...keyOf(id), 'act'];
  const acting = useIsMutating({ mutationKey }) > 0;
  const settled = async () => { setActed(true); await refetch(); void queryClient.invalidateQueries({ queryKey: [...harnessKeys.all, 'made'] }); };
  const out = useMutation({
    mutationKey, mutationFn: () => harnessApi.takeQuestionOut(data!.id, data?.version), onMutate: () => setSaid(null),
    onSuccess: (is) => { queryClient.setQueryData(keyOf(id), is); setSaid({ text: 'It is out of the games.', out: true }); },
    onError: (e) => setSaid({ text: failed(e), bad: true }), onSettled: settled,
  });
  const back = useMutation({
    mutationKey, mutationFn: (removedAt: string) => harnessApi.undoTakeQuestionOut(data!.id, removedAt), onMutate: () => setSaid(null),
    onSuccess: ({ left }) => {
      queryClient.setQueryData<QuestionByHand>(keyOf(id), (was) => was && { ...was, status: 'published', can: true, why: null, taken: null });
      setSaid({ text: left ? `It is back, but ${left}.` : 'It is back in the games.', out: false });
    },
    onError: (e) => setSaid({ text: failed(e), bad: true }), onSettled: settled,
  });
  const busy = acting || isFetching || now.isFetching;
  // The pressed button is gone or was shut: the keyboard goes on from the one that took its place.
  useEffect(() => {
    if (acted && !busy && (document.activeElement === document.body || document.activeElement === null)) button.current?.focus();
  }, [acted, busy]);
  // A server from before the versions could take out a question that was corrected meanwhile: no button there.
  const copy = isKickOffCopy(id);
  const can = Boolean(data?.can && data.version && (!copy || (data.reads && data.copyOn)) && live);
  if (!data || (!can && !data.taken && !said)) return null;
  const spin = acting && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />;
  // Kick Off's players read its copy, everybody else the question.
  const reads = copy ? data.reads ?? null : now.data && now.isSuccess ? readIn(now.data, lang) : null;
  // The other games ask the question of the bank: when Kick Off's copy reads otherwise, taking it out takes out another text than the one above.
  const bank = copy && now.data && now.isSuccess ? readIn(now.data, 'en') : null;
  const other = bank && data.reads && !readsSame(bank, data.reads) ? bank : null;
  const changed = reads && !readsSame(reads, shown) ? reads : null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-y border-slate-100 py-2.5">
      {changed && <p className="w-full text-sm text-amber-900"><b className="font-semibold">It was corrected since.</b> Players read now: {changed.title} {asOptions(changed)}</p>}
      {other && can && <p className="w-full text-sm text-amber-900"><b className="font-semibold">The other games ask it differently.</b> There it reads: {other.title} {asOptions(other)}. This button takes out both.</p>}
      {(isError && !isFetching) || (can && now.isError && !now.isFetching) ? (
        <p className="text-sm text-slate-800">What is true now could not be loaded. <Button type="button" size="sm" variant="outline" className="ml-1" onClick={() => { void refetch(); void now.refetch(); }}>Try again</Button></p>
      ) : data.taken ? (
        <>
          <p className="text-sm text-slate-800"><b className="font-semibold text-red-700">Out of the games.</b> Taken out by {data.taken.by}, {formatTbilisi(data.taken.at)}.</p>
          <Button ref={button} type="button" size="sm" variant="outline" disabled={busy} onClick={() => back.mutate(data.taken!.at)}>{spin}Put it back</Button>
        </>
      ) : can && now.isSuccess && (
        <>
          <Button ref={button} type="button" size="sm" variant="outline" className="border-red-300 text-red-700 hover:bg-red-50 hover:text-red-800" disabled={busy} onClick={() => out.mutate()}>{spin}{other ? 'Take both out' : waits ? 'Stop this question' : 'Take it out of the games'}</Button>
          <p className="min-w-0 flex-1 basis-60 text-[13px] text-slate-600"><b className="font-semibold text-slate-900">Is it wrong?</b> {waits ? 'Stop it, and it does not go into the game.' : 'New games stop asking it. A game or a daily puzzle that is already made can still show it.'} You can put it back.</p>
        </>
      )}
      <p role="status" className={said ? `w-full text-[13px] ${said.bad ? 'text-red-700' : 'text-slate-700'}` : 'sr-only'}>{said?.text}</p>
    </div>
  );
}
