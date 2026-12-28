import type OrgChart = require('../orgchart');
import { type RuntimeChart } from '../core/ChartState';
import { createTriggeredEvent, getState, isElementNode } from '../core/Elements';
import { nodeEvent } from '../core/NodeRef';
import { clampValue } from '../renderers/CanvasView';

export function contextTarget(chart: RuntimeChart, target: Element): OrgChart.ContextTarget | undefined {
  const textBox = target.closest<HTMLDivElement>('.oc-text-box');
  if (textBox && chart.textLayer?.contains(textBox)) {
    return { type: 'textBox', textBox, editor: textBox.querySelector('textarea')! };
  }
  const node = target.closest<HTMLElement>('.node');
  if (node && chart.chart?.contains(node)) {
    return { type: 'node', node, data: { ...getState(node, 'nodeData') } };
  }
  const line = target.closest('.graph-lines > path[data-from][data-to], [data-oc-from][data-oc-to]');
  if (line && chart.graph) {
    const from = chart.graph.byId.get(line.getAttribute('data-oc-from') ?? line.getAttribute('data-from')!);
    const to = chart.graph.byId.get(line.getAttribute('data-oc-to') ?? line.getAttribute('data-to')!);
    const edge = from && to && from.children.get(to);
    return edge && { type: 'edge', edge: { ...edge } };
  }
  const control = target.closest('.graph-legend, input, textarea, select, button, a, [contenteditable]');
  return control ? { type: 'control', control } : { type: 'canvas' };
}

