import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dropSpare, openFrame, prepareFrame } from '../studio/frames';

const ORIGIN = 'https://games.studio.test';
const PATH = '/dev/studio/play?game=chess&flow=match&locale=en';
const OTHER = '/dev/studio/play?game=darts&flow=solo&locale=en';
const SPARE = '/dev/studio/play?spare=1';
const proto = Element.prototype as unknown as { moveBefore?: (node: Node, before: Node | null) => void };
const spares = () => document.querySelectorAll<HTMLIFrameElement>('iframe[src$="spare=1"]');
const says = (frame: HTMLIFrameElement, type: string) => window.dispatchEvent(new MessageEvent('message', { origin: ORIGIN, source: frame.contentWindow, data: { source: 'qb-studio', type } }));

describe('the page that is loaded ahead', () => {
  let slot: HTMLElement;
  beforeEach(() => {
    vi.useFakeTimers();
    proto.moveBefore = function (this: Element, node, before) { this.insertBefore(node, before); };
    slot = document.body.appendChild(document.createElement('div'));
  });
  afterEach(() => { dropSpare(); slot.remove(); delete proto.moveBefore; vi.useRealTimers(); });

  const opening = (path = PATH, fresh = false) => openFrame(slot, { origin: ORIGIN, path, fresh });
  /** The page in this frame: what it was told to open. A real browser keeps it in a frame that is moved; jsdom does not. */
  const pageIn = (frame: HTMLIFrameElement) => {
    Object.defineProperty(frame, 'contentWindow', { value: frame.contentWindow, configurable: true });
    const told: string[] = [];
    vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(((m: { open: string }) => { told.push(m.open); }) as never);
    return told;
  };

  it('becomes the screen that is opened, without loading again, and then the next one', () => {
    prepareFrame(ORIGIN);
    prepareFrame(ORIGIN);
    expect(spares()).toHaveLength(1);
    const spare = spares()[0]!;
    const told = pageIn(spare);
    says(spare, 'spare');
    const { frame, leave } = opening();
    expect([frame, frame.parentElement]).toEqual([spare, slot]);
    says(frame, 'ready');
    vi.advanceTimersByTime(60_000);
    expect(frame.src).toBe(ORIGIN + SPARE);
    leave();
    expect([frame.isConnected, slot.childElementCount]).toEqual([true, 0]);
    expect(opening(OTHER).frame).toBe(frame);
    expect(told).toEqual([PATH, SPARE, OTHER]);
  });

  it('is told what to open as soon as it is there, when somebody was faster', () => {
    prepareFrame(ORIGIN);
    const spare = spares()[0]!;
    const told = pageIn(spare);
    opening().leave();
    expect(opening(OTHER).frame).toBe(spare);
    // Nothing else is loaded meanwhile.
    prepareFrame(ORIGIN);
    expect([told, document.querySelectorAll('iframe').length]).toEqual([[], 1]);
    says(spare, 'spare');
    expect(told).toEqual([OTHER]);
  });

  it('waits again also when it was loaded for a screen that nobody waited for', () => {
    const { frame, leave } = opening();
    const told = pageIn(frame);
    leave();
    says(frame, 'ready');
    expect(told).toEqual([SPARE]);
    expect(opening(OTHER).frame).toBe(frame);
    expect(told).toEqual([SPARE, OTHER]);
  });

  it('is not used again when its screen broke, or when its game was changed', () => {
    const broke = opening();
    pageIn(broke.frame);
    says(broke.frame, 'error');
    broke.leave();
    expect(broke.frame.isConnected).toBe(false);
    const first = opening();
    pageIn(first.frame);
    says(first.frame, 'ready');
    first.leave();
    const next = opening(PATH, true);
    expect([next.frame === first.frame, first.frame.isConnected]).toEqual([false, false]);
  });

  it('is loaded the usual way when it does not answer, or never comes', () => {
    prepareFrame(ORIGIN);
    pageIn(spares()[0]!);
    says(spares()[0]!, 'spare');
    const silent = opening();
    vi.advanceTimersByTime(6_000);
    expect(silent.frame.src).toBe(ORIGIN + PATH);
    silent.leave();
    dropSpare();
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
    dropSpare();
    delete proto.moveBefore;
    prepareFrame(ORIGIN);
    expect(spares()).toHaveLength(0);
    const { frame, leave } = opening();
    leave();
    expect(frame.isConnected).toBe(false);
  });
});
