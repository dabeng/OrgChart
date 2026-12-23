import type { GraphModel, GraphVertex } from '../models/GraphData';
export type { GraphModel, GraphVertex } from '../models/GraphData';

export interface GraphSlot {
  vertex?: GraphVertex;
  up: GraphSlot[];
  down: GraphSlot[];
  rank: number;
  x: number;
  width: number;
  height: number;
}
export interface GraphHop {
  a: GraphSlot;
  b: GraphSlot;
  start: number;
  end: number;
  track: number;
  shown: boolean;
}

function orderGraphRanks(ranks: GraphSlot[][]) {
  const sweep = (down: boolean) => {
    for (let i = 0; i < ranks.length; i++) {
      const row = ranks[down ? i : ranks.length - 1 - i];
      const score = (slot: GraphSlot) => {
        const neighbors = down ? slot.up : slot.down;
        return neighbors.length ? neighbors.reduce((sum, n) => sum + n.x, 0) / neighbors.length : slot.x;
      };
      row.sort((a, b) => score(a) - score(b));
      row.forEach((s, j) => { s.x = (j + 0.5) / row.length; });
    }
  };
  ranks.forEach(row => row.forEach((s, i) => { s.x = (i + 0.5) / row.length; }));
  for (let i = 0; i < 3; i++) { sweep(true); sweep(false); }
}

export function positionGraphRanks(ranks: GraphSlot[][]) {
  const gap = 24;
  const widths = ranks.map(row => row.reduce((sum, s) => sum + s.width + gap, -gap));
  const width = widths.reduce((max, w) => Math.max(max, w), 0);
  ranks.forEach((row, i) => {
    let left = (width - widths[i]) / 2;
    for (const s of row) { s.x = left + s.width / 2; left += s.width + gap; }
  });
  // Pull cards towards their neighbors, keeping the established order and clearances.
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < ranks.length; i++) {
      const row = ranks[pass % 2 ? ranks.length - 1 - i : i];
      let left = 0;
      for (const s of row) {
        const degree = s.up.length + s.down.length;
        const wanted = degree ? (s.up.reduce((sum, n) => sum + n.x, 0)
          + s.down.reduce((sum, n) => sum + n.x, 0)) / degree : s.x;
        s.x = Math.max(left + s.width / 2, wanted);
        left = s.x + s.width / 2 + gap;
      }
      let right = width;
      for (let j = row.length - 1; j >= 0; j--) {
        const s = row[j];
        s.x = Math.min(s.x, right - s.width / 2);
        right = s.x - s.width / 2 - gap;
      }
    }
  }
  return width;
}

export type GraphPoint = readonly [number, number];
export type GraphRect = readonly [number, number, number, number];
export type GraphSegment = readonly [GraphPoint, GraphPoint];
const graphClearance = 8;
export const graphSegments = (points: GraphPoint[]): GraphSegment[] => points.slice(1).flatMap((b, i) => {
  const a = points[i];
  return a[0] === b[0] && a[1] === b[1] ? [] : [[a, b]];
});
export const graphOverlap = (a: number, b: number, c: number, d: number) => Math.min(Math.max(a, b), d) > Math.max(Math.min(a, b), c);
const graphBlocked = ([a, b]: GraphSegment, [l, t, r, d]: GraphRect) => a[0] === b[0]
  ? a[0] > l && a[0] < r && graphOverlap(a[1], b[1], t, d)
  : a[1] > t && a[1] < d && graphOverlap(a[0], b[0], l, r);
export const graphPad = ([l, t, r, b]: GraphRect): GraphRect =>
  [l - graphClearance, t - graphClearance, r + graphClearance, b + graphClearance];

