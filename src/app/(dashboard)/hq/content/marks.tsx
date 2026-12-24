'use client';

import { useState } from 'react';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useHarnessMarks, useSetHarnessMark, useSettleHarnessMark } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HarnessItemMark, HarnessMarks, HarnessShelfItem } from '@/types';
import { errorMessage, Panel, Section } from '../hq-ui';

// Good or bad: the team's word on any question, puzzle or day, and what was said so far. One press saves; the reasons
// come after it.

export const REASONS = {
  good: { interesting: 'Interesting', level: 'Right level', fresh: 'A new idea' },
  bad: {
    easy: 'Too easy', hard: 'Too hard', boring: 'Boring', given_away: 'Gives the answer away', wrong: 'The answer is wrong',
    unclear: 'Confusing', language: 'Bad translation', repeat: 'Asked before',
  },
} satisfies HarnessMarks['reasons'];
const word = (mark: 'good' | 'bad', reason: string) => (REASONS[mark] as Record<string, string>)[reason] ?? reason;
/** Pure: "Tato: bad, too easy, boring. “A note”". */
export const said = (m: Pick<HarnessItemMark, 'mark' | 'reasons' | 'note' | 'by'>) =>
  `${m.by}: ${[m.mark, ...m.reasons.map((r) => word(m.mark, r).toLowerCase())].join(', ')}.${m.note ? ` “${m.note}”` : ''}`;

/**
 * Pure: the reader's own word. A list that was loading while it was saved still shows the old one, so the answer to the
 * save counts until the list brings a word given later (in another tab).
 */
export function newestMine(listed: readonly HarnessItemMark[], saved: readonly HarnessItemMark[] | undefined, savedAt: number): HarnessItemMark | undefined {
  const inList = listed.find((m) => m.mine);
  if (!saved) return inList;
  const answer = saved.find((m) => m.mine);
  return inList && Date.parse(inList.at) > (answer ? Date.parse(answer.at) : savedAt) ? inList : answer;
}

const CHIP = 'h-7 rounded-full border px-2.5 text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-brand';

export function MarkItem({ game, shelf, item, maker }: { game: string; shelf: string; item: HarnessShelfItem; /** Who makes this list, when the item does not say. */ maker: string }) {
  const save = useSetHarnessMark(game, shelf);
  const [note, setNote] = useState<string | null>(null);
  if (!item.marks) return null;
  const mine = newestMine(item.marks, save.data?.marks, save.submittedAt);
  const others = item.marks.filter((m) => !m.mine);
  const put = (mark: 'good' | 'bad' | null, reasons: string[] = [], text?: string) =>
    save.mutate(
      { itemId: item.id, mark, reasons, note: (text ?? mine?.note ?? '').trim(), title: item.title.slice(0, 600), lines: item.lines.slice(0, 60), tags: item.tags.slice(0, 20), madeBy: (item.madeBy || maker).slice(0, 160) },
      { onSuccess: () => { if (text !== undefined) setNote((now) => (now === null || now === text || text === '' ? null : now)); }, onError: (e) => toast.error(errorMessage(e, 'Could not save your mark')) }
    );
  const press = (mark: 'good' | 'bad') => put(mine?.mark === mark ? null : mark, [], '');
  const pressReason = (key: string, on: boolean) => {
    if (!mine) return;
    put(mine.mark, on ? mine.reasons.filter((r) => r !== key) : [...mine.reasons, key]);
    // Nobody can fix "bad translation" without knowing which of the twelve languages.
    if (key === 'language' && !on && note === null) setNote(mine.note);
  };
  const button = (mark: 'good' | 'bad') => {
    const on = mine?.mark === mark;
    const Icon = mark === 'good' ? ThumbsUp : ThumbsDown;
    return (
      <button
        type="button" aria-pressed={on} disabled={save.isPending} onClick={() => press(mark)}
        className={cn(
          'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-semibold focus-visible:outline-2 focus-visible:outline-brand',
          !on ? 'border-slate-200 bg-white text-slate-700 hover:border-slate-400' : mark === 'good' ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-red-600 bg-red-600 text-white'
        )}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden /> {mark === 'good' ? 'Good' : 'Bad'}
      </button>
    );
  };
  return (
    <div role="group" aria-label={item.title} className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {button('good')}
        {button('bad')}
        {mine && <span className="ml-1.5 text-[12px] text-slate-600">Why?</span>}
        {mine && Object.entries(REASONS[mine.mark]).map(([key, text]) => {
          const on = mine.reasons.includes(key);
          return (
            <button
              key={key} type="button" aria-pressed={on} disabled={save.isPending}
              onClick={() => pressReason(key, on)}
              className={cn(CHIP, on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400')}
            >
              {text}
            </button>
          );
        })}
        {mine && note === null && (
          <button type="button" onClick={() => setNote(mine.note)} className="ml-1 text-[12px] font-medium text-sky-700 hover:underline">{mine.note ? 'Change your note' : 'Add a note'}</button>
        )}
      </div>
      {mine && note !== null && (
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); put(mine.mark, mine.reasons, note); }}>
          <input
            autoFocus value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} aria-label="Your note" placeholder={mine.reasons.includes('language') ? 'Which language, and what should it say?' : 'What should be different?'}
            className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[13px] text-slate-900 outline-none placeholder:text-slate-500 focus:border-slate-500"
          />
          <Button size="sm" type="submit" disabled={save.isPending}>Save</Button>
          <Button size="sm" type="button" variant="outline" onClick={() => setNote(null)}>Cancel</Button>
        </form>
      )}
      {mine?.note && note === null && <p className="text-[13px] text-slate-700">Your note: {mine.note}</p>}
      {others.map((m) => <p key={m.by} className={cn('text-[13px]', m.mark === 'good' ? 'text-emerald-800' : 'text-red-700')}>{said(m)}</p>)}
    </div>
  );
}

