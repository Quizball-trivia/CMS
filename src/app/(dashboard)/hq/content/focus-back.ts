import { useRef } from 'react';

/** For a window that no Trigger opens: Radix gives the focus back to a Trigger only, so without this it is lost. Spread on DialogContent. */
export function useFocusBack() {
  const from = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: () => { from.current = document.activeElement as HTMLElement | null; },
    onCloseAutoFocus: () => { from.current?.focus(); },
  };
}