function routeMovedGraphEdge(start: GraphPoint, end: GraphPoint, obstacles: GraphRect[], occupied: GraphSegment[]) {
  if ([...start, ...end].some(coordinate => coordinate < 0)) return undefined;
  const outerX = Math.max(start[0], end[0], ...obstacles.map(r => r[2])) + graphClearance;
  const outerY = Math.max(start[1], end[1], ...obstacles.map(r => r[3])) + graphClearance;
  const axis = (i: 0 | 1, outer: number) => [...new Set([0, outer, start[i], end[i],
    ...obstacles.flatMap(r => [r[i], r[i + 2]])])].filter(n => n >= 0).sort((a, b) => a - b);
  const xs = axis(0, outerX), ys = axis(1, outerY);
  const targetX = xs.indexOf(end[0]), targetY = ys.indexOf(end[1]);
  interface Step { x: number; y: number; dir: number; cost: number; score: number; prev?: Step }
  const open: Step[] = [], best = new Map<number, number>();
  const id = (x: number, y: number, dir: number) => (y * xs.length + x) * 2 + dir;
  function enqueue(x: number, y: number, dir: number, cost: number, prev?: Step) {
    const key = id(x, y, dir);
    if (cost >= (best.get(key) ?? Infinity)) return;
    best.set(key, cost);
    const step = { x, y, dir, cost, score: cost + Math.abs(xs[x] - end[0]) + Math.abs(ys[y] - end[1]), prev };
    let i = open.length;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (open[parent].score <= step.score) break;
      open[i] = open[parent]; i = parent;
    }
    open[i] = step;
  }
  function dequeue() {
    const first = open[0], last = open.pop()!;
    if (!open.length) return first;
    let i = 0;
    while (i * 2 + 1 < open.length) {
      let child = i * 2 + 1;
      if (child + 1 < open.length && open[child + 1].score < open[child].score) child++;
      if (last.score <= open[child].score) break;
      open[i] = open[child]; i = child;
    }
    open[i] = last;
    return first;
  }
  enqueue(xs.indexOf(start[0]), ys.indexOf(start[1]), 1, 0);
  while (open.length) {
    const step = dequeue(), { x, y, dir, cost } = step;
    if (best.get(id(x, y, dir)) !== cost) continue;
    if (x === targetX && y === targetY) {
      const result: GraphPoint[] = [];
      for (let link: Step | undefined = step; link; link = link.prev) result.push([xs[link.x], ys[link.y]]);
      return result.reverse();
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || nx >= xs.length || ny < 0 || ny >= ys.length) continue;
      const a: GraphPoint = [xs[x], ys[y]], b: GraphPoint = [xs[nx], ys[ny]];
      if (obstacles.some(rect => graphBlocked([a, b], rect))) continue;
      const along = dx ? 0 : 1, across = 1 - along;
      const length = Math.abs(b[along] - a[along]);
      const crowded = occupied.some(([c, d]) => c[across] === d[across] && Math.abs(a[across] - c[across]) < 5
        && graphOverlap(a[along], b[along], Math.min(c[along], d[along]), Math.max(c[along], d[along])));
      enqueue(nx, ny, along, cost + length * (crowded ? 3 : 1) + (along === dir ? 0 : 16), step);
    }
  }
  return undefined;
}

export function simplifyGraphRoute(points: GraphPoint[]) {
  const route: GraphPoint[] = [points[0]];
  for (const [, b] of graphSegments(points)) {
    const last = route[route.length - 1], before = route[route.length - 2];
    if (before && (last[0] === before[0] && last[0] === b[0] || last[1] === before[1] && last[1] === b[1])) {
      route[route.length - 1] = b;
    } else route.push(b);
  }
  return route;
}
export function visibleGraph(graph: GraphModel, visibleLevel: number) {
  const visible = new Set<GraphVertex>();
  for (const v of graph.order) {
    if (!v.parents.size && visibleLevel !== 0) visible.add(v);
    if (visible.has(v) && !v.collapsed) for (const child of v.children.keys()) visible.add(child);
  }
  return visible;
}

export const graphDash = [6, 4];

export function graphLayout(graph: GraphModel, edgeTypes: import('../orgchart').Options['edgeTypes']) {
  const styles = new Map(Object.entries(edgeTypes ?? {}));
  const legend = new Map<string, { label: string; dashed: boolean }>();
  const ranks: GraphSlot[][] = [];
  const slots = new Map<GraphVertex, GraphSlot>();
  const addSlot = (rank: number, vertex?: GraphVertex): GraphSlot => {
    const slot = { rank, vertex, up: [], down: [], x: 0, width: 12, height: 0 };
    (ranks[rank] ||= []).push(slot);
    return slot;
  };
  for (const v of graph.order) slots.set(v, addSlot(v.rank, v));
  const gaps: GraphHop[][] = ranks.map(() => []);
  const routes: { from: GraphVertex; to: GraphVertex; edge: import('../orgchart').GraphEdge; hops: GraphHop[] }[] = [];
  for (const from of graph.order) {
    for (const [to, edge] of from.children) {
      const hops: GraphHop[] = [];
      let a = slots.get(from)!;
      // Virtual slots reserve a passage through each intervening rank.
      for (let rank = from.rank + 1; rank <= to.rank; rank++) {
        const b = rank === to.rank ? slots.get(to)! : addSlot(rank);
        const hop = { a, b, start: 0, end: 0, track: 0, shown: true };
        a.down.push(b); b.up.push(a);
        gaps[rank - 1].push(hop); hops.push(hop);
        a = b;
      }
      if (edge.kind !== undefined && !legend.has(edge.kind)) {
        const style = styles.get(edge.kind);
        legend.set(edge.kind, { label: style?.label ?? edge.kind, dashed: style?.lineStyle === 'dashed' });
      }
      routes.push({ from, to, edge, hops });
    }
  }
  orderGraphRanks(ranks);
  return { ranks, slots, gaps, routes, legend };
}

