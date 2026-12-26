'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import type { StudioFlow } from '@/lib/studio-api';
import { cn } from '@/lib/utils';
import { useGameMessages, type GameMessage } from './feed';
import { openFrame, type Opened } from './frames';

const PHONE = { w: 390, h: 844 };
const DESKTOP = { w: 1280, h: 800 };
const FADE = 'transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none';

/** The address of a picture. Without a flow: the game being played, for its card. */
export type PictureOf = (o: { game: string; version: string; flow?: string; wide: boolean; locale: string }) => string;
/** Fetched before it is needed. */
export const fetchPicture = (src: string) => { new Image().src = src; };

function useSize() {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const watch = new ResizeObserver(([e]) => {
      // Hidden behind the chat on a phone: the size it had stays, or the game would close and start over.
      if (e.contentRect.width) setSize({ w: e.contentRect.width, h: e.contentRect.height });
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, size] as const;
}

const TRIES = 6;
/** A picture that keeps the one before it (at first `before`) under it, so that a new one fades in over the old one. The service takes it first when it has to. */
export function Picture({ src, before = null, eager }: { src: string; before?: string | null; eager?: boolean }) {
  const [shown, setShown] = useState(before ? [before] : []);
  const [failed, setFailed] = useState<{ src: string; times: number }>({ src, times: 0 });
  const [tried, setTried] = useState<{ src: string; times: number }>({ src, times: 0 });
  const times = failed.src === src ? failed.times : 0;
  useEffect(() => {
    if (!times || times >= TRIES) return;
    const again = setTimeout(() => setTried({ src, times }), 1_500 * times);
    return () => clearTimeout(again);
  }, [src, times]);
  const now = tried.src === src && tried.times ? `${src}&again=${tried.times}` : src;
  // One that is there already does not load again, and has to stay under the next one all the same.
  if (shown.includes(now) && shown.at(-1) !== now) setShown([...shown.filter((url) => url !== now), now]);
  return (
    <>
      {!shown.length && times < TRIES && <span className="absolute inset-0 animate-pulse bg-slate-200/60 motion-reduce:animate-none" />}
      {/* The same element stays when it becomes the old one: a new one would be empty for a moment. */}
      {[...shown.filter((url) => url !== now), now].map((url) => (shown.includes(url) || times < TRIES) && <img key={url} src={url} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} onLoad={url === now ? () => setShown((s) => [...s.filter((u) => u !== now).slice(-1), now]) : undefined} onError={url === now ? () => setFailed({ src, times: times + 1 }) : undefined} className={cn('absolute inset-0 size-full object-cover', FADE, shown.includes(url) ? 'opacity-100' : 'opacity-0')} />)}
      {times >= TRIES && <span className="absolute inset-0 grid place-items-center bg-slate-100 p-2 text-center text-[12px] text-slate-500">No picture of this one</span>}
    </>
  );
}

/** A page and what it shows. `fresh`: the game has new code since the last one. */
interface Wanted { screen: string; src: string; fresh: boolean }

/** One running page, over the one before it. It takes its place once it is there. */
function Page({ origin, src, fresh, seen, name, onReady }: { origin: string; src: string; fresh: boolean; seen: boolean; name: string; onReady: (error?: string) => void }) {
  const slot = useRef<HTMLDivElement>(null);
  const opened = useRef<Opened | null>(null);
  const isFresh = useRef(fresh);
  // Before the page is painted, and above all before the slot is gone: a page that was taken out loads again.
  useLayoutEffect(() => {
    if (!slot.current) return;
    const mine = openFrame(slot.current, { origin, path: src, fresh: isFresh.current });
    opened.current = mine;
    return () => { mine.leave(); opened.current = null; };
  }, [origin, src]);
  useEffect(() => { if (opened.current) opened.current.frame.title = name; }, [name, src]);
  const hear = useCallback((m: GameMessage, from: MessageEventSource | null) => {
    const mine = opened.current;
    if (!mine || !from || from !== mine.frame.contentWindow || !mine.about(m)) return;
    // Two frames later it is on the screen as well.
    if (m.type === 'ready') requestAnimationFrame(() => requestAnimationFrame(() => { if (opened.current === mine) onReady(); }));
    if (m.type === 'error') onReady(m.message ?? 'Something broke on this screen.');
  }, [onReady]);
  useGameMessages(origin, hear);
  return <div ref={slot} inert={!seen} aria-hidden={!seen || undefined} className={cn('absolute inset-0 overflow-hidden rounded-[inherit]', !seen && 'pointer-events-none opacity-0')} />;
}

