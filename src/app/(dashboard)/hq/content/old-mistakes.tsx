'use client';

import { toast } from 'sonner';
import { useChangeHurtDay, useHarnessHurtDays, useHqClock } from '@/hooks';
import { HQ_TIMEZONE } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessHurtBoard, HarnessHurtDay } from '@/types';
import { errorMessage, Panel, Section } from '../hq-ui';

// Days that are stored but not played yet, and that today's facts say are wrong. A game that could not be looked at is said.

const dayWords = (day: string): string => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${day}T00:00:00Z`));
const STATE: Record<HarnessHurtDay['state'], string> = { found: '', asked: 'Being made again', done: 'Made again', person: 'Needs a person', gone: '' };

const LATE_MS = 48 * 3_600_000;
/** Pure: every game was looked at, lately, in full, and the last look of each worked. Only then does an empty list say something. */
export const allLooked = (b: Pick<HarnessHurtBoard, 'games'>, now: number): boolean => b.games.length > 0 && b.games.every((g) => g.lookedAt && !g.failed && !g.unseen && now - Date.parse(g.lookedAt) < LATE_MS);

/** Pure: what was looked at, the longest ago first, and what was not. */
export function lookedWords(b: Pick<HarnessHurtBoard, 'games' | 'without'>): string {
  const seen = b.games.filter((g) => g.lookedAt);
  const first = seen.map((g) => g.lookedAt!).sort()[0];
  const at = first && new Intl.DateTimeFormat('en-GB', { timeZone: HQ_TIMEZONE, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(first));
  const names = (games: HarnessHurtBoard['games']) => games.map((g) => g.label).join(', ');
  const failed = b.games.filter((g) => g.failed);
  const never = b.games.filter((g) => !g.lookedAt && !g.failed);
  return [
    seen.length ? `${seen.reduce((n, g) => n + g.days, 0)} days looked at, the oldest look ${at}.` : 'No day looked at yet.',
    failed.length ? `The last look failed: ${names(failed)}.` : '', never.length && seen.length ? `Not looked at yet: ${names(never)}.` : '',
    ...seen.filter((g) => g.unseen).map((g) => `${g.label}: ${g.unseen} ${g.unseen === 1 ? 'puzzle' : 'puzzles'} could not be compared in full.`),
    b.without.length ? `No such check for ${b.without.join(', ')}.` : '',
  ].filter(Boolean).join(' ');
}

const REMAKES_OFF_REASON = 'Remakes are switched off (hurt.auto is off).';

function HurtDay({ d, auto }: { d: HarnessHurtDay; auto: boolean }) {
  const change = useChangeHurtDay();
  const what = d.canUndo ? 'undo' : 'remake';
  const remakeOff = !d.canUndo && d.canRemake && !auto;
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3" aria-label={`${d.label}, ${d.day}`}>
      <div className="min-w-[16rem] flex-1 text-[13px]">
        <p className="text-sm font-semibold text-slate-950">
          {d.label}, {dayWords(d.day)}
          {STATE[d.state] && <span className={cn('ml-2 text-[13px] font-medium', d.state === 'person' ? 'text-red-700' : 'text-slate-600')}>{STATE[d.state]}</span>}
        </p>
        <ul className={cn('mt-0.5 space-y-0.5', d.state === 'done' ? 'text-slate-500' : 'text-slate-700')}>{d.what.map((w) => <li key={w}>{w}</li>)}</ul>
        {d.note && d.state !== 'done' && <p className="mt-0.5 text-slate-500">{d.note}</p>}
      </div>
      {(d.canRemake || d.canUndo) && (
        <div className="flex flex-col items-end gap-1">
          <button
            type="button"
            disabled={change.isPending || remakeOff}
            title={remakeOff ? REMAKES_OFF_REASON : undefined}
            onClick={() => change.mutate({ day: d, what }, { onSuccess: () => toast.success(d.canUndo ? 'The old day is back.' : 'Asked. It changes only once a new day is made and read.'), onError: (e) => toast.error(errorMessage(e, d.canUndo ? 'It could not be put back.' : 'It could not be asked for.')) })}
            className="inline-flex h-8 items-center rounded-lg border border-slate-300 bg-white px-3 text-[13px] font-medium text-slate-900 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {d.canUndo ? 'Undo' : 'Make again'}
          </button>
          {remakeOff && <span className="text-[11px] text-slate-500">{REMAKES_OFF_REASON}</span>}
        </div>
      )}
    </li>
  );
}

export function OldMistakes() {
  const { data, error } = useHarnessHurtDays();
  const now = useHqClock(60_000).getTime();
  // An older server has no such page.
  if (!data && (!error || (error as { status?: number }).status === 404)) return null;
  return (
    <Section title="Old mistakes in stored days" description="Days still to come that today’s facts say are wrong. Today never changes. Tomorrow changes only while that is switched on, and until three hours before it opens.">
      {!data ? (
        <p role="alert" className="text-sm text-red-700">These days could not be loaded.</p>
      ) : (
        <>
          {error && <p role="alert" className="mb-2 text-sm text-red-700">These days could not be loaded again. This is the list from before.</p>}
          {data.days.length > 0 && <Panel className="overflow-hidden"><ul className="divide-y divide-slate-100">{data.days.map((d) => <HurtDay key={`${d.game}-${d.day}-${d.version}`} d={d} auto={data.auto} />)}</ul></Panel>}
          <p className="mt-2 px-1 text-xs text-slate-500">{data.more > 0 ? `${data.more} more are not shown. ` : ''}{data.days.length === 0 && !error && allLooked(data, now) ? 'Nothing wrong found. ' : ''}{lookedWords(data)}</p>
        </>
      )}
    </Section>
  );
}
