// A game page loads the whole website's code before it can draw anything. So there is one page for all of them: loaded
// ahead, out of sight, told which screen to show when somebody opens one, and back out of sight when they leave it
// (website, features/studio/StudioStage.tsx).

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

const movable = () => 'moveBefore' in Element.prototype;
function outOfSight(): Movable {
  const host = document.createElement('div');
  host.inert = true;
  host.style.cssText = 'position:fixed;top:0;left:0;width:390px;height:844px;visibility:hidden;pointer-events:none;z-index:-1';
  document.body.append(host);
  return host;
}

/** Loads the page ahead. Browsers that cannot move a page without loading it again do without. */
export function prepareFrame(origin: string): void {
  if (!movable() || (spare?.origin === origin && spare.frame.isConnected)) return;
  dropSpare();
  const frame = newFrame(origin + SPARE);
  outOfSight().append(frame);
  spare = { frame, origin, ready: false };
  window.addEventListener('message', heard);
}

export function dropSpare(): void {
  spare?.frame.parentElement?.remove();
  spare = null;
  window.removeEventListener('message', heard);
}

export interface Opened {
  frame: HTMLIFrameElement;
  /** It said something, so it is not waited for any more. `shows`: the screen is there. */
  answered: (shows: boolean) => void;
  /** Takes it out of `slot`, while that is still in the page: to wait for the next screen, or for good. */
  leave: () => void;
}

/** Puts a page with this screen into `slot`: the one that waits, or a new one (always with `fresh`). */
export function openFrame(slot: HTMLElement, o: { origin: string; path: string; fresh?: boolean }): Opened {
  if (o.fresh) dropSpare();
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
  let healthy = false;
  return {
    frame,
    answered: (shows) => { clearTimeout(silent); healthy ||= shows; },
    leave: () => {
      clearTimeout(silent);
      if (!healthy || !movable() || !frame.isConnected || spare?.frame.isConnected) return frame.remove();
      outOfSight().moveBefore!(frame, null);
      frame.title = '';
      frame.contentWindow?.postMessage({ source: 'qb-hq', open: SPARE }, o.origin);
      spare = { frame, origin: o.origin, ready: true };
    },
  };
}
