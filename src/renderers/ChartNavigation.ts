import { clampValue } from './CanvasView';

export type NavigationId = import('../orgchart').Id;
interface NavigationHost {
  root: HTMLElement;
  container: HTMLElement;
  editing: string;
  tree: boolean;
  hit(event: PointerEvent): NavigationId | undefined;
  inside(rect: DOMRect): NavigationId[];
  choose(ids: NavigationId[], toggle: boolean): void;
  key(key: string): void;
  pan(dx: number, dy: number): void;
  draggable: boolean;
}

export function bindChartNavigation(host: NavigationHost) {
  const { root, container } = host;
  const doc = root.ownerDocument;
  const win = doc.defaultView!;
  const lifetime = new win.AbortController();
  const capture = { signal: lifetime.signal, capture: true };
  const overlay = doc.createElement('div');
  overlay.className = 'oc-marquee';
  let box: PointerEvent | undefined, held: PointerEvent | undefined, dragging: MouseEvent | undefined;
  let timer: number | undefined, frame: number | undefined, suppress = false;
  const touches = new Set<number>();
  const editable = (target: EventTarget | null) => target instanceof win.Element &&
    target.closest(`${host.editing}, .oc-text-box, .edge, .toggleBtn`);
  function stopHold() {
    win.clearTimeout(timer);
    held = undefined;
  }
  function stopPan() {
    if (frame !== undefined) win.cancelAnimationFrame(frame);
    frame = dragging = undefined;
  }
  function cancel() {
    overlay.remove();
    box = undefined;
    stopHold();
    stopPan();
  }
  function edgePan() {
    frame = undefined;
    if (!dragging) return;
    const rect = container.getBoundingClientRect();
    const speed = (distance: number) => clampValue((42 - distance) / 42, 0, 1) * 14;
    const dx = speed(dragging.clientX - rect.left) - speed(rect.right - dragging.clientX);
    const dy = speed(dragging.clientY - rect.top) - speed(rect.bottom - dragging.clientY);
    if (dx || dy) {
      host.pan(dx, dy);
      frame = win.requestAnimationFrame(edgePan);
    }
  }
  function track(event: MouseEvent) {
    dragging = event;
    if (frame === undefined) frame = win.requestAnimationFrame(edgePan);
  }
  function rectangle(event: PointerEvent) {
    const start = box!;
    return new win.DOMRect(Math.min(start.clientX, event.clientX), Math.min(start.clientY, event.clientY),
      Math.abs(start.clientX - event.clientX), Math.abs(start.clientY - event.clientY));
  }
  root.tabIndex = 0;
  root.setAttribute('role', host.tree ? 'tree' : 'listbox');
  root.setAttribute('aria-multiselectable', 'true');
  container.addEventListener('pointerdown', event => {
    if (!(event.target instanceof win.Element) || event.target.closest('.orgchart') !== root || editable(event.target)) return;
    suppress = false;
    if (event.pointerType === 'touch') {
      touches.add(event.pointerId);
      if (touches.size > 1) { cancel(); return; }
    }
    if (event.button) return;
    const id = host.hit(event);
    if (host.tree && (event.shiftKey || ((event.ctrlKey || event.metaKey) && id !== undefined))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      root.focus({ preventScroll: true });
      suppress = true;
      if (event.shiftKey) {
        box = event;
        if (event.isTrusted) root.setPointerCapture(event.pointerId);
        doc.body.append(overlay);
      } else if (id !== undefined) host.choose([id], true);
      return;
    }
    if (id === undefined) return;
    held = event;
    if (host.tree && event.pointerType === 'touch') timer = win.setTimeout(() => {
      suppress = true;
      held = undefined;
      root.dispatchEvent(new win.PointerEvent('pointercancel', { pointerId: event.pointerId, pointerType: 'touch', bubbles: true }));
      host.choose([id], true);
    }, 500);
  }, capture);
  win.addEventListener('pointermove', event => {
    if (box && event.pointerId === box.pointerId) {
      event.stopImmediatePropagation();
      const rect = rectangle(event);
      Object.assign(overlay.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    } else if (held && held.pointerId === event.pointerId && Math.hypot(event.clientX - held.clientX, event.clientY - held.clientY) >= 5) {
      win.clearTimeout(timer);
      if (host.draggable && root.classList.contains('orgchart-canvas')) track(event);
    }
  }, capture);
  let localDrag = false;
  root.addEventListener('dragstart', () => { localDrag = true; }, capture);
  root.addEventListener('dragover', event => { if (localDrag && host.draggable && host.tree) track(event); }, capture);
  root.addEventListener('dragend', () => { localDrag = false; }, capture);
  for (const type of ['dragend', 'drop'] as const) win.addEventListener(type, cancel, capture);
  for (const type of ['pointerup', 'pointercancel'] as const) win.addEventListener(type, event => {
    if (!box && !held && !touches.has(event.pointerId)) return;
    touches.delete(event.pointerId);
    if (box?.pointerId === event.pointerId) {
      event.stopImmediatePropagation();
      if (type === 'pointerup') host.choose(host.inside(rectangle(event)), box.ctrlKey || box.metaKey);
    }
    cancel();
  }, capture);
  root.addEventListener('click', event => {
    if (suppress && !editable(event.target)) {
      suppress = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, capture);
  root.addEventListener('keydown', event => {
    if (editable(event.target) || event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' ', 'Escape'].includes(event.key)) return;
    if (event.key === 'Escape') cancel();
    event.preventDefault();
    host.key(event.key);
  }, capture);
  win.addEventListener('blur', () => { touches.clear(); cancel(); }, capture);
  return () => { lifetime.abort(); cancel(); };
}

export function animateChart(view: HTMLElement, duration: number, step: (progress: number) => void) {
  const win = view.ownerDocument.defaultView!;
  if (!duration || win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    step(1);
    return;
  }
  const start = win.performance.now();
  let frame = win.requestAnimationFrame(tick);
  function stop() {
    win.cancelAnimationFrame(frame);
    view.removeEventListener('pointerdown', stop, true);
    view.removeEventListener('wheel', stop, true);
  }
  function tick(now: number) {
    const t = clampValue((now - start) / duration, 0, 1);
    step(1 - (1 - t) ** 3);
    if (t < 1) frame = win.requestAnimationFrame(tick);
    else stop();
  }
  view.addEventListener('pointerdown', stop, true);
  view.addEventListener('wheel', stop, true);
  return stop;
}
