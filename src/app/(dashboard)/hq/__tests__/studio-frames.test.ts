import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { outdate, openFrame, prepareFrame } from '../studio/frames';

const ORIGIN = 'https://games.studio.test';
const PATH = '/dev/studio/play?game=chess&flow=match&locale=en';
const OTHER = '/dev/studio/play?game=darts&flow=solo&locale=en';
const SPARE = '/dev/studio/play?spare=1';
const proto = Element.prototype as unknown as { moveBefore?: (node: Node, before: Node | null) => void };
const spares = () => document.querySelectorAll<HTMLIFrameElement>('iframe[src$="spare=1"]');
const says = (frame: HTMLIFrameElement, type: string, turn?: number) => window.dispatchEvent(new MessageEvent('message', { origin: ORIGIN, source: frame.contentWindow, data: { source: 'qb-studio', type, turn } }));

describe('the page that is loaded ahead', () => {
  let slot: HTMLElement;
  beforeEach(() => {
    vi.useFakeTimers();
    proto.moveBefore = function (this: Element, node, before) { this.insertBefore(node, before); };
    slot = document.body.appendChild(document.createElement('div'));
  });
  afterEach(() => { outdate(); slot.remove(); delete proto.moveBefore; vi.useRealTimers(); });

  const opening = (path = PATH, fresh = false) => openFrame(slot, { origin: ORIGIN, path, fresh });
  /** The page in this frame: what it was told to open. A real browser keeps it in a frame that is moved; jsdom does not. */
  const pageIn = (frame: HTMLIFrameElement) => {
    Object.defineProperty(frame, 'contentWindow', { value: frame.contentWindow, configurable: true });
    const told: string[] = [];
    let turn = 0;
    vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(((m: { open: string; turn: number }) => { told.push(m.open); turn = m.turn; }) as never);
    return { told, turn: () => turn };
  };

  it('becomes the screen that is opened, without loading again, and then the next one', () => {
    prepareFrame(ORIGIN);
    prepareFrame(ORIGIN);
    expect(spares()).toHaveLength(1);
    const spare = spares()[0]!;
    const page = pageIn(spare);
    says(spare, 'spare');
    const { frame, about, leave } = opening();
    expect([frame, frame.parentElement]).toEqual([spare, slot]);
    says(frame, 'ready', page.turn());
    expect([about({ turn: page.turn() }), about({ turn: page.turn() - 1 }), about({})]).toEqual([true, false, false]);
    vi.advanceTimersByTime(60_000);
    expect(frame.src).toBe(ORIGIN + SPARE);
    leave();
    expect([frame.isConnected, slot.childElementCount]).toEqual([true, 0]);
    expect(opening(OTHER).frame).toBe(frame);
    expect(page.told).toEqual([PATH, SPARE, OTHER]);
  });

  it('is told what to open as soon as it is there, when somebody was faster', () => {
    prepareFrame(ORIGIN);
    const spare = spares()[0]!;
    const page = pageIn(spare);
    opening().leave();
    expect(opening(OTHER).frame).toBe(spare);
    // Nothing else is loaded meanwhile.
    prepareFrame(ORIGIN);
    expect([page.told, document.querySelectorAll('iframe').length]).toEqual([[], 1]);
    says(spare, 'spare');
    expect(page.told).toEqual([OTHER]);
  });

  it('is one page also when somebody clicks on before the first one is there', () => {
    const first = opening();
    const page = pageIn(first.frame);
    first.leave();
    expect(opening(OTHER).frame).toBe(first.frame);
    expect(document.querySelectorAll('iframe')).toHaveLength(1);
    says(first.frame, 'spare');
    expect(page.told).toEqual([OTHER]);
  });

  it('is not used again when its screen broke or never came, or when the games were changed', () => {
    /** Opens a screen, and has it say this. */
    const shown = (word: string, fresh = false) => {
      const open = opening(PATH, fresh);
      const page = pageIn(open.frame);
      says(open.frame, 'spare');
      says(open.frame, word, page.turn());
      return open;
    };
    const broke = shown('error');
    broke.leave();
    const never = opening();
    vi.advanceTimersByTime(30_000);
    never.leave();
    expect([broke.frame.isConnected, never.frame.isConnected]).toEqual([false, false]);
    for (const change of [() => opening(PATH, true), () => { outdate(); return opening(); }]) {
      const first = shown('ready');
      first.leave();
      expect(first.frame.isConnected).toBe(true);
      const next = change();
      expect([next.frame === first.frame, first.frame.isConnected]).toEqual([false, false]);
      next.leave();
      outdate();
    }
    // Changed while it is open: another one is loaded ahead, and this one is gone when it is left.
    const open = shown('ready', true);
    // The news of the change it was loaded for: no other page is needed.
    outdate();
    prepareFrame(ORIGIN);
    expect([...spares()]).toEqual([open.frame]);
    vi.advanceTimersByTime(20_000);
    outdate();
    prepareFrame(ORIGIN);
    open.leave();
    expect([open.frame.isConnected, spares().length]).toEqual([false, 1]);
  });

  it('does not take an error of the screen before for one of the new screen', () => {
    prepareFrame(ORIGIN);
    const frame = spares()[0]!;
    const page = pageIn(frame);
    says(frame, 'spare');
    const first = opening();
    const before = page.turn();
    says(frame, 'ready', before);
    first.leave();
    const second = opening(OTHER);
    says(frame, 'error', before);
    says(frame, 'opening', page.turn() - 1);
    // It never answers about the new one, so it is loaded the usual way.
    vi.advanceTimersByTime(6_000);
    expect(frame.src).toBe(ORIGIN + OTHER);
    says(frame, 'ready');
    second.leave();
    expect(opening().frame).toBe(frame);
  });

  it('is loaded again when its server was only starting', () => {
    prepareFrame(ORIGIN);
    const frame = spares()[0]!;
    pageIn(frame);
    const load = vi.spyOn(frame, 'src', 'set');
    frame.dispatchEvent(new Event('load'));
    vi.advanceTimersByTime(10_000);
    expect(load).toHaveBeenCalledWith(ORIGIN + SPARE);
    says(frame, 'spare');
    vi.advanceTimersByTime(60_000);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('takes no late word of the page it replaced for the new one', () => {
    prepareFrame(ORIGIN);
    const frame = spares()[0]!;
    const page = pageIn(frame);
    says(frame, 'spare');
    opening();
    vi.advanceTimersByTime(6_000);
    const load = vi.spyOn(frame, 'src', 'set');
    says(frame, 'opening', page.turn());
    frame.dispatchEvent(new Event('load'));
    vi.advanceTimersByTime(10_000);
    expect(load).toHaveBeenCalledWith(ORIGIN + PATH);
  });

  it('waits longer each time its server is not there, but not when somebody opens a screen', () => {
    prepareFrame(ORIGIN);
    const frame = spares()[0]!;
    pageIn(frame);
    const load = vi.spyOn(frame, 'src', 'set');
    const blank = () => frame.dispatchEvent(new Event('load'));
    blank();
    vi.advanceTimersByTime(10_000);
    blank();
    vi.advanceTimersByTime(19_000);
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_000);
    expect(load).toHaveBeenCalledTimes(2);
    blank();
    opening();
    vi.advanceTimersByTime(10_000);
    expect(load).toHaveBeenLastCalledWith(ORIGIN + PATH);
  });

  it('is loaded the usual way when it does not answer, or never comes', () => {
    prepareFrame(ORIGIN);
    pageIn(spares()[0]!);
    says(spares()[0]!, 'spare');
    const silent = opening();
    vi.advanceTimersByTime(6_000);
    expect(silent.frame.src).toBe(ORIGIN + PATH);
    silent.leave();
    outdate();
    prepareFrame(ORIGIN);
    const never = opening();
    vi.advanceTimersByTime(29_000);
    expect(never.frame.src).toBe(ORIGIN + SPARE);
    vi.advanceTimersByTime(1_000);
    expect(never.frame.src).toBe(ORIGIN + PATH);
    never.leave();
  });

  it('is not used for another address, nor by a browser that cannot move it', () => {
    prepareFrame(ORIGIN);
    openFrame(slot, { origin: 'https://other.test', path: PATH }).leave();
    expect(slot.childElementCount).toBe(0);
    outdate();
    delete proto.moveBefore;
    prepareFrame(ORIGIN);
    expect(spares()).toHaveLength(0);
    const { frame, leave } = opening();
    leave();
    expect(frame.isConnected).toBe(false);
  });
});
