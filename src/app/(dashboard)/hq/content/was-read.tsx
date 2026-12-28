'use client';

import { useHarnessReads, useHqClock } from '@/hooks';
import { formatRelative, formatTbilisi, HQ_TIMEZONE } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessReadRow } from '@/types';
import { Panel } from '../hq-ui';
import { Fold } from './fold';

// How much of what players get a checker has really read, game by game. What could not be read is said, never shown as 0.

/** Pure: a share in whole percent. All of it only when nothing is left, and never 0 when something was read. */
export function share(n: number | null, of: number | null): string {
  if (n === null || of === null) return '';
  if (of === 0) return '100%';
  return `${n === of ? 100 : n === 0 ? 0 : Math.min(99, Math.max(1, Math.round((n / of) * 100)))}%`;
}

/** Pure: what is wrong first, then what has the most left to read. */
export const worstFirst = (rows: readonly HarnessReadRow[]): HarnessReadRow[] => {
  const left = (r: HarnessReadRow) => (r.live && r.english !== null ? 1 - r.english / r.live : 0);
  return [...rows].sort((a, b) => Number(b.bad) - Number(a.bad) || left(b) - left(a) || a.name.localeCompare(b.name));
};

/** A day alone, for people. */
const dayOf = (iso: string): string => new Intl.DateTimeFormat('en-GB', { timeZone: HQ_TIMEZONE, day: 'numeric', month: 'short' }).format(new Date(iso));

/** Pure: since when the oldest unread one waits, when the game is read again, and when all is read. */
export function nextWords(r: HarnessReadRow, now: number): string {
  if (r.why) return r.why;
  if (r.live === r.english) return r.languages === r.live ? 'All read' : 'All read in English';
  const oldest = r.oldest ? (r.unit === 'day' ? `First unread day: ${dayOf(r.oldest)}` : `Oldest waits since ${dayOf(r.oldest)}`) : '';
  const turn = r.turn ? `next reading ${Date.parse(r.turn) > now ? `roughly ${formatRelative(r.turn, now)}` : 'soon'}` : '';
  return [oldest, turn, r.doneBy ? `all in English by ${dayOf(r.doneBy)}` : 'too little read to say when all is'].filter(Boolean).join(', ');
}

export function ReadTable({ rows, now }: { rows: readonly HarnessReadRow[]; now: number }) {
  return (
    <Panel className="overflow-hidden">
      <ul className="divide-y divide-slate-100 md:hidden">
        {worstFirst(rows).map((r) => (
          <li key={r.key} className="px-4 py-2.5 text-[13px] text-slate-600">
            <p className="flex items-baseline justify-between gap-4 text-sm"><b className="font-semibold text-slate-950">{r.name}</b><span className="shrink-0 tabular-nums text-slate-950">{share(r.english, r.live) ? `${share(r.english, r.live)} read` : 'not known'}</span></p>
            <p className={cn(r.bad && 'text-red-700')}>{nextWords(r, now)}</p>
          </li>
        ))}
      </ul>
      <table className="hidden w-full text-left text-[13px] md:table">
        <thead>
          <tr className="border-b border-slate-100 text-xs text-slate-500">
            {['Game', 'In the game', 'English', 'Other languages', 'What was not read'].map((h, i) => <th key={h} scope="col" className={cn('px-4 py-2 font-medium', i > 0 && i < 4 && 'text-right')}>{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {worstFirst(rows).map((r) => (
            <tr key={r.key}>
              <th scope="row" className="px-4 py-2.5 text-sm font-semibold text-slate-950">{r.name}</th>
              <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{r.live === null ? 'not known' : `${r.live.toLocaleString('en-US')} ${r.unit}${r.live === 1 ? '' : 's'}`}</td>
              <td className="px-4 py-2.5 text-right tabular-nums text-slate-950">{share(r.english, r.live) || 'not known'}</td>
              <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{r.live === null ? 'not known' : share(r.languages, r.live) || 'nobody'}</td>
              <td className={cn('px-4 py-2.5', r.bad ? 'text-red-700' : 'text-slate-600')}>{nextWords(r, now)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

export function WasRead() {
  const { data, error } = useHarnessReads();
  const now = useHqClock(60_000).getTime();
  // An older server has no such page.
  if (!data && (!error || (error as { status?: number }).status === 404)) return null;
  return (
    <Fold title="What was read" says={!data ? 'It could not be counted' : error || data.old ? 'The last count failed, this is an older one' : 'How much of what players get a checker has read'}>
      {data ? <ReadTable rows={data.rows} now={now} /> : <p role="alert" className="text-sm text-red-700">How much was read could not be counted.</p>}
      {data && (error || data.old
        ? <p role="alert" className="mt-2 px-1 text-xs text-red-700">{data.old ? 'The last count failed.' : 'This page could not be loaded again.'} This one is from {formatTbilisi(data.at)}.</p>
        : <p className="mt-2 px-1 text-xs text-slate-500">Counted {formatTbilisi(data.at)}.</p>)}
    </Fold>
  );
}
