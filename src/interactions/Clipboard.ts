import type OrgChart = require('../orgchart');
import { type RuntimeChart } from '../core/ChartState';
import { createTriggeredEvent, isElementNode } from '../core/Elements';
import { graphVertex, indexGraph } from '../models/GraphData';
import { clampValue } from '../renderers/CanvasView';
import { graphOverlap, graphPad, type GraphRect, type GraphVertex } from '../layout/GraphGeometry';
import { commitGraph } from '../services/History';
import { changeGraphSelection, changeSelection } from '../core/NodeRef';
import { clipboardItem, graphSelection, markSelection, registerNote } from '../renderers/SelectionProjection';
export { clipboardItem } from '../renderers/SelectionProjection';

export function createTextBox(chart: RuntimeChart, root: HTMLElement, { x, y, text = '', width = 192, height = 64 }: OrgChart.TextBox, pasted = false) {
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0 || typeof text !== 'string') {
    throw new TypeError('Text boxes require finite coordinates, positive dimensions and plain text');
  }
  const doc = root.ownerDocument;
  if (!chart.textLayer) {
    chart.textLayer = root.appendChild(doc.createElement('div'));
    chart.textLayer.className = 'oc-text-layer';
  }
  const layer = chart.textLayer;
  chart.rendererView?.syncTextLayer();
  if (pasted) {
    // Preserve the group offset even if the graph shrank when its cards were cut.
    layer.style.minWidth = `${Math.max(parseFloat(layer.style.minWidth) || 0, x + width)}px`;
    layer.style.minHeight = `${Math.max(parseFloat(layer.style.minHeight) || 0, y + height)}px`;
  }
  const box = layer.appendChild(doc.createElement('div'));
  registerNote(chart, box);
  box.className = 'oc-text-box';
  box.tabIndex = 0;
  box.setAttribute('aria-label', 'Text box. Press Enter to edit.');
  const editor = box.appendChild(doc.createElement('textarea'));
  editor.tabIndex = -1;
  editor.setAttribute('aria-label', 'Canvas text');
  editor.placeholder = 'Type here…';
  editor.value = text;
  const corner = box.appendChild(doc.createElement('span'));
  corner.className = 'oc-text-resize';
  function place(left: number, top: number) {
    box.style.left = `${clampValue(left, 0, Math.max(0, layer.clientWidth - box.offsetWidth))}px`;
    box.style.top = `${clampValue(top, 0, Math.max(0, layer.clientHeight - box.offsetHeight))}px`;
  }
  box.style.width = `${width}px`;
  box.style.height = `${height}px`;
  place(x, y);

  function edit() {
    box.classList.add('editing');
    editor.focus({ preventScroll: true });
  }
  box.addEventListener('focusin', () => markSelection(chart, box, true));
  box.addEventListener('focusout', event => {
    if (event.relatedTarget === box || event.relatedTarget === editor) return;
    markSelection(chart, box, false);
    if (!editor.value.trim() && layer.isConnected) chart.removeTextBox(box);
  });
  editor.addEventListener('blur', () => box.classList.remove('editing'));
  box.addEventListener('dblclick', event => {
    if (event.target === box) edit();
  });
  box.addEventListener('keydown', event => {
    if (event.isComposing || event.defaultPrevented) return;
    if (event.key === 'Enter' && event.target === box) {
      event.preventDefault();
      edit();
    } else if (event.key === 'Escape') box.focus({ preventScroll: true });
    else if (event.key === 'Delete' && event.target === box) {
      event.preventDefault();
      chart.removeTextBox(box);
    }
  });
  let drag: { x: number; y: number; left: number; top: number; width: number; height: number; resize: boolean };
  box.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || event.target === editor) return;
    event.preventDefault();
    box.focus({ preventScroll: true });
    drag = { x: event.clientX, y: event.clientY, left: box.offsetLeft, top: box.offsetTop,
      width: box.offsetWidth, height: box.offsetHeight, resize: event.target === corner };
    box.setPointerCapture(event.pointerId);
  });
  box.addEventListener('pointermove', event => {
    if (!box.hasPointerCapture(event.pointerId)) return;
    const rect = layer.getBoundingClientRect();
    const dx = (event.clientX - drag.x) * layer.clientWidth / rect.width;
    const dy = (event.clientY - drag.y) * layer.clientHeight / rect.height;
    if (drag.resize) {
      box.style.width = `${clampValue(drag.width + dx, 0, layer.clientWidth - drag.left)}px`;
      box.style.height = `${clampValue(drag.height + dy, 0, layer.clientHeight - drag.top)}px`;
    } else place(drag.left + dx, drag.top + dy);
  });
  if (!text) editor.focus({ preventScroll: true });
  return box;
}

