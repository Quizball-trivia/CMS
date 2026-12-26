import { useSyncExternalStore } from 'react';

// The address bar for tests of HQ → Content: like next/navigation, a page follows what is pushed to the browser's history.

const listeners = new Set<() => void>();
for (const name of ['pushState', 'replaceState'] as const) {
  const real = window.history[name].bind(window.history);
  window.history[name] = (...args) => {
    real(...args);
    for (const l of listeners) l();
  };
}
export const goTo = (query: string) => window.history.replaceState(null, '', `/hq/content${query}`);
export const useRouter = () => ({ replace: (to: string) => window.history.replaceState(null, '', to), push: (to: string) => window.history.pushState(null, '', to) });
export const usePathname = () => '/hq/content';
export const useSearchParams = () =>
  new URLSearchParams(useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => window.location.search));
