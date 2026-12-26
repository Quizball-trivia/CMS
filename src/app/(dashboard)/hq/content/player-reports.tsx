'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useHarnessAnswerChecks, useHarnessRefused, useSetHarnessMark } from '@/hooks';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessPlayerReports, HarnessReportedItem } from '@/types';
import { errorMessage, Panel, Section } from '../hq-ui';

// What players reported with the small flag in the games, one line per question. The two checkers read it first; a
// person's word (a Good or Bad mark, the same as on the game's own page) settles it.

const SHOWN = 8;
const KIND: Record<string, string> = {
  answer_right: 'My answer was right', question_wrong: 'The question or answer is wrong', translation_wrong: 'Bad translation', picture_or_name_wrong: 'Wrong picture or name', other: 'Something else',
};
const STATE: Record<HarnessReportedItem['state'], { label: string; tone: string }> = {
  person: { label: 'Waits for you', tone: 'text-amber-800' },
  waiting: { label: 'Not checked yet', tone: 'text-slate-900' },
  asked: { label: 'The checkers are reading it', tone: 'text-slate-900' },
  out: { label: 'Wrong, marked bad', tone: 'text-red-700' },
  fine: { label: 'Fine', tone: 'text-emerald-700' },
  gone: { label: 'No longer in the game', tone: 'text-slate-600' },
};

function Reported({ item, name, onSettled }: { item: HarnessReportedItem; name: string; onSettled: () => void }) {
  const save = useSetHarnessMark(item.game, item.shelf);
  const press = (mark: 'good' | 'bad') =>
    save.mutate({ itemId: item.itemId, mark, reasons: mark === 'bad' ? ['wrong'] : [], title: item.title }, { onSuccess: onSettled, onError: (e) => toast.error(errorMessage(e, 'Could not save it')) });
  // Without its text nobody can say what they are judging: it comes when the checkers get it.
  const can = item.title !== '' && item.state !== 'gone';
  return (
    <li className="flex items-start gap-4 px-4 py-3 max-md:flex-col max-md:gap-2">
      <div className="min-w-0 flex-1 text-[13px] text-slate-600">
        <p className="text-sm font-semibold text-slate-950">{item.title || 'Its text comes with the next check'}</p>
        <p className="mt-0.5">{name}. Players said: {item.kinds.map((k) => KIND[k] ?? k).join(', ')}</p>
        {item.comments.map((c, i) => <p key={i} className="mt-0.5 break-words text-slate-900">“{c}”</p>)}
      </div>
      <div className="w-60 shrink-0 text-[13px] text-slate-600 max-md:w-auto">
        <p className={cn('font-medium', STATE[item.state].tone)}>{STATE[item.state].label}</p>
        {item.said && <p>{item.said}</p>}
        <p>{item.players === 1 ? '1 player' : `${item.players} players`}, last {formatTbilisi(item.lastAt)}</p>
      </div>
      <div className="flex w-48 shrink-0 justify-end gap-2 max-md:w-auto">
        {can && item.state !== 'fine' && <Button size="sm" variant="outline" disabled={save.isPending} onClick={() => press('good')}>{save.isPending && save.variables.mark === 'good' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}It is fine</Button>}
        {can && item.state !== 'out' && <Button size="sm" disabled={save.isPending} onClick={() => press('bad')}>{save.isPending && save.variables.mark === 'bad' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}It is wrong</Button>}
      </div>
    </li>
  );
}

export function PlayerReportsView({ data, nameOf, onSettled }: { data: HarnessPlayerReports; nameOf: (game: string) => string; onSettled: () => void }) {
  const [all, setAll] = useState(false);
  const [loose, setLoose] = useState(false);
  const shown = all ? data.items : data.items.slice(0, SHOWN);
  return (
    <Section title="Players say something is wrong" count={data.states.person ?? 0} countTone="attention"
      description="“It is wrong” marks it bad: some games then leave it out by themselves, in the others the team takes it out. “It is fine” closes it.">
      {!data.on && <p className="text-[13px] text-amber-800">The Report Reader is switched off: new reports are kept, but nobody reads them.</p>}
      <Panel>
        {data.items.length === 0 ? <p className="px-4 py-4 text-sm text-slate-600">Nobody has reported a question yet.</p> : (
          <ul className="divide-y divide-slate-100">{shown.map((i) => <Reported key={`${i.game} ${i.shelf} ${i.itemId}`} item={i} name={nameOf(i.game)} onSettled={onSettled} />)}</ul>
        )}
        {data.items.length > SHOWN && !all && <button type="button" onClick={() => setAll(true)} className="px-4 py-2.5 text-[13px] font-medium text-sky-700 hover:underline">Show all {data.items.length}</button>}
      </Panel>
      {data.loose.length > 0 && (
        <div>
          <button type="button" aria-expanded={loose} onClick={() => setLoose(!loose)} className="text-[13px] font-medium text-sky-700 hover:underline">Reports about a whole game, without a question ({data.loose.length})</button>
          {loose && (
            <Panel className="mt-2">
              <ul className="divide-y divide-slate-100">
                {data.loose.map((l, i) => (
                  <li key={i} className="px-4 py-2.5 text-[13px] text-slate-600"><span className="font-medium text-slate-950">{nameOf(l.game)}</span>, {formatTbilisi(l.at)}: {KIND[l.kind] ?? l.kind}{(l.comment || l.typed) && <span className="break-words text-slate-900">. “{l.comment || l.typed}”</span>}</li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      )}
    </Section>
  );
}

/** Nothing while it loads and on a server that does not know reports yet: the page around it says what went wrong. */
export function PlayerReports() {
  const { data, refetch } = useHarnessRefused();
  const checks = useHarnessAnswerChecks();
  if (!data?.reports) return null;
  const names = new Map(checks.data?.games.map((g) => [g.id, g.name]));
  return <PlayerReportsView data={data.reports} nameOf={(game) => names.get(game) ?? game.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())} onSettled={() => void refetch()} />;
}