interface ClipboardNode extends OrgChart.GraphPosition {
  data: OrgChart.GraphData['nodes'][number];
  width: number;
  height: number;
}
export interface GraphClipboard {
  nodeId: string;
  nodes: ClipboardNode[];
  edges: OrgChart.GraphEdge[];
  boxes: Required<OrgChart.TextBox>[];
  cut: boolean;
  offset: number;
}
export const editingControl = 'input, textarea, select, button, a, [contenteditable], [role="textbox"]';

export function clearGraphMultiSelection(chart: RuntimeChart) {
  if (!chart.graph || !chart.chart) return;
  changeGraphSelection(chart, []);
  for (const item of graphSelection(chart, chart.chart)) markSelection(chart, item, false);
}

export function bindCardSelection(chart: RuntimeChart, root: HTMLElement) {
  root.addEventListener('pointerdown', event => {
    if (event.button || !isElementNode(event.target) || event.target.closest(editingControl)) return;
    const item = event.target.closest<HTMLElement>(clipboardItem);
    if (item && (event.ctrlKey || event.metaKey)) {
      const selected = new Set(graphSelection(chart, root));
      if (!selected.delete(item)) selected.add(item);
      event.preventDefault();
      event.stopPropagation();
      root.focus({ preventScroll: true });
      markSelection(chart, item, false);
      const ids: string[] = [];
      for (const el of selected) {
        if (el.matches('.node')) ids.push(el.id);
        else markSelection(chart, el, true);
      }
      changeSelection(chart);
      changeGraphSelection(chart, ids);
    } else {
      clearGraphMultiSelection(chart);
    }
  }, true);
  root.addEventListener('click', event => {
    if ((event.ctrlKey || event.metaKey) && isElementNode(event.target) &&
      !event.target.closest(editingControl) && event.target.closest(clipboardItem)) event.stopImmediatePropagation();
  }, true);
}

export function bindClipboard(chart: RuntimeChart, root: HTMLElement, container: HTMLElement) {
  root.tabIndex = -1;
  chart.rendererView?.browser.bindClipboardPointer();
  function keydown(event: KeyboardEvent) {
    const target = event.target;
    if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
      !isElementNode(target) || target.closest(editingControl) ||
      (target !== container && target.closest('.orgchart') !== root) || root.matches('.graph-dragging') || root.querySelector('.graph-dragging')) return;
    const key = event.key.toLowerCase();
    const deleting = key === 'delete' && !event.ctrlKey && !event.metaKey;
    if (!deleting && !(event.ctrlKey || event.metaKey)) return;
    if (key === 'v' ? !chart.canPaste() : (!deleting && !['c', 'x'].includes(key)) ||
      !graphSelection(chart, root).length && !chart.rendererView?.clipboardIds().length) return;
    event.preventDefault();
    if (event.repeat) return;
    if (deleting) chart.deleteSelection();
    else if (key === 'v') chart.pasteSelection();
    else if (key === 'x') chart.cutSelection();
    else chart.copySelection();
  }
  container.addEventListener('keydown', keydown);
  chart.disposeClipboard = () => container.removeEventListener('keydown', keydown);
}

function graphCardRect(chart: RuntimeChart, vertex: GraphVertex): GraphRect | undefined {
  return chart.rendererView?.graphRect(vertex);
}

