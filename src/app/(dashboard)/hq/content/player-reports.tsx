'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useHarnessAnswerChecks, useHarnessPlayerReports, useHarnessRefused, usePlayerReportFine, useSetHarnessMark } from '@/hooks';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessPlayerReports, HarnessReportedItem, HarnessReportedPage } from '@/types';
import { errorMessage, Panel, Section } from '../hq-ui';

// What players reported with the small flag in the games, one line per question, or per match or day where no question is
// known. The two checkers read it first; a person's word settles it: "It is fine" closes any line, "It is wrong" is the
// Bad mark of the game's own page.

const KIND: Record<string, string> = {
  answer_right: 'My answer was right', question_wrong: 'The question or answer is wrong', translation_wrong: 'Bad translation', picture_or_name_wrong: 'Wrong picture or name', other: 'Something else',
};
/** What an AI made of the words. Another one of a newer server is shown by its sentence alone. */
const ABOUT: Partial<Record<string, string>> = {
  fact_or_question_wrong: 'Something in the question is wrong', wrong_answer_accepted: 'A wrong answer was taken', answer_refused: 'A right answer was refused', translation: 'Bad translation',
  picture_or_name: 'Wrong picture or name', app_fault: 'The app did not work', unclear: 'Not clear', not_about_content: 'Not about the question',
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
  const wrong = useSetHarnessMark(item.game, item.shelf);
  const fine = usePlayerReportFine();
  const busy = wrong.isPending || fine.isPending;
  const failed = (e: unknown) => void toast.error(errorMessage(e, 'Could not save it'));
  const said = item.kinds.filter((k) => k !== 'strange');
  const callFine = () => fine.mutate({ game: item.game, shelf: item.shelf, itemId: item.itemId }, { onSuccess: onSettled });
  return (
    <li className="flex items-start gap-4 px-4 py-3 max-md:flex-col max-md:gap-2">
      <div className="min-w-0 flex-1 text-[13px] text-slate-600">
        <p className="text-sm font-semibold text-slate-950">{item.title}</p>
        <p className="mt-0.5">{name}.{said.length > 0 && ` Players said: ${said.map((k) => KIND[k] ?? k).join(', ')}`}</p>
        {item.kinds.includes('strange') && <p className="mt-0.5">Players answer it as if it were wrong{item.picked ? `: ${item.picked.right} of ${item.picked.all} chose our answer, ${item.picked.wrong} the same other one` : ''}.</p>}
        {(item.complaints ?? []).map((c, i) => (
          <p key={`${c.class} ${i}`} className={cn('mt-0.5 break-words', c.open ? 'text-slate-900' : 'text-slate-500')}>
            {ABOUT[c.class] && <span className="font-medium">{ABOUT[c.class]}{c.english && ': '}</span>}{c.english}{!c.open && ' (answered)'}
          </p>
        ))}
        {item.comments.map((c, i) => <p key={i} className="mt-0.5 break-words text-slate-900">“{c}”</p>)}
      </div>
      <div className="w-60 shrink-0 text-[13px] text-slate-600 max-md:w-auto">
        <p className={cn('font-medium', STATE[item.state].tone)}>{STATE[item.state].label}</p>
        {item.said && <p>{item.said}</p>}
        <p>{item.players > 0 && `${item.players === 1 ? '1 player' : `${item.players} players`}, `}last {formatTbilisi(item.lastAt)}</p>
      </div>
      <div className="flex w-48 shrink-0 justify-end gap-2 max-md:w-auto">
        {item.state !== 'fine' && <Button size="sm" variant="outline" disabled={busy} onClick={callFine}>{fine.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{item.out ? 'Done, keep it out' : 'It is fine'}</Button>}
        {item.canMark && item.state !== 'out' && !item.out && <Button size="sm" disabled={busy} onClick={() => wrong.mutate({ itemId: item.itemId, mark: 'bad', reasons: ['wrong'], title: item.title }, { onSuccess: onSettled, onError: failed })}>{wrong.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}It is wrong</Button>}
      </div>
    </li>
  );
}

export function PlayerReportsView({ data, list, page, onPage, stale, failed, onRetry, nameOf, onSettled }: {
  data: HarnessPlayerReports; list: HarnessReportedPage | undefined; page: number; onPage: (page: number) => void; stale: boolean; failed: boolean; onRetry?: () => void; nameOf: (game: string) => string; onSettled: () => void;
}) {
  const pages = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1;
  return (
    <Section title="Players say something is wrong" count={data.states.person ?? 0} countTone="attention"
      description="“It is wrong” marks it bad: some games then leave it out by themselves, in the others the team takes it out. “It is fine” closes it.">
      {data.on && data.words?.on && data.words.notAbout > 0 && <p className="text-[13px] text-slate-600">{data.words.notAbout === 1 ? '1 report' : `${data.words.notAbout} reports`} in 30 days {data.words.notAbout === 1 ? 'was' : 'were'} about luck, ratings or other players, not about a question. Two AIs agreed, and {data.words.notAbout === 1 ? 'it was' : 'they were'} closed.</p>}
      {data.on && data.words?.on && <p className="text-[13px] text-slate-600">Reading what players write cost ${(data.words.spentCents / 100).toFixed(2)} today, of at most ${(data.words.dayCents / 100).toFixed(2)}. The two checkers have their own money: ${(data.spentCents / 100).toFixed(2)} of ${(data.dayCents / 100).toFixed(2)}.{data.words.unread > 0 && ` ${data.words.unread} ${data.words.unread === 1 ? 'comment waits' : 'comments wait'} to be read.`}</p>}
      {!data.on && <p className="text-[13px] text-amber-800">The Report Reader is switched off: new reports are kept, but nobody reads them.</p>}
      <Panel>
        {!list ? (
          failed ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm text-amber-950">
              <span>The reports could not be loaded.</span>
              {onRetry && <Button size="sm" variant="outline" onClick={onRetry}>Try again</Button>}
            </div>
          ) : (
            <p role="status" className="px-4 py-4 text-sm text-slate-600">Loading…</p>
          )
        )
          : list.total === 0 ? <p className="px-4 py-4 text-sm text-slate-600">Nobody has reported anything yet.</p> : (
            <ul className={cn('divide-y divide-slate-100', stale && 'opacity-60')}>{list.items.map((i) => <Reported key={`${i.game} ${i.shelf} ${i.itemId}`} item={i} name={nameOf(i.game)} onSettled={onSettled} />)}</ul>
          )}
        {list && pages > 1 && (
          <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-4 py-2.5 text-[13px] text-slate-600">
            <span className="mr-auto">{list.total} reported, page {page + 1} of {pages}</span>
            <Button size="sm" variant="outline" disabled={stale || page === 0} onClick={() => onPage(page - 1)}>Previous</Button>
            <Button size="sm" variant="outline" disabled={stale || page + 1 >= pages} onClick={() => onPage(page + 1)}>Next</Button>
          </div>
        )}
      </Panel>
    </Section>
  );
}

