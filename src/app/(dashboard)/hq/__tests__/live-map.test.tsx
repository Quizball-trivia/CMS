import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HarnessFlow, HarnessFlowMaker } from '@/types';

vi.mock('@/hooks', () => ({ useHarnessFlow: vi.fn(), useHqClock: () => new Date() }));

const { asOf, headline, makerState, MapView } = await import('../content/live-map');
const { COLUMNS, gamePower, layoutMap, MIN_WIDTH, pathOf } = await import('../content/live-map-layout');

// An invented map.
const AT = '2026-12-23T12:00:00.000Z';
const NOW = Date.parse(AT);
const step = (name: string, over = {}) => ({ name, agent: name, agentName: `${name} agent`, model: 'claude-opus-5-5', standIn: false, off: false, running: 0, queued: 0, done24h: 0, failed24h: 0, lastAt: null, ...over });
const maker = (key: string, over: Partial<HarnessFlowMaker> = {}): HarnessFlowMaker => ({ key, name: `Maker ${key}`, what: '', run: 'agents', state: 'quiet', steps: [step('Write')], running: 0, done24h: 0, failed24h: 0, lastAt: null, stores: ['days'], doing: null, ...over });
const game = (key: string, over = {}) => ({ key, name: `Game ${key}`, state: 'on' as const, content: 'A list', store: 'days', routes: [{ maker: 'line', reads: ['pages'] }], daysLeft: 40 as number | null, storedThrough: '2027-02-01', lastStoredAt: null as string | null, lastChangedAt: null as string | null, working: false, ...over });
const flow = (over: Partial<HarnessFlow> = {}): HarnessFlow => ({
  at: AT,
  paused: false,
  sources: [{ key: 'web', name: 'Web', what: '' }, { key: 'books', name: 'Books', what: '' }],
  inputs: [{ key: 'pages', name: 'Pages', what: '', from: ['web'] }, { key: 'facts', name: 'Facts', what: 'Our own facts', from: ['web', 'books'] }],
  makers: [maker('line'), maker('hand', { run: 'person', steps: [] })],
  stores: [{ key: 'bank', name: 'Bank', what: '' }, { key: 'days', name: 'Days', what: '' }],
  games: [game('a', { store: 'bank', daysLeft: null, storedThrough: null }), game('b'), game('c', { routes: [{ maker: 'hand', reads: ['facts'] }], daysLeft: 3 })],
  now: [],
  recent: [],
  ...over,
});

afterEach(cleanup);

describe('the drawing', () => {
  it.each([800, 1120, 1700])('keeps every wire between two neighbouring columns and no box on another (%i wide)', (width) => {
    const map = layoutMap(flow(), width);
    expect(map.width).toBe(Math.max(width, MIN_WIDTH));
    for (const w of map.wires) {
      const c = COLUMNS.indexOf(w.from.col);
      expect(COLUMNS[c + 1]).toBe(w.to.col);
      const left = map.columns[w.from.col].x + map.columns[w.from.col].w;
      const right = map.columns[w.to.col].x;
      // Every x in the path: the numbers after M and H, and the x of each corner.
      const xs = [...w.d.matchAll(/[MH]([\d.]+)|Q([\d.]+) [\d.]+ ([\d.]+)/g)].flatMap((m) => m.slice(1).filter(Boolean).map(Number));
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(left);
      expect(Math.max(...xs)).toBeLessThanOrEqual(right);
    }
    for (const col of COLUMNS) {
      const boxes = map.boxes.filter((b) => b.col === col).sort((a, b) => a.y - b.y);
      boxes.slice(1).forEach((b, i) => expect(b.y).toBeGreaterThanOrEqual(boxes[i].y + boxes[i].h));
      for (const b of boxes) expect(b.y + b.h).toBeLessThanOrEqual(map.height);
    }
    expect(map.columns.game.x + map.columns.game.w).toBeLessThanOrEqual(map.width);
  });

  it('puts current only where there was work', () => {
    const on = (f: HarnessFlow) => Object.fromEntries(layoutMap(f, 1200).wires.map((w) => [w.id, w.on]));
    expect(new Set(Object.values(on(flow())))).toEqual(new Set(['still']));
    const busy = on(flow({ makers: [maker('line', { state: 'working', running: 1 }), maker('hand', { run: 'person', steps: [] })], games: [game('a', { store: 'bank', daysLeft: null, working: true }), game('b'), game('c', { routes: [{ maker: 'hand', reads: ['facts'] }] })] }));
    expect(busy).toMatchObject({ 'source:web>input:pages': 'working', 'input:pages>maker:line': 'working', 'maker:line>store:bank': 'working', 'store:bank>game:a': 'working', 'store:days>game:b': 'still', 'input:facts>maker:hand': 'still', 'source:web>input:facts': 'still' });
  });

  it('puts no current where work only waits', () => {
    const f = flow({ makers: [maker('line', { state: 'waiting' }), maker('hand', { run: 'person', steps: [] })] });
    expect(new Set(layoutMap(f, 1200).wires.map((w) => w.on))).toEqual(new Set(['still']));
  });

  it('is as high as its longest column', () => {
    const one = flow({ makers: [maker('line', { steps: [] })], games: [game('a', { store: 'bank' })] });
    for (const f of [one, flow()]) {
      const map = layoutMap(f, 1200);
      expect(Math.max(...map.boxes.map((b) => b.y + b.h))).toBeLessThanOrEqual(map.height);
    }
  });

  it('is walked by the keyboard column by column', () => {
    expect([...new Set(layoutMap(flow(), 1200).boxes.map((b) => b.col))]).toEqual([...COLUMNS]);
  });

  it('goes by the stored day for a maker with no jobs in HQ', () => {
    const f = flow({ games: [game('c', { routes: [{ maker: 'hand', reads: ['facts'] }], lastStoredAt: '2026-12-23T08:00:00.000Z' })] });
    expect(layoutMap(f, 1200).wires.find((w) => w.id === 'maker:hand>store:days')).toMatchObject({ on: 'today', hand: true });
    expect(gamePower(f, game('c', { lastStoredAt: '2026-12-20T08:00:00.000Z' }))).toBe('still');
    expect(gamePower(f, game('c', { state: 'paused', lastStoredAt: AT }))).toBe('still');
  });

  it('does not take a new day, or other work for the game, as a sign that missing answers were added', () => {
    const f = flow({ makers: [maker('line'), maker('fill', { run: 'outside', steps: [], onlyAnswers: true })], games: [game('c', { routes: [{ maker: 'fill', reads: ['facts'] }], lastStoredAt: '2026-12-23T08:00:00.000Z', working: true })] });
    const on = Object.fromEntries(layoutMap(f, 1200).wires.map((w) => [w.id, w.on]));
    expect(on).toMatchObject({ 'input:facts>maker:fill': 'still', 'maker:fill>store:days': 'still', 'store:days>game:c': 'working' });
  });

  it('follows a pick all the way, and nothing beside it', () => {
    expect([...pathOf(flow(), { col: 'game', key: 'c' }).boxes].sort()).toEqual(['game:c', 'input:facts', 'maker:hand', 'source:books', 'source:web', 'store:days']);
    expect([...pathOf(flow(), { col: 'source', key: 'books' }).boxes].sort()).toEqual(['game:c', 'input:facts', 'maker:hand', 'source:books', 'store:days']);
    expect(pathOf(flow(), { col: 'maker', key: 'line' }).boxes.has('game:c')).toBe(false);
  });
});

