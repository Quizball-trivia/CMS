'use client';

import { toast } from 'sonner';
import { useChangeHurtDay, useHarnessHurtDays } from '@/hooks';
import { HQ_TIMEZONE } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessHurtBoard, HarnessHurtDay } from '@/types';
import { errorMessage, Panel, Section } from '../hq-ui';

// Days that are stored but not played yet, and that today's facts say are wrong. A game that could not be looked at is said.

const dayWords = (day: string): string => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${day}T00:00:00Z`));
const STATE: Record<HarnessHurtDay['state'], string> = { found: '', asked: 'Being made again', done: 'Made again', person: 'Needs a person', gone: '' };

/** Pure: what was looked at last night, and what was not. */
export function lookedWords(b: Pick<HarnessHurtBoard, 'games' | 'without'>): string {
  const seen = b.games.filter((g) => g.lookedAt);
  const last = seen.map((g) => g.lookedAt!).sort().at(-1);
  const at = last && new Intl.DateTimeFormat('en-GB', { timeZone: HQ_TIMEZONE, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(last));
  const names = (games: HarnessHurtBoard['games']) => games.map((g) => g.label).join(', ');
  const failed = b.games.filter((g) => g.failed);
  const never = b.games.filter((g) => !g.lookedAt && !g.failed);
  return [
    seen.length ? `${seen.reduce((n, g) => n + g.days, 0)} days looked at, last ${at}.` : 'No day looked at yet.',
    failed.length ? `The last look failed: ${names(failed)}.` : '', never.length && seen.length ? `Not looked at yet: ${names(never)}.` : '',
    b.without.length ? `No such check for ${b.without.join(', ')}.` : '',
  ].filter(Boolean).join(' ');
}

function HurtDay({ d }: { d: HarnessHurtDay }) {
  const change = useChangeHurtDay();
  const what = d.canUndo ? 'undo' : 'remake';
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
        <button
          type="button"
          disabled={change.isPending}
          onClick={() => change.mutate({ day: d, what }, { onSuccess: () => toast.success(d.canUndo ? 'The old day is back.' : 'It is made again and read first. That takes a few hours.'), onError: (e) => toast.error(errorMessage(e)) })}
          className="inline-flex h-8 items-center rounded-lg border border-slate-300 bg-white px-3 text-[13px] font-medium text-slate-900 transition hover:bg-slate-50 disabled:opacity-50"
        >
          {d.canUndo ? 'Undo' : 'Make again'}
        </button>
      )}
    </li>
  );
}

export function OldMistakes() {
  const { data, error } = useHarnessHurtDays();
  // An older server has no such page.
  if (!data && (!error || (error as { status?: number }).status === 404)) return null;
  return (
    <Section title="Old mistakes in stored days" description="Days still to come that today’s facts say are wrong. Today and tomorrow never change.">
      {!data ? (
        <p role="alert" className="text-sm text-red-700">These days could not be loaded.</p>
      ) : (
        <>
          {data.days.length > 0 && <Panel className="overflow-hidden"><ul className="divide-y divide-slate-100">{data.days.map((d) => <HurtDay key={`${d.game}-${d.day}-${d.version}`} d={d} />)}</ul></Panel>}
          <p className="mt-2 px-1 text-xs text-slate-500">{data.days.length === 0 && data.games.some((g) => g.lookedAt) ? 'Nothing wrong found. ' : ''}{lookedWords(data)}</p>
        </>
      )}
    </Section>
  );
}