export type GraphPreview = { origins: Map<GraphVertex, GraphPoint>; dx: number; dy: number };
export function placeGraph<T extends { from: GraphVertex; to: GraphVertex; route?: GraphPoint[] }>(
  baseRects: Map<GraphVertex, GraphRect>, routePaths: T[], horizontal: boolean, preview?: GraphPreview) {
  const layout = new Map(baseRects), moved = new Set<GraphVertex>();
  for (const [v, [l, t, r, b]] of baseRects) {
    const saved = v.data.graphPosition;
    const origin = preview?.origins.get(v);
    const point = preview && origin ? [origin[0] + preview.dx, origin[1] + preview.dy] : saved && [saved.x, saved.y];
    if (!point) continue;
    const [x, y] = horizontal ? [point[0], t] : point;
    if (x === l && y === t) continue;
    layout.set(v, [x, y, x + r - l, y + b - t]);
    moved.add(v);
  }
  const changedRects = [...moved].map(v => graphPad(layout.get(v)!));
  for (const v of moved) {
    const [l, t, r, b] = graphPad(layout.get(v)!);
    for (const [other, rect] of layout) {
      if (other !== v && graphOverlap(l, r, rect[0], rect[2]) && graphOverlap(t, b, rect[1], rect[3])) return;
    }
  }
  const routes = new Map<T, GraphPoint[]>();
  const reroute = [];
  for (const entry of routePaths) {
    if (moved.has(entry.from) || moved.has(entry.to) ||
      graphSegments(entry.route!).some(segment => changedRects.some(rect => graphBlocked(segment, rect)))) {
      reroute.push(entry);
    } else routes.set(entry, entry.route!);
  }
  const obstacles = [...layout.values()].map(graphPad);
  const occupied = [...routes.values()].flatMap(graphSegments);
  for (const entry of reroute) {
    const route = entry.route!, start = route[0], end = route[route.length - 1];
    const from = layout.get(entry.from)!, to = layout.get(entry.to)!;
    const a: GraphPoint = [start[0] + from[0] - baseRects.get(entry.from)![0], from[3]];
    const b: GraphPoint = [end[0] + to[0] - baseRects.get(entry.to)![0], to[1]];
    const out: GraphPoint = [a[0], a[1] + graphClearance], into: GraphPoint = [b[0], b[1] - graphClearance];
    const exits: [GraphPoint, GraphPoint][] = [[a, out]];
    const entries: [GraphPoint, GraphPoint][] = [[b, into]];
    if (!horizontal) {
      const sides = ([l, t, r, b]: GraphRect, other: GraphRect): [GraphPoint, GraphPoint][] => {
        const y = Math.round((t + b) / 2);
        const candidates: [GraphPoint, GraphPoint][] = [[[r, y], [r + graphClearance, y]], [[l, y], [l - graphClearance, y]]];
        return other[2] <= l ? candidates.reverse() : candidates;
      };
      exits.push(...sides(from, to));
      entries.push(...sides(to, from), [[b[0], to[3]], [b[0], to[3] + graphClearance]]);
    }
    let nextRoute: GraphPoint[] | undefined;
    for (const [port, stub] of exits) {
      if ([...layout].some(([v, rect]) => v !== entry.from && graphBlocked([port, stub], rect))) continue;
      for (const [destination, approach] of entries) {
        if ([...layout].some(([v, rect]) => v !== entry.to && graphBlocked([approach, destination], rect))) continue;
        const middle = routeMovedGraphEdge(stub, approach, obstacles, occupied);
        if (!middle) continue;
        nextRoute = simplifyGraphRoute([port, ...middle, destination]);
        break;
      }
      if (nextRoute) break;
    }
    if (!nextRoute) return;
    routes.set(entry, nextRoute);
    occupied.push(...graphSegments(nextRoute));
  }
  return { layout, routes };
}
