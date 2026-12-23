import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dropSpare, openFrame, prepareFrame } from '../studio/frames';

const ORIGIN = 'https://games.studio.test';
const PATH = '/dev/studio/play?game=chess&flow=match&locale=en';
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

  it('becomes the screen that is opened, without loading again', () => {
    prepareFrame(ORIGIN);
    prepareFrame(ORIGIN);
    expect(spares()).toHaveLength(1);
    const spare = spares()[0]!;
    // A real browser keeps the page in a frame that it moves; jsdom does not.
    Object.defineProperty(spare, 'contentWindow', { value: spare.contentWindow });
    says(spare, 'spare');
    const told = vi.spyOn(spare.contentWindow!, 'postMessage').mockImplementation(() => undefined);
    const { frame, answered, leave } = openFrame(slot, { origin: ORIGIN, path: PATH });
    expect([frame, frame.parentElement]).toEqual([spare, slot]);
    expect(told).toHaveBeenCalledWith({ source: 'qb-hq', open: PATH }, ORIGIN);
    answered(true);
    vi.advanceTimersByTime(20_000);
    expect(frame.src).toBe(`${ORIGIN}/dev/studio/play?spare=1`);
    // Left: the same page waits for the next screen, and becomes it.
    leave();
    expect([frame.isConnected, slot.childElementCount]).toEqual([true, 0]);
    expect(told).toHaveBeenLastCalledWith({ source: 'qb-hq', open: '/dev/studio/play?spare=1' }, ORIGIN);
    expect(openFrame(slot, { origin: ORIGIN, path: PATH }).frame).toBe(frame);
  });

  it('is not used again when its screen never came, or when its game was changed', () => {
    const never = openFrame(slot, { origin: ORIGIN, path: PATH });
    never.leave();
    expect(never.frame.isConnected).toBe(false);
    const first = openFrame(slot, { origin: ORIGIN, path: PATH });
    first.answered(true);
    first.leave();
    const next = openFrame(slot, { origin: ORIGIN, path: PATH, fresh: true });
    expect([next.frame === first.frame, first.frame.isConnected]).toEqual([false, false]);
  });

  it('is loaded the usual way when it does not answer', () => {
    prepareFrame(ORIGIN);
    says(spares()[0]!, 'spare');
    const { frame } = openFrame(slot, { origin: ORIGIN, path: PATH });
    vi.advanceTimersByTime(6_000);
    expect(frame.src).toBe(ORIGIN + PATH);
  });

  it('is not waited for: one that is still loading, another address, a browser that cannot move it', () => {
    prepareFrame(ORIGIN);
    expect(openFrame(slot, { origin: ORIGIN, path: PATH }).frame.src).toBe(ORIGIN + PATH);
    says(spares()[0]!, 'spare');
    expect(openFrame(slot, { origin: 'https://other.test', path: PATH }).frame.src).toBe(`https://other.test${PATH}`);
    dropSpare();
    delete proto.moveBefore;
    prepareFrame(ORIGIN);
    expect(spares()).toHaveLength(0);
  });
});
