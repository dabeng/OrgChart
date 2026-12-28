import { type CanvasHit } from './CanvasHitTest';
import { type GraphModel, type GraphVertex, type GraphPoint } from '../layout/GraphGeometry';
import { LayoutScene, type LayoutNode, type LayoutBox } from '../layout/LayoutEngine';
import { type CanvasPoint, clampValue } from './CanvasView';

interface CanvasDrop {
  target: CanvasHit;
  marker: string;
  position?: 'before' | 'after';
  commit?: () => void;
}

interface CanvasInteractionInput {
  commitMove(origins: Map<GraphVertex, GraphPoint>, dx: number, dy: number): void;
  view: HTMLElement;
  controls: HTMLElement;
  signal: AbortSignal;
  graph?: GraphModel;
  familyCount: number;
  scene: LayoutScene;
  options: Pick<import('../orgchart').Options, 'graphClipboard' | 'graphDraggable' | 'draggable' | 'sortableSiblings'> & { nodeId: string };
  multi: ReadonlySet<LayoutNode>;
  editingControl: string;
  markerColor: string;
  layout(): LayoutBox;
  textLayer(): HTMLElement | undefined;
  selected(): LayoutNode | undefined;
  select(node?: LayoutNode): void;
  selectIds(ids: string[]): void;
  graphSelection(root: HTMLElement): HTMLElement[];
  markSelection(item: HTMLElement, selected: boolean): void;
  graphVertex(graph: GraphModel, id: string): GraphVertex;
  notifyMove(type: string, vertex: GraphVertex, x: number, y: number, blocked: boolean): void;
  isElementNode(value: EventTarget | null): value is Element;
  pointerPoint(event: MouseEvent): CanvasPoint;
  hitAt(point: CanvasPoint): CanvasHit | undefined;
  project(x: number, y: number): CanvasPoint;
  hover(hit?: CanvasHit): void;
  redraw(previous: CanvasPoint, anchorX: number): void;
  positionOverlay(element: HTMLElement, hit: CanvasHit, inset: number): void;
  destination(source: CanvasHit, event: PointerEvent): CanvasDrop | undefined;
  drop(source: CanvasHit, drop: CanvasDrop, startLayout: LayoutBox): void;
}

