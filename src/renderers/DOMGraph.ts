import { type RuntimeChart } from '../core/ChartState';
import { moveGraph } from '../core/Commands';
import { getWindow, isElementNode } from '../core/Elements';
import { changeSelection, graphMoveEvent } from '../core/NodeRef';
import { clipboardItem, editingControl, graphSelection } from '../interactions/Clipboard';
import { clampValue } from './CanvasView';
import {
  graphDash, graphLayout, graphSegments, placeGraph, positionGraphRanks, simplifyGraphRoute,
  type GraphHop, type GraphModel, type GraphPoint, type GraphRect, type GraphSegment,
  type GraphSlot, type GraphVertex, visibleGraph
} from './GraphGeometry';

export function setGraphCollapsed(chart: RuntimeChart, node: HTMLElement, collapsed: boolean) {
  const graph = chart.graph;
  const v = graph?.byId.get(node.id);
  if (!v || chart.nodeIndex.get(v.data) !== node || !graph) return;
  v.collapsed = collapsed;
  graph.refresh?.();
}

function graphRoutePath(route: GraphPoint[], verticals: GraphSegment[]) {
  let d = `M ${route[0].join(' ')}`;
  for (const [a, b] of graphSegments(route)) {
    if (a[0] === b[0]) { d += ` V ${b[1]}`; continue; }
    const sign = Math.sign(b[0] - a[0]);
    const cuts = new Set<number>();
    for (const [c, e] of verticals) {
      if ((c[0] - a[0]) * sign > 4 && (b[0] - c[0]) * sign > 4 &&
        a[1] > Math.min(c[1], e[1]) && a[1] < Math.max(c[1], e[1])) cuts.add(c[0]);
    }
    let last = a[0];
    for (const x of [...cuts].sort((a, b) => sign * (a - b))) {
      if ((x - last) * sign > 3) d += ` H ${x - sign * 3}`;
      d += ` M ${x + sign * 3} ${a[1]}`;
      last = x + sign * 3;
    }
    d += ` H ${b[0]}`;
  }
  return d;
}

