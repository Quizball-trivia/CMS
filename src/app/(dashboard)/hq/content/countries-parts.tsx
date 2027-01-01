'use client';

import { useEffect, useState, type ReactNode } from 'react';

// The page of a country, one part at a time.

/** One part of a country. The others are there and hidden, so what was typed or opened in them stays. */
export function Part({ id, here, children }: { id: string; here: string | null; children: ReactNode }) {
  return <div id={id} hidden={here !== id}>{children}</div>;
}

export function goTo(el: HTMLElement, behavior: ScrollBehavior): void {
  el.scrollIntoView?.({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : behavior });
}

/** The top of the HQ page is out of sight, so the side has the whole height. */
export function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const look = () => setScrolled(window.scrollY > 140);
    look();
    window.addEventListener('scroll', look, { passive: true });
    return () => window.removeEventListener('scroll', look);
  }, []);
  return scrolled;
}