export function bindCanvasInteraction(input: CanvasInteractionInput) {
  const { view, controls, signal, graph, scene, options, multi, editingControl, select, selectIds,
    graphSelection, graphVertex, isElementNode, pointerPoint, hitAt, project, hover, redraw, positionOverlay, destination } = input;
  const { members } = scene;
  function on<K extends keyof HTMLElementEventMap>(type: K, listener: (event: HTMLElementEventMap[K]) => void,
    settings: boolean | AddEventListenerOptions = false) {
    view.addEventListener(type, listener, { ...(typeof settings === 'boolean' ? { capture: settings } : settings), signal });
  }
  const clipboardEnabled = options.graphClipboard ?? options.graphDraggable === true;
  if (graph && clipboardEnabled) {
    on('pointerdown', event => {
      if (event.button || event.defaultPrevented || (isElementNode(event.target) &&
        (controls.contains(event.target) || event.target.closest(editingControl)))) return;
      const box = isElementNode(event.target) && event.target.closest<HTMLElement>('.oc-text-box');
      if (box && isElementNode(event.target) && event.target.closest(editingControl)) return;
      const hit = box ? undefined : hitAt(pointerPoint(event));
      const boxes = new Set(graphSelection(view));
      if (box && !(event.ctrlKey || event.metaKey)) {
        if (!boxes.has(box)) {
          selectIds([]);
          select();
          for (const item of boxes) input.markSelection(item, false);
        }
        return;
      }
      view.focus({ preventScroll: true });
      if ((box || hit) && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const next = new Set(multi);
        const selected = input.selected();
        if (selected) {
          next.add(selected);
          select();
        }
        if (box && !boxes.delete(box)) boxes.add(box);
        if (box && !boxes.has(box)) input.markSelection(box, false);
        for (const item of boxes) input.markSelection(item, true);
        if (hit && !next.delete(hit.node)) next.add(hit.node);
        selectIds(Array.from(next, node => String(node[options.nodeId])));
      } else if (!hit || !multi.has(hit.node) || !options.graphDraggable) {
        selectIds([]);
        for (const item of boxes) input.markSelection(item, false);
      }
    }, true);
    on('keydown', event => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        for (const item of graphSelection(view)) input.markSelection(item, false);
        selectIds([]);
        select();
      }
    });
  }
  if (graph && options.graphDraggable) {
    const win = view.ownerDocument.defaultView!;
    type Drag = { id: number; vertex?: GraphVertex; start: { x: number; y: number };
      origins: Map<GraphVertex, GraphPoint>; boxes: Map<HTMLElement, GraphPoint>;
      minX: number; minY: number; maxX: number; maxY: number;
      layout: LayoutBox; dx: number; dy: number; moved: boolean; blocked: boolean };
    let drag: Drag | undefined, frame: number | undefined;
    function notify(type: string, current: Drag) {
      for (const [vertex, [x, y]] of current.origins) {
        input.notifyMove(type, vertex, x + current.dx, y + current.dy, current.blocked);
      }
    }
    function moveNotes(current: Drag) {
      for (const [box, [x, y]] of current.boxes) {
        box.style.left = `${x + current.dx}px`;
        box.style.top = `${y + current.dy}px`;
      }
    }
    function update(current: Drag, point: { x: number; y: number }) {
      if (current.layout !== input.layout()) return;
      const dx = clampValue(Math.round(point.x - current.start.x), current.minX, current.maxX);
      const dy = options.graphDraggable === 'horizontal' ? 0 :
        clampValue(Math.round(point.y - current.start.y), current.minY, current.maxY);
      current.blocked = current.origins.size > 0 && !scene.previewGraph?.({ origins: current.origins, dx, dy });
      view.style.cursor = current.blocked ? 'not-allowed' : 'grabbing';
      if (current.blocked) return;
      current.dx = dx;
      current.dy = dy;
      moveNotes(current);
      redraw(project(0, 0), 0);
      notify('orgchart:graphdrag', current);
    }
    on('pointerdown', event => {
      if (drag || event.defaultPrevented || event.button !== 0 || !isElementNode(event.target) ||
        controls.contains(event.target) || event.target.closest(`${editingControl}, .oc-text-resize`)) return;
      const start = pointerPoint(event);
      const note = event.target.closest<HTMLElement>('.oc-text-box');
      const hit = note ? undefined : hitAt(start);
      const notes = clipboardEnabled ? graphSelection(view) : [];
      if (!hit && (!note || !notes.includes(note) || notes.length + multi.size < 2)) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      if (event.isTrusted) view.setPointerCapture(event.pointerId);
      const vertex = hit && graphVertex(graph, String(hit.node[options.nodeId]));
      const origins = new Map<GraphVertex, GraphPoint>();
      const boxes = new Map<HTMLElement, GraphPoint>();
      let minX = -Infinity, minY = -Infinity, maxX = Infinity, maxY = Infinity;
      for (const box of notes) {
        const x = box.offsetLeft, y = box.offsetTop;
        boxes.set(box, [x, y]);
        minX = Math.max(minX, -x);
        minY = Math.max(minY, -y);
        maxX = Math.min(maxX, Math.max(0, input.textLayer()!.clientWidth - box.offsetWidth - x));
        maxY = Math.min(maxY, Math.max(0, input.textLayer()!.clientHeight - box.offsetHeight - y));
      }
      for (const node of hit && !multi.has(hit.node) ? [hit.node] : multi) {
        const box = members.get(node);
        if (!box) continue;
        const x = box.x - scene.metrics.width / 2;
        origins.set(graphVertex(graph, String(node[options.nodeId])), [x, box.y]);
        minX = Math.max(minX, -x);
        minY = Math.max(minY, -box.y);
      }
      drag = { id: event.pointerId, vertex, start, layout: input.layout(), origins, boxes, minX, minY, maxX, maxY,
        dx: 0, dy: 0, moved: false, blocked: false };
    }, true);
    on('pointermove', event => {
      const current = drag;
      if (!current || current.id !== event.pointerId) return;
      event.stopImmediatePropagation();
      const point = pointerPoint(event);
      if (!current.moved && Math.hypot(point.x - current.start.x, point.y - current.start.y) < 4) return;
      current.moved = true;
      view.classList.add('graph-dragging');
      hover();
      if (frame !== undefined) win.cancelAnimationFrame(frame);
      frame = win.requestAnimationFrame(() => { frame = undefined; update(current, point); });
    }, true);
    function finish(event: PointerEvent) {
      const current = drag;
      if (!current || current.id !== event.pointerId) return;
      event.stopImmediatePropagation();
      drag = undefined;
      if (frame !== undefined) { win.cancelAnimationFrame(frame); frame = undefined; }
      if (view.hasPointerCapture(current.id)) view.releasePointerCapture(current.id);
      view.style.cursor = '';
      view.classList.remove('graph-dragging');
      if (current.layout !== input.layout()) return;
      const commit = event.type === 'pointerup';
      if (!current.moved) {
        if (commit) {
          selectIds([]);
          for (const box of current.boxes.keys()) input.markSelection(box, false);
          select(current.vertex?.data);
        }
        return;
      }
      if (!commit) {
        scene.previewGraph?.();
        redraw(project(0, 0), 0);
        current.dx = current.dy = 0;
        moveNotes(current);
        notify('orgchart:graphdrag', current);
        return;
      }
      update(current, pointerPoint(event));
      view.style.cursor = '';
      if ((current.dx || current.dy) && !signal.aborted && current.layout === input.layout()) {
        input.commitMove(current.origins, current.dx, current.dy);
        notify('orgchart:graphmove', current);
      }
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) on(type, finish, true);
    signal.addEventListener('abort', () => {
      if (frame !== undefined) win.cancelAnimationFrame(frame);
      if (drag && view.hasPointerCapture(drag.id)) view.releasePointerCapture(drag.id);
      drag = undefined;
    }, { once: true });
  }
  if (options.draggable || options.sortableSiblings) {
    const marker = view.ownerDocument.createElement('div');
    Object.assign(marker.style, { position: 'absolute', pointerEvents: 'none', display: 'none',
      boxSizing: 'border-box', zIndex: '2', color: input.markerColor });
    view.appendChild(marker);
    let drag: { source: CanvasHit; layout: LayoutBox; id: number; x: number; y: number; moved: boolean } | undefined;
    function cancel() {
      marker.style.display = 'none';
      if (drag && view.hasPointerCapture(drag.id)) view.releasePointerCapture(drag.id);
      drag = undefined;
    }
    signal.addEventListener('abort', () => { cancel(); marker.remove(); }, { once: true });
    on('pointerdown', event => {
      if (drag || event.button !== 0 || (isElementNode(event.target) &&
        (controls.contains(event.target) || event.target.closest(editingControl)))) return;
      const source = hitAt(pointerPoint(event));
      if (!source || (!input.familyCount && (!source.parent || source.node === input.layout().node))
        || (input.familyCount && !source.parent && input.layout().node === source.node && input.familyCount === 1)) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      if (event.isTrusted) view.setPointerCapture(event.pointerId);
      drag = { source, layout: input.layout(), id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    }, true);
    on('pointermove', event => {
      if (!drag || drag.id !== event.pointerId) return;
      event.stopImmediatePropagation();
      if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return;
      drag.moved = true;
      hover();
      const drop = destination(drag.source, event);
      marker.style.display = drop ? 'block' : 'none';
      if (!drop) return;
      positionOverlay(marker, drop.target, 0);
      const { width, height } = scene.metrics;
      Object.assign(marker.style, {
        transformOrigin: '0 0', width: `${width}px`, height: `${height}px`, border: 'none'
      });
      marker.style.setProperty(drop.position ? 'border-' + drop.marker : 'border', '3px solid currentColor');
    }, true);
    on('pointerup', event => {
      if (!drag || drag.id !== event.pointerId) return;
      event.stopImmediatePropagation();
      const { source, moved, layout: startLayout } = drag;
      cancel();
      if (input.layout() !== startLayout) return;
      if (!moved) return select(source.node);
      const drop = destination(source, event);
      if (!drop) return;
      input.drop(source, drop, startLayout);
    }, true);
    for (const type of ['pointercancel', 'lostpointercapture'] as const) {
      on(type, event => { if (drag?.id === event.pointerId) cancel(); });
    }
    on('keydown', event => { if (event.key === 'Escape') cancel(); });
  }
  on('pointermove', event => {
    if (event.buttons) return;
    hover(hitAt(pointerPoint(event)));
  });
  on('pointerleave', () => hover());
  on('wheel', () => hover(), { passive: true });
}