function actionMenu(root: HTMLElement, items: OrgChart.ContextMenuItem[], context: OrgChart.ContextMenuDetail, ref: OrgChart.NodeRef | null) {
  const doc = root.ownerDocument;
  const menu = doc.createElement('div');
  menu.className = 'oc-context-menu';
  menu.popover = 'auto';
  menu.setAttribute('role', 'menu');
  for (const item of items) {
    const button = menu.appendChild(doc.createElement('button'));
    button.type = 'button';
    button.setAttribute('role', 'menuitem');
    button.textContent = item.label;
    button.disabled = !!item.disabled;
    button.addEventListener('click', event => {
      const detail = { ...context, menu, item, event };
      if (!root.dispatchEvent(Object.assign(createTriggeredEvent('orgchart:contextmenuaction', detail), { ref })) || !menu.matches(':popover-open')) return;
      if (!item.keepOpen) menu.hidePopover();
      item.action(context, event);
    });
  }
  menu.addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = Array.from(menu.querySelectorAll<HTMLButtonElement>('button:enabled'));
    const index = buttons.findIndex(button => button === doc.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
      (index + (event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length;
    buttons[next]?.focus();
  });
  return menu;
}

function trackMenuViewport(root: HTMLElement, menu: HTMLElement, event: MouseEvent) {
  const win = root.ownerDocument.defaultView!;
  const controller = new win.AbortController();
  const { signal } = controller;
  const dismiss = () => { if (menu.matches(':popover-open')) menu.hidePopover(); };
  // A scroll queued before the right-click can arrive after the menu opens.
  function watchScroll(target: EventTarget, position: () => string) {
    const initial = position();
    target.addEventListener('scroll', () => {
      if (position() !== initial) dismiss();
    }, { signal });
  }
  const sizes = new Map<Element, string>();
  const size = (el: Element) => `${el.clientWidth}:${el.clientHeight}`;
  const resize = new win.ResizeObserver(entries => {
    if (entries.some(({ target }) => sizes.get(target) !== size(target))) dismiss();
  });
  const transform = win.getComputedStyle(root).transform;
  const changes = new win.MutationObserver(() => {
    if (win.getComputedStyle(root).transform !== transform) dismiss();
  });
  changes.observe(root, { attributes: true, attributeFilter: ['style', 'class'] });
  const clips: DOMRect[] = [];
  let left = -Infinity, top = -Infinity, right = Infinity, bottom = Infinity;
  let x = 0, y = 0;
  // A gallery iframe can be taller than its visible portion in the parent page.
  for (let anchor: Element | null = root; anchor; ) {
    const view: Window = anchor.ownerDocument.defaultView!;
    const viewport = view.visualViewport;
    const doc = anchor.ownerDocument.documentElement;
    const l = (viewport?.offsetLeft ?? 0) - x, t = (viewport?.offsetTop ?? 0) - y;
    left = Math.max(left, l);
    top = Math.max(top, t);
    right = Math.min(right, l + Math.min(doc.clientWidth, viewport?.width ?? Infinity));
    bottom = Math.min(bottom, t + Math.min(doc.clientHeight, viewport?.height ?? Infinity));
    view.addEventListener('resize', dismiss, { signal });
    view.addEventListener('pagehide', dismiss, { signal });
    viewport?.addEventListener('resize', dismiss, { signal });
    if (viewport) watchScroll(viewport, () => `${viewport.offsetLeft}:${viewport.offsetTop}`);
    watchScroll(view, () => `${view.scrollX}:${view.scrollY}`);
    for (let el: Element | null = anchor; el && el !== doc; el = el.parentElement) {
      sizes.set(el, size(el));
      resize.observe(el);
      const scroller = el;
      watchScroll(scroller, () => `${scroller.scrollLeft}:${scroller.scrollTop}`);
      if (el === root || view.getComputedStyle(el).overflow === 'visible') continue;
      const rect = el.getBoundingClientRect();
      clips.push(new win.DOMRect(rect.left + el.clientLeft - x, rect.top + el.clientTop - y, el.clientWidth, el.clientHeight));
    }
    anchor = view.frameElement;
    if (anchor) {
      const rect = anchor.getBoundingClientRect();
      x += rect.left + anchor.clientLeft;
      y += rect.top + anchor.clientTop;
    }
  }
  function switchChart(e: Event) {
    if (!isElementNode(e.target) || menu.contains(e.target)) return;
    const other = e.target.closest('.orgchart');
    if (other && other !== root) dismiss();
  }
  for (const type of ['focusin', 'pointerdown', 'contextmenu']) {
    root.ownerDocument.addEventListener(type, switchChart, { capture: true, signal });
  }
  menu.addEventListener('beforetoggle', () => {
    controller.abort();
    resize.disconnect();
    changes.disconnect();
  }, { once: true });
  return () => {
    const { width, height } = menu.getBoundingClientRect();
    let l = left, t = top, r = right, b = bottom;
    for (const clip of clips) {
      if (Math.min(r, clip.right) - Math.max(l, clip.left) >= width) {
        l = Math.max(l, clip.left);
        r = Math.min(r, clip.right);
      }
      if (Math.min(b, clip.bottom) - Math.max(t, clip.top) >= height) {
        t = Math.max(t, clip.top);
        b = Math.min(b, clip.bottom);
      }
    }
    menu.style.left = `${clampValue(event.clientX, l, Math.max(l, r - width))}px`;
    menu.style.top = `${clampValue(event.clientY, t, Math.max(t, b - height))}px`;
  };
}

export function bindContextMenu(chart: RuntimeChart, root: HTMLElement, container: HTMLElement, resolve: OrgChart.ContextMenu) {
  const doc = root.ownerDocument;
  let active: HTMLElement | undefined;
  function open(event: MouseEvent) {
    const target = event.target;
    if (event.defaultPrevented || !isElementNode(target) ||
      (target !== container && target.closest('.orgchart') !== root)) return;
    const hit = target === container || target.closest('.oc-text-box')
      ? contextTarget(chart, target) : chart.rendererView?.browser.menuTarget(event, target);
    if (!hit) return;
    active?.hidePopover();
    const context = { ...hit, target, originalEvent: event };
    let override: OrgChart.ContextMenuResult;
    const request = nodeEvent(chart, 'orgchart:contextmenu', hit.type === 'node' ? hit.data : undefined, {
      ...context, respondWith(result: OrgChart.ContextMenuResult) { override = result; }
    });
    if (!root.dispatchEvent(request) || chart.chart !== root) return;
    const result = override === undefined ? resolve(context) : override;
    if (result === false) event.preventDefault();
    if (!result || chart.chart !== root || (Array.isArray(result) && !result.length) || typeof root.showPopover !== 'function') return;
    const menu = Array.isArray(result) ? actionMenu(root, result, context, request.ref) : result;
    const generated = !menu.parentNode;
    if (generated) {
      menu.popover = 'auto';
      doc.body.append(menu);
    }
    if (!menu.isConnected || menu.popover !== 'auto') {
      throw new TypeError('contextMenu requires a connected element with popover="auto"');
    }
    menu.style.position = 'fixed';
    menu.style.margin = '0';
    menu.style.inset = 'auto';
    menu.showPopover();
    if (!menu.matches(':popover-open')) {
      if (generated) menu.remove();
      return;
    }
    event.preventDefault();
    active = menu;
    const detail = { ...context, menu };
    menu.addEventListener('beforetoggle', () => {
      active = undefined;
      if (generated) menu.remove();
      root.dispatchEvent(Object.assign(createTriggeredEvent('orgchart:contextmenuclose', detail), { ref: request.ref }));
    }, { once: true });
    const position = trackMenuViewport(root, menu, event);
    position();
    if (generated) menu.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true });
    root.dispatchEvent(Object.assign(createTriggeredEvent('orgchart:contextmenuopen', detail), { ref: request.ref }));
    // Opening handlers can apply target-specific styling that changes menu size.
    if (active === menu) position();
  }
  // Leafer handles native context menus at the canvas, after capture.
  const capture = chart.rendererView?.browser.captureMenu ?? false;
  container.addEventListener('contextmenu', open, capture);
  chart.disposeContextMenu = () => {
    container.removeEventListener('contextmenu', open, capture);
    active?.hidePopover();
  };
}
