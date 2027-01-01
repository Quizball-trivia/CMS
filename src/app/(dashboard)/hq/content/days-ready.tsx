'use client';

import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { useHarnessGameLines } from '@/hooks';
import type { HarnessRunwayRow } from '@/types';
import { LoadErrorState, Panel } from '../hq-ui';
import { Calendars, DaysTop } from './all-games';
import { Fold } from './fold';
import { runningOut, shortDay, some } from './numbers';
import { isShown, playName } from './play';
import { Library } from './runway';
import { useDesk } from './use-desk';

/** HQ → Content → Days ready, at the top: the same calendars as on Games, and the library Sky Shot takes its days from. */
export function DaysReady({ rows, onOpen, children }: { rows: readonly HarnessRunwayRow[]; onOpen: (game: string) => void; /** More closed lines under the calendars. */ children?: ReactNode }) {
  const { data, error, refetch } = useHarnessGameLines();
  const desk = useDesk().data;
  const sky = rows.find((r) => r.library);
  const ends = rows.filter((r) => isShown(r.key) && r.limitedBy !== 'content' && r.daysLeft <= 60);
  return (
    <div className="space-y-6">
      {!data ? (
        error ? <LoadErrorState error={error} fallback="The days could not be loaded" onRetry={() => void refetch()} /> : <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />Loading…</p>
      ) : (
        <section aria-labelledby="days-ready" className="space-y-3">
          <DaysTop id="days-ready" list={runningOut(data.games, desk)} known={Boolean(desk)} about="A daily game needs a new puzzle every day, and should have 30 days ready. This page shows how many each game has." />
          <Calendars games={data.games} desk={desk} onOpen={onOpen} />
          {ends.map((r) => <p key={r.key} className="text-[13px] text-slate-700">{playName({ key: r.key, name: r.label })} stops{r.calendarEnds ? ` after ${shortDay(r.calendarEnds)}` : ' on a fixed day'} unless a programmer sets a later one. HQ cannot do that.</p>)}
        </section>
      )}
      {children || sky?.library ? <Panel className="overflow-hidden">{sky?.library && <Fold title="Sky Shot questions" says={`${some(sky.library.unused, 'more question')} ready for later days`}><div className="sm:[&>div]:pl-0"><Library library={sky.library} /></div></Fold>}{children}</Panel> : null}
    </div>
  );
}
