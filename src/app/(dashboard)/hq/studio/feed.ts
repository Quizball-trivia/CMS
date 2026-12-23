'use client';

import { useEffect, useMemo, useState } from 'react';
import type { StudioClient, StudioGame, StudioState } from '@/lib/studio-api';

// What the game pages tell the Studio (website, features/studio/protocol.ts).

export type GameMessage = { turn?: number } & ({ type: 'ready'; game: string; flow: string; locale?: string } | { type: 'spare' | 'opening' } | { type: 'action'; action: string } | { type: 'error'; message: string });

/** Hears one origin's game pages, and nothing else that posts to this window. */
export function useGameMessages(origin: string | null, on: (m: GameMessage, from: MessageEventSource | null) => void) {
  useEffect(() => {
    if (!origin) return;
    const hear = (e: MessageEvent) => {
      if (e.origin === origin && (e.data as { source?: string } | null)?.source === 'qb-studio') on(e.data as GameMessage, e.source);
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [origin, on]);
}

const LIST = 'quizball-studio-games';

/** The list from the last visit: shown until today's is here. */
function lastList(origin: string | null): StudioGame[] | null {
  try {
    const kept = origin ? JSON.parse(localStorage.getItem(LIST) ?? 'null') as { origin: string; games: StudioGame[] } | null : null;
    return kept?.origin === origin && Array.isArray(kept?.games) && kept.games.every((g) => g.version) ? kept.games : null;
  } catch { return null; }
}

/** Every game and screen of the copy, read again whenever the service says that they changed. */
export function useCatalogue(client: StudioClient, state: StudioState | null): { games: StudioGame[] | null; fresh: boolean } {
  const origin = state?.preview ?? null;
  const revision = state?.games ?? null;
  const [read, setRead] = useState<{ origin: string; revision: string; games: StudioGame[] } | null>(null);
  useEffect(() => {
    if (!origin || !revision) return;
    let gone = false;
    let again: ReturnType<typeof setTimeout>;
    const get = () => void client.games().then(({ games }) => {
      if (gone || !games) return;
      setRead({ origin, revision, games });
      try { localStorage.setItem(LIST, JSON.stringify({ origin, games })); } catch { /* private window: no list next time */ }
    }, () => { if (!gone) again = setTimeout(get, 3_000); });
    get();
    return () => { gone = true; clearTimeout(again); };
  }, [client, origin, revision]);
  const last = useMemo(() => lastList(origin), [origin]);
  return { games: read && read.origin === origin ? read.games : last, fresh: read?.origin === origin && read.revision === revision };
}
