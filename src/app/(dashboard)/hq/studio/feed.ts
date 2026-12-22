'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

// What the game pages tell the Studio (website, features/studio/protocol.ts).

export interface FeedFlow { id: string; name: string; kind: 'play' | 'screen'; group: string; note?: string; hint?: string; path: string }
export interface FeedGame { key: string; name: string; flows: FeedFlow[] }
type FeedMessage = { type: 'catalogue'; games: FeedGame[] } | { type: 'ready'; game: string; flow: string } | { type: 'action'; action: string } | { type: 'error'; message: string };

/** Hears one origin's game pages, and nothing else that posts to this window. */
export function useGameMessages(origin: string | null, on: (m: FeedMessage, from: MessageEventSource | null) => void) {
  useEffect(() => {
    if (!origin) return;
    const hear = (e: MessageEvent) => {
      if (e.origin === origin && (e.data as { source?: string } | null)?.source === 'qb-studio') on(e.data as FeedMessage, e.source);
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [origin, on]);
}

const LIST = 'quizball-studio-games';

/** The list from the last visit: shown until the copy sends today's. */
function lastList(origin: string | null): FeedGame[] | null {
  try {
    const kept = origin ? JSON.parse(localStorage.getItem(LIST) ?? 'null') as { origin: string; games: FeedGame[] } | null : null;
    return kept?.origin === origin && Array.isArray(kept?.games) ? kept.games : null;
  } catch { return null; }
}

/** Every game and screen of the copy. The hidden page behind it sends the list again after each edit. */
export function useCatalogue(origin: string | null): FeedGame[] | null {
  const [sent, setSent] = useState<{ origin: string | null; games: FeedGame[] } | null>(null);
  const hear = useCallback((m: FeedMessage) => { if (m.type === 'catalogue' && Array.isArray(m.games)) setSent({ origin, games: m.games }); }, [origin]);
  useGameMessages(origin, hear);
  const last = useMemo(() => lastList(origin), [origin]);
  useEffect(() => {
    if (!sent) return;
    try { localStorage.setItem(LIST, JSON.stringify(sent)); } catch { /* private window: no list next time */ }
  }, [sent]);
  return sent?.origin === origin ? sent!.games : last;
}
