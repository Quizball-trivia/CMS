import type { HarnessFlow, HarnessFlowGame, HarnessFlowState } from '@/types';

// Where everything on the live map sits, and how its wires run. Pure, so a test can hold it to its one rule: a wire
// only runs in the space between two neighbouring columns, never behind a box.

export const COLUMNS = ['source', 'input', 'maker', 'store', 'game'] as const;
export type Column = (typeof COLUMNS)[number];
export interface Pick {
  col: Column;
  key: string;
}
export interface Box {
  col: Column;
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Wire {
  id: string;
  from: Pick;
  to: Pick;
  d: string;
  /** What runs through it: nothing seen, something in the last day, or something right now. */
  on: 'still' | 'today' | 'working';
  /** The work behind it is started by a person. */
  hand: boolean;
}
export interface MapLayout {
  width: number;
  height: number;
  columns: Record<Column, { x: number; w: number }>;
  boxes: Box[];
  wires: Wire[];
}

export const MIN_WIDTH = 1040;
const WIDTH: Record<Column, number> = { source: 132, input: 170, maker: 238, store: 122, game: 212 };
/** How the free width is shared by the four spaces: the busiest one gets most. */
const SHARE = [0.16, 0.45, 0.21, 0.18];
const PAD = 18;
const TOP = 44;
const ROW = 25;
export const STEP_ROW = 18;
const DAY_MS = 86_400_000;

const id = (p: Pick) => `${p.col}:${p.key}`;
const power = (s: HarnessFlowState): Wire['on'] => (s === 'working' ? 'working' : s === 'today' ? 'today' : 'still');
const stronger = (a: Wire['on'], b: Wire['on']): Wire['on'] => (a === 'working' || b === 'working' ? 'working' : a === 'today' || b === 'today' ? 'today' : 'still');

/** Pure: every box and wire that belongs to what was picked, by id: the whole way from the fact to the game. */
export function pathOf(flow: HarnessFlow, pick: Pick): { boxes: Set<string>; wires: Set<string> } {
  const boxes = new Set<string>([id(pick)]);
  const wires = new Set<string>();
  const add = (a: Pick, b: Pick) => {
    boxes.add(id(a)).add(id(b));
    wires.add(`${id(a)}>${id(b)}`);
  };
  for (const g of flow.games) {
    if (pick.col === 'game' && g.key !== pick.key) continue;
    if (pick.col === 'store' && g.store !== pick.key) continue;
    for (const r of g.routes) {
      if (pick.col === 'maker' && r.maker !== pick.key) continue;
      // A maker that reads nothing we list still has its way to the game.
      if (r.reads.length === 0 && pick.col !== 'input' && pick.col !== 'source') {
        add({ col: 'maker', key: r.maker }, { col: 'store', key: g.store });
        add({ col: 'store', key: g.store }, { col: 'game', key: g.key });
      }
      for (const i of r.reads) {
        const from = flow.inputs.find((x) => x.key === i)?.from ?? [];
        if (pick.col === 'input' && i !== pick.key) continue;
        if (pick.col === 'source' && !from.includes(pick.key)) continue;
        for (const s of from) if (pick.col !== 'source' || s === pick.key) add({ col: 'source', key: s }, { col: 'input', key: i });
        add({ col: 'input', key: i }, { col: 'maker', key: r.maker });
        add({ col: 'maker', key: r.maker }, { col: 'store', key: g.store });
        add({ col: 'store', key: g.store }, { col: 'game', key: g.key });
      }
    }
  }
  return { boxes, wires };
}

/** Pure: whether a game got anything lately: its own stored day, or for a shared stock the makers that fill it. */
export function gamePower(flow: HarnessFlow, g: HarnessFlowGame): Wire['on'] {
  if (g.working) return 'working';
  if (g.state === 'paused') return 'still';
  if (g.lastStoredAt) return Date.parse(flow.at) - Date.parse(g.lastStoredAt) < DAY_MS ? 'today' : 'still';
  if (g.daysLeft !== null) return 'still';
  return g.routes.some((r) => flow.makers.find((m) => m.key === r.maker && m.run === 'agents' && power(m.state) !== 'still')) ? 'today' : 'still';
}

/** A wire with square turns and soft corners: out of a box, along its own lane, into the next box. */
function route(x1: number, y1: number, lane: number, x2: number, y2: number): string {
  if (Math.abs(y1 - y2) < 1) return `M${x1} ${y1}H${x2}`;
  const s = y2 > y1 ? 1 : -1;
  const r = Math.min(6, Math.abs(y2 - y1) / 2, Math.abs(lane - x1), Math.abs(x2 - lane));
  return `M${x1} ${y1}H${lane - r}Q${lane} ${y1} ${lane} ${y1 + s * r}V${y2 - s * r}Q${lane} ${y2} ${lane + r} ${y2}H${x2}`;
}

export function layoutMap(flow: HarnessFlow, given: number): MapLayout {
  const width = Math.max(MIN_WIDTH, Math.floor(given));
  const free = width - PAD * 2 - COLUMNS.reduce((t, c) => t + WIDTH[c], 0);
  const columns = {} as MapLayout['columns'];
  let x = PAD;
  COLUMNS.forEach((c, i) => {
    columns[c] = { x: Math.round(x), w: WIDTH[c] };
    x += WIDTH[c] + free * (SHARE[i] ?? 0);
  });

  const boxes: Box[] = [];
  const stores = flow.stores.filter((s) => flow.games.some((g) => g.store === s.key));
  let y = TOP;
  for (const s of stores) {
    const games = flow.games.filter((g) => g.store === s.key);
    const top = y;
    games.forEach((g, i) => boxes.push({ col: 'game', key: g.key, ...columns.game, y: top + i * ROW, h: ROW - 3 }));
    y = top + games.length * ROW + 16;
  }

  // A column of boxes, spread over the height. Every one keeps its order.
  const stack = (col: Column, items: Array<{ key: string; h: number }>, height: number) => {
    const total = items.reduce((t, i) => t + i.h, 0);
    const gap = items.length > 1 ? Math.max(10, (height - TOP - total) / (items.length - 1)) : 0;
    let at = TOP;
    for (const i of items) {
      boxes.push({ col, key: i.key, ...columns[col], y: Math.round(at), h: i.h });
      at += i.h + gap;
    }
    return at - gap;
  };
  const makers = flow.makers.filter((m) => flow.games.some((g) => g.routes.some((r) => r.maker === m.key)));
  const makerItems = makers.map((m) => ({ key: m.key, h: 46 + (m.steps.length ? m.steps.length * STEP_ROW + 6 : 0) }));
  const inputs = flow.inputs.filter((i) => flow.games.some((g) => g.routes.some((r) => r.reads.includes(i.key))));
  const inputItems = inputs.map((i) => ({ key: i.key, h: 48 }));
  const sourceItems = flow.sources.filter((s) => inputs.some((i) => i.from.includes(s.key))).map((s) => ({ key: s.key, h: 48 }));
  const height = Math.max(y, ...[makerItems, inputItems, sourceItems].map((items) => TOP + items.reduce((t, i) => t + i.h + 10, 0)));
  stack('maker', makerItems, height);
  stack('input', inputItems, height - 60);
  stack('source', sourceItems, height - 60);
  // A store sits beside the middle of its games.
  for (const s of stores) {
    const mine = boxes.filter((b) => b.col === 'game' && flow.games.find((g) => g.key === b.key)?.store === s.key);
    const mid = (mine[0].y + mine[mine.length - 1].y + mine[mine.length - 1].h) / 2;
    boxes.push({ col: 'store', key: s.key, ...columns.store, y: Math.round(mid - 24), h: 48 });
  }

  const makerOf = new Map(makers.map((m) => [m.key, m]));
  const links = new Map<string, Omit<Wire, 'd'>>();
  const link = (from: Pick, to: Pick, on: Wire['on'], hand = false) => {
    const key = `${id(from)}>${id(to)}`;
    const had = links.get(key);
    links.set(key, { id: key, from, to, on: had ? stronger(had.on, on) : on, hand });
  };
  for (const g of flow.games) {
    for (const r of g.routes) {
      const m = makerOf.get(r.maker);
      if (!m) continue;
      const hand = m.run === 'person';
      // A maker with no jobs in HQ is only known by the days it stored, game by game. One that only adds answers stores no day.
      const on = m.steps.length || m.onlyAnswers ? power(m.state) : gamePower(flow, g);
      for (const i of r.reads) link({ col: 'input', key: i }, { col: 'maker', key: r.maker }, hand && g.daysLeft === null ? 'still' : on, hand);
      link({ col: 'maker', key: r.maker }, { col: 'store', key: g.store }, hand && g.daysLeft === null ? 'still' : on, hand);
    }
    link({ col: 'store', key: g.store }, { col: 'game', key: g.key }, gamePower(flow, g));
  }
  // Only a page is read at the moment of writing. When our own databases are filled is not something HQ sees.
  for (const i of inputs) for (const s of i.from) {
    const live = i.key === 'pages' ? [...links.values()].filter((l) => l.from.key === 'pages' && !l.hand).reduce<Wire['on']>((t, l) => stronger(t, l.on), 'still') : 'still';
    link({ col: 'source', key: s }, { col: 'input', key: i.key }, live);
  }

  const boxOf = new Map(boxes.map((b) => [id(b), b]));
  const all = [...links.values()].filter((l) => boxOf.has(id(l.from)) && boxOf.has(id(l.to)));
  const wires: Wire[] = [];
  COLUMNS.slice(0, -1).forEach((col, c) => {
    const here = all.filter((l) => l.from.col === col);
    const next = COLUMNS[c + 1];
    const x1 = columns[col].x + columns[col].w;
    const x2 = columns[next].x;
    // One lane per box on the left; its wires leave together and part where they are needed.
    const left = boxes.filter((b) => b.col === col && here.some((l) => l.from.key === b.key)).sort((a, b) => a.y - b.y);
    const lane = new Map(left.map((b, i) => [b.key, x1 + ((x2 - x1) * (left.length - i)) / (left.length + 1)]));
    for (const l of here) {
      const a = boxOf.get(id(l.from))!;
      const b = boxOf.get(id(l.to))!;
      const into = here.filter((o) => id(o.to) === id(l.to)).sort((p, q) => boxOf.get(id(p.from))!.y - boxOf.get(id(q.from))!.y);
      const room = Math.min(b.h - 12, 36);
      const y2 = into.length === 1 ? b.y + Math.min(b.h, 46) / 2 : b.y + 6 + (room * (into.indexOf(l) + 0.5)) / into.length;
      const y1 = a.y + Math.min(a.h, 46) / 2;
      wires.push({ ...l, d: route(x1, Math.round(y1) + 0.5, Math.round(lane.get(a.key)!) + 0.5, x2, Math.round(y2) + 0.5) });
    }
  });
  const rank = { still: 0, today: 1, working: 2 };
  wires.sort((a, b) => rank[a.on] - rank[b.on]);
  // The keyboard walks the map as the eye does: column by column, top to bottom.
  boxes.sort((a, b) => COLUMNS.indexOf(a.col) - COLUMNS.indexOf(b.col) || a.y - b.y);
  return { width, height: height + 12, columns, boxes, wires };
}
