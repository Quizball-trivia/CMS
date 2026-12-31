'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useKickOffCopies, useKickOffCopyList, useSetHarnessPolicy } from '@/hooks';
import { harnessApi } from '@/lib/harness-api';
import { formatTbilisi } from '@/lib/hq-time';
import { kickOffApi } from '@/lib/kick-off-api';
import { cn } from '@/lib/utils';
import type { KickOffCopies as Board, KickOffCopy, KickOffCopyFound, KickOffCopyMode, KickOffCopyPair, KickOffCopyProtection, KickOffCopyText } from '@/types';
import { errorMessage, Panel } from '../hq-ui';
import { Fold } from './fold';
import { useFocusBack } from './focus-back';
import { LANGUAGES } from './plain';
import type { Reads } from './take-out';

// Kick Off plays its own copy of each question of the bank. A program compares them, and here is what it found: which copies
// should go out, which ones two checkers read first, and its switch. A copy can be kept or taken out by hand.

const KINDS: ReadonlyArray<{ key: KickOffCopyFound; label: string; goes: boolean }> = [
  { key: 'gone', label: 'Question deleted', goes: true },
  { key: 'off', label: 'Question out of the games', goes: true },
  { key: 'answer', label: 'Another answer is right', goes: true },
  { key: 'wording', label: 'Right answer written differently', goes: false },
  { key: 'texts', label: 'Other words', goes: false },
  { key: 'unclear', label: 'Could not be compared', goes: false },
];
/** Not under HQ's own key: every change in HQ reads all of that again, and what somebody decides about must not move. */
const KEPT = ['kick-off-copy-open'] as const;
const goesOut = (found: string) => KINDS.some((k) => k.key === found && k.goes);
const num = (n: number) => n.toLocaleString('en-US');
const copies = (n: number) => `${num(n)} ${n === 1 ? 'copy' : 'copies'}`;

/** Pure: how many should go out, how many the daily check reads, how many a person kept, and how many there are of each kind. */
export function tally(b: Pick<Board, 'counts'>) {
  const sum = (which: (c: Board['counts'][number]) => boolean) => b.counts.filter(which).reduce((n, c) => n + c.n, 0);
  return {
    out: sum((c) => goesOut(c.found) && !c.kept && !c.ask), kept: sum((c) => goesOut(c.found) && c.kept), check: sum((c) => KINDS.some((k) => k.key === c.found && (!k.goes || (c.ask === true && !c.kept)))),
    kinds: KINDS.flatMap((k) => { const n = sum((c) => c.found === k.key); return n > 0 ? [{ ...k, n }] : []; }),
  };
}

/** Pure: the line on the closed block. */
export function shortWords(b: Board): string {
  if (b.stopped && b.mode === 'off') return 'It stopped itself: too many copies should go out at once';
  if (!b.walk) return b.mode === 'off' ? 'Off. Nothing was counted yet' : 'Nothing counted yet';
  const t = tally(b);
  return `${b.counting ? 'Still counting. So far: ' : ''}${num(t.out)} should go out, ${num(t.check)} for the daily check${b.mode === 'off' ? '. It is off now' : ''}`;
}

const MODES: ReadonlyArray<{ key: KickOffCopyMode; label: string }> = [{ key: 'off', label: 'Off' }, { key: 'dry', label: 'Only make a list' }, { key: 'on', label: 'On' }];
/** Pure: what it does now. */
export function modeWords(mode: KickOffCopyMode, most: number): string {
  if (mode === 'on') return `Copies that should go out leave Kick Off by themselves, at most ${num(most)} in 24 hours. The others stay. The daily check, while it is on, can read a few of them first each day.`;
  return mode === 'dry' ? 'It compares and makes the list below. No copy goes out by itself.' : 'It compares nothing now. The list below is from its last look.';
}

