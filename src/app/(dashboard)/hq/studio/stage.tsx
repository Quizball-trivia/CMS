'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { useGameMessages, type FeedFlow } from './feed';

const PHONE = { w: 390, h: 844 };
const DESKTOP = { w: 1280, h: 800 };
const address = (origin: string, flow: FeedFlow, locale: string) => `${origin}${flow.path}&locale=${locale}`;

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

/** One flow, big enough to play. `run` starts it again. */
export function Player({ origin, flow, locale, wide, run }: { origin: string; flow: FeedFlow; locale: string; wide: boolean; run: string }) {
  const [box, size] = useSize();
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const real = wide ? DESKTOP : PHONE;
  const scale = size.w ? Math.min(1, size.w / (real.w + 18), size.h / (real.h + 18)) : 0;
  const hear = useCallback((m: { type: string; message?: string }, from: MessageEventSource | null) => {
    if (from !== frame.current?.contentWindow) return;
    if (m.type === 'ready') setReady(true);
    if (m.type === 'error') setError(m.message ?? 'Something broke on this screen.');
  }, []);
  useGameMessages(origin, hear);
  return (
    <div ref={box} className="relative grid min-h-0 flex-1 place-items-center overflow-hidden">
      {scale > 0 && (
        <div style={{ width: (real.w + 18) * scale, height: (real.h + 18) * scale }}>
          <div className={cn('relative origin-top-left overflow-hidden border-[9px] border-slate-950 bg-slate-950 shadow-[0_24px_48px_-24px_rgb(15_23_42/0.55)]', wide ? 'rounded-2xl' : 'rounded-[46px]')} style={{ width: real.w + 18, height: real.h + 18, transform: `scale(${scale})` }}>
            <iframe key={`${flow.path}|${locale}|${run}`} ref={frame} src={address(origin, flow, locale)} title={flow.name} allow="autoplay; fullscreen" className={cn('size-full border-0', wide ? 'rounded-lg' : 'rounded-[37px]')} />
            {!ready && <p className="pointer-events-none absolute inset-0 grid place-items-center text-[15px] text-white/70">Opening the game…</p>}
          </div>
        </div>
      )}
      {error && <p role="alert" className="absolute inset-x-3 bottom-3 mx-auto max-w-lg rounded-lg bg-red-600 px-3 py-2 text-[13px] text-white shadow-lg">This screen has a problem: {error.slice(0, 200)}</p>}
    </div>
  );
}

// Each still is the real page. A few open at a time, or a game with forty screens would open forty at once.
const AT_ONCE = 3;
const idOf = (s: Shot) => `${s.game}/${s.flow.id}`;

export interface Shot { game: string; flow: FeedFlow; name: string; group: string }

/** Screens at a glance, live, in the order they are listed. */
export function Screens({ origin, shots, locale, wide, onOpen }: { origin: string; shots: Shot[]; locale: string; wide: boolean; onOpen: (shot: Shot) => void }) {
  const [near, setNear] = useState<ReadonlySet<string>>(new Set());
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  // Another language opens every one of them anew.
  const [spoken, setSpoken] = useState(locale);
  if (spoken !== locale) { setSpoken(locale); setShown(new Set()); }
  const hear = useCallback((m: { type: string; game?: string; flow?: string }) => { if (m.type === 'ready') setShown((s) => new Set(s).add(`${m.game}/${m.flow}`)); }, []);
  useGameMessages(origin, hear);
  // A screen that never says it is ready does not hold up the ones behind it.
  const giveUp = useCallback((id: string) => setShown((s) => (s.has(id) ? s : new Set(s).add(id))), []);
  const waiting = shots.map(idOf).filter((id) => near.has(id) && !shown.has(id)).slice(0, AT_ONCE);
  const groups = [...new Set(shots.map((s) => s.group))].map((name) => ({ name, shots: shots.filter((s) => s.group === name) }));
  const see = useCallback((id: string, visible: boolean) => {
    setNear((s) => { if (s.has(id) === visible) return s; const n = new Set(s); if (visible) n.add(id); else n.delete(id); return n; });
    // Out of sight it closes, so it waits for its turn again.
    if (!visible) setShown((s) => { if (!s.has(id)) return s; const n = new Set(s); n.delete(id); return n; });
  }, []);
  return (
    <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-4">
      {groups.map((g) => (
        <section key={g.name}>
          <h3 className="mb-2 text-[13px] font-semibold text-slate-900">{g.name} <span className="font-normal text-slate-500">{g.shots.length}</span></h3>
          <ul className={cn('grid gap-x-3 gap-y-4', wide ? 'grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(136px,1fr))]')}>
            {g.shots.map((s) => { const id = idOf(s); return <Still key={id} id={id} wide={wide} marked={shots.some((x) => x.flow.kind === 'screen')} shot={s} src={address(origin, s.flow, locale)} open={near.has(id) && (shown.has(id) || waiting.includes(id))} onSee={see} onSlow={giveUp} onOpen={() => onOpen(s)} />; })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Still({ id, shot, src, open, marked, wide, onSee, onSlow, onOpen }: { id: string; marked: boolean; wide: boolean; onSlow: (id: string) => void; shot: Shot; src: string; open: boolean; onSee: (id: string, visible: boolean) => void; onOpen: () => void }) {
  const [box, size] = useSize();
  const at = useRef<HTMLLIElement>(null);
  const real = wide ? DESKTOP : PHONE;
  useEffect(() => {
    const el = at.current;
    if (!el) return;
    const watch = new IntersectionObserver(([e]) => onSee(id, e.isIntersecting), { rootMargin: '120px' });
    watch.observe(el);
    return () => { watch.disconnect(); onSee(id, false); };
  }, [id, onSee]);
  useEffect(() => {
    if (!open) return;
    const slow = setTimeout(() => onSlow(id), 20_000);
    return () => clearTimeout(slow);
  }, [id, src, open, onSlow]);
  return (
    <li ref={at}>
      <button type="button" onClick={onOpen} title={shot.flow.note} className="group block w-full text-left">
        <span ref={box} className={cn('relative block w-full overflow-hidden rounded-xl bg-slate-900 ring-1 ring-slate-200 transition group-hover:ring-2 group-hover:ring-slate-900 group-focus-visible:ring-2 group-focus-visible:ring-slate-900', wide ? 'aspect-[1280/800]' : 'aspect-[390/844]')}>
          {open && size.w > 0 && <iframe src={src} title="" tabIndex={-1} aria-hidden inert className="pointer-events-none absolute left-0 top-0 origin-top-left border-0" style={{ width: real.w, height: real.h, transform: `scale(${size.w / real.w})` }} />}
          {marked && shot.flow.kind === 'play' && <span className="absolute bottom-1.5 left-1.5 rounded-md bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-950">Playable</span>}
        </span>
        <span className="mt-1.5 line-clamp-2 text-[12.5px] leading-snug text-slate-700 group-hover:text-slate-950">{shot.name}</span>
      </button>
    </li>
  );
}
