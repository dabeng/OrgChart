import { type GraphPoint, type GraphPreview, type GraphModel, graphLayout, visibleGraph, positionGraphRanks, type GraphSlot, type GraphVertex, type GraphRect, placeGraph } from './GraphGeometry';

export type CanvasNode = import('../orgchart').NodeData;
export interface CanvasBox {
  node: CanvasNode;
  level: number; parent?: CanvasBox;
  x: number; y: number; width: number; height: number;
  vertical: boolean; closed: boolean; compact: boolean;
  columns?: number;
  children: CanvasBox[];
  leaves?: CanvasNode[];
}

interface CanvasMetrics {
  width: number; height: number; row: number; column: number;
  indent: number; gutter: number; grid: number; levelGap: number;
}

interface PackedBranch {
  vertical: boolean;
  compact: boolean;
  closed: boolean;
  count?: number;
  children?: PackedBranch[];
}

// This function is serialized into a dedicated worker; keep its inputs self-contained.
function measurePackedTree(data: { root: PackedBranch; metrics: CanvasMetrics }, measure: typeof layoutCanvas) {
  const runs = new WeakSet<CanvasNode>();
  function expand(branch: PackedBranch): CanvasNode {
    const node: CanvasNode = { compact: branch.compact, vertical: branch.vertical, collapsed: branch.closed };
    if (branch.count) {
      node.children = new Array<CanvasNode>(branch.count);
      runs.add(node);
    } else if (branch.children) node.children = branch.children.map(expand);
    return node;
  }
  const root = expand(data.root);
  const scene = { metrics: data.metrics, leafGroups: runs, invalidateIndex() {} } as CanvasScene;
  const box = measure(scene, {
    root, options: { visibleLevel: Infinity }, visibility: { filtered: new Set(), hiddenPeers: new WeakSet(), path: [] },
    compactAt: node => !!node.compact, isClosed: node => !!node.collapsed,
    compactColumns: n => Math.floor(Math.sqrt(n + 1)), isFamilySource: (rows): rows is CanvasNode[][] => Array.isArray(rows[0]),
    childrenOfNode: () => [], familyColumns: () => 1, setBlocked() {}
  });
  function strip(item: CanvasBox) {
    item.node = {};
    delete item.leaves;
    delete item.parent;
    item.children.forEach(strip);
  }
  strip(box);
  return box;
}

export function startTreeWorker(win: Window & typeof globalThis, metrics: CanvasMetrics, root: CanvasNode,
  compactAt: CanvasLayoutInput['compactAt'], closed: CanvasLayoutInput['isClosed'], verticalLevel: number | undefined,
  done: (box?: CanvasBox, error?: unknown) => void) {
  function pack(node: CanvasNode, level: number, parent?: PackedBranch, owner?: CanvasNode): PackedBranch {
    const vertical = !!(parent?.vertical || node.hybrid || node.vertical || (verticalLevel && level + 1 >= verticalLevel));
    const compact = !vertical && compactAt(node, level, !!parent?.compact, owner);
    const result: PackedBranch = { vertical, compact, closed: closed(node, level, compact) };
    const children = node.children;
    if (!result.closed && children?.length) {
      if (children.every(child => !Array.isArray(child) && !child.children?.length)) result.count = children.length;
      else result.children = children.map(child => {
        if (Array.isArray(child)) throw new TypeError('Expected ordinary tree children');
        return pack(child, level + 1, result, node);
      });
    }
    return result;
  }
  function attach(box: CanvasBox, node: CanvasNode, parent?: CanvasBox) {
    box.node = node;
    box.parent = parent;
    if (box.closed || !node.children?.length) return;
    const children = node.children as CanvasNode[];
    if (!box.children.length) box.leaves = children;
    else box.children.forEach((child, i) => attach(child, children[i], box));
  }
  const packed = pack(root, 1);
  let worker: Worker | undefined, url: string | undefined;
  function cancel() {
    worker?.terminate();
    worker = undefined;
    if (url) win.URL.revokeObjectURL(url);
    url = undefined;
  }
  try {
    const code = `self.onmessage=e=>self.postMessage((${measurePackedTree})(e.data,${layoutCanvas}))`;
    url = win.URL.createObjectURL(new win.Blob([code], { type: 'text/javascript' }));
    worker = new win.Worker(url);
    worker.onmessage = (event: MessageEvent<CanvasBox>) => {
      if (!worker) return;
      cancel();
      attach(event.data, root);
      done(event.data);
    };
    worker.onerror = event => {
      event.preventDefault();
      if (!worker) return;
      cancel();
      done(undefined, event.message || 'Worker layout failed');
    };
    worker.postMessage({ metrics, root: packed });
  } catch (error) {
    cancel();
    done(undefined, error);
  }
  return cancel;
}