export function KickOffCopies() {
  const { data, error } = useKickOffCopies();
  // An older server has no such page.
  if (!data && (!error || (error as { status?: number }).status === 404)) return null;
  return (
    <Panel className="overflow-hidden">
      <Fold title="Copies in Kick Off that no longer fit their question" says={data ? <span className={cn(data.stopped && data.mode === 'off' && 'font-medium text-red-700')}>{shortWords(data)}</span> : <span className="text-red-700">Could not be loaded</span>}>
        {data ? <Inside b={data} old={Boolean(error)} /> : <p role="alert" className="text-sm text-red-700">These copies could not be loaded.</p>}
      </Fold>
    </Panel>
  );
}

function Inside({ b, old }: { b: Board; old: boolean }) {
  const t = tally(b);
  const [picked, setPicked] = useState<KickOffCopyFound | null>(null);
  const kind = t.kinds.find((k) => k.key === picked) ?? t.kinds[0];
  return (
    <div className="space-y-4 text-sm text-slate-800">
      {old && <p role="alert" className="text-red-700">It could not be loaded again. These are the numbers from before.</p>}
      <p>Kick Off plays its own copy of each question. When the question changes, the copy can stay behind.</p>
      {b.stopped && b.mode === 'off' && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-900">
          More than {num(b.most)} copies should go out in 24 hours, so it stopped itself. Read the list first. If you switch it on again too soon, it can stop again.
        </p>
      )}
      <Switch b={b} out={t.out} />
      <div>
        <p className="font-medium text-slate-950">{!b.walk ? 'Nothing counted yet.' : `${b.says.replace(/\d{4,}/g, (n) => num(Number(n)))}.`}{b.walk && b.markedAt && <span className="font-normal text-slate-600"> Last look {formatTbilisi(b.markedAt)}.</span>}</p>
        {b.walk && (
          <dl className="mt-2 grid gap-2 sm:grid-cols-3">
            <Count n={t.out} label="should go out" note={b.mode === 'on' ? 'They go by themselves, step by step' : 'They stay while this is not On'} tone={t.out > 0} />
            <Count n={b.off24} label="went out by themselves" note="In the last 24 hours" />
            <Count n={t.check} label="for the daily check" note={b.mode === 'on' ? 'They stay in the game meanwhile' : 'It can read them first only when this is On'} />
          </dl>
        )}
        {t.kept > 0 && <p className="mt-2 text-[13px] text-slate-600">{copies(t.kept)} would go out, but a person kept {t.kept === 1 ? 'it' : 'them'}.</p>}
      </div>
      {t.kinds.length > 0 && kind ? (
        <div className="space-y-3">
          <div role="group" aria-label="Which copies" className="flex flex-wrap gap-1.5">
            {t.kinds.map((k) => (
              <button key={k.key} type="button" aria-pressed={k.key === kind.key} onClick={() => setPicked(k.key)} className={cn('min-h-9 rounded-full border px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', k.key === kind.key ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100')}>
                {k.label} <span className="tabular-nums opacity-75">{num(k.n)}</span>
              </button>
            ))}
          </div>
          <List key={kind.key} found={kind.key} may={b.can?.decide ?? false} />
        </div>
      ) : b.walk && !b.counting && <p>Every copy fits its question.</p>}
    </div>
  );
}

function Count({ n, label, note, tone }: { n: number; label: string; note: string; tone?: boolean }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
      <dt className="sr-only">{label}</dt>
      <dd><b className={cn('text-lg font-semibold tabular-nums', tone ? 'text-red-700' : 'text-slate-950')}>{num(n)}</b> <span aria-hidden>{label}</span><span className="block text-[13px] text-slate-600">{note}</span></dd>
    </div>
  );
}

