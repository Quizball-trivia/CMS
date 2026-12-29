import { useMemo } from 'react';
import { useHarnessFootball, useHarnessFootballSummary, useHarnessGameLines, useHarnessMade, useHarnessRefused, useQuestionChecker } from '@/hooks';
import { formatRelative } from '@/lib/hq-time';
import { missingAnswers } from './faults';
import { shownGames } from './play';
import { useDesk } from './use-desk';
import type { useHq } from './use-hq';
import { wayOf, type WayInput } from './way-plan';

/** The six steps of a game (null: of all games), from everything HQ knows this minute. */
export function useWay({ team, now }: Pick<ReturnType<typeof useHq>, 'team' | 'now'>, game: WayInput['game']) {
  const made = useHarnessMade(game ? { game: game.key } : {}).data?.pages[0] ?? null;
  const football = useHarnessFootballSummary().data ?? null;
  // Only Tic Tac Toe has its missing right answers counted.
  const missing = missingAnswers(useHarnessFootball(game?.key === 'football-grid').data ?? null);
  const refused = useHarnessRefused().data ?? null;
  const checker = useQuestionChecker().data ?? null;
  const desk = useDesk().data;
  const games = useHarnessGameLines().data?.games;
  const lines = useMemo(() => games && shownGames(games), [games]);
  return { made, football, refused, checker, desk, missing, steps: wayOf({ team, game, desk, lines, made, football, refused: refused?.days ?? null, checker, ago: (iso) => formatRelative(iso, now) }) };
}