export class CanvasScene {
  readonly members = new Map<CanvasNode, CanvasBox>();
  readonly links: { x: number; y: number; endX: number; endY: number }[] = [];
  readonly graphLines: GraphPoint[][] = [];
  readonly dashedLines: GraphPoint[][] = [];
  readonly graphTargets = new Map<GraphPoint[], import('../orgchart').GraphEdge>();
  readonly legendItems: { label: string; dashed: boolean; width: number; x: number; y: number }[] = [];
  readonly leafGroups = new WeakSet<CanvasNode>();
  private buckets?: Map<number, Map<number, CanvasBox[]>>;
  private readonly order = new WeakMap<CanvasBox, number>();

  invalidateIndex() { this.buckets = undefined; }

  // Index card centers once per placement. Expand queries to include the card and hit gutter.
  query(left: number, top: number, right: number, bottom: number): Iterable<CanvasBox> {
    const { width, height, gutter, column, row } = this.metrics;
    if (this.members.size < 64 || !(column > 0 && row > 0)) return this.members.values();
    const col = (x: number) => Math.floor(x / column);
    const line = (y: number) => Math.floor(y / row);
    const x0 = col(left - width / 2 - gutter), x1 = col(right + width / 2 + gutter);
    const y0 = line(top - height - gutter), y1 = line(bottom + gutter);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) >= this.members.size ||
      ![x0, x1, y0, y1].every(Number.isSafeInteger)) return this.members.values();
    if (!this.buckets) {
      this.buckets = new Map();
      let index = 0;
      for (const box of this.members.values()) {
        const x = col(box.x), y = line(box.y);
        let cells = this.buckets.get(x);
        if (!cells) this.buckets.set(x, cells = new Map());
        let cell = cells.get(y);
        if (!cell) cells.set(y, cell = []);
        cell.push(box);
        this.order.set(box, index++);
      }
    }
    const hits: CanvasBox[] = [];
    for (let x = x0; x <= x1; x++) {
      const cells = this.buckets.get(x);
      if (!cells) continue;
      for (let y = y0; y <= y1; y++) {
        const cell = cells.get(y);
        if (cell) for (const box of cell) hits.push(box);
      }
    }
    return hits.sort((a, b) => this.order.get(a)! - this.order.get(b)!);
  }
  previewGraph?: (preview?: GraphPreview) => boolean;

  constructor(readonly kind: 'graph' | 'family' | 'tree', public metrics: CanvasMetrics) {}

  center = (box: CanvasBox) => box.vertical || box.compact ? this.metrics.column / 2 : box.width / 2;
}

interface CanvasLayoutInput {
  include?: (node: CanvasNode) => boolean;
  root: CanvasNode;
  graph?: GraphModel;
  layoutGraph?: ReturnType<typeof graphLayout>;
  family?: CanvasNode[][];
  groupsView?: {
    top(): CanvasNode;
    generation(node: CanvasNode): { groups: CanvasNode[][]; index: number };
  };
  options: Pick<import('../orgchart').Options, 'verticalLevel' | 'graphDraggable' | 'graphClipboard' | 'contextMenu'> & { visibleLevel: number };
  visibility: { hiddenPeers: WeakSet<CanvasNode>; filtered: Set<CanvasNode>; path: CanvasNode[] };
  compactAt(node: CanvasNode, level: number, inherited: boolean, parent?: CanvasNode): boolean;
  isClosed(node: CanvasNode, level: number, compact: boolean): boolean;
  childrenOfNode(node: CanvasNode): CanvasNode[];
  isFamilySource(rows: CanvasNode[] | CanvasNode[][]): rows is CanvasNode[][];
  compactColumns(count: number): number;
  familyColumns(count: number, vertical: boolean, compact: boolean): number;
  setBlocked(blocked: boolean): void;
}