export function renderGraph(chart: RuntimeChart, el: HTMLElement, graph: GraphModel) {
  const listeners = new (getWindow().AbortController)();
  const { signal } = listeners;
  const doc = el.ownerDocument, svgNS = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'graph-lines');
  svg.setAttribute('aria-hidden', 'true');
  el.classList.add('graph-chart');
  const stage = el.appendChild(doc.createElement('div'));
  stage.className = 'graph-stage';
  stage.appendChild(svg);
  const { ranks, slots, gaps, routes, legend } = graphLayout(graph, chart.options.edgeTypes);
  const cards = new Map<GraphVertex, HTMLElement>();
  const toggles = new Map<GraphVertex, HTMLButtonElement>();
  for (const v of graph.order) {
    const card = chart.createNode(v.data);
    cards.set(v, stage.appendChild(card));
    card.classList.remove('slide-up');
    if (!v.children.size) continue;
    const toggle = card.appendChild(doc.createElement('button'));
    toggle.type = 'button';
    toggle.className = 'graph-toggle';
    toggle.textContent = v.collapsed ? '+' : '−';
    toggle.addEventListener('click', () => setGraphCollapsed(chart, card, !v.collapsed));
    toggles.set(v, toggle);
  }
  const paths: { from: GraphVertex; to: GraphVertex; path: SVGPathElement; hops: GraphHop[];
    route?: GraphPoint[]; basePath?: string; crossedPath?: string }[] = [];
  for (const { from, to, edge, hops } of routes) {
    const path = svg.appendChild(doc.createElementNS(svgNS, 'path'));
    path.setAttribute('data-from', String(from.data[chart.options.nodeId]));
    path.setAttribute('data-to', String(to.data[chart.options.nodeId]));
    if (chart.options.contextMenu) path.style.pointerEvents = 'visibleStroke';
    if (edge.kind !== undefined) {
      path.setAttribute('data-kind', edge.kind);
      if (legend.get(edge.kind)?.dashed) path.setAttribute('stroke-dasharray', graphDash.join(' '));
    }
    paths.push({ from, to, path, hops });
  }
  if (legend.size) {
    const list = el.appendChild(doc.createElement('ul'));
    list.className = 'graph-legend';
    for (const { label, dashed } of legend.values()) {
      const item = list.appendChild(doc.createElement('li'));
      const swatch = item.appendChild(doc.createElement('span'));
      swatch.setAttribute('aria-hidden', 'true');
      swatch.style.borderTopStyle = dashed ? 'dashed' : 'solid';
      item.appendChild(doc.createTextNode(label));
    }
  }
  // DOM/tab order follows visual order; the original graph and its edge order stay intact.
  for (const row of ranks) for (const s of row) if (s.vertex) stage.appendChild(cards.get(s.vertex)!);
  let visible = new Set<GraphVertex>();
  let active: GraphVertex | undefined;
  const highlight = (v?: GraphVertex) => {
    active = v;
    for (const [peer, card] of cards) {
      card.classList.toggle('graph-muted', !!v && peer !== v && !v.parents.has(peer) && !v.children.has(peer));
      card.classList.toggle('graph-selected', peer === v);
    }
    // Presentation attributes also survive SVG serialization during PNG/PDF export.
    for (const { from, to, path } of paths) {
      const related = v === from || v === to;
      path.setAttribute('opacity', !v || related ? '1' : '0.2');
      path.setAttribute('stroke-width', v && related ? '3' : '2');
    }
  };
  const vertexAt = (target: EventTarget | null) => {
    const card = isElementNode(target) ? target.closest<HTMLElement>('.node') : null;
    return card && stage.contains(card) ? graph.byId.get(card.id) : undefined;
  };
  graph.highlight = vertex => highlight(vertex && visible.has(vertex) ? vertex : undefined);
  el.addEventListener('focusin', e => highlight(vertexAt(e.target)), { signal });
  el.addEventListener('focusout', e => { if (!vertexAt(e.relatedTarget)) highlight(); }, { signal });
  el.addEventListener('click', e => {
    const v = vertexAt(e.target);
    if (chart.graph === graph) changeSelection(chart, v?.data);
    highlight(v);
  }, { signal });
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape' && chart.graph === graph) {
      changeSelection(chart);
      highlight();
    }
  }, { signal });

  const movable = chart.options.graphDraggable || chart.options.graphClipboard;
  const baseRects = new Map<GraphVertex, GraphRect>();
  let baseWidth = 0, baseHeight = 0;
  const shownPaths = () => paths.filter(entry => entry.hops[0].shown);
  const verticals = (routes: GraphPoint[][]) => routes.flatMap(route =>
    graphSegments(route).filter(([a, b]) => a[0] === b[0]));
  type Move = { point: GraphPoint; pointer: number; started: boolean; blocked: boolean;
    origins: Map<GraphVertex, GraphPoint>; boxes: Map<HTMLElement, GraphPoint>;
    dx: number; dy: number; minX: number; minY: number; maxX: number; maxY: number };
  let move: Move | undefined, frame: number | undefined, suppressClick = false;
  const win = getWindow();
  const setSize = (width: number, height: number) => {
    stage.style.width = `${width}px`; stage.style.height = `${height}px`;
    svg.setAttribute('width', String(width)); svg.setAttribute('height', String(height));
  };
  const applyPositions = (preview?: Move) => {
    const placement = placeGraph(baseRects, shownPaths(), movable === 'horizontal', preview);
    if (!placement) return false;
    const { layout, routes } = placement;
    let width = baseWidth, height = baseHeight;
    for (const [v, [l, t, r, b]] of layout) {
      const card = cards.get(v)!;
      if (card.offsetLeft !== l) card.style.left = `${l}px`;
      if (card.offsetTop !== t) card.style.top = `${t}px`;
      width = Math.max(width, r); height = Math.max(height, b);
    }
    const upright = verticals([...routes.values()]);
    for (const [entry, route] of routes) {
      const crossed = graphRoutePath(route, upright);
      const d = route === entry.route && crossed === entry.crossedPath ? entry.basePath! : crossed;
      if (entry.path.getAttribute('d') !== d) entry.path.setAttribute('d', d);
      for (const [x, y] of route) {
        // Leave space for strokes on a route outside the last row/column.
        if (x >= width) width = x + 2;
        if (y >= height) height = y + 2;
      }
    }
    setSize(width, height);
    return true;
  };

  const draw = () => {
    for (const [v, card] of cards) {
      if (card.classList.contains('hidden')) continue;
      const s = slots.get(v)!;
      s.width = card.offsetWidth; s.height = card.offsetHeight;
    }
    const width = positionGraphRanks(ranks);
    // Keep consecutive virtual slots on one vertical line whenever their clearances overlap.
    for (const { hops } of paths) {
      if (hops.length < 2) continue;
      let left = 0, right = width;
      for (const { b } of hops.slice(0, -1)) {
        const row = ranks[b.rank], j = row.indexOf(b);
        left = Math.max(left, j ? row[j-1].x + row[j-1].width / 2 + 12 : 6);
        right = Math.min(right, j+1 < row.length ? row[j+1].x - row[j+1].width / 2 - 12 : width - 6);
      }
      if (left <= right) {
        const x = Math.max(left, Math.min(right, hops[0].a.x));
        for (let i = 0; i + 1 < hops.length; i++) hops[i].b.x = x;
      }
    }
    const heights = ranks.map(row => row.reduce((max, s) => Math.max(max, s.height), 0));
    const tops = [0];
    for (let rank = 0; rank < ranks.length; rank++) {
      const hops = gaps[rank];
      const tracks: number[] = [];
      // Fan out ports in the same order as their neighbors. Unrelated horizontal
      // spans may share a track only if there is daylight between them.
      const occupied = new Map<number, GraphHop>();
      const reserve = (x: number, h: GraphHop, room: number) => {
        const near = Math.round(x);
        for (let delta = 0; delta <= room; delta += 4) {
          for (const candidate of delta ? [near - delta, near + delta] : [near]) {
            if ([-2, -1, 0, 1, 2].every(dx => !occupied.has(candidate + dx) || occupied.get(candidate + dx) === h)) {
              occupied.set(candidate, h);
              return candidate;
            }
          }
        }
        return near;
      };
      // A vertical arrival must not coincide with another edge's vertical departure.
      // Reserve through-lines first; a real card has more room to shift its ports.
      for (const h of hops) if (!h.a.vertex) occupied.set(Math.round(h.a.x), h);
      for (const h of hops) if (!h.b.vertex) h.b.x = reserve(h.b.x, h, 4);
      const port = (h: GraphHop, s: GraphSlot, neighbors: GraphSlot[], other: GraphSlot) => {
        if (!s.vertex) return Math.round(s.x);
        const pitch = Math.min(10, s.width / (neighbors.length + 1));
        const x = s.x + (neighbors.indexOf(other) - (neighbors.length - 1) / 2) * pitch;
        return reserve(x, h, Math.min(12, s.width / 2 - Math.abs(x - s.x) - 2));
      };
      for (const s of ranks[rank]) s.down.sort((a, b) => a.x - b.x);
      for (const s of ranks[rank + 1] || []) s.up.sort((a, b) => a.x - b.x);
      for (const h of hops) {
        h.start = port(h, h.a, h.a.down, h.b);
        h.end = port(h, h.b, h.b.up, h.a);
      }
      const spans = hops.filter(h => h.start !== h.end)
        .sort((a, b) => Math.min(a.start, a.end) - Math.min(b.start, b.end));
      for (const h of spans) {
        const left = Math.min(h.start, h.end);
        let i = tracks.findIndex(right => right + 5 < left);
        if (i < 0) i = tracks.length;
        h.track = i;
        tracks[i] = Math.max(h.start, h.end);
      }
      tops.push(tops[rank] + heights[rank] + 30 + tracks.length * 8);
    }
    baseRects.clear();
    let height = 0;
    for (const [v, card] of cards) {
      const s = slots.get(v)!;
      const x = Math.round(s.x - s.width / 2), y = tops[s.rank];
      card.style.left = `${x}px`;
      card.style.top = `${y}px`;
      if (visible.has(v)) {
        height = Math.max(height, y + s.height);
        if (movable) baseRects.set(v, [x, y, x + s.width, y + s.height]);
      }
    }
    baseWidth = width; baseHeight = height;
    setSize(width, height);
    const color = getWindow().getComputedStyle(el).getPropertyValue('--oc-line-color').trim() || '#ac4444';
    for (const { from, to, hops } of paths) {
      const shown = visible.has(from) && visible.has(to) && !from.collapsed;
      for (const h of hops) h.shown = shown;
    }
    const trackY = (h: GraphHop) => tops[h.a.rank] + heights[h.a.rank] + 16 + h.track * 8;
    for (const entry of paths) {
      const { path, hops } = entry;
      if (!hops[0].shown) { path.removeAttribute('d'); continue; }
      const first = hops[0];
      const start: GraphPoint = [first.start, tops[first.a.rank] + first.a.height];
      const points = [start];
      let d = `M ${start.join(' ')}`;
      for (const h of hops) {
        const y = trackY(h), sign = Math.sign(h.end - h.start);
        if (movable) points.push([h.start, y], [h.end, y], [h.end, tops[h.b.rank]]);
        d += ` V ${y}`;
        if (sign) {
          const cuts = new Set<number>();
          for (const other of gaps[h.a.rank]) {
            if (other === h || !other.shown) continue;
            const otherY = trackY(other);
            const x = y < otherY ? other.start : other.end;
            if ((x - h.start) * sign > 4 && (h.end - x) * sign > 4) cuts.add(x);
          }
          // Interrupt the horizontal stroke at a crossing; never imply a junction.
          let last = h.start;
          for (const x of [...cuts].sort((a, b) => sign * (a - b))) {
            if ((x - last) * sign > 3) d += ` H ${x - sign * 3}`;
            d += ` M ${x + sign * 3} ${y}`;
            last = x + sign * 3;
          }
          d += ` H ${h.end}`;
        }
        d += ` V ${tops[h.b.rank]}`;
      }
      path.setAttribute('d', d);
      path.setAttribute('stroke', color);
      path.setAttribute('fill', 'none');
      if (movable) { entry.route = simplifyGraphRoute(points); entry.basePath = d; }
    }
    if (movable) {
      const shown = shownPaths(), upright = verticals(shown.map(entry => entry.route!));
      for (const entry of shown) entry.crossedPath = graphRoutePath(entry.route!, upright);
      const restored = !(move?.started || [...baseRects.keys()].some(v => v.data.graphPosition)) ||
        applyPositions(move?.started ? move : undefined);
      el.classList.toggle('graph-placement-blocked', !restored);
    }
  };
  graph.refresh = () => {
    visible = visibleGraph(graph, chart.options.visibleLevel);
    for (const v of graph.order) {
      const shown = visible.has(v);
      cards.get(v)!.classList.toggle('hidden', !shown);
      const button = toggles.get(v);
      if (button) {
        button.textContent = v.collapsed ? '+' : '−';
        button.setAttribute('aria-expanded', String(!v.collapsed));
        button.setAttribute('aria-label', `${v.collapsed ? 'Expand' : 'Collapse'} reports: ${v.data[chart.options.nodeTitle] ?? v.data[chart.options.nodeId]}`);
      }
    }
    const selection = chart.rendererView?.selection();
    graph.highlight?.(active ?? (selection && graph.byId.get(String(selection[chart.options.nodeId]))));
    draw();
    chart.scheduleMinimapUpdate(true);
  };
  draw(); // Measure even the cards that start collapsed.
  graph.refresh();
  if (chart.options.graphDraggable) {
    stage.classList.add('graph-draggable');
    const local = (event: PointerEvent): GraphPoint => {
      const point = new win.DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
      return [point.x, point.y];
    };
    const notify = (name: string, current: Move) => {
      for (const [vertex, [left, top]] of current.origins) {
        graphMoveEvent(chart, cards.get(vertex)!, name, vertex, left + current.dx, top + current.dy, current.blocked);
      }
    };
    const positionBoxes = (current: Move) => {
      for (const [box, [x, y]] of current.boxes) {
        box.style.left = `${x + current.dx}px`;
        box.style.top = `${y + current.dy}px`;
      }
    };
    const update = (current: Move, point: GraphPoint) => {
      const dx = clampValue(Math.round(point[0] - current.point[0]), current.minX, current.maxX);
      const dy = movable === 'horizontal' ? 0 :
        clampValue(Math.round(point[1] - current.point[1]), current.minY, current.maxY);
      current.blocked = current.origins.size > 0 && !applyPositions({ ...current, dx, dy });
      if (!current.blocked) {
        current.dx = dx;
        current.dy = dy;
        positionBoxes(current);
      }
      stage.classList.toggle('graph-drop-blocked', current.blocked);
      if (!current.blocked) notify('orgchart:graphdrag', current);
    };
    el.addEventListener('pointerdown', event => {
      if (move || event.defaultPrevented || !event.isPrimary || event.button !== 0 || !isElementNode(event.target) ||
        event.target.closest(`${editingControl}, [data-no-graph-drag], .oc-text-resize`)) return;
      const item = event.target.closest<HTMLElement>(clipboardItem);
      if (!item || item.closest('.orgchart') !== el || (chart.disposeClipboard && (event.ctrlKey || event.metaKey))) return;
      const items = item.classList.contains('selected') ? graphSelection(el) : [item];
      if (items.length < 2 && !vertexAt(item)) return;
      const origins = new Map<GraphVertex, GraphPoint>(), boxes = new Map<HTMLElement, GraphPoint>();
      let minX = -Infinity, minY = -Infinity, maxX = Infinity, maxY = Infinity;
      for (const member of items) {
        const x = member.offsetLeft, y = member.offsetTop;
        minX = Math.max(minX, -x);
        minY = Math.max(minY, -y);
        const vertex = vertexAt(member);
        if (vertex) origins.set(vertex, [x, y]);
        else {
          boxes.set(member, [x, y]);
          maxX = Math.min(maxX, Math.max(0, chart.textLayer!.clientWidth - member.offsetWidth - x));
          maxY = Math.min(maxY, Math.max(0, chart.textLayer!.clientHeight - member.offsetHeight - y));
        }
      }
      if (items.length > 1) {
        // Keep the group intact until we know whether this is a drag or a click.
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      move = { origins, boxes, dx: 0, dy: 0, minX, minY, maxX, maxY,
        point: local(event), pointer: event.pointerId, started: false, blocked: false };
      event.target.setPointerCapture(event.pointerId);
    }, { capture: true, signal });
    el.addEventListener('pointermove', event => {
      const current = move;
      if (!current || current.pointer !== event.pointerId) return;
      // A captured text box must not also run its independent move handler.
      if (current.boxes.size) event.stopPropagation();
      const point = local(event);
      if (!current.started) {
        if (Math.hypot(point[0] - current.point[0], point[1] - current.point[1]) < 4) return;
        stage.classList.add('graph-dragging');
        current.started = true;
      }
      if (frame !== undefined) win.cancelAnimationFrame(frame);
      frame = win.requestAnimationFrame(() => { frame = undefined; update(current, point); });
    }, { capture: true, signal });
    const finish = (event: PointerEvent, commit: boolean) => {
      const current = move;
      if (!current || event.pointerId !== current.pointer) return;
      move = undefined;
      if (!current.started) {
        if (commit && current.origins.size + current.boxes.size > 1 && isElementNode(event.target)) {
          for (const member of graphSelection(el)) member.classList.remove('selected');
          event.target.closest<HTMLElement>(clipboardItem)?.focus({ preventScroll: true });
        }
        return;
      }
      if (frame !== undefined) { win.cancelAnimationFrame(frame); frame = undefined; }
      if (commit) update(current, local(event));
      const changed = commit && (current.dx !== 0 || current.dy !== 0);
      stage.classList.remove('graph-dragging', 'graph-drop-blocked');
      if (commit) {
        suppressClick = true;
        win.setTimeout(() => { suppressClick = false; }, 0);
      } else {
        applyPositions();
        current.dx = current.dy = 0;
        positionBoxes(current);
        notify('orgchart:graphdrag', current);
      }
      if (!changed) chart.scheduleMinimapUpdate(true);
      if (changed) {
        moveGraph(chart, current.origins, current.dx, current.dy);
        notify('orgchart:graphmove', current);
      }
    };
    el.addEventListener('pointerup', event => finish(event, true), { signal });
    el.addEventListener('pointercancel', event => finish(event, false), { signal });
    el.addEventListener('lostpointercapture', event => finish(event, false), { signal });
    el.addEventListener('click', event => {
      if (suppressClick) { event.preventDefault(); event.stopPropagation(); }
    }, { capture: true, signal });
  }
  const Resize = getWindow().ResizeObserver;
  let observer: ResizeObserver | undefined;
  if (Resize) {
    observer = new Resize(draw);
    observer.observe(el);
    for (const card of cards.values()) observer.observe(card);
  }
  graph.dispose = () => {
    listeners.abort();
    observer?.disconnect();
    if (frame !== undefined) win.cancelAnimationFrame(frame);
  };
}