describe('the words', () => {
  it('is honest about a maker HQ cannot see', () => {
    expect(makerState(maker('x', { run: 'outside', steps: [] }), false, NOW)).toBe('HQ cannot see it');
    expect(makerState(maker('x', { state: 'off' }), false, NOW)).toBe('Switched off');
    expect(makerState(maker('x', { state: 'today', lastAt: '2026-12-23T10:00:00Z' }), true, NOW)).toBe('Paused');
    expect(makerState(maker('x', { state: 'working', running: 2 }), true, NOW)).toBe('2 running now');
  });

  it('says what is running, or when something last did', () => {
    const job = { id: '1', maker: 'line', step: 'Write', agentName: 'W', model: 'claude-opus-5-5', game: 'b', status: 'running' as const, at: AT };
    expect(headline(flow({ now: [job] }), NOW)).toBe('1 job running now');
    expect(headline(flow({ recent: [{ ...job, status: 'done', at: '2026-12-23T11:00:00Z' }] }), NOW)).toBe('Nothing is running this minute. Last job 1h ago');
    expect(headline(flow({ paused: true }), NOW)).toBe('Agents are paused');
    expect(headline(flow(), NOW)).toBe('No HQ agent job in the last day');
    expect(headline(flow({ makers: [maker('line', { name: 'Builder', run: 'outside', state: 'working', steps: [], doing: 'Building' })] }), NOW)).toBe('Builder working now, outside HQ');
  });

  it('shows nothing as running once the map is out of date', () => {
    const job = { id: '1', maker: 'line', step: 'Write', agentName: 'W', model: null, game: 'b', status: 'running' as const, at: AT };
    const old = flow({ now: [job], makers: [maker('line', { state: 'working', running: 1, steps: [step('Write', { running: 1 })] })], games: [game('b', { working: true })] });
    expect(headline(asOf(old), NOW, true)).toBe('Not live: this is how it was at 23 Dec, 16:00');
    expect(layoutMap(asOf(old), 1200).wires.some((w) => w.on === 'working')).toBe(false);
    const { container } = render(<MapView flow={old} now={NOW} stale />);
    expect(container.querySelector('.hq-live-dot, .hq-node-live, .hq-glow')).toBeNull();
  });
});

it('opens what was clicked, walks along its path, and closes', () => {
  render(<MapView flow={flow()} now={NOW} />);
  const map = screen.getByRole('region', { name: 'Live map' });
  fireEvent.click(within(map).getByRole('button', { name: 'Game c, 3 days left' }));
  expect(within(map).getByRole('heading', { name: 'Game c' })).toBeTruthy();
  expect(map.textContent).toContain('3 days left (stored through 1 February)');
  // The chip in the details, before the box on the map.
  fireEvent.click(within(map).getAllByRole('button', { name: 'Maker hand' })[0]);
  expect(map.textContent).toContain('only when somebody starts it');
  expect(map.textContent).toContain('1 game: Game c');
  // Closing gives the keyboard back to the box that was open.
  fireEvent.click(within(map).getByRole('button', { name: 'Close' }));
  expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Maker hand/);
  fireEvent.click(document.activeElement!);
  within(map).getByRole('button', { name: 'Close' }).focus();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Maker hand/);
  expect(within(map).queryByRole('button', { name: 'Close' })).toBeNull();
  expect(map.textContent).toContain('Click anything to see its whole path.');
});
