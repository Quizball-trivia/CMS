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
    prepareFrame(ORIGIN, false);
    prepareFrame(ORIGIN, false);
    expect(spares()).toHaveLength(1);
    const spare = spares()[0]!;
    // A real browser keeps the page in a frame that it moves; jsdom does not.
    Object.defineProperty(spare, 'contentWindow', { value: spare.contentWindow });
    says(spare, 'spare');
    const told = vi.spyOn(spare.contentWindow!, 'postMessage').mockImplementation(() => undefined);
    const { frame, answered } = openFrame(slot, { origin: ORIGIN, path: PATH, title: 'Chess' });
    expect([frame, frame.parentElement, frame.title]).toEqual([spare, slot, 'Chess']);
    expect(told).toHaveBeenCalledWith({ source: 'qb-hq', open: PATH }, ORIGIN);
    answered();
    vi.advanceTimersByTime(20_000);
    expect(frame.src).toBe(`${ORIGIN}/dev/studio/play?spare=1`);
  });

  it('is loaded the usual way when it does not answer', () => {
    prepareFrame(ORIGIN, false);
    says(spares()[0]!, 'spare');
    const { frame } = openFrame(slot, { origin: ORIGIN, path: PATH, title: 'Chess' });
    vi.advanceTimersByTime(6_000);
    expect(frame.src).toBe(ORIGIN + PATH);
  });

  it('is not waited for: one that is still loading, another address, a browser that cannot move it', () => {
    prepareFrame(ORIGIN, false);
    expect(openFrame(slot, { origin: ORIGIN, path: PATH, title: 'Chess' }).frame.src).toBe(ORIGIN + PATH);
    says(spares()[0]!, 'spare');
    expect(openFrame(slot, { origin: 'https://other.test', path: PATH, title: 'Chess' }).frame.src).toBe(`https://other.test${PATH}`);
    dropSpare();
    delete proto.moveBefore;
    prepareFrame(ORIGIN, false);
    expect(spares()).toHaveLength(0);
  });
});
