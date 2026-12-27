'use client';

import { useHarnessReads, useHqClock } from '@/hooks';
import { formatRelative, formatTbilisi, HQ_TIMEZONE } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessReadRow } from '@/types';
import { Panel, Section } from '../hq-ui';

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

/** Pure: when the oldest unread one has its turn, and when all is read. */
export function nextWords(r: HarnessReadRow, now: number): string {
  if (r.why) return r.why;
  if (r.live === r.english) return 'All read';
  const oldest = r.oldest ? (r.unit === 'day' ? `First unread day: ${dayOf(r.oldest)}` : `Oldest waits since ${dayOf(r.oldest)}`) : '';
  const turn = r.turn ? `its turn ${Date.parse(r.turn) > now ? formatRelative(r.turn, now) : 'now'}` : '';
  return [oldest, turn, r.doneBy ? `all by ${dayOf(r.doneBy)}` : 'nothing read this week'].filter(Boolean).join(', ');
}

export function ReadTable({ rows, now }: { rows: readonly HarnessReadRow[]; now: number }) {
  return (
    <Panel className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-[13px]">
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
    <Section title="What was read" description="How much of what players get a checker has read.">
      {data ? <ReadTable rows={data.rows} now={now} /> : <p role="alert" className="text-sm text-red-700">How much was read could not be counted.</p>}
      {data && <p className="mt-2 px-1 text-xs text-slate-500">Counted {formatTbilisi(data.at)}.</p>}
    </Section>
  );
}
