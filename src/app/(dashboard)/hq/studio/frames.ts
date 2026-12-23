// A game page loads the whole website's code before it can draw anything. So one page is loaded ahead, out of sight, and
// told which screen to show when somebody opens one (website, features/studio/StudioStage.tsx).

const SPARE = '/dev/studio/play?spare=1';
/** A spare page that says nothing for this long was not one any more: its server restarted, or the pass ran out. */
const SILENT_MS = 6_000;
type Movable = HTMLElement & { moveBefore?: (node: Node, before: Node | null) => void };

let spare: { frame: HTMLIFrameElement; origin: string; ready: boolean } | null = null;

function newFrame(src: string): HTMLIFrameElement {
  const frame = document.createElement('iframe');
  frame.allow = 'autoplay; fullscreen';
  frame.src = src;
  frame.style.cssText = 'width:100%;height:100%;border:0;border-radius:inherit;display:block';
  return frame;
}

const heard = (e: MessageEvent) => {
  if (spare && e.source === spare.frame.contentWindow && e.origin === spare.origin && (e.data as { source?: string; type?: string } | null)?.source === 'qb-studio' && (e.data as { type?: string }).type === 'spare') spare.ready = true;
};

/** Loads the next page ahead. Browsers that cannot move a page without loading it again do without. */
export function prepareFrame(origin: string, wide: boolean): void {
  if (!('moveBefore' in Element.prototype) || (spare?.origin === origin && spare.frame.isConnected)) return;
  dropSpare();
  const frame = newFrame(origin + SPARE);
  const host = document.createElement('div');
  host.inert = true;
  host.style.cssText = `position:fixed;top:0;left:0;width:${wide ? 1280 : 390}px;height:${wide ? 800 : 844}px;visibility:hidden;pointer-events:none;z-index:-1`;
  host.append(frame);
  document.body.append(host);
  spare = { frame, origin, ready: false };
  window.addEventListener('message', heard);
}

export function dropSpare(): void {
  spare?.frame.parentElement?.remove();
  spare = null;
  window.removeEventListener('message', heard);
}

/** Puts a page with this screen into `slot`: the one that is ready, or a new one. Returns what stops waiting for it. */
export function openFrame(slot: HTMLElement, o: { origin: string; path: string; title: string }): { frame: HTMLIFrameElement; answered: () => void } {
  const here = o.origin + o.path;
  const taken = spare?.ready && spare.origin === o.origin && spare.frame.isConnected ? spare.frame : null;
  const frame = taken ?? newFrame(here);
  let silent: ReturnType<typeof setTimeout> | undefined;
  if (taken) {
    const host = taken.parentElement;
    (slot as Movable).moveBefore!(taken, null);
    host?.remove();
    spare = null;
    taken.contentWindow?.postMessage({ source: 'qb-hq', open: o.path }, o.origin);
    silent = setTimeout(() => { if (taken.isConnected) taken.src = here; }, SILENT_MS);
  } else slot.append(frame);
  frame.title = o.title;
  return { frame, answered: () => clearTimeout(silent) };
}
