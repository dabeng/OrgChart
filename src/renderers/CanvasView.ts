// Bundled inside the same private browser/CommonJS wrapper as the chart factory.
export class CanvasProjection {
  readonly horizontal: boolean;
  readonly depth: number;
  readonly axes: [number, number, number, number];
  private readonly across: number;

  constructor(direction: 't2b' | 'b2t' | 'l2r' | 'r2l', private readonly size: () => { width: number; height: number }) {
    this.horizontal = direction === 'l2r' || direction === 'r2l';
    this.across = direction === 'b2t' ? -1 : 1;
    this.depth = direction === 'b2t' || direction === 'r2l' ? -1 : 1;
    this.axes = this.horizontal ? [0, this.across, this.depth, 0] : [this.across, 0, 0, this.depth];
  }

  extent = () => {
    const { width, height } = this.size();
    return this.horizontal ? { width: height, height: width } : { width, height };
  };

  project = (x: number, y: number) => {
    if (this.across < 0) x = this.size().width - x;
    if (this.depth < 0) y = this.size().height - y;
    return this.horizontal ? { x: y, y: x } : { x, y };
  };

  unproject = (point: { x: number; y: number }) => {
    const x = this.horizontal ? point.y : point.x, y = this.horizontal ? point.x : point.y;
    return { x: this.across < 0 ? this.size().width - x : x, y: this.depth < 0 ? this.size().height - y : y };
  };
}

export type CanvasPoint = { x: number; y: number };
export interface CanvasTransform extends CanvasPoint {
  scaleX: number;
  set(transform: CanvasPoint & { scale: number }): void;
}

export class CanvasViewport {
  constructor(private readonly view: HTMLElement, private readonly layer: CanvasTransform,
    private readonly projection: CanvasProjection) {}

  // The zoom layer operates in projected coordinates, before the container offset.
  local(point: CanvasPoint) {
    const { x, y, scaleX } = this.layer;
    return { x: x + point.x * scaleX, y: y + point.y * scaleX };
  }

  logical(x: number, y: number) {
    const layer = this.layer;
    return this.projection.unproject({ x: (x - layer.x) / layer.scaleX, y: (y - layer.y) / layer.scaleX });
  }

  pointer(event: MouseEvent) {
    const bounds = this.view.getBoundingClientRect();
    return this.logical(event.clientX - bounds.left, event.clientY - bounds.top);
  }

  private place(point: CanvasPoint, x: number, y: number, scale: number) {
    this.layer.set({ x: x - point.x * scale, y: y - point.y * scale, scale });
  }

  center(point: CanvasPoint) {
    this.place(point, this.view.clientWidth / 2, this.view.clientHeight / 2, this.layer.scaleX);
  }

  preserve(previous: CanvasPoint, next: CanvasPoint) {
    const { x, y } = this.local(previous);
    this.place(next, x, y, this.layer.scaleX);
  }

  capture(container: DOMRect, point: CanvasPoint) {
    const rect = this.view.getBoundingClientRect();
    const { x, y } = this.local(point);
    return { x: rect.left - container.left + x, y: rect.top - container.top + y, scale: this.layer.scaleX };
  }

  restore(container: DOMRect, point: CanvasPoint, state: CanvasPoint & { scale: number }) {
    const rect = this.view.getBoundingClientRect();
    this.place(point, container.left + state.x - rect.left, container.top + state.y - rect.top, state.scale);
  }

  zoom(scale: number, anchor?: CanvasPoint) {
    const rect = this.view.getBoundingClientRect();
    const x = anchor ? anchor.x - rect.left : rect.width / 2;
    const y = anchor ? anchor.y - rect.top : rect.height / 2;
    const layer = this.layer;
    this.place({ x: (x - layer.x) / layer.scaleX, y: (y - layer.y) / layer.scaleX }, x, y, scale);
  }

  reset(fit: boolean, rootX: number, margin: number, limits: { zoomoutLimit: number; zoominLimit: number }) {
    const { clientWidth: w, clientHeight: h } = this.view;
    const { width, height } = this.projection.extent();
    const scale = clampValue(fit ? Math.min((w - 40) / width, (h - 40) / height) : 1,
      limits.zoomoutLimit, limits.zoominLimit);
    if (fit) return this.place({ x: width / 2, y: height / 2 }, w / 2, h / 2, scale);
    const { depth, horizontal, project } = this.projection;
    const edge = depth > 0 ? margin : (horizontal ? w : h) - margin;
    this.place(project(rootX, 0), horizontal ? edge : w / 2, horizontal ? h / 2 : edge, scale);
  }

  minimapBounds = () => {
    const rect = this.view.getBoundingClientRect();
    return { ...this.projection.extent(), scale: this.layer.scaleX,
      left: rect.left + this.layer.x, top: rect.top + this.layer.y };
  };

