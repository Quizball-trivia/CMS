// A game page loads the whole website's code before it can draw anything. So there is one page for all of them: loaded
// ahead, out of sight, told which screen to show when somebody opens one, and back out of sight when they leave it
// (website, features/studio/StudioStage.tsx).

const SPARE = '/dev/studio/play?spare=1';
/** A page that says nothing for this long after it was told what to open is not there any more: its server restarted, or the pass ran out. */
const SILENT_MS = 6_000;
/** Loading all the code the first time takes a while; longer than this it does not. */
const LOADING_MS = 30_000;
type Movable = HTMLElement & { moveBefore?: (node: Node, before: Node | null) => void };

interface Page {
  frame: HTMLIFrameElement;
  origin: string;
  /** What it was loaded with, and what it has to show. The same until it has said its first word: it cannot be told before. */
  loaded: string;
  want: string;
  hears: boolean;
  /** Something went wrong before its screen was there. */
  broken: boolean;
  shows: boolean;
  timer?: ReturnType<typeof setTimeout>;
  drop: () => void;
}
let spare: Page | null = null;
let opened: Page | null = null;

function newPage(origin: string, path: string): Page {
  const frame = document.createElement('iframe');
  frame.allow = 'autoplay; fullscreen';
  frame.src = origin + path;
  frame.style.cssText = 'width:100%;height:100%;border:0;border-radius:inherit;display:block';
  const hear = (e: MessageEvent) => {
    const m = e.data as { source?: string; type?: string } | null;
    if (e.source !== frame.contentWindow || e.origin !== origin || m?.source !== 'qb-studio') return;
    if (!page.hears) {
      page.hears = true;
      clearTimeout(page.timer);
      if (page.want !== page.loaded) return tell(page);
    }
    if (m.type === 'spare') return;
    clearTimeout(page.timer);
    if (m.type === 'ready') page.shows = true;
    if (m.type === 'error' && !page.shows) page.broken = true;
  };
  window.addEventListener('message', hear);
  const page: Page = { frame, origin, loaded: path, want: path, hears: false, broken: false, shows: false, drop: () => { clearTimeout(page.timer); window.removeEventListener('message', hear); frame.remove(); } };
  return page;
}

const tell = (page: Page) => {
  page.frame.contentWindow?.postMessage({ source: 'qb-hq', open: page.want }, page.origin);
  if (page.want !== SPARE) loadAfter(page, SILENT_MS);
};
function loadAfter(page: Page, ms: number): void {
  clearTimeout(page.timer);
  page.timer = setTimeout(() => {
    page.loaded = page.want;
    page.hears = false;
    page.frame.src = page.origin + page.want;
  }, ms);
}
function ask(page: Page, path: string): void {
  clearTimeout(page.timer);
  Object.assign(page, { want: path, shows: false, broken: false });
  if (page.hears) tell(page);
  else if (path !== SPARE && path !== page.loaded) loadAfter(page, LOADING_MS);
}

const movable = () => 'moveBefore' in Element.prototype;
const move = (page: Page, to: HTMLElement) => (to as Movable).moveBefore!(page.frame, null);
function outOfSight(): HTMLElement {
  const host = document.createElement('div');
  host.inert = true;
  host.style.cssText = 'position:fixed;top:0;left:0;width:390px;height:844px;visibility:hidden;pointer-events:none;z-index:-1';
  document.body.append(host);
  return host;
}

/** Loads the page ahead, unless there is one already. Browsers that cannot move a page without loading it again do without. */
export function prepareFrame(origin: string): void {
  if (!movable() || [spare, opened].some((p) => p?.origin === origin && p.frame.isConnected)) return;
  dropSpare();
  spare = newPage(origin, SPARE);
  outOfSight().append(spare.frame);
}

export function dropSpare(): void {
  const host = spare?.frame.parentElement;
  spare?.drop();
  host?.remove();
  spare = null;
}

export interface Opened {
  frame: HTMLIFrameElement;
  /** Takes it out of `slot`, while that is still in the page: to wait for the next screen, or for good. */
  leave: () => void;
}

/** Puts a page with this screen into `slot`: the one that waits, also when it is still loading, or a new one (always with `fresh`). */
export function openFrame(slot: HTMLElement, o: { origin: string; path: string; fresh?: boolean }): Opened {
  if (o.fresh) dropSpare();
  let page: Page;
  if (spare?.origin === o.origin && spare.frame.isConnected) {
    page = spare;
    spare = null;
    const host = page.frame.parentElement;
    move(page, slot);
    host?.remove();
    ask(page, o.path);
  } else {
    page = newPage(o.origin, o.path);
    slot.append(page.frame);
  }
  opened = page;
  return {
    frame: page.frame,
    leave: () => {
      if (opened === page) opened = null;
      if (page.broken || !movable() || !page.frame.isConnected || spare?.frame.isConnected) return page.drop();
      move(page, outOfSight());
      page.frame.title = '';
      ask(page, SPARE);
      spare = page;
    },
  };
}
