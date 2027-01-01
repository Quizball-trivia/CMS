'use client';

import { useHarnessOutput, useHqClock } from '@/hooks';
import { formatRelative, formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessOutput, HarnessOutputBoard } from '@/types';
import { Panel } from '../hq-ui';
import { Fold } from './fold';
import { tooOld } from './stands-still';

// What really came out, game by game: a stored day, a live question, an added answer. The alarms are in stands-still.tsx.

const LOOK: Record<HarnessOutput['state'], { word: string; dot: string; text: string; place: number }> = {
  missing: { word: 'A day is missing', dot: 'bg-red-500', text: 'text-red-700', place: 0 },
  stopped: { word: 'Nothing comes', dot: 'bg-red-500', text: 'text-red-700', place: 0 },
  person: { word: 'Waits for a person', dot: 'bg-slate-400', text: 'text-slate-900', place: 1 },
  ok: { word: 'Works', dot: 'bg-emerald-500', text: 'text-slate-600', place: 2 },
  full: { word: 'Nothing needed', dot: 'bg-emerald-500', text: 'text-slate-600', place: 3 },
  seen: { word: 'Nobody set how many', dot: 'bg-slate-300', text: 'text-slate-500', place: 4 },
  off: { word: 'Switched off', dot: 'bg-slate-300', text: 'text-slate-500', place: 5 },
};

/** Pure: the worst first, then the one that has waited longest. */
export const inOrder = (outputs: readonly HarnessOutput[]): HarnessOutput[] =>
  [...outputs].sort((a, b) => LOOK[a.state].place - LOOK[b.state].place || (a.lastAt ?? '').localeCompare(b.lastAt ?? ''));

/** Pure: how much is there of how much is wanted. */
export const stockOf = (o: HarnessOutput): string =>
  o.want !== null && o.have !== null ? `${o.have} of ${o.want} ${o.unit[1]}` : o.waiting > 0 ? `${o.waiting} on the way` : '';

/** Pure: whether every game's new days take the newest list of names, in one line. */
export function listWords(lists: HarnessOutputBoard['lists']): string {
  if (lists.lacks) return `No list of names is complete for ${lists.lacks.games.join(', ')}. ${lists.lacks.list ? 'Their new days stay on the one before.' : 'They get no new days.'}`;
  const wrong = [...new Set(lists.games.filter((g) => g.wrong).map((g) => g.name))];
  if (wrong.length) return `New days are still made with an old list of names: ${wrong.join(', ')}.`;
  const byHand = [...new Set(lists.games.filter((g) => g.byHand).map((g) => g.name))];
  if (byHand.length) return `A newer list of names is ready for ${byHand.join(', ')}. A person has to move it.`;
  if (lists.unfinished) return 'A newer list of names is loaded but not in use yet. New days stay on the one before.';
  if (!lists.games.length) return 'Which list of names the games use is not known.';
  const older = lists.games.reduce((n, g) => n + g.days, 0);
  return `New days use the newest list of names in every game.${older ? ` ${older} stored ${older === 1 ? 'day keeps its' : 'days keep their'} older one.` : ''}`;
}

/** Pure: the accounts that are empty while nothing waits for them, in one line. The others are alarms. */
export function restWords(seats: HarnessOutputBoard['seats']): string {
  return seats.filter((s) => s.state === 'empty' && s.waiting === 0).map((s) => `AI account ${s.name} is empty${s.backAt ? ` until ${formatTbilisi(s.backAt)}` : ''}. Nothing waits for it.`).join(' ');
}

export function OutputTable({ outputs, now }: { outputs: readonly HarnessOutput[]; now: number }) {
  return (
    <Panel className="overflow-hidden">
      <ul className="divide-y divide-slate-100">
        {inOrder(outputs).map((o) => (
          <li key={o.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-0.5 px-4 py-2.5 text-[13px] sm:grid-cols-[11rem_minmax(0,1fr)_8rem_6rem]">
            <span className="text-sm font-semibold text-slate-950 sm:truncate">{o.name}</span>
            <span className="text-right text-slate-600 sm:order-last" title={o.lastAt ? formatTbilisi(o.lastAt) : undefined}>{o.lastAt ? formatRelative(o.lastAt, now) : 'never'}</span>
            <span className={cn('flex min-w-0 items-baseline gap-2', LOOK[o.state].text)}>
              <span className={cn('h-2 w-2 shrink-0 rounded-full', LOOK[o.state].dot)} aria-hidden />
              <span className="min-w-0">{o.why || LOOK[o.state].word}</span>
            </span>
            <span className="text-right tabular-nums text-slate-600 sm:text-left">{stockOf(o)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Pure: how many of them bring something, for the closed line. */
export function outputWords(outputs: readonly HarnessOutput[]): string {
  const stands = outputs.filter((o) => o.state === 'missing' || o.state === 'stopped');
  if (stands.length === 0) return 'Nothing stands still';
  return stands.length === 1 ? `${stands[0]!.name} stands still` : `${stands.length} of ${outputs.length} stand still`;
}

/** One closed line on the page of all games. Not there on a server from before. */
export function CameOut() {
  const { data, error } = useHarnessOutput();
  const now = useHqClock(60_000).getTime();
  if (!data || tooOld(error)) return null;
  return (
    <Fold title="Last new one" says={`When something new last went into each game. ${outputWords(data.outputs)}`}>
      <OutputTable outputs={data.outputs} now={now} />
      <p className="mt-2 px-1 text-xs text-slate-600">{[listWords(data.lists), restWords(data.seats), `Counted ${formatTbilisi(data.countedAt)}.`].filter(Boolean).join(' ')}</p>
    </Fold>
  );
}