  minimapViewport = (bounds: ReturnType<CanvasViewport['minimapBounds']>, scale: number) => {
    const x = minimapAxis(bounds.width, this.view.clientWidth / bounds.scale, scale);
    const y = minimapAxis(bounds.height, this.view.clientHeight / bounds.scale, scale);
    return {
      left: clampValue(-this.layer.x / bounds.scale * x.ratio, 0, x.travel),
      top: clampValue(-this.layer.y / bounds.scale * y.ratio, 0, y.travel),
      width: x.handle, height: y.handle
    };
  };

  moveFromMinimap(left: number, top: number, minimapScale: number) {
    const size = this.projection.extent();
    const scale = this.layer.scaleX;
    const x = minimapAxis(size.width, this.view.clientWidth / scale, minimapScale);
    const y = minimapAxis(size.height, this.view.clientHeight / scale, minimapScale);
    this.layer.set({
      x: x.ratio ? -clampValue(left, 0, x.travel) / x.ratio * scale : this.layer.x,
      y: y.ratio ? -clampValue(top, 0, y.travel) / y.ratio * scale : this.layer.y,
      scale
    });
  }
}

export function clampValue(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function minimapAxis(size: number, visible: number, scale: number) {
  const handle = Math.max(Math.min(size, visible) * scale, 12);
  const travel = Math.max(0, size * scale - handle);
  return { handle, travel, ratio: size > visible ? travel / (size - visible) : 0 };
}

export class CanvasCards<T extends object> {
  private readonly mounted = new Map<T, HTMLElement>();
  private readonly listeners = new WeakMap<HTMLElement, AbortController>();
  private readonly visible = new Set<T>();
  private readonly observer?: ResizeObserver;
  private readonly win: Window & typeof globalThis;
  private frame?: number;
  private disposed = false;

  constructor(private readonly host: HTMLElement, private readonly before: HTMLElement,
    private readonly index: WeakMap<object, HTMLElement>,
    private readonly notify: (name: string, node: T, card: HTMLElement) => void,
    private readonly resize?: (width: number, height: number) => void) {
    const win = host.ownerDocument.defaultView;
    if (!win) throw new Error('Canvas cards need a browser window');
    this.win = win;
    if (resize) this.observer = new win.ResizeObserver(() => this.schedule());
    host.addEventListener('focusout', this.schedule);
  }

  private schedule = () => {
    if (this.frame !== undefined || this.disposed) return;
    this.frame = this.win.requestAnimationFrame(() => {
      this.frame = undefined;
      this.end();
      if (!this.resize || this.disposed) return;
      let w = 0, h = 0;
      for (const node of this.visible) {
        const card = this.mounted.get(node);
        if (!card) continue;
        w = Math.max(w, card.offsetWidth);
        h = Math.max(h, card.offsetHeight);
      }
      if (!this.disposed && w && h) this.resize?.(w, h);
    });
  };

  begin() { this.visible.clear(); }

  get(node: T) { return this.mounted.get(node); }

  isVisible(node: T) { return this.visible.has(node); }

  place(node: T, build: (signal: AbortSignal) => HTMLElement, x: number, y: number, scale: number, focused: boolean, selected: boolean) {
    if (this.disposed) return;
    let card = this.mounted.get(node);
    const fresh = !card;
    if (!card) {
      const listeners = new this.win.AbortController();
      card = build(listeners.signal);
      this.listeners.set(card, listeners);
      this.mounted.set(node, card);
      this.index.set(node, card);
      this.host.insertBefore(card, this.before);
      this.observer?.observe(card, { box: 'border-box' });
    }
    this.visible.add(node);
    card.style.left = `${x}px`;
    card.style.top = `${y}px`;
    card.style.transform = `scale(${scale}) translate(-50%, -50%)`;
    card.classList.toggle('focused', focused);
    card.classList.toggle('selected', selected);
    if (fresh) this.notify('cardmount.orgchart', node, card);
  }

  end() {
    for (const [node, card] of this.mounted) {
      if (this.visible.has(node)) continue;
      if (card.contains(this.host.ownerDocument.activeElement)) {
        // Keep one active editor alive outside the viewport until focus leaves it.
        card.style.left = '-100000px';
        continue;
      }
      this.remove(node);
    }
  }

  remove = (node: T) => {
    const card = this.mounted.get(node);
    if (!card) return;
    this.observer?.unobserve(card);
    this.listeners.get(card)?.abort();
    this.listeners.delete(card);
    this.mounted.delete(node);
    this.visible.delete(node);
    this.index.delete(node);
    this.notify('cardunmount.orgchart', node, card);
    card.remove();
  };

  destroy() {
    this.disposed = true;
    this.host.removeEventListener('focusout', this.schedule);
    if (this.frame !== undefined) this.win.cancelAnimationFrame(this.frame);
    this.observer?.disconnect();
    for (const node of this.mounted.keys()) this.remove(node);
  }
}