function positionedGraph(chart: RuntimeChart) {
  const data = chart.getGraph();
  for (const node of data.nodes) {
    const vertex = chart.graph!.byId.get(String(node[chart.options.nodeId]))!;
    const rect = graphCardRect(chart, vertex);
    if (rect) node.graphPosition = { x: rect[0], y: rect[1] };
  }
  return data;
}

function commitClipboardGraph(chart: RuntimeChart, data: OrgChart.GraphData) {
  if (commitGraph(chart, data)) return true;
  chart.chart!.focus({ preventScroll: true });
  chart.chart!.dispatchEvent(createTriggeredEvent('orgchart:clipboardblocked'));
  return false;
}

export function storeSelection(chart: RuntimeChart, action: 'copy' | 'cut' | 'delete', items?: HTMLElement[]) {
  const root = chart.chart;
  if (!root || !chart.graph || !chart.disposeClipboard || !chart.rendererView) return false;
  const selected = new Set(items ?? graphSelection(chart, root));
  const cards = new Set(chart.rendererView.clipboardIds(items?.filter(item => item.matches('.node')).map(item => item.id)));
  let count = cards.size;
  for (const item of selected) {
    if (item.closest('.orgchart') !== root || !item.matches(`${clipboardItem}:not(.hidden)`)) throw new Error('Invalid clipboard selection');
    if (!item.matches('.node')) count++;
  }
  if (!count) return false;
  const data = positionedGraph(chart);
  const nodes: ClipboardNode[] = [];
  data.nodes = data.nodes.filter(node => {
    const id = String(node[chart.options.nodeId]);
    if (!cards.has(id)) return true;
    const rect = graphCardRect(chart, graphVertex(chart.graph!, id));
    if (!rect) throw new Error('Invalid clipboard selection');
    const [x, y, r, b] = rect;
    nodes.push({ data: node, x, y, width: r - x, height: b - y });
    return false;
  });
  const elements = Array.from(root.querySelectorAll<HTMLElement>('.oc-text-layer > .oc-text-box'));
  const boxes = chart.getTextBoxes().filter((_, i) => selected.has(elements[i]));
  const edges = structuredClone(data.edges.filter(edge => cards.has(String(edge.from)) && cards.has(String(edge.to))));
  if (action !== 'copy') {
    data.edges = data.edges.filter(edge => !cards.has(String(edge.from)) && !cards.has(String(edge.to)));
    if (nodes.length && !commitClipboardGraph(chart, data)) return false;
    for (const box of elements) if (selected.has(box)) chart.removeTextBox(box);
    chart.chart!.focus({ preventScroll: true });
  }
  if (action !== 'delete') chart.clipboard = { nodeId: chart.options.nodeId, nodes, edges, boxes, cut: action === 'cut', offset: 0 };
  chart.chart!.dispatchEvent(createTriggeredEvent('orgchart:clipboard', { action, count }));
  return true;
}

function freePasteOffset(chart: RuntimeChart, nodes: ClipboardNode[], offset: number) {
  const blocked: [number, number][] = [];
  for (const vertex of chart.graph!.order) {
    const rect = graphCardRect(chart, vertex);
    if (!rect) continue;
    const [l, t, r, b] = graphPad(rect);
    for (const p of nodes) {
      if (graphOverlap(p.y + offset, p.y + offset + p.height, t, b)) blocked.push([l - p.x - p.width, r - p.x]);
    }
  }
  // Skip occupied horizontal offsets for the whole group, including staggered rows.
  let dx = offset;
  for (const [start, end] of blocked.sort((a, b) => a[0] - b[0])) {
    if (dx > start && dx < end) dx = end;
  }
  return dx;
}

