import { useMemo } from 'react';
import { useHarnessAgentsWork, useHarnessFlow, useHarnessMakers, useHqClock } from '@/hooks';
import type { HarnessOverview } from '@/types';
import { teamOf } from './agents-team';

/** The server's word on what runs is good for this long. */
const FRESH_MS = 90_000;

/** Everybody who works on content, with what each does this minute. */
export function useTeam(data: HarnessOverview) {
  const flow = useHarnessFlow();
  const makers = useHarnessMakers();
  const work = useHarnessAgentsWork();
  const now = useHqClock(10_000).getTime();
  const fresh = Boolean(work.data) && now - work.dataUpdatedAt + (work.data?.ageMs ?? 0) < FRESH_MS;
  const team = useMemo(() => teamOf({ overview: data, flow: flow.data, makers: makers.data?.makers, work: work.data, fresh, now }), [data, flow.data, makers.data, work.data, fresh, now]);
  return { flow, makers, work, now, fresh, team, games: flow.data?.games ?? [], pending: [flow, makers, work].some((q) => q.isPending) };
}
