import { AUTH_TOKEN_KEY } from './constants';

// Game Studio's service: it holds the games lead's own copy of the games and their chat with Claude
// (quizball-question-agents, src/studio). It runs next to that copy, not in the backend.

export const STUDIO_URL = (process.env.NEXT_PUBLIC_STUDIO_URL || '').replace(/\/+$/, '');

export interface StudioStep { label: string; kind: 'read' | 'change' | 'look' | 'check' | 'report' | 'other'; /** Seconds since the message was sent. */ at?: number }
export interface StudioFile { path: string; status: string; added: number; removed: number }
export interface StudioMessage {
  id: string;
  role: 'person' | 'claude';
  text: string;
  at: string;
  flow?: string;
  steps?: StudioStep[];
  doing?: string;
  /** How often the game has got something new from this answer: also while Claude is still at it. */
  shown?: number;
  /** Seconds until it was finished. */
  took?: number;
  state?: 'working' | 'done' | 'stopped' | 'failed';
  change?: { files: StudioFile[]; undone?: boolean };
}
export interface StudioShare {
  id: string;
  game: string;
  gameName: string;
  note: string;
  by: string;
  at: string;
  state: 'building' | 'ready' | 'failed';
  url: string | null;
  error: string | null;
  /** The files it changes, "backend/" in front of the backend's. */
  files: string[];
  approved: { by: string; at: string } | null;
  buildId: string | null;
}
export type StudioBuildStepKey = 'prepare' | 'write' | 'check' | 'codex' | 'open' | 'review' | 'merge';
export interface StudioBuild {
  id: string;
  shareId: string;
  game: string;
  gameName: string;
  by: string;
  at: string;
  state: 'running' | 'stopped' | 'merged';
  reason: string | null;
  steps: Array<{ key: StudioBuildStepKey; state: 'waiting' | 'running' | 'done' | 'failed'; detail: string; at: string | null }>;
  prs: Array<{ repo: 'web' | 'backend'; number: number; url: string; merged: boolean }>;
}
export interface StudioFlow { id: string; name: string; kind: 'play' | 'screen'; group: string; note?: string; hint?: string; path: string }
/** `version` names the pictures of the game as it is now: another one after every change. */
export interface StudioGame { key: string; name: string; version: string; flows: StudioFlow[] }
export interface StudioState {
  person: string;
  /** Where that copy's games run. */
  preview: string;
  share: 'off' | 'local' | 'vercel' | 'hosted';
  build: boolean;
  /** Whose Claude answers: the person's own, this computer's, or nobody's until the person connects theirs. */
  claude: 'own' | 'computer' | 'none';
  busy: { what: string; game: string; id: string } | null;
  /** The games made here, also one that is not in the copy right now. */
  made: Array<{ key: string; name: string }>;
  /** The games with changes of the person's in them. */
  touched: string[];
  /** Why the copy is not on the latest games, when the last try to get them did not work. */
  behind: string | null;
  /** Names the list of games as it is now. */
  games: string | null;
  /** Where the pictures of the games are. */
  pictures: string | null;
  shares: StudioShare[];
  builds: StudioBuild[];
  you: { email: string; canChange: boolean; canApprove: boolean };
}
export type StudioEvent = { type: 'state'; state: StudioState } | { type: 'message'; game: string; message: StudioMessage };

/** Local preview only: a key per person ("email=key,email=key"), so both sides of an approval can be tried. */
const LOCAL_KEYS = process.env.NODE_ENV === 'development' ? (process.env.NEXT_PUBLIC_STUDIO_KEYS ?? '').split(',').flatMap((p) => { const i = p.lastIndexOf('='); return i > 0 ? [{ email: p.slice(0, i), key: p.slice(i + 1) }] : []; }) : [];
export const studioPeople = LOCAL_KEYS.map((k) => k.email);

function authorization(as: string | null): string {
  const local = LOCAL_KEYS.find((k) => k.email === as) ?? LOCAL_KEYS[0];
  return `Bearer ${local?.key ?? localStorage.getItem(AUTH_TOKEN_KEY) ?? ''}`;
}

export class StudioError extends Error {}

export function studioClient(as: string | null) {
  const call = async <T,>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> => {
    const res = await fetch(STUDIO_URL + path, {
      method: body === undefined ? 'GET' : 'POST',
      // The Studio gives this browser a pass for the games' own address.
      credentials: 'include',
      signal,
      headers: { authorization: authorization(as), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }).catch(() => { throw new StudioError('The Studio cannot be reached right now.'); });
    const value = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) throw new StudioError(value.error ?? 'Something went wrong in the Studio.');
    return value;
  };
  return {
    games: () => call<{ revision: string; games: StudioGame[] | null }>('/games'),
    messages: (game: string) => call<{ messages: StudioMessage[] }>(`/chat?game=${encodeURIComponent(game)}`).then((r) => r.messages),
    send: (b: { game: string; flow?: string; screen?: string; text: string }) => call('/send', b),
    stop: (id: string) => call('/stop', { id }),
    undo: (game: string, id: string) => call('/undo', { game, id }),
    newGame: (name: string, idea: string) => call<{ key: string }>('/games', { name, idea }, AbortSignal.timeout(30_000)),
    update: () => call<{ updated: boolean }>('/update', {}),
    share: (b: { game: string; gameName: string; note: string }) => call('/share', b),
    approve: (id: string) => call('/approve', { id }),
    build: (shareId: string) => call('/build', { shareId }),
    continueBuild: (id: string) => call('/build/continue', { id }),
    connectBegin: () => call<{ url: string }>('/claude/begin', {}),
    connectFinish: (code: string) => call('/claude/finish', { code }),
    disconnect: () => call('/claude/leave', {}),
    stopBuild: (id: string) => call('/build/stop', { id }),
    /** Everything that happens in the Studio, as it happens. Comes back by itself after a lost connection. */
    listen(on: (e: StudioEvent) => void, lost: (why: string | null) => void, refused: (why: string) => void): () => void {
      const stop = new AbortController();
      const run = async () => {
        let unknown = 0;
        while (!stop.signal.aborted) {
          let heard = false;
          try {
            const res = await fetch(`${STUDIO_URL}/events`, { credentials: 'include', headers: { authorization: authorization(as) }, signal: stop.signal });
            if (res.status === 401 || res.status === 403) {
              const why = ((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'This account cannot open Game Studio.';
              // HQ renews a login by itself, a minute late after the computer slept.
              if (stop.signal.aborted) return;
              if (res.status === 403 || ++unknown > 20) return refused(why);
              throw new Error();
            }
            if (!res.ok || !res.body) throw new Error();
            unknown = 0;
            const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
            let rest = '';
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              const parts = (rest + value).split('\n\n');
              rest = parts.pop()!;
              for (const p of parts) if (p.startsWith('data: ')) { heard = true; lost(null); on(JSON.parse(p.slice(6)) as StudioEvent); }
            }
          } catch { /* tried again below */ }
          if (stop.signal.aborted) return;
          lost(unknown ? 'Waiting for your HQ login.' : 'The Studio cannot be reached right now.');
          await new Promise((r) => setTimeout(r, heard ? 300 : unknown ? 5_000 : 2_500));
        }
      };
      void run();
      return () => stop.abort();
    },
  };
}
export type StudioClient = ReturnType<typeof studioClient>;