export function readClipboard(chart: RuntimeChart) {
  if (!chart.graph || !chart.chart || !chart.disposeClipboard) return;
  try {
    const clip = chart.clipboard;
    if (clip === undefined) return;
    if (!clip || clip.nodeId !== chart.options.nodeId || typeof clip.cut !== 'boolean' ||
      !Number.isSafeInteger(clip.offset) || clip.offset < 0 || !Array.isArray(clip.nodes) ||
      !Array.isArray(clip.edges) || !Array.isArray(clip.boxes) || !(clip.nodes.length || clip.boxes.length)) {
      throw new TypeError('Invalid graph clipboard content');
    }
    for (const item of [...clip.nodes, ...clip.boxes]) {
      if (!item || ![item.x, item.y, item.width, item.height].every(Number.isFinite) ||
        item.x < 0 || item.y < 0 || item.width <= 0 || item.height <= 0) {
        throw new TypeError('Invalid clipboard geometry');
      }
    }
    for (const box of clip.boxes) {
      if (typeof box.text !== 'string' || !box.text.trim()) throw new TypeError('Invalid clipboard text box');
    }
    const nodes = clip.nodes.map(({ data, x, y }) => {
      if (data.graphPosition?.x !== x || data.graphPosition.y !== y) throw new TypeError('Inconsistent clipboard position');
      return data;
    });
    indexGraph({ nodes, edges: clip.edges }, clip.nodeId);
    return clip;
  } catch (error) {
    chart.chart.dispatchEvent(createTriggeredEvent('orgchart:clipboardblocked', { error }));
    return;
  }
}

export function pasteGraphSelection(chart: RuntimeChart, point?: OrgChart.GraphPosition) {
  const clip = readClipboard(chart);
  if (!clip || !chart.graph || !chart.chart) return false;
  const data = positionedGraph(chart);
  if (point && (!Number.isFinite(point.x) || !Number.isFinite(point.y))) throw new TypeError('Invalid paste position');
  const positions = [...clip.nodes, ...clip.boxes];
  const left = Math.min(...positions.map(p => p.x)), top = Math.min(...positions.map(p => p.y));
  let dx, dy;
  if (point) {
    const width = Math.max(...positions.map(p => p.x + p.width)) - left;
    const height = Math.max(...positions.map(p => p.y + p.height)) - top;
    const extent = chart.rendererView?.minimapBounds();
    const maxX = Math.max(chart.chart.scrollWidth, extent?.width ?? 0) - width;
    const maxY = Math.max(chart.chart.scrollHeight, extent?.height ?? 0) - height;
    if (maxX < 0 || maxY < 0) {
      chart.chart.dispatchEvent(createTriggeredEvent('orgchart:clipboardblocked'));
      return false;
    }
    dx = clampValue(Math.round(point.x), 0, maxX) - left;
    dy = clampValue(Math.round(point.y), 0, maxY) - top;
  } else {
    dy = clip.cut ? 0 : clip.offset + 24;
    dx = freePasteOffset(chart, clip.nodes, dy);
  }
  const idKey = chart.options.nodeId;
  const used = new Set(chart.graph.byId.keys());
  const ids = new Map<string, OrgChart.Id>();
  for (const { data: node, x, y } of clip.nodes) {
    const source = String(node[idKey]);
    let id = source, n = 1;
    while (used.has(id) || (!clip.cut && id === source)) id = `${source}-copy-${n++}`;
    used.add(id);
    const original = node[idKey];
    const pasted = id === source && typeof original === 'number' ? original : id;
    ids.set(source, pasted);
    data.nodes.push({ ...node, [idKey]: pasted,
      graphPosition: { x: x + dx, y: y + dy } });
  }
  for (const edge of structuredClone(clip.edges)) {
    data.edges.push({ ...edge, from: ids.get(String(edge.from))!, to: ids.get(String(edge.to))! });
  }
  if (clip.nodes.length && !commitClipboardGraph(chart, data)) return false;
  const root = chart.chart;
  root.focus({ preventScroll: true });
  for (const el of graphSelection(chart, root)) markSelection(chart, el, false);
  changeGraphSelection(chart, Array.from(ids.values(), String));
  for (const box of clip.boxes) {
    markSelection(chart, createTextBox(chart, root, { ...box, x: box.x + dx, y: box.y + dy }, true), true);
  }
  if (clip.cut) chart.clipboard = undefined;
  else if (!point) clip.offset = dy;
  root.dispatchEvent(createTriggeredEvent('orgchart:clipboard', { action: 'paste', count: positions.length }));
  return true;
}