export function layoutCanvas(scene: CanvasScene, input: CanvasLayoutInput, previous?: CanvasBox): CanvasBox {
  scene.invalidateIndex();
  const { members, links, graphLines, dashedLines, graphTargets, legendItems, leafGroups } = scene;
  const { width, height, row, column, indent, gutter, grid, levelGap } = scene.metrics;
  const { root, graph, layoutGraph, family, groupsView, options, visibility, compactAt, isClosed,
    childrenOfNode, isFamilySource, compactColumns, familyColumns, setBlocked } = input;
  const { hiddenPeers, filtered, path: isolated } = visibility;

  function measure(node: CanvasNode, level: number, parent?: CanvasBox, shallow = false, old?: CanvasBox): CanvasBox {
    // Only copy-on-write edits pass a previous layout. Unchanged siblings keep their relative geometry.
    if (old && old.node === node && old.level === level && old.parent?.vertical === parent?.vertical &&
      old.parent?.compact === parent?.compact) {
      old.parent = parent;
      return old;
    }
    const children = !shallow && (filtered.has(node) || input.include)
      ? childrenOfNode(node).filter(child => !hiddenPeers.has(child) && (!input.include || input.include(child))) : node.children;
    const vertical = !!(parent?.vertical || node.hybrid || node.vertical || (options.verticalLevel && level + 1 >= options.verticalLevel));
    const compact = !vertical && compactAt(node, level, !!parent?.compact, parent?.node);
    const closed = isClosed(node, level, compact);
    const box: CanvasBox = { node, parent, level, x: 0, y: 0, width: column, height, vertical, compact, closed, children: [] };
    if (shallow || !children?.length || closed) return box;
    if (isFamilySource(children)) throw new TypeError('Canvas requires a tree, not family rows');
    // A uniform run of leaves needs no per-node layout objects, even for a million records.
    if (leafGroups.has(node) || children.every(child => !child.children?.length)) {
      if (!filtered.has(node) && !input.include) leafGroups.add(node);
      box.leaves = children;
      if (compact) {
        box.columns = compactColumns(children.length);
        box.width = column * box.columns;
        box.height = height + row * Math.floor(children.length / box.columns);
        return box;
      }
      box.width = vertical ? column : column * children.length;
      box.height += vertical ? levelGap + row * (children.length - 1) : levelGap;
      return box;
    }
    if (compact) {
      const columns = box.columns = compactColumns(children.length);
      const widths = Array<number>(columns).fill(column);
      const heights = Array<number>(Math.ceil((children.length + 1) / columns)).fill(height);
      children.forEach((child, i) => {
        const sub = measure(child, level + 1, box, false, old?.children[i]);
        const col = (i + 1) % columns, line = Math.floor((i + 1) / columns);
        widths[col] = Math.max(widths[col], sub.width);
        heights[line] = Math.max(heights[line], sub.height);
        box.children.push(sub);
      });
      box.width = box.height = 0;
      widths.forEach((size, i) => { widths[i] = box.width; box.width += size; });
      heights.forEach((size, i) => { heights[i] = box.height; box.height += size + 2 * gutter; });
      box.height -= 2 * gutter;
      box.children.forEach((sub, i) => {
        sub.x = widths[(i + 1) % columns];
        sub.y = heights[Math.floor((i + 1) / columns)];
      });
      return box;
    }
    let offset = 0;
    for (const child of children) {
      const sub = measure(child, level + 1, box, false, old?.children[box.children.length]);
      if (vertical) {
        sub.x = indent;
        sub.y = levelGap + offset;
        offset += sub.height + row - height;
        box.width = Math.max(box.width, indent + sub.width);
        box.height = sub.y + sub.height;
      } else {
        sub.x = offset;
        sub.y = levelGap;
        offset += sub.width;
        box.width = offset;
        box.height = Math.max(box.height, levelGap + sub.height);
      }
      box.children.push(sub);
    }
    return box;
  }

  function measureGraph(data: GraphModel, geometry: ReturnType<typeof graphLayout>): CanvasBox {
    const { slots, ranks, routes, gaps } = geometry;
    const visible = visibleGraph(data, options.visibleLevel);
    if (input.include) for (const v of visible) if (!input.include(v.data)) visible.delete(v);
    members.clear();
    graphLines.length = 0;
    dashedLines.length = 0;
    for (const slot of slots.values()) {
      slot.width = width;
      slot.height = height;
    }
    const span = positionGraphRanks(ranks);
    const tops = [0];
    for (const [rank, hops] of gaps.entries()) {
      const tracks: number[] = [];
      for (const hop of hops) {
        const { a, b } = hop;
        const port = (slot: GraphSlot, neighbors: GraphSlot[], other: GraphSlot) => slot.vertex
          ? slot.x + (neighbors.indexOf(other) - (neighbors.length - 1) / 2) * Math.min(10, width / (neighbors.length + 1))
          : slot.x;
        hop.start = port(a, a.down, b);
        hop.end = port(b, b.up, a);
        const left = Math.min(hop.start, hop.end);
        const free = tracks.findIndex(right => right + 5 < left);
        hop.track = free < 0 ? tracks.length : free;
        tracks[hop.track] = Math.max(hop.start, hop.end);
      }
      tops.push(tops[rank] + height + 30 + tracks.length * 8);
    }
    const baseRects = new Map<GraphVertex, GraphRect>();
    const paths: { from: GraphVertex; to: GraphVertex; edge: import('../orgchart').GraphEdge; dashed: boolean; route: GraphPoint[] }[] = [];
    for (const vertex of visible) {
      const slot = slots.get(vertex)!;
      const box = measure(vertex.data, vertex.rank + 1, undefined, true);
      box.x = slot.x;
      box.y = tops[slot.rank];
      box.closed = vertex.collapsed;
      members.set(vertex.data, box);
      baseRects.set(vertex, [box.x - width / 2, box.y, box.x + width / 2, box.y + height]);
    }
    for (const { from, to, hops, edge } of routes) {
      if (!visible.has(from) || !visible.has(to) || from.collapsed) continue;
      const points: GraphPoint[] = [[hops[0].start, tops[from.rank] + height]];
      for (const h of hops) {
        const y = tops[h.a.rank] + height + 16 + h.track * 8;
        points.push([h.start, y], [h.end, y], [h.end, tops[h.b.rank]]);
      }
      const dashed = edge.kind !== undefined && geometry.legend.get(edge.kind)?.dashed;
      paths.push({ from, to, edge, dashed: !!dashed, route: points });
    }
    const result = measure(root, 1, undefined, true);
    scene.previewGraph = preview => {
      const movable = options.graphDraggable || options.graphClipboard;
      const placement = movable && (preview || [...visible].some(v => v.data.graphPosition))
        ? placeGraph(baseRects, paths, options.graphDraggable === 'horizontal', preview) : undefined;
      if (preview && !placement) return false;
      setBlocked(!!movable && !placement &&
        [...visible].some(v => v.data.graphPosition));
      scene.invalidateIndex();
      let depth = height, graphWidth = Math.max(width, span);
      for (const [vertex, [l, t, r, b]] of placement?.layout ?? baseRects) {
        const box = members.get(vertex.data)!;
        box.x = l + width / 2;
        box.y = t;
        graphWidth = Math.max(graphWidth, r);
        depth = Math.max(depth, b);
      }
      graphLines.length = dashedLines.length = 0;
      graphTargets.clear();
      for (const path of paths) {
        const points = placement?.routes.get(path) ?? path.route;
        if (options.contextMenu) graphTargets.set(points, path.edge);
        (path.dashed ? dashedLines : graphLines).push(points);
        if (placement) for (const [x, y] of points) {
          if (x >= graphWidth) graphWidth = x + 2;
          if (y >= depth) depth = y + 2;
        }
      }
      result.width = graphWidth;
      result.height = positionLegend(graphWidth, depth);
      return true;
    };
    scene.previewGraph();
    return result;
  }

  function positionLegend(graphWidth: number, depth: number) {
    if (legendItems.length) depth += 10;
    for (let i = 0; i < legendItems.length;) {
      const first = i;
      let used = Math.min(graphWidth, legendItems[i++].width);
      while (i < legendItems.length && used + 16 + legendItems[i].width <= graphWidth) {
        used += 16 + legendItems[i++].width;
      }
      let x = (graphWidth - used) / 2;
      for (let j = first; j < i; j++) {
        legendItems[j].x = x;
        legendItems[j].y = depth + 10;
        x += legendItems[j].width + 16;
      }
      depth += 20;
    }
    return depth;
  }
  function measureFamily(groups: CanvasNode[][]): CanvasBox {
    members.clear();
    links.length = 0;
    type Forest = { units: Row[]; width: number; height: number; stacked: boolean };
    type Row = { boxes: CanvasBox[]; width: number; height: number; descendants: (Forest | undefined)[]; x: number; y: number };
    function groupRow(group: CanvasNode[], level: number, parent?: CanvasBox): Row {
      const boxes = group.map(node => measure(node, level, parent, true));
      const descendants = boxes.map(box => {
        const children = box.node.children;
        if (box.closed || !children?.length || !isFamilySource(children)) return;
        return forest(children, level + 1, box);
      });
      const couple = boxes.length === 2 && descendants.filter(Boolean).length <= 1;
      let span = 0, depth = height;
      boxes.forEach((box, i) => {
        const sub = descendants[i];
        const space = Math.max(column, sub?.width ?? 0);
        box.x = span + space / 2;
        span += space;
        if (sub) depth = Math.max(depth, levelGap + sub.height);
      });
      if (couple) {
        span = Math.max(2 * column, descendants[0]?.width ?? 0, descendants[1]?.width ?? 0);
        boxes[0].x = (span - column) / 2;
        boxes[1].x = (span + column) / 2;
      }
      return { boxes, width: span, height: depth, descendants, x: 0, y: 0 };
    }
    function forest(rows: CanvasNode[][], level: number, parent?: CanvasBox): Forest {
      const units = rows.filter(group => !hiddenPeers.has(group[0])).map(group => input.include ? group.filter(input.include) : group)
        .filter(group => group.length).map(group => groupRow(group, level, parent));
      const columns = familyColumns(units.length, !!parent?.vertical, !!parent?.compact);
      const stacked = columns < units.length;
      const widths = Array<number>(columns).fill(0);
      units.forEach((unit, i) => { widths[i % columns] = Math.max(widths[i % columns], unit.width); });
      let span = stacked ? grid : 0;
      const starts = widths.map(w => { const x = span; span += w; return x; });
      let y = 0, depth = 0;
      units.forEach((unit, i) => {
        const col = i % columns;
        if (i && !col) y = depth + levelGap - height;
        unit.x = starts[col] + (widths[col] - unit.width) / 2;
        unit.y = y;
        depth = Math.max(depth, y + unit.height);
      });
      return { units, width: span, height: depth, stacked };
    }
    function place(tree: Forest, start: number, top: number, source?: number) {
      const spine = start + grid / 2;
      const firstSplit = top - (levelGap - height) / 2;
      if (source !== undefined && tree.stacked) {
        links.push({ x: source, y: top - levelGap + height / 2, endX: source, endY: firstSplit },
          { x: source, y: firstSplit, endX: spine, endY: firstSplit },
          { x: spine, y: firstSplit, endX: spine, endY: firstSplit + tree.units[tree.units.length - 1].y });
      }
      for (const unit of tree.units) {
        const left = start + unit.x, y = top + unit.y;
        const { boxes, descendants } = unit;
        for (const box of boxes) {
          box.x += left;
          box.y = y;
          members.set(box.node, box);
        }
        const first = boxes[0], last = boxes[boxes.length - 1];
        if (first !== last) links.push({ x: first.x, y: y + height / 2, endX: last.x, endY: y + height / 2 });
        if (source !== undefined) {
          const child = boxes.find(box => !box.node.outsider) ?? first;
          const split = y - (levelGap - height) / 2;
          if (!tree.stacked) links.push({ x: source, y: y - levelGap + height / 2, endX: source, endY: split });
          links.push({ x: tree.stacked ? spine : source, y: split, endX: child.x, endY: split },
            { x: child.x, y: split, endX: child.x, endY: y });
        }
        descendants.forEach((sub, i) => {
          if (!sub) return;
          const origin = boxes.length === 2 && !descendants[1 - i] ? left + unit.width / 2 : boxes[i].x;
          place(sub, origin - sub.width / 2, y + levelGap, origin);
        });
      }
    }
    if (!groupsView) throw new Error('Family layout requires grouped visibility');
    const anchor = groupsView.top();
    let parent: CanvasBox | undefined;
    if (isolated.length) {
      for (let i = 0; i < isolated.length - 1; i++) parent = measure(isolated[i], i + 1, parent, true);
      const { groups: generation, index } = groupsView.generation(anchor);
      groups = [generation[index]];
    }
    const tree = forest(groups, isolated.length || 1, parent);
    place(tree, 0, 0);
    const first = members.get(anchor) ?? members.values().next().value ?? measure(anchor, 1, undefined, true);
    return { ...first, vertical: false, compact: false, width: tree.width || column, height: tree.height || height };
  }


  if (graph && layoutGraph) return measureGraph(graph, layoutGraph);
  if (family) return measureFamily(family);
  if (!isolated.length) return measure(root, 1, undefined, false, previous);
  let parent: CanvasBox | undefined;
  for (let i = 0; i < isolated.length - 1; i++) parent = measure(isolated[i], i + 1, parent, true);
  return measure(isolated[isolated.length - 1], isolated.length, parent);
}