/**
 * One flow, big enough to play: its picture at once, and the running game in its place as soon as that is there. Another
 * `run` starts it over. Another `changed` loads the new game behind the one that is open, which stays until then.
 */
export function Player({ origin, picture, cover, flow, locale, wide, run, changed }: { origin: string; picture: string; /** Seen until then: the game's picture in the list. */ cover: string; flow: StudioFlow; locale: string; wide: boolean; run: number; changed: string }) {
  const [box, size] = useSize();
  const src = `${flow.path}&locale=${locale}`;
  const place = `${origin}|${src}|${run}`;
  const screen = `${place}|${changed}`;
  const [pages, setPages] = useState<Wanted[]>([]);
  const [slow, setSlow] = useState<string | null>(null);
  const [there, setThere] = useState<{ screen: string; error?: string } | null>(null);
  const first = useRef(true);
  /** The last page that was there. It stays until another one is. */
  const playable = useRef<string | null>(null);
  /** The state of the game's code that the last page was loaded with. */
  const loaded = useRef(changed);
  const real = wide ? DESKTOP : PHONE;
  // On a phone the game has the whole width: a phone drawn inside a phone only makes it smaller.
  const edge = size.w < 480 ? 0 : 9;
  const scale = size.w ? Math.min(1, size.w / (real.w + 2 * edge), size.h / (real.h + 2 * edge)) : 0;
  // The one that is wanted now, and the last one that was there on this same screen.
  const here = pages.filter((p) => p.screen.startsWith(`${place}|`));
  const before = there && there.screen !== screen ? here.find((p) => p.screen === there.screen) : undefined;
  const live = here.find((p) => p.screen === screen);
  const ready = there?.screen === screen;
  const seen = ready || before !== undefined;
  const waiting = slow === screen && !ready;
  // Behind a running game nobody sees it, and a new one would have to be taken first.
  const [behind, setBehind] = useState(picture);
  if (!seen && behind !== picture) setBehind(picture);
  useEffect(() => {
    // Going through the screens quickly opens only the one it stops at.
    const open = setTimeout(() => {
      const fresh = loaded.current !== changed;
      loaded.current = changed;
      setPages((now) => [...now.filter((p) => p.screen === playable.current && p.screen !== screen && p.screen.startsWith(`${place}|`)), { screen, src, fresh }]);
    }, first.current ? 0 : 150);
    const wait = setTimeout(() => setSlow(screen), 700);
    first.current = false;
    return () => { clearTimeout(open); clearTimeout(wait); };
  }, [screen, place, src, changed]);
  const inner = edge ? (wide ? 'rounded-lg' : 'rounded-[37px]') : '';
  const shown = [before, live].filter((p) => p !== undefined);
  return (
    <div ref={box} className="relative grid min-h-0 flex-1 place-items-center overflow-hidden">
      {scale > 0 && (
        <div style={{ width: (real.w + 2 * edge) * scale, height: (real.h + 2 * edge) * scale }}>
          <div className={cn('relative origin-top-left overflow-hidden border-slate-950 bg-slate-950', edge > 0 && 'shadow-[0_24px_48px_-24px_rgb(15_23_42/0.55)]', edge > 0 && (wide ? 'rounded-2xl' : 'rounded-[46px]'))} style={{ width: real.w + 2 * edge, height: real.h + 2 * edge, borderWidth: edge, transform: `scale(${scale})` }}>
            <div className={cn('relative size-full overflow-hidden', inner)}>
              {shown.map((p) => <Page key={p.screen} origin={origin} src={p.src} fresh={p.fresh} seen={p === before || ready} name={flow.name} onReady={(error) => { playable.current = p.screen; setThere((now) => (now?.screen === p.screen && !error ? now : { screen: p.screen, error })); }} />)}
            </div>
            {/* It goes away softly, and is back at once: behind it the page of the next screen is still empty. */}
            <div aria-hidden className={cn('pointer-events-none absolute inset-0 z-10 overflow-hidden', inner, seen && [FADE, 'opacity-0'])}>
              <Picture src={behind} before={cover} eager />
              <span className={cn('absolute inset-0 bg-slate-950/15', FADE, waiting ? 'opacity-100' : 'opacity-0')} />
            </div>
          </div>
        </div>
      )}
      <p role="status" aria-hidden={!waiting} className={cn('pointer-events-none absolute inset-x-0 bottom-6 z-10 mx-auto w-fit rounded-full bg-slate-950/85 px-4 py-2 text-[13px] font-medium text-white', FADE, waiting ? 'opacity-100' : 'opacity-0')}>{before ? 'Putting the change in…' : flow.kind === 'play' ? 'Loading the live game…' : 'Loading the live screen…'}</p>
      {ready && there.error && <p role="alert" className="absolute inset-x-3 bottom-3 z-20 mx-auto max-w-lg rounded-lg bg-red-600 px-3 py-2 text-[13px] text-white shadow-lg">This screen has a problem: {there.error.slice(0, 200)}</p>}
    </div>
  );
}

