import { useMemo } from 'react';
import { useHarnessFootballSummary } from '@/hooks';
import type { HarnessOverview } from '@/types';
import { shownGames } from './play';
import { jobsOf, settled } from './trouble';
import { useTeam } from './use-team';

/** The team and the games as the new pages show them: only games players can open, and only real trouble as trouble. */
export function useHq(data: HarnessOverview) {
  const all = useTeam(data);
  const check = useHarnessFootballSummary().data?.check;
  const team = useMemo(() => settled(all.team, check), [all.team, check]);
  const jobs = useMemo(() => jobsOf(check?.watch ?? [], all.team), [all.team, check]);
  const games = useMemo(() => shownGames(all.games), [all.games]);
  return { ...all, team, games, jobs, check };
}
