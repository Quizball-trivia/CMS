// A game page loads the whole website's code before it can draw anything. So there is one page for all of them: loaded
// ahead, out of sight, told which screen to show when somebody opens one, and back out of sight when they leave it
// (website, features/studio/StudioStage.tsx).

const SPARE = '/dev/studio/play?spare=1';
/** A page that says nothing for this long after it was told what to open is not there any more: its server restarted, or the pass ran out. */
const SILENT_MS = 6_000;
/** The same when it has loaded, but as something else than a game page: its server was just starting. */
const BLANK_MS = 10_000;
/** Loading all the code the first time takes a while; longer than this it does not. */
const LOADING_MS = 30_000;
/** The Studio says that the games changed a moment after the change is in them: a page loaded in between has it already. */
const NEWS_MS = 10_000;
type Movable = HTMLElement & { moveBefore?: (node: Node, before: Node | null) => void };

interface Page {
  /** When it was loaded because of a change. */
  freshAt: number | null;
  frame: HTMLIFrameElement;
  origin: string;
  /** What it was loaded with, and what it has to show. The same until it has said its first word: it cannot be told before. */
  loaded: string;
  want: string;
  hears: boolean;
  /** Loaded as something else than a game page, and how often in a row: each time it waits longer before it tries again. */
  blank: boolean;
  blanks: number;
  /** The number it was last asked with, which it says again with all it tells about that screen. Null: loaded with its screen. */
  turn: number | null;
  /** The games were changed since: not to be used for another screen. */
  old: boolean;
  /** Something went wrong before its screen was there. */
  broken: boolean;
  shows: boolean;
  timer?: ReturnType<typeof setTimeout>;
  drop: () => void;
}
let spare: Page | null = null;
let opened: Page | null = null;
let turns = 0;

const aboutNow = (page: Page, turn?: number) => (turn ?? null) === page.turn && (page.turn !== null || page.want === page.loaded);

function newPage(origin: string, path: string): Page {
  const frame = document.createElement('iframe');
  frame.allow = 'autoplay; fullscreen';
  frame.src = origin + path;
  frame.style.cssText = 'width:100%;height:100%;border:0;border-radius:inherit;display:block';
  const hear = (e: MessageEvent) => {
    const m = e.data as { source?: string; type?: string; turn?: number } | null;
    if (e.source !== frame.contentWindow || e.origin !== origin || m?.source !== 'qb-studio') return;
    if (!page.hears) {
      // One that was just loaded has not been given a number: this is the page it takes the place of.
      if (m.turn !== undefined) return;
      Object.assign(page, { hears: true, blank: false, blanks: 0 });
      clearTimeout(page.timer);
      if (page.want !== page.loaded) return tell(page);
    }
    if (m.type === 'spare' || !aboutNow(page, m.turn)) return;
    clearTimeout(page.timer);
    if (m.type === 'ready') page.shows = true;
    if (m.type === 'error' && !page.shows) page.broken = true;
  };
  window.addEventListener('message', hear);
  const page: Page = { freshAt: null, frame, origin, loaded: path, want: path, hears: false, blank: false, blanks: 0, turn: null, old: false, broken: false, shows: false, drop: () => { clearTimeout(page.timer); window.removeEventListener('message', hear); frame.remove(); } };
  frame.addEventListener('load', () => {
    if (page.hears) return;
    page.blank = true;
    loadAfter(page, BLANK_MS * 2 ** Math.min(page.blanks++, 3));
  });
  return page;
}

const tell = (page: Page) => {
  page.turn = ++turns;
  page.frame.contentWindow?.postMessage({ source: 'qb-hq', open: page.want, turn: page.turn }, page.origin);
  if (page.want !== SPARE) loadAfter(page, SILENT_MS);
};
function loadAfter(page: Page, ms: number): void {
  clearTimeout(page.timer);
  page.timer = setTimeout(() => {
    page.loaded = page.want;
    Object.assign(page, { hears: false, blank: false, turn: null });
    page.frame.src = page.origin + page.want;
  }, ms);
}
function ask(page: Page, path: string): void {
  clearTimeout(page.timer);
  Object.assign(page, { want: path, shows: false, broken: false });
  if (page.hears) tell(page);
  else if (page.blank) loadAfter(page, BLANK_MS);
  else if (path !== SPARE) loadAfter(page, LOADING_MS);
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

/** Loads the page ahead, unless there is one that can be used. Browsers that cannot move a page without loading it again do without. */
export function prepareFrame(origin: string): void {
  if (!movable() || [spare, opened].some((p) => p?.origin === origin && !p.old && p.frame.isConnected)) return;
  dropSpare();
  spare = newPage(origin, SPARE);
  outOfSight().append(spare.frame);
}

function dropSpare(): void {
  const host = spare?.frame.parentElement;
  spare?.drop();
  host?.remove();
  spare = null;
}

/** The games were changed, or the Studio is closed: what is loaded is not used for another screen. */
export function outdate(): void {
  if (opened && Date.now() - (opened.freshAt ?? 0) > NEWS_MS) opened.old = true;
  dropSpare();
}

export interface Opened {
  frame: HTMLIFrameElement;
  /** Whether something it said is about this screen, and not the one it showed before. */
  about: (m: { turn?: number }) => boolean;
  /** Takes it out of `slot`, while that is still in the page: to wait for the next screen, or for good. */
  leave: () => void;
}

/** Puts a page with this screen into `slot`: the one that waits, also when it is still loading, or a new one (always with `fresh`). */
export function openFrame(slot: HTMLElement, o: { origin: string; path: string; fresh?: boolean }): Opened {
  if (o.fresh) {
    dropSpare();
    // The one before it may still be seen until this one is there.
    if (opened) opened.old = true;
  }
  let page: Page;
  if (spare?.origin === o.origin && spare.frame.isConnected) {
    page = spare;
    spare = null;
    const host = page.frame.parentElement;
    move(page, slot);
    host?.remove();
    ask(page, o.path);
  } else {
    // Where a page can be moved, it is loaded as one for any screen: whoever clicks on before it is there keeps it.
    page = newPage(o.origin, movable() ? SPARE : o.path);
    ask(page, o.path);
    slot.append(page.frame);
  }
  if (o.fresh) page.freshAt = Date.now();
  opened = page;
  return {
    frame: page.frame,
    about: (m) => aboutNow(page, m.turn),
    leave: () => {
      if (opened === page) opened = null;
      // One that was loaded for this screen and has not said a word may be anything.
      if (page.broken || page.old || (!page.hears && page.loaded !== SPARE) || !movable() || !page.frame.isConnected || spare?.frame.isConnected) return page.drop();
      move(page, outOfSight());
      page.frame.title = '';
      ask(page, SPARE);
      spare = page;
    },
  };
}