const SHOWN = 5;
/** What the team said about one game: how each maker does, and the bad ones nobody has dealt with. */
export function TeamMarks({ game }: { game: string }) {
  const { data } = useHarnessMarks(game);
  const settle = useSettleHarnessMark();
  const [all, setAll] = useState(false);
  // A server without marks answers with an error: there is nothing to show then, and no buttons below.
  if (!data) return null;
  const shown = all ? data.marks : data.marks.slice(0, SHOWN);
  return (
    <Section title="What the team says" count={data.marks.length} countTone="attention" description="Press Good or Bad on anything below. The agents read the latest marks before they write or judge.">
      <Panel>
        {data.makers.length === 0 ? <p className="px-4 py-4 text-sm text-slate-600">Nothing is marked yet.</p> : (
          <ul className="divide-y divide-slate-100">
            {data.makers.map((m) => (
              <li key={m.madeBy} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-4 py-2.5 text-[13px]">
                <span className="font-semibold text-slate-950">{m.madeBy || 'Maker not known'}</span>
                <span className="tabular-nums text-emerald-700">{m.good} good</span>
                <span className="tabular-nums text-red-700">{m.bad} bad</span>
                {m.why.length > 0 && <span className="text-slate-700">Mostly: {m.why.slice(0, 3).map((w) => `${word('bad', w.reason).toLowerCase()} (${w.n})`).join(', ')}</span>}
              </li>
            ))}
          </ul>
        )}
        {shown.length > 0 && (
          <div className="border-t border-slate-200">
            <p className="bg-slate-50 px-4 py-2 text-[13px] font-semibold text-slate-900">Marked bad, still to be dealt with</p>
            <ul className="divide-y divide-slate-100">
              {shown.map((m) => (
                <li key={m.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-2.5">
                  <div className="min-w-0 flex-1 text-[13px]">
                    <p className="font-medium text-slate-950">{m.title || m.itemId}</p>
                    {m.lines.some((l) => l.mark === 'right') && <p className="text-emerald-800">{m.lines.filter((l) => l.mark === 'right').slice(0, 4).map((l) => l.text).join(', ')}</p>}
                    <p className="text-red-700">{said(m)}</p>
                  </div>
                  <Button size="sm" variant="outline" disabled={settle.isPending} onClick={() => settle.mutate(m.id, { onError: (e) => toast.error(errorMessage(e, 'Could not save it')) })}>Dealt with</Button>
                </li>
              ))}
            </ul>
            {data.marks.length > SHOWN && !all && <button type="button" onClick={() => setAll(true)} className="px-4 py-2.5 text-[13px] font-medium text-sky-700 hover:underline">Show all {data.marks.length}</button>}
          </div>
        )}
      </Panel>
    </Section>
  );
}

/** On the list of all games: where something marked bad still waits. */
export function MarkedBad({ names, onOpen }: { names: ReadonlyMap<string, string>; onOpen: (game: string) => void }) {
  const { data } = useHarnessMarks();
  const open = Object.entries(data?.open ?? {}).filter(([game]) => names.has(game)).sort((a, b) => b[1] - a[1]);
  if (open.length === 0) return null;
  return (
    <p className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700">
      <span className="font-semibold text-red-700">Marked bad by the team, still to be dealt with:</span>
      {open.map(([game, count]) => <button key={game} type="button" onClick={() => onOpen(game)} className="font-medium text-sky-700 hover:underline">{names.get(game)} ({count})</button>)}
    </p>
  );
}
