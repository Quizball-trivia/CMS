'use client';

import { useHarnessOutput, useHqClock } from '@/hooks';
import { formatRelative, formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessOutput, HarnessOutputBoard } from '@/types';
import { Panel, Section } from '../hq-ui';

// What really came out, game by game: a stored day, a live question, an added answer. Telegram says the same alarms.

const LOOK: Record<HarnessOutput['state'], { word: string; dot: string; text: string; place: number }> = {
  stopped: { word: 'Nothing comes', dot: 'bg-red-500', text: 'text-red-700', place: 0 },
  person: { word: 'Waits for a person', dot: 'bg-amber-500', text: 'text-amber-800', place: 1 },
  ok: { word: 'Works', dot: 'bg-emerald-500', text: 'text-slate-600', place: 2 },
  full: { word: 'Nothing needed', dot: 'bg-emerald-500', text: 'text-slate-600', place: 3 },
  off: { word: 'Switched off', dot: 'bg-slate-300', text: 'text-slate-500', place: 4 },
};

/** Pure: the worst first, then the one that has waited longest. */
export const inOrder = (outputs: readonly HarnessOutput[]): HarnessOutput[] =>
  [...outputs].sort((a, b) => LOOK[a.state].place - LOOK[b.state].place || (a.lastAt ?? '').localeCompare(b.lastAt ?? ''));

/** Pure: how much is there of how much is wanted. */
export const stockOf = (o: HarnessOutput): string =>
  o.want !== null && o.have !== null ? `${o.have} of ${o.want} ${o.unit[1]}` : o.waiting > 0 ? `${o.waiting} on the way` : '';

export function AlarmList({ alarms }: { alarms: HarnessOutputBoard['alarms'] }) {
  return (
    <Panel className="overflow-hidden" aria-label="What stands still">
      <ul className="divide-y divide-slate-100">
        {alarms.map((a) => (
          <li key={a.key} className="flex items-start gap-3 px-4 py-2.5 text-sm text-slate-800">
            <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', a.level === 'red' ? 'bg-red-500' : 'bg-amber-500')} aria-hidden />
            <span className="min-w-0">{a.text}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** What could not be asked is not "all is well". A server from before this page has nothing to say. */
function NotKnown({ error }: { error: unknown }) {
  if (!error || (error as { status?: number }).status === 404) return null;
  return <p role="alert" className="px-1 text-sm text-red-700">What stands still could not be read. It is asked again every five minutes.</p>;
}

/** Only there when something stands still, or when nobody knows. */
export function StandsStill() {
  const { data, error } = useHarnessOutput();
  // An answer from before stays on the page, and so does the word that it is not today's.
  return <><NotKnown error={error} />{data?.alarms.length ? <AlarmList alarms={data.alarms} /> : null}</>;
}

/** Pure: whether every game's new days take the newest list of names, in one line. */
export function listWords(lists: HarnessOutputBoard['lists']): string {
  const wrong = [...new Set(lists.games.filter((g) => g.wrong).map((g) => g.name))];
  if (wrong.length) return `New days are still made with an old list of names: ${wrong.join(', ')}.`;
  const older = lists.games.reduce((n, g) => n + g.days, 0);
  return `New days use the newest list of names in every game.${older ? ` ${older} stored ${older === 1 ? 'day keeps its' : 'days keep their'} older one.` : ''}`;
}

export function OutputTable({ outputs, now }: { outputs: readonly HarnessOutput[]; now: number }) {
  return (
    <Panel className="overflow-hidden">
      <ul className="divide-y divide-slate-100">
        {inOrder(outputs).map((o) => (
          <li key={o.key} className="flex flex-wrap items-center gap-x-4 gap-y-0.5 px-4 py-2.5 text-[13px]">
            <span className="w-44 shrink-0 truncate text-sm font-semibold text-slate-950">{o.name}</span>
            <span className={cn('flex min-w-0 flex-1 items-center gap-2', LOOK[o.state].text)}>
              <span className={cn('h-2 w-2 shrink-0 rounded-full', LOOK[o.state].dot)} aria-hidden />
              <span className="min-w-0">{o.why || LOOK[o.state].word}</span>
            </span>
            <span className="w-32 shrink-0 tabular-nums text-slate-600">{stockOf(o)}</span>
            <span className="w-32 shrink-0 text-right text-slate-500" title={o.lastAt ? formatTbilisi(o.lastAt) : undefined}>{o.lastAt ? formatRelative(o.lastAt, now) : 'never'}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function CameOut() {
  const { data } = useHarnessOutput();
  const now = useHqClock(60_000).getTime();
  if (!data) return null;
  return (
    <Section title="Last new one" description="When something new last went into each game.">
      <OutputTable outputs={data.outputs} now={now} />
      <p className="mt-2 px-1 text-xs text-slate-500">{listWords(data.lists)}</p>
    </Section>
  );
}
