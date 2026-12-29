'use client';

import { useHarnessOutput } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HarnessOutputBoard } from '@/types';
import { Panel } from '../hq-ui';

// What stands still, one line each: the same that Telegram says. Red needs a hand now.

export function AlarmList({ alarms }: { alarms: HarnessOutputBoard['alarms'] }) {
  return (
    <Panel className="overflow-hidden" aria-label="What stands still">
      <ul className="divide-y divide-slate-100">
        {alarms.map((a) => (
          <li key={a.key} className="flex items-start gap-3 px-4 py-2.5 text-sm text-slate-800">
            <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', a.level === 'red' ? 'bg-red-500' : 'bg-slate-400')} aria-hidden />
            <span className="min-w-0">{a.text}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** A server from before this page has nothing to say, also when a newer one answered a moment ago. */
export const tooOld = (error: unknown) => (error as { status?: number } | null)?.status === 404;

/** What could not be asked is not "all is well". */
function NotKnown({ error }: { error: unknown }) {
  if (!error) return null;
  return <p role="alert" className="px-1 text-sm text-red-700">What stands still could not be read. It is asked again every five minutes.</p>;
}

/** Only there when something stands still, or when nobody knows. `only`: the kinds that belong to the page; Today has all of them in its own lines. */
export function StandsStill({ only }: { only?: RegExp } = {}) {
  const { data, error } = useHarnessOutput();
  if (tooOld(error)) return null;
  // An answer from before stays on the page, and so does the word that it is not today's.
  const alarms = data?.alarms.filter((a) => !only || only.test(a.key)) ?? [];
  return <><NotKnown error={error} />{alarms.length ? <AlarmList alarms={alarms} /> : null}</>;
}