function Switch({ b, out }: { b: Board; out: number }) {
  const change = useSetHarnessPolicy();
  const focusBack = useFocusBack();
  const [asking, setAsking] = useState(false);
  const may = b.can?.switch ?? false;
  const set = (mode: KickOffCopyMode) => change.mutate({ key: 'copies.mode', value: mode }, {
    onSuccess: () => toast.success(`Copies in Kick Off: ${MODES.find((m) => m.key === mode)!.label.toLowerCase()}`),
    onError: (e) => toast.error(errorMessage(e, 'Only a founder can change this.')),
  });
  return (
    <div>
      <div role="group" aria-label="What it does" className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-white p-1 sm:inline-grid sm:min-w-[26rem]">
        {MODES.map((m) => (
          <button key={m.key} type="button" aria-pressed={m.key === b.mode} disabled={change.isPending || !may} onClick={() => { if (m.key !== b.mode) { if (m.key === 'on') setAsking(true); else set(m.key); } }}
            className={cn('min-h-10 rounded-md px-2 text-[13px] font-medium leading-tight focus-visible:outline-2 focus-visible:outline-brand disabled:cursor-not-allowed', m.key === b.mode ? '' : !may && 'opacity-50', m.key === b.mode ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100')}>
            {m.label}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[13px] text-slate-600">{modeWords(b.mode, b.most)} Only a founder can change this.</p>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent {...focusBack}>
          <DialogHeader>
            <DialogTitle>Switch it on?</DialogTitle>
            <DialogDescription className="text-slate-700">
              {b.counting ? 'It has not looked at every copy yet. ' : out > 0 ? `${copies(out)} should go out now. ` : ''}Such copies leave Kick Off by themselves, at most {num(b.most)} in 24 hours. The question itself does not change, and the copies people kept stay.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAsking(false)}>Cancel</Button>
            <Button onClick={() => { setAsking(false); set('on'); }}>Switch it on</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function List({ found, may }: { found: KickOffCopyFound; may: boolean }) {
  const list = useKickOffCopyList(found);
  const rows = list.data?.pages.flatMap((p) => p.copies) ?? [];
  if (list.isLoading) return <p className="flex items-center gap-2 text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />Loading the list</p>;
  if (rows.length === 0) return <p className={list.error ? 'text-red-700' : 'text-slate-600'} role={list.error ? 'alert' : undefined}>{list.error ? 'The list could not be loaded.' : 'None left.'}</p>;
  return (
    <>
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">{rows.map((c) => <Copy key={c.id} c={c} may={may} />)}</ul>
      {list.error && <p role="alert" className="text-red-700">The rest could not be loaded.</p>}
      {list.hasNextPage && <Button type="button" size="sm" variant="outline" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{list.isFetchingNextPage && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}Show more</Button>}
    </>
  );
}

function Copy({ c, may }: { c: KickOffCopy; may: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 px-3.5 py-3 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
        <span className="min-w-0 flex-1">
          <span className="block break-words font-medium text-slate-950">{c.question}</span>
          <span className="mt-0.5 block break-words text-[13px] text-slate-600">{whyWords(c)}{c.kept ? ' A person kept it.' : c.ask && goesOut(c.found) && ' It was marked Good once, but it may have changed since: the daily check reads it first.'}</span>
        </span>
        <ChevronDown className={cn('mt-0.5 h-4 w-4 shrink-0 text-slate-500 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && <Both c={c} may={may} />}
    </li>
  );
}

const languageOf = (code: string) => LANGUAGES.find((l) => l.code === code)?.label ?? code;
/** Pure: how the copy differs, in a sentence. The server says it in English already, but languages by their short names. */
export function whyWords(c: Pick<KickOffCopy, 'found' | 'says' | 'languages'>): string {
  if (c.found === 'texts') {
    const names = c.languages.map(languageOf);
    return names.length > 3 ? `It reads differently in ${names.length} languages.` : `It reads differently in ${names.join(names.length === 2 ? ' and ' : ', ')}.`;
  }
  const says = (c.says ?? '').trim();
  return says ? `${says.replace(/[.]$/, '')}.` : '';
}

/** Pure: a version in one language. What is not written in it is said, not shown in English: that is the difference. A number stands as its one right answer. */
export const versionIn = (q: KickOffCopyText & Partial<Pick<KickOffCopyPair['copy'], 'value' | 'unit'>>, lang: string): Reads => {
  const say = (t?: Record<string, string | undefined>) => t?.[lang]?.trim() || '(not written)';
  const number = q.value === null || q.value === undefined ? [] : [{ text: `${q.value} ${q.unit?.[lang] ?? q.unit?.en ?? ''}`.trim(), right: true }];
  return { title: say(q.prompt), options: q.options.length > 0 ? q.options.map((o) => ({ text: say(o.text), right: o.right })) : number };
};

function Version({ title, reads, other, missing }: { title: string; reads: Reads | null; /** What stands on the other side: what differs from it is marked. */ other: Reads | null; missing: string }) {
  const same = (a: string, b: string | undefined) => b !== undefined && a.trim() === b.trim();
  const mark = 'rounded-sm bg-amber-100 box-decoration-clone px-0.5';
  return (
    <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-3">
      <h4 className="text-[13px] font-semibold text-slate-600">{title}</h4>
      {!reads ? <p className="mt-1 text-slate-700">{missing}</p> : (
        <>
          <p className="mt-1 break-words font-medium text-slate-950"><span className={other && !same(reads.title, other.title) ? mark : undefined}>{reads.title}</span></p>
          <ul className="mt-2 space-y-1">
            {reads.options.map((o, i) => {
              const there = other?.options.find((x) => same(o.text, x.text));
              return (
                <li key={i} className={cn('flex gap-1.5 break-words', o.right ? 'font-semibold text-emerald-800' : 'text-slate-700')}>
                  {o.right ? <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <span className="w-4 shrink-0" aria-hidden />}
                  <span className="min-w-0"><span className={other && (!there || there.right !== o.right) ? mark : undefined}>{o.text}</span>{o.right && <span className="font-normal"> (right answer)</span>}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

function Both({ c, may }: { c: KickOffCopy; may: boolean }) {
  // Read once when it is opened and then only when somebody presses for it: what is decided about is what stands here.
  const both = useQuery({ queryKey: [...KEPT, 'kick-off-copy', c.id], queryFn: () => harnessApi.kickOffCopy(c.id), staleTime: Infinity, gcTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const languages = c.languages.length > 0 ? c.languages : ['en'];
  const [lang, setLang] = useState(languages.includes('en') ? 'en' : languages[0]!);
  const pair = both.data;
  const [bank, copy] = [pair?.bank ? versionIn(pair.bank, lang) : null, pair ? versionIn(pair.copy, lang) : null];
  return (
    <div className="space-y-3 border-t border-slate-100 bg-slate-50 px-3.5 py-3">
      {languages.length > 1 && (
        <div role="group" aria-label="Language" className="flex flex-wrap gap-1">
          {languages.map((l) => <button key={l} type="button" aria-pressed={l === lang} onClick={() => setLang(l)} className={cn('min-h-8 rounded-md px-2.5 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', l === lang ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-100')}>{languageOf(l)}</button>)}
        </div>
      )}
      {both.isFetching ? <p className="flex items-center gap-2 text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />Loading both</p>
        : both.isError || !pair ? <p role="alert" className="text-red-700">{(both.error as { status?: number } | null)?.status === 404 ? 'This copy is no longer in Kick Off’s list.' : 'The two could not be loaded.'} <Button type="button" size="sm" variant="outline" className="ml-1" onClick={() => void both.refetch()}>Try again</Button></p>
          : (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                <Version title="The question" reads={bank} other={copy} missing="It was deleted." />
                <Version title="Its copy in Kick Off" reads={copy} other={bank} missing="" />
              </div>
              {/* A new version is a new decision. */}
              <Decide key={`${pair.hash}-${pair.revision}`} c={c} pair={pair} may={may} reload={() => void both.refetch()} />
            </>
          )}
    </div>
  );
}

/** Pure: what keeps a copy in the game, and whose word that is. */
export const protectionWords = (p: KickOffCopyProtection): string =>
  `${p.how === 'kept' ? `${p.by} kept it` : p.how === 'good' ? `${p.by} marked it Good` : `${p.by} decided before that it stays`}. If it is rewritten, it is looked at anew.`;

function Decide({ c, pair, may, reload }: { c: KickOffCopy; pair: KickOffCopyPair; may: boolean; reload: () => void }) {
  // What was done here since it was opened. What the list says comes only with the next look of the program. `out`: the change that took it out.
  const [kept, setKept] = useState(pair.kept);
  const [safe, setSafe] = useState(pair.protection);
  const [turned, setTurned] = useState<{ on: boolean; revision: string | undefined; already: boolean } | null>(null);
  const [bad, setBad] = useState<{ text: string; stale: boolean } | null>(null);
  const failed = (e: unknown) => setBad({ text: errorMessage(e, 'It did not work.'), stale: (e as { status?: number }).status === 409 });
  const keep = useMutation({ mutationFn: (on: boolean) => harnessApi.keepKickOffCopy(c.id, pair.hash, on), onMutate: () => setBad(null), onSuccess: (r, on) => { setKept(on); setSafe(r.protection); }, onError: failed });
  const turn = useMutation({
    // Always the version on the screen, and the last change this page knows of: anything else the server refuses.
    mutationFn: (on: boolean) => kickOffApi.setEnabled(c.id, on, pair.hash, turned?.revision ?? pair.revision),
    onMutate: () => setBad(null), // Only a change the server calls its own can be turned back: an older one does not say whose it was.
    onSuccess: (r, on) => setTurned({ on, revision: r.changed === true ? r.revision : undefined, already: r.changed === false }), onError: failed,
  });
  const busy = keep.isPending || turn.isPending;
  const shut = busy || !may || bad?.stale === true;
  const spin = <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />;
  const live = turned ? turned.on : pair.enabled;
  const canKeep = goesOut(c.found) && !kept && live && !turned;
  const said = turned?.already ? (turned.on ? 'Somebody put it back already.' : 'Somebody took it out already.') : turned?.on === false ? 'It is out of Kick Off. New matches do not ask it.' : turned?.on ? 'It is back in Kick Off as you see it here. If it is rewritten, it is looked at anew.'
    : !live ? 'It is out of Kick Off already.' : safe ? protectionWords(safe) : kept ? 'It is kept as you see it here. If it is rewritten, it is looked at anew.'
      : !may ? 'Only the HQ team can decide here.' : pair.bank ? 'Take it out: only Kick Off stops asking it. The question itself stays as it is.' : 'Take it out: Kick Off stops asking it.';
  return (
    <div className="flex flex-wrap items-center gap-2">
      {canKeep && <Button type="button" size="sm" variant="outline" disabled={shut} onClick={() => keep.mutate(true)}>{keep.isPending && spin}Keep it</Button>}
      {kept && live && !turned && <Button type="button" size="sm" variant="outline" disabled={shut} onClick={() => keep.mutate(false)}>{keep.isPending && spin}Do not keep it</Button>}
      {live && !turned && <Button type="button" size="sm" variant="outline" className="border-red-300 text-red-700 hover:bg-red-50 hover:text-red-800" disabled={shut} onClick={() => turn.mutate(false)}>{turn.isPending && spin}Take it out</Button>}
      {turned?.on === false && !turned.already && turned.revision && <Button type="button" size="sm" variant="outline" disabled={shut} onClick={() => turn.mutate(true)}>{turn.isPending && spin}Put it back</Button>}
      {bad?.stale && <Button type="button" size="sm" variant="outline" onClick={reload}>Load it again</Button>}
      <p role="status" className={cn('min-w-0 flex-1 basis-full text-[13px] sm:basis-60', bad ? 'text-red-700' : 'text-slate-600')}>{bad?.text ?? said}</p>
    </div>
  );
}
