'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { STUDIO_URL, studioClient, type StudioMessage, type StudioState } from '@/lib/studio-api';

const NONE: StudioMessage[] = [];

/** The Studio as this page sees it: its state, and the open game's chat, both kept up to date by the service. */
export function useStudio(as: string | null, game: string) {
  const client = useMemo(() => studioClient(as), [as]);
  const [state, setState] = useState<StudioState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  /** Why the open chat cannot be read. It is still tried every few seconds. */
  const [unread, setUnread] = useState<string | null>(null);
  const [chats, setChats] = useState<Record<string, StudioMessage[]>>({});
  /** The chats that were read. Of another one only what was just said may be here. */
  const [known, setKnown] = useState<Record<string, true>>({});
  // What was heard while a chat was being read is newer than what was read.
  const heard = useRef(new Map<string, StudioMessage>());

  const connected = state !== null && problem === null;
  useEffect(() => {
    if (!STUDIO_URL) return;
    return client.listen((e) => {
      if (e.type === 'state') return setState(e.state);
      heard.current.set(e.message.id, e.message);
      setChats((c) => {
        const list = c[e.game] ?? [];
        return { ...c, [e.game]: list.some((m) => m.id === e.message.id) ? list.map((m) => (m.id === e.message.id ? e.message : m)) : [...list, e.message] };
      });
    }, setProblem, (why) => {
      // Whoever may no longer come in does not keep what was on the page either.
      setRefused(why);
      setState(null);
      setChats({});
      setKnown({});
    });
  }, [client]);
  // Read again after a lost connection too: what was said meanwhile was not heard.
  useEffect(() => {
    if (!connected) return;
    let gone = false;
    let again: ReturnType<typeof setTimeout>;
    let failed = 0;
    const read = () => {
      heard.current.clear();
      client.messages(game).then((messages) => {
        if (gone) return;
        setUnread(null);
        setKnown((k) => ({ ...k, [game]: true }));
        const ids = new Set(messages.map((m) => m.id));
        setChats((c) => ({ ...c, [game]: [...messages.map((m) => heard.current.get(m.id) ?? m), ...(c[game] ?? []).filter((m) => !ids.has(m.id) && heard.current.has(m.id))] }));
      }, (e: Error) => {
        if (gone) return;
        if (++failed >= 3) setUnread(`This chat could not be opened: ${e.message}`);
        again = setTimeout(read, 3_000);
      });
    };
    read();
    return () => { gone = true; clearTimeout(again); setUnread(null); };
  }, [connected, client, game]);

  return { client, state, problem, refused, messages: chats[game] ?? NONE, loaded: known[game] === true, unread };
}