export interface Shot { id: string; name: string; group: string; /** Null: there is nothing to show of it. */ picture: string | null; label?: string; note?: string; /** Fetched as soon as somebody points at it. */ next?: string; onOpen: () => void }
/** The first ones are on the screen right away. */
const EAGER = 10;

const gridOf = (wide: boolean) => cn('grid gap-x-3 gap-y-4', wide ? 'grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(128px,1fr))]');
const shape = (wide: boolean) => (wide ? 'aspect-[1280/800]' : 'aspect-[390/844]');

/** Screens at a glance, in the order they are listed. `empty`: a group that is there also with nothing in it, and what it says then. */
export function Screens({ shots, wide, empty }: { shots: Shot[]; wide: boolean; empty?: { group: string; text: string } }) {
  const names = [...new Set([...(empty ? [empty.group] : []), ...shots.map((s) => s.group)])];
  const first = new Set(shots.slice(0, EAGER));
  return (
    <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-4 max-lg:px-3">
      {names.map((name) => {
        const list = shots.filter((s) => s.group === name);
        return (
          <section key={name}>
            <h3 className="mb-2 text-[13px] font-semibold text-slate-900">{name} {list.length > 0 && <span className="font-normal text-slate-500">{list.length}</span>}</h3>
            {list.length ? <ul className={gridOf(wide)}>{list.map((s) => <Still key={s.id} shot={s} wide={wide} eager={first.has(s)} />)}</ul> : <p className="text-[13px] text-slate-600">{empty!.text}</p>}
          </section>
        );
      })}
    </div>
  );
}

function Still({ shot, wide, eager }: { shot: Shot; wide: boolean; eager: boolean }) {
  const point = () => { if (shot.next) fetchPicture(shot.next); };
  return (
    <li>
      <button type="button" onClick={shot.onOpen} onPointerEnter={point} onFocus={point} title={shot.note} className="group block w-full text-left outline-none">
        <span className={cn('relative block w-full overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200/80 transition duration-150 group-hover:-translate-y-0.5 group-hover:ring-2 group-hover:ring-slate-900 group-focus-visible:ring-2 group-focus-visible:ring-slate-900 motion-reduce:transform-none', shape(wide))}>
          {shot.picture && <Picture key={String(wide)} src={shot.picture} eager={eager} />}
          {shot.label && <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-950">{shot.label === 'Play' && <Play className="size-2.5 fill-current" aria-hidden />}{shot.label}</span>}
        </span>
        <span className="mt-1.5 line-clamp-2 text-[12.5px] leading-snug text-slate-700 group-hover:text-slate-950">{shot.name}</span>
      </button>
    </li>
  );
}

/** What the page looks like before anything is known. */
export function Placeholders({ wide }: { wide: boolean }) {
  return <div aria-hidden className="min-h-0 flex-1 overflow-hidden px-5 py-4 max-lg:px-3"><div className="mb-2 h-4 w-24 rounded bg-slate-100" /><ul className={gridOf(wide)}>{Array.from({ length: 12 }, (_, i) => <li key={i}><span className={cn('block animate-pulse rounded-xl bg-slate-100 ring-1 ring-slate-200/80 motion-reduce:animate-none', shape(wide))} /><span className="mt-2 block h-3 w-2/3 rounded bg-slate-100" /></li>)}</ul></div>;
}
