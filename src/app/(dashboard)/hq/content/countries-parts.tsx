'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { HQ_LABEL } from '../hq-ui';

// Where somebody is on the long page of a country, and one click to another part of it.

export interface PagePart { id: string; label: string }

/** A part of the page that can be jumped to. It stops below what stays on screen (`--stays`, its height). */
export function Part({ id, children }: { id: string; children: ReactNode }) {
  return <div id={id} tabIndex={-1} className="scroll-mt-[calc(var(--stays)+1rem)] rounded-lg outline-offset-4 outline-slate-900 focus-visible:outline-2">{children}</div>;
}

export function goTo(el: HTMLElement, behavior: ScrollBehavior): void {
  el.scrollIntoView?.({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : behavior });
}

/** The part on screen: the last one whose title has come up to the upper part of the window. `page`: another one starts anew. */
export function useWhere(ids: readonly string[], page: string): { here: string | null; go: (id: string) => void; /** The top of the HQ page is out of sight, so the side has the whole height. */ scrolled: boolean } {
  const [here, setHere] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  // The last part can be too short to come up: after a click its link stays marked until the person scrolls.
  const clicked = useRef(false);
  const key = ids.join(' ');
  useEffect(() => {
    let frame = 0;
    clicked.current = false;
    const look = () => {
      setScrolled(window.scrollY > 140);
      if (clicked.current) return;
      const parts = key.split(' ').flatMap((id) => document.getElementById(id) ?? []);
      const atEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const up = parts.filter((el) => el.getBoundingClientRect().top <= (parseFloat(getComputedStyle(el).scrollMarginTop) || 0) + window.innerHeight * 0.35);
      setHere(((atEnd ? parts.at(-1) : up.at(-1)) ?? parts[0])?.id ?? null);
    };
    const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(look); };
    const byHand = () => { clicked.current = false; };
    const HAND = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
    soon();
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    for (const e of HAND) window.addEventListener(e, byHand, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', soon);
      window.removeEventListener('resize', soon);
      for (const e of HAND) window.removeEventListener(e, byHand);
    };
  }, [key, page]);
  const go = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    clicked.current = true;
    setHere(id);
    goTo(el, 'smooth');
    el.focus({ preventScroll: true });
  };
  return { here, go, scrolled };
}

/** `row`: in one line under the country, where there is no room at the side. */
export function PageLinks({ parts, here, onGo, row = false }: { parts: readonly PagePart[]; here: string | null; onGo: (id: string) => void; row?: boolean }) {
  const box = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const ul = box.current;
    const li = ul?.querySelector<HTMLElement>('[aria-current]')?.parentElement;
    if (ul && li) ul.scrollLeft = li.offsetLeft - (ul.clientWidth - li.offsetWidth) / 2;
  }, [here]);
  return (
    <nav aria-label="On this page" className={row ? 'xl:hidden' : 'hq-card shrink-0 py-1.5'}>
      {!row && <p className={cn(HQ_LABEL, 'px-3 pb-1 pt-1.5')}>On this page</p>}
      <ul ref={box} className={cn(row && 'relative -mx-4 mt-1 flex overflow-x-auto px-2 scrollbar-hide md:-mx-2 md:px-0')}>
        {parts.map((p) => {
          const on = p.id === here;
          return (
            <li key={p.id} className={cn(row && 'shrink-0')}>
              <button type="button" aria-current={on ? 'location' : undefined} onClick={() => onGo(p.id)} className={cn('text-left text-[13px] font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand', row ? 'h-11 border-b-2 px-2.5' : 'block h-8 w-full border-l-[3px] px-[calc(0.75rem-3px)]', on ? 'border-brand text-slate-950' : 'border-transparent text-slate-600 hover:text-slate-950', on && !row && 'bg-slate-100')}>{p.label}</button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