/** Nothing while it loads and on a server that does not know reports yet: the page around it says what went wrong. `mode` lets Refused answers keep urgent/failed reports in sight and quiet ones in For the programmer. */
export function PlayerReports({ mode = 'all' }: { mode?: 'all' | 'urgent' | 'quiet' } = {}) {
  const { data, refetch } = useHarnessRefused();
  const checks = useHarnessAnswerChecks();
  const [page, setPage] = useState(0);
  const reports = data?.reports;
  const list = useHarnessPlayerReports(page, Boolean(reports));
  // What closed the last line of the last page leaves no such page.
  const last = list.data && !list.isPlaceholderData ? Math.max(0, Math.ceil(list.data.total / list.data.pageSize) - 1) : page;
  if (page > last) setPage(last);
  if (!reports) return null;
  const urgent = list.isError || (reports.states.person ?? 0) > 0;
  if (mode === 'urgent' && !urgent) return null;
  if (mode === 'quiet' && urgent) return null;
  const names = new Map(checks.data?.games.map((g) => [g.id, g.name]));
  return <PlayerReportsView data={reports} list={list.data} page={page} onPage={setPage} stale={list.isPlaceholderData} failed={list.isError} onRetry={() => void list.refetch()} nameOf={(game) => names.get(game) ?? game.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())} onSettled={() => { void refetch(); void list.refetch(); }} />;
}
