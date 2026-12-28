import type OrgChart = require('../orgchart');
import type { Mutation, NodeOperations, RuntimeChart } from '../core/ChartState';
import { createTriggeredEvent, getDocument, getState, getWindow, isElementNode, isHtmlElement, setState } from '../core/Elements';
import { changeGraphSelection, changeSelection, graphMoveEvent, nodeDropEvent, nodeEvent } from '../core/NodeRef';
import { type ChartWindow, type ResolvedOptions } from '../core/Options';
import { editingControl } from '../interactions/Clipboard';
import { graphSelection, markSelection } from './SelectionProjection';
import { resolveDrop } from '../interactions/DragDrop';
import { markCard } from '../interactions/Navigation';
import { wheelScale } from '../interactions/Viewport';
import { allowsDrop, dropSnapshots } from '../models/DropPolicy';
import { graphRelations, graphVertex } from '../models/GraphData';
import { canvasData, missingId, snapshotOf, type CanvasRecord, type CanvasRow } from '../models/Hierarchy';
import { compactColumns, familyColumns, compactRule } from '../models/LayoutRules';
import { startGraphWorker } from '../layout/GraphWorker';
import { childrenOfNode, findDataLocation, isFamilySource, treeVisibility, type TreeViewport } from '../models/TreeData';
import type { createTreeModel } from '../core/TreeAdapter';
import { drawCanvasScene } from './CanvasConnections';
import { exportCanvas, type ExportRegion, vectorChart } from './CanvasExport';
import { canvasCenter, canvasEdgeAt, canvasHit, canvasMarquee, type CanvasHit } from './CanvasHitTest';
import { bindCanvasInteraction } from './CanvasInteraction';
import { LayoutScene, computeLayout, type LayoutBox, type LayoutNode } from '../layout/LayoutEngine';
import { startFamilyWorker, startTreeWorker } from '../layout/TreeWorker';
import { WorkerScheduler } from '../layout/WorkerScheduler';
import { CanvasAvatarCache } from './CanvasPaint';
import { CanvasRenderer, type CanvasLibrary, type LayerSize } from './CanvasRenderer';
import { CanvasCards, CanvasProjection, clampValue, type CanvasPoint } from './CanvasView';
import { type CardFace, describeCard, describeTemplate } from './Drawing';
import { animateChart } from './ChartNavigation';
import { setSideArrow } from './DOMFamily';
import { graphLayout, type GraphRect, type GraphVertex } from '../layout/GraphGeometry';
import { moveTree, moveGraph } from '../core/Commands';

import { canvasEngine, htmlRenderer } from '../services/Dependencies';
declare const __orgchartCommonJS: boolean;
declare const __orgchartLeafer: CanvasLibrary | undefined;
declare function require(name: 'leafer-ui'): CanvasLibrary;
declare function require(name: '@leafer-in/viewport'): unknown;

export function canvasLibrary() {
  if (__orgchartLeafer) return __orgchartLeafer;
  if (canvasEngine) return canvasEngine;
  const browser = getWindow() as ChartWindow & { LeaferUI?: CanvasLibrary; LeaferIN?: { viewport?: object } };
  if (browser.LeaferUI && browser.LeaferIN?.viewport) return browser.LeaferUI;
  if (__orgchartCommonJS && typeof require === 'function') {
    const ui = require('leafer-ui');
    require('@leafer-in/viewport');
    return ui;
  }
  throw new Error('Canvas rendering requires leafer-ui and @leafer-in/viewport. With orgchart/light, await loadCanvas() first.');
}

export function canvasTemplate(options: ResolvedOptions, root: OrgChart.NodeData) {
  const template = options.nodeTemplate;
  if (!template) return;
  const parser = getDocument().createElement('template');
  type Face = CardFace;
  const cache = new Map<OrgChart.NodeData, { level: number; parentId: unknown; face: Face }>();
  function parse(html: string): Face | undefined {
    const face: Face = {};
    parser.innerHTML = html;
    for (const part of Array.from(parser.content.childNodes)) {
      if (part.nodeType === 3 && !part.textContent?.trim()) continue;
      if (!isHtmlElement(part) || part.attributes.length !== 1) return;
      const key = part.className.trim();
      if (key !== 'title' && key !== 'content' && key !== 'office') return;
      if (part.localName !== (key === 'office' ? 'span' : 'div') || face[key] !== undefined) return;
      const image = part.firstElementChild;
      if (image) {
        const src = image.getAttribute('src')?.trim();
        if (key !== 'title' || part.childElementCount !== 1 || !image.matches('img[class="avatar"]') || !src ||
          image.getAttributeNames().some(name => !['class', 'src', 'alt', 'crossorigin'].includes(name)) ||
          !['', 'anonymous'].includes(image.getAttribute('crossorigin')?.toLowerCase() ?? '')) return;
        face.avatar = src;
      }
      face[key] = (part.textContent ?? '').trim().replace(/\s+/g, ' ');
    }
    return face.title === undefined ? undefined : face;
  }
  const read = (node: OrgChart.NodeData, level: number, parent?: OrgChart.NodeData) => {
    const parentId = parent?.[options.nodeId];
    const cached = cache.get(node);
    if (cached && cached.level === level && cached.parentId === parentId) return cached.face;
    const { html } = describeTemplate({ ...node, level, parentId }, template);
    const native = options.createNode || options.canvasTemplateMode === 'html' ? undefined : parse(html);
    if (!native && options.canvasTemplateMode === 'native') {
      throw new TypeError(`Unsupported native Canvas nodeTemplate at ${node[options.nodeId] ?? node[options.nodeTitle]}`);
    }
    const face: Face = native ?? { html };
    if (cache.size >= 1024) cache.delete(cache.keys().next().value!);
    cache.set(node, { level, parentId, face });
    return face;
  };
  // Validate the root before replacing a working renderer. Other cards are parsed on demand.
  read(root, 1);
  return Object.assign(read, { invalidate: (node: OrgChart.NodeData) => cache.delete(node) });
}

export function mountCanvasTree(chart: RuntimeChart, view: HTMLDivElement, model: ReturnType<typeof createTreeModel>, options: ResolvedOptions, ui: ReturnType<typeof canvasLibrary>, initial?: TreeViewport, template?: ReturnType<typeof canvasTemplate>) {
  const { locate, related, collapsed, isClosed, family } = model;
  const graph = chart.graph;
  let layoutGraph = graph && graphLayout(graph, options.edgeTypes);
  let root = graph ? graph.order[0]?.data ?? {} : model.root();
  const style = getWindow().getComputedStyle(view);
  const css = (name: string, fallback: string) => style.getPropertyValue('--oc-' + name).trim() || fallback;
  const direction = options.direction;
  const projection = new CanvasProjection(direction, () => layout);
  const { horizontal, axes, extent, project, unproject } = projection;
  let faceWidth = parseFloat(css('node-width', '130'));
  const lineHeight = parseFloat(css('row-height', '20'));
  let faceHeight = !template && !options.createNode && options.nodeContent === undefined ? lineHeight : lineHeight * 2;
  let width = horizontal ? Math.max(faceHeight, 2 * lineHeight) : faceWidth;
  let height = horizontal ? faceWidth : faceHeight;
  const gutter = parseFloat(css('node-padding', '3')) + parseFloat(css('border-width', '2'));
  const grid = parseFloat(css('grid-step', '20'));
  const indent = gutter;
  let row = height + 2 * gutter, column = width + (horizontal ? 2 : 4) * gutter, levelGap = row + grid;
  let compactAt = compactRule(options);
  function layoutOnPath(path: OrgChart.NodeData[]) {
    let compact = false, vertical = false;
    return path.map((node, i) => {
      vertical = vertical || !!(node.vertical || node.hybrid || (options.verticalLevel && i + 2 >= options.verticalLevel));
      compact = !vertical && compactAt(node, i + 1, compact, path[i - 1]);
      return { compact, closed: isClosed(node, i + 1, compact) };
    });
  }
  const groupsView = model.groupsView;
  const visibility = groupsView?.visibility ?? initial?.visibility ?? treeVisibility();
  const { hiddenPeers, filtered, filterPeers, path: isolated } = visibility;
  type Box = LayoutBox;
  const scene = new LayoutScene(graph ? 'graph' : family ? 'family' : 'tree',
    { width, height, row, column, indent, gutter, grid, levelGap });
  const { members, leafGroups, center, legendItems } = scene;
  const legendFont = `12px ${style.fontFamily}`;
  function measureLegend() {
    legendItems.length = 0;
    if (!layoutGraph?.legend.size) return;
    const metrics = view.ownerDocument.createElement('canvas').getContext('2d');
    if (!metrics) throw new Error('Cannot measure Canvas graph legend');
    metrics.font = legendFont;
    for (const entry of layoutGraph.legend.values()) {
      legendItems.push({ ...entry, width: 30 + Math.ceil(metrics.measureText(entry.label).width), x: 0, y: 0 });
    }
  }
  measureLegend();
  function visibleLayout(previous?: Box, positionedSpan?: number) {
    const result = computeLayout(scene, {
      include: chart.interaction.included && (node => !!chart.interaction.included?.has(String(node[options.nodeId]))),
      root, graph, layoutGraph, family, groupsView, options, visibility, compactAt, isClosed, childrenOfNode,
      isFamilySource, compactColumns, familyColumns, positionedSpan
    }, previous);
    if (graph) {
      chart.interaction.placementBlocked = scene.blocked;
      view.classList.toggle('graph-placement-blocked', scene.blocked);
    }
    return result;
  }
  const background = options.workerLayout && !initial && !chart.interaction.included &&
    !filtered.size && !isolated.length && !options.canvasAutoSize;
  let layout: Box = background ? { node: root, width: column, height, x: 0, y: 0, level: 1,
    children: [], vertical: false, compact: false, closed: true } : visibleLayout();
  const renderer = new CanvasRenderer(view, ui, projection, options, wheelScale, () => {
    layer.forceUpdate();
    if (options.minimap) chart.scheduleMinimapUpdate(true);
  });
  const { engine, camera } = renderer;
  const scheduler = new WorkerScheduler(getWindow(), renderer.signal);
  let flushLayout: (() => void) | undefined;
  const viewport = engine.zoomLayer;
  type Hit = CanvasHit;
  let hovered: Hit | undefined;
  const state = chart.interaction;
  const multi = state.graphNodes;
  function selectedIds() {
    flushLayout?.();
    const items = multi.size ? [...multi] : state.selected ? [state.selected] : [];
    return items.filter(node => members.has(node)).map(node => String(node[options.nodeId]));
  }
  function hitPath(hit: Hit) {
    const path = [hit.node];
    for (let box = hit.parent; box; box = box.parent) path.push(box.node);
    return path.reverse();
  }
  function sideVisible(hit: Hit, left: boolean) {
    if (groupsView) return groupsView.sideVisible(hit.node, left);
    if (!hit.parent) return;
    const peers = childrenOfNode(hit.parent.node);
    const neighbor = peers[peers.indexOf(hit.node) + (left ? -1 : 1)];
    return neighbor && !hiddenPeers.has(neighbor) && hit.node !== layout.node;
  }
  const controls = getDocument().createElement('div');
  controls.className = 'node controls-active';
  controls.tabIndex = -1;
  Object.assign(controls.style, { position: 'absolute', display: 'none', transformOrigin: '0 0',
    width: `${width + 2 * gutter}px`, height: `${row}px`, boxSizing: 'border-box', transition: 'none', pointerEvents: 'none' });
  view.appendChild(controls);
  function nodeState(relation: OrgChart.Relation | 'self') {
    const parent = hovered?.parent;
    if (!hovered) return { exist: false, visible: false };
    if (graph && relation === 'children') {
      const v = graph.byId.get(String(hovered.node[options.nodeId]))!;
      return { exist: !!v.children.size, visible: !!v.children.size && !v.collapsed };
    }
    if (groupsView && relation === 'parent') return { exist: !!parent, visible: !!parent && members.has(parent.node) };
    if (groupsView && relation === 'siblings') {
      const peers = groupsView.peers(hovered.node);
      return { exist: !!peers.length, visible: !!peers.length && peers.every(group => members.has(group[0])) };
    }
    if (relation === 'parent') return { exist: !!parent, visible: !!parent && hovered.node !== layout.node };
    if (relation === 'siblings') {
      const exist = (parent?.node.children?.length ?? 0) > 1;
      return { exist, visible: exist && !!parent && !filtered.has(parent.node) && hovered.node !== layout.node };
    }
    if (relation === 'children') {
      const exist = !!hovered.node.children?.length;
      return { exist, visible: exist && !hovered.closed };
    }
    return { exist: true, visible: true };
  }
  function positionOverlay(element: HTMLElement, hit: Hit, inset: number) {
    const scale = viewport.scaleX;
    const point = camera.local(project(hit.x - width / 2 - inset, hit.y - inset));
    element.style.left = `${point.x}px`;
    element.style.top = `${point.y}px`;
    element.style.transform = `scale(${scale}) matrix(${axes.join(',')},0,0)`;
  }
  function hover(hit?: Hit) {
    if (hit?.node === hovered?.node && hit?.closed === hovered?.closed) return;
    hovered = hit;
    controls.style.display = hit ? 'block' : 'none';
    if (hit) {
      positionOverlay(controls, hit, gutter);
      controls.classList.toggle('compact', !!hit.compact);
      controls.classList.toggle('looseMode', !!hit.compact && !hit.closed);
      setState(controls, 'sourceData', { level: hit.level, hybrid: hit.node.hybrid, vertical: hit.parent?.vertical,
        compact: hit.compact, associatedCompact: hit.parent?.compact && !hit.compact });
      chart.nodeEnterLeaveHandler({ node: controls, type: 'mouseenter' });
      for (const control of controls.children) {
        if (isHtmlElement(control)) control.style.pointerEvents = 'auto';
        if (options.toggleSiblingsResp && control.classList.contains('horizontalEdge')) {
          const left = control.classList.contains('leftEdge');
          setSideArrow(control, left, sideVisible(hit, left), options.icons);
        }
      }
    }
    layer.forceUpdate();
  }
  const findCenter = (node: LayoutNode, path?: LayoutNode[]) => canvasCenter(scene, node, layout, 0, 0, path);

  function capture(): TreeViewport {
    flushLayout?.();
    const container = chart.chartContainer!.getBoundingClientRect();
    const point = state.selected && findCenter(state.selected);
    const anchor = project(point?.x ?? members.get(layout.node)?.x ?? center(layout), point?.y ?? height / 2);
    return { visibility, selected: state.selected, anchorSelection: !!point, ...camera.capture(container, anchor) };
  }

  function syncTextLayer() {
    if (!chart.textLayer) return;
    const size = extent();
    Object.assign(chart.textLayer.style, {
      transformOrigin: '0 0', zIndex: '1',
      width: `${Math.max(size.width, view.clientWidth)}px`, height: `${Math.max(size.height, view.clientHeight)}px`,
      transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scaleX})`
    });
  }
  const avatars = new CanvasAvatarCache(view, () => layer.forceUpdate());

  function growCards(w: number, h: number) {
    const nextWidth = Math.max(faceWidth, w - 2 * gutter), nextHeight = Math.max(faceHeight, h - 2 * gutter);
    if (nextWidth === faceWidth && nextHeight === faceHeight) return;
    const middle = hitAt(camera.logical(view.clientWidth / 2, view.clientHeight / 2));
    const anchorNode = state.selected && cards.isVisible(state.selected) ? state.selected : middle?.node ?? state.selected;
    const point = anchorNode && findCenter(anchorNode);
    const previous = point ? project(point.x, point.y) : project(center(layout), height / 2);
    faceWidth = nextWidth;
    faceHeight = nextHeight;
    width = horizontal ? Math.max(faceHeight, 2 * lineHeight) : faceWidth;
    height = horizontal ? faceWidth : faceHeight;
    row = height + 2 * gutter;
    column = width + (horizontal ? 2 : 4) * gutter;
    levelGap = row + grid;
    scene.metrics = { width, height, row, column, indent, gutter, grid, levelGap };
    controls.style.width = `${width + 2 * gutter}px`;
    controls.style.height = `${row}px`;
    layout = visibleLayout();
    const next = point && anchorNode && findCenter(anchorNode);
    redraw(previous, next?.x ?? center(layout), next?.y ?? height / 2);
  }
  const cards = new CanvasCards<OrgChart.NodeData>(view, controls, chart.nodeIndex, (name, node, card) => {
    card.dispatchEvent(nodeEvent(chart, name, node, { node: card, data: snapshotOf(node) }));
  }, options.canvasAutoSize ? growCards : undefined);
  function makeCard(node: OrgChart.NodeData, level: number, parent?: OrgChart.NodeData, html?: string) {
    const data = { ...node, level, parentId: parent?.[options.nodeId] };
    const card = chart.createNode(data, html);
    card.removeAttribute('draggable');
    card.classList.remove('slide-up');
    card.classList.add('oc-canvas-card');
    Object.assign(card.style, { position: 'absolute', margin: '0', transformOrigin: '0 0',
      width: options.canvasAutoSize ? card.style.width || 'max-content' : `${faceWidth + 2 * gutter}px`,
      height: options.canvasAutoSize ? card.style.height || 'auto' : `${faceHeight + 2 * gutter}px`, transition: 'none' });
    return card;
  }
  function mountCard(node: OrgChart.NodeData, level: number, parent: Box | undefined, html: string | undefined,
    x: number, y: number) {
    const current = cards.get(node);
    if (current) {
      const data = getState(current, 'sourceData');
      if (data.level !== level || data.parentId !== parent?.node[options.nodeId]) cards.remove(node);
    }
    const point = camera.local(project(x, y + height / 2));
    cards.place(node, signal => {
      const card = makeCard(node, level, parent?.node, html);
      card.addEventListener('click', event => {
        if (!event.defaultPrevented && isElementNode(event.target) && !event.target.closest(editingControl) &&
          !event.ctrlKey && !event.metaKey) changeSelection(chart, node);
      }, { signal });
      return card;
    }, point.x, point.y, viewport.scaleX, state.selected === node, multi.has(node));
  }

  const layer = renderer.attachLayer(extent(), (ctx, bounds) => {
    syncTextLayer();
    avatars.beginFrame();
    cards.begin();
    paint(ctx, viewport.scaleX, true, false, undefined, undefined, template || options.createNode ? undefined : bounds);
    cards.end();
    avatars.trim();
    if (options.minimap) chart.scheduleMinimapUpdate();
  });

  function paint(ctx: CanvasRenderingContext2D, scale: number, interactive: boolean, overview = false,
    jobs?: Promise<void>[], stage?: HTMLElement, clip?: CanvasPoint & LayerSize) {
    if (!options.visibleLevel || chart.interaction.included?.size === 0) return;
    renderer.paint(ctx, scene, layout, {
      scale, interactive, overview, clip, jobs, faceWidth, faceHeight, lineHeight, fontFamily: style.fontFamily,
      legendFont, upright: direction === 't2b', avatars, css, connector: options.connectorStyle
    }, (paintCard, labels, node, x, y, level, parentBox) => {
        const id = node[options.nodeId];
        const key = String(id);
        if (chart.interaction.included && !chart.interaction.included.has(key)) return;
        const parent = graph ? !!graph.byId.get(key)?.children.size : !!node.children?.length;
        const active = interactive && hovered?.node === node;
        const face = labels ? template?.(node, level, parentBox?.node) : undefined;
        const brief = interactive && options.enhancedInteractions && scale < 0.75;
        if (labels && (options.createNode || face?.html !== undefined)) {
          if (interactive) {
            mountCard(node, level, parentBox, face?.html, x, y);
            const element = cards.get(node);
            if (element) markCard(chart, element, key);
          }
          else if (stage) {
            const point = project(x, y + height / 2);
            const card = cards.get(node)?.cloneNode(true) ?? makeCard(node, level, parentBox?.node, face?.html);
            if (!isHtmlElement(card)) throw new Error('Cannot export HTML card');
            Object.assign(card.style, { left: `${point.x}px`, top: `${point.y}px`, transform: 'translate(-50%, -50%)' });
            stage.appendChild(card);
          }
          return;
        }
        const description = labels || (!overview && options.nodeStyle)
          ? describeCard(node, options, face, !overview && !brief) : undefined;
        const colors = description?.colors;
        const nativeFace = labels ? brief ? { title: description?.title } : face ?? description : undefined;
        const accent = chart.interaction.picked?.has(key) ? colors?.selectedColor ?? '#2563eb' :
          chart.interaction.matches?.has(key) ? colors?.matchColor ?? '#d97706' : undefined;
        paintCard(x, y, node === root, parent, state.selected === node || multi.has(node), active,
          accent ? { ...colors, backgroundColor: accent, color: '#fff', contentColor: '#fff' } : colors, nativeFace);
    });
    if (interactive && hovered) positionOverlay(controls, hovered, gutter);
  }
  function renderOverview(content: HTMLElement, scale: number) {
    const size = extent();
    const canvas = view.ownerDocument.createElement('canvas');
    canvas.width = Math.ceil(size.width * scale);
    canvas.height = Math.ceil(size.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot create Canvas minimap context');
    ctx.scale(scale, scale);
    paint(ctx, scale, false, true);
    content.replaceChildren(canvas);
  }
  function moveFromMinimap(left: number, top: number, minimapScale: number) {
    hover();
    camera.moveFromMinimap(left, top, minimapScale);
    chart.scheduleMinimapUpdate();
  }
  function setScale(multiplier: number, anchor?: { x: number; y: number }) {
    const scale = clampValue(viewport.scaleX * multiplier, options.zoomoutLimit, options.zoominLimit);
    hover();
    camera.zoom(scale, anchor);
    if (options.minimap) chart.scheduleMinimapUpdate();
  }
  function configure(next: ResolvedOptions) {
    options = next;
    compactAt = compactRule(options);
    renderer.configure(next);
    setScale(1);
  }
  function exportSize() {
    flushLayout?.();
    const size = extent();
    for (const note of chart.getTextBoxes()) {
      size.width = Math.max(size.width, note.x + note.width);
      size.height = Math.max(size.height, note.y + note.height);
    }
    return { width: size.width + grid * 6, height: size.height + grid * 6 };
  }
  function vector() {
    const output = vectorChart(view.ownerDocument, exportSize(), options.connectorStyle);
    const offset = (x: number, y: number) => {
      const point = project(x, y);
      return { x: point.x + grid * 3, y: point.y + grid * 3 };
    };
    if (options.visibleLevel && chart.interaction.included?.size !== 0) drawCanvasScene(output.pen(offset), scene, layout, {
      left: 0, top: 0, right: layout.width, bottom: layout.height, scale: 1, labels: true, legendFont,
      connector: options.connectorStyle, line: css('line-color', '#3a695e'), text: '#18364f'
    }, (node, x, y, level, parent) => {
      const p = offset(x, y + height / 2);
      const face = template?.(node, level, parent?.node);
      output.card({ x: p.x - width / 2, y: p.y - height / 2, width, height }, describeCard(node, options, face));
    });
    for (const note of chart.getTextBoxes()) output.card({ ...note, x: note.x + grid * 3, y: note.y + grid * 3 }, { title: note.text });
    return output.serialize();
  }
  function snapshot(_token: string, region?: ExportRegion) {
    flushLayout?.();
    return exportCanvas({
      region, view, size: extent(), notes: chart.getTextBoxes(), padding: 3 * grid, exportScale: options.exportScale,
      background: css('paper-color', '#fff'), avatars, signal: renderer.signal,
      render: htmlRenderer(),
      paint: (ctx, scale, jobs, stage) => paint(ctx, scale, false, false, jobs, stage)
    });
  }
  function reset(fit = false) {
    flushLayout?.();
    hover();
    camera.reset(fit, center(layout), grid * 3 + gutter, options);
  }
  if (initial && chart.chartContainer) {
    const container = chart.chartContainer.getBoundingClientRect();
    const point = initial.anchorSelection && state.selected ? findCenter(state.selected) : undefined;
    const anchor = project(point?.x ?? members.get(layout.node)?.x ?? center(layout), point?.y ?? height / 2);
    camera.restore(container, anchor, initial);
  } else reset();
  function hitAt(point: CanvasPoint) {
    flushLayout?.();
    if (!options.visibleLevel || chart.interaction.included?.size === 0) return;
    return canvasHit(scene, layout, point, viewport.scaleX >= 0.5);
  }
  function pointerPoint(event: MouseEvent) {
    return camera.pointer(event);
  }
  function menuTarget(event: MouseEvent): OrgChart.ContextTarget {
    const point = pointerPoint(event);
    const hit = hitAt(point);
    if (hit) return { type: 'node', node: null, data: snapshotOf(hit.node) };
    const nearest = canvasEdgeAt(scene, point, 5 / viewport.scaleX);
    return nearest ? { type: 'edge', edge: { ...nearest } } : { type: 'canvas' };
  }
  function destination(source: Hit, event: PointerEvent) {
    const point = pointerPoint(event);
    const target = hitAt(point);
    if (!target || hitPath(target).includes(source.node)) return;
    const vertical = !!target.parent?.vertical;
    const fraction = vertical ? (point.y - target.y + gutter) / row
      : (point.x - target.x) / (width + 2 * gutter) + 0.5;
    const intent = resolveDrop(options.sortableSiblings ? fraction : 0.5, options.draggable,
      source.parent?.node === target.parent?.node, vertical);
    if (!intent) return;
    const temporary = new Map<OrgChart.NodeData, HTMLElement>();
    function element(node: OrgChart.NodeData) {
      const existing = cards.get(node) ?? temporary.get(node);
      if (existing) return existing;
      const box = members.get(node) ?? (node === source.node ? source : node === target!.node ? target! : source.parent);
      const level = box?.level ?? 1;
      const parent = box?.parent?.node;
      const card = makeCard(node, level, parent, template?.(node, level, parent)?.html);
      card.style.left = '-100000px';
      view.appendChild(card);
      temporary.set(node, card);
      return card;
    }
    try {
      if (family) {
        const commit = model.familyDrop(source.node, target.node, intent.position, element);
        if (commit) return { target, commit, ...intent };
      } else if (allowsDrop(options, source.node, source.parent?.node, target.node) &&
        (!options.dropCriteria || options.dropCriteria(element(source.node),
          source.parent ? element(source.parent.node) : null, element(target.node)))) {
        return { target, commit: undefined, ...intent };
      }
    } finally {
      for (const card of temporary.values()) card.remove();
    }
    return;
  }
  bindCanvasInteraction({
    view, controls, signal: renderer.signal, graph, scene, get options() { return options; }, multi,
    editingControl, markerColor: css('line-color', '#287654'), get familyCount() { return family?.length ?? 0; },
    layout: () => layout, textLayer: () => chart.textLayer, selected: () => state.selected,
    select: node => changeSelection(chart, node), selectIds: ids => changeGraphSelection(chart, ids),
    graphSelection: root => graphSelection(chart, root),
    markSelection: (item, selected) => markSelection(chart, item, selected), graphVertex, isElementNode,
    pointerPoint, hitAt, project, hover, redraw, positionOverlay, destination,
    commitMove: (origins, dx, dy) => moveGraph(chart, origins, dx, dy),
    notifyMove: (type, vertex, x, y, blocked) => graphMoveEvent(chart, view, type, vertex, x, y, blocked),
    drop(source, drop, startLayout) {
      const from = hitPath(source), to = hitPath(drop.target);
      const request = nodeDropEvent(chart, source.node, source.parent?.node, drop.target.node, {
        ...dropSnapshots(source.node, source.parent?.node ?? null, drop.target.node),
        ...(drop.position ? { position: drop.position } : {})
      });
      request.delegateTarget = view;
      if (view.dispatchEvent(request) && chart.chart === view && layout === startLayout) {
        moveTree(chart, from, to, drop.position, drop.commit);
      }
    }
  });
  engine.on(ui.PointerEvent.TAP, event => {
    const hit = hitAt(unproject(event.getInnerPoint(layer)));
    hover(hit);
    changeSelection(chart, hit?.node);
  });
  function redraw(previous: { x: number; y: number }, anchorX = center(layout), anchorY = 0, updateOverview = true) {
    const anchor = project(anchorX, anchorY);
    camera.preserve(previous, anchor);
    hover();
    layer.set(extent());
    layer.forceUpdate();
    if (updateOverview && options.minimap) chart.scheduleMinimapUpdate(true);
  }

  function stateById(id: OrgChart.Id, relation: OrgChart.Relation | 'self') {
    flushLayout?.();
    if (graph) {
      const v = graph.byId.get(String(id));
      if (!v) return { exist: false, visible: false };
      const vertices = relation === 'self' ? [v] : graphRelations(v, relation);
      const shown = (peer: GraphVertex) => members.has(peer.data);
      return { exist: !!vertices.length, visible: !!vertices.length &&
        (relation === 'siblings' ? vertices.every(shown) : vertices.some(shown)) };
    }
    const path = locate(id);
    const node = path[path.length - 1], parent = path[path.length - 2];
    if (family) {
      const records = relation === 'self' ? [node] : relation === 'siblings' ? groupsView!.peers(node).flat() : related(id, relation);
      const visible = relation === 'children' ? records.some(record => members.has(record)) : records.every(record => members.has(record));
      return { exist: !!records.length, visible: !!options.visibleLevel && !!records.length && visible };
    }
    const start = path.indexOf(layout.node);
    const states = layoutOnPath(path);
    function shown(end: number) {
      if (!options.visibleLevel || start < 0 || end < start) return false;
      for (let i = start; i < end; i++) {
        if (states[i].closed || hiddenPeers.has(path[i + 1])) return false;
      }
      return true;
    }
    if (relation === 'parent') return { exist: !!parent, visible: shown(path.length - 2) };
    if (relation === 'siblings') {
      const peers = related(id, 'siblings');
      return { exist: !!peers.length, visible: !!peers.length && shown(path.length - 2) &&
        !states[path.length - 2].closed && peers.every(peer => !hiddenPeers.has(peer)) };
    }
    const visible = shown(path.length - 1);
    if (relation === 'children') {
      const exist = !!node.children?.length;
      return { exist, visible: exist && visible && !states[path.length - 1].closed };
    }
    return { exist: true, visible };
  }

  function isolate(path: OrgChart.NodeData[]) {
    for (let i = 1; i < path.length; i++) filterPeers(path[i - 1], path[i], true);
    isolated.splice(0, isolated.length, ...path);
  }

  function revealParent() {
    isolated.pop();
    if (isolated.length === 1) isolated.length = 0;
  }

  function setRelatedHidden(id: OrgChart.Id, relation: 'parent' | 'siblings', hidden: boolean, direction?: 'left' | 'right') {
    flushLayout?.();
    if (graph) throw new Error('Graph mode supports toggling reports only');
    const path = locate(id);
    const node = path[path.length - 1], parent = path[path.length - 2];
    const previous = project(center(layout), 0);
    if (groupsView) {
      if (!members.has(node)) return;
      groupsView.change(node, relation, hidden, direction);
    } else if (!parent) return;
    else if (relation === 'parent') {
      if (hidden) {
        if (!stateById(id, 'self').visible || layout.node === node) return;
        isolate(path);
      } else {
        if (layout.node !== node) return;
        revealParent();
      }
    } else {
      filterPeers(parent, node, hidden, direction);
      if (!hidden && layout.node === node) revealParent();
    }
    layout = visibleLayout();
    redraw(previous);
  }

  function setClosed(node: OrgChart.NodeData, hidden: boolean, compact: boolean) {
    collapsed.set(node, hidden);
    if (family && compact && hidden) {
      for (const child of node.children?.flat() ?? []) {
        if (child.children?.length && compactAt(child, Number(child.level), true, node)) setClosed(child, true, true);
      }
    } else if (compact && hidden && !leafGroups.has(node)) {
      for (const child of childrenOfNode(node)) {
        if (child.children?.length) setClosed(child, true, true);
      }
    }
  }

  function setChildrenHidden(id: OrgChart.Id, hidden: boolean) {
    if (graph) {
      const v = graphVertex(graph, id);
      if (v.children.size && v.collapsed !== hidden) {
        v.collapsed = hidden;
        if (deferLayout('visibility')) return;
        const previous = project(center(layout), 0);
        layout = visibleLayout();
        redraw(previous);
      }
      return;
    }
    const path = locate(id);
    const node = path[path.length - 1];
    if (!node.children?.length) return;
    const { closed, compact } = layoutOnPath(path)[path.length - 1];
    if (closed === hidden) return;
    setClosed(node, hidden, compact);
    if (deferLayout('visibility')) return;
    const previous = project(center(layout), 0);
    layout = visibleLayout();
    redraw(previous);
  }

  let reuseLayout = true;
  let pendingTree = false;
  function applyChanges({ source, changes }: OrgChart.ChangeSet) {
    if (renderer.signal.aborted) return;
    const deferred = !!flushLayout;
    if (deferred) {
      scheduler.invalidate();
      flushLayout = undefined;
    }
    if (changes.some(change => change.kind === 'replace' || source !== 'edit' && !change.fields)) {
      const previous = project(center(layout), 0);
      if (graph) {
        layoutGraph = graphLayout(graph, options.edgeTypes);
        measureLegend();
      }
      root = graph ? graph.order[0]?.data ?? {} : model.root();
      isolated.length = 0;
      filtered.clear();
      pendingTree = false;
      if (!graph && deferLayout('edit')) return;
      layout = visibleLayout(!graph && !family && !chart.interaction.included && !isolated.length && !filtered.size ? layout : undefined);
      redraw(previous, center(layout), 0, false);
      return;
    }
    if (graph) {
      if (deferred || changes.some(change => change.fields?.includes('graphPosition'))) {
        const previous = project(center(layout), 0);
        layout = visibleLayout();
        redraw(previous, center(layout), 0, false);
      } else if (changes.some(change => change.kind === 'fields')) layer.forceUpdate();
      return;
    }
    if (!pendingTree && !deferred) return;
    pendingTree = false;
    if ((deferred || changes.some(change => change.kind !== 'fields')) && deferLayout('edit')) {
      reuseLayout = true;
      return;
    }
    const previous = project(center(layout), 0);
    const incremental = !deferred && reuseLayout && !isolated.length;
    layout = visibleLayout(incremental ? layout : undefined);
    reuseLayout = true;
    if (incremental && !hovered && !template && !options.createNode && viewport.scaleX >= 0.5 &&
      changes.every(change => change.kind === 'fields')) {
      const dirtyIds = new Set(changes.map(change => change.id!));
      for (const id of dirtyIds) {
        const path = locate(id);
        const point = findCenter(path[path.length - 1], path);
        if (point) renderer.repaintCard(project(point.x, point.y), faceWidth, faceHeight);
      }
      return;
    }
    redraw(previous, center(layout), 0, false);
  }
  function refresh(copies: Map<OrgChart.NodeData, OrgChart.NodeData>, removed?: OrgChart.NodeData, newRoot = false) {
    if (removed) cards.remove(removed);
    for (const [node, copy] of copies) {
      cards.remove(node);
      visibility.transfer(node, copy);
    }
    root = model.root();
    if (newRoot || removed || chart.interaction.included || filtered.size || isolated.length || family || typeof options.compact === 'function') reuseLayout = false;
    if (removed && !groupsView && isolated.includes(removed)) {
      const index = isolated.indexOf(removed);
      if (index > 0) {
        const parent = isolated[index - 1];
        childrenOfNode(parent).forEach(peer => hiddenPeers.delete(peer));
        filtered.delete(parent);
      }
      isolated.length = index > 1 ? index : 0;
    }
    if (newRoot) isolated.length = 0;
    if (removed) {
      for (const parent of filtered) {
        if (findDataLocation(removed, parent) || !childrenOfNode(parent).some(peer => hiddenPeers.has(peer))) filtered.delete(parent);
      }
    }
    pendingTree = true;
  }

  function toggle(control: Element) {
    flushLayout?.();
    if (!hovered) return;
    const { node, closed, parent, x: hitX } = hovered;
    const previous = project(hitX, 0);
    const relation = control.classList.contains('topEdge') ? 'parent'
      : control.classList.contains('horizontalEdge') ? 'siblings' : 'children';
    const direction = relation === 'siblings' && options.toggleSiblingsResp
      ? control.classList.contains('leftEdge') ? 'left' : 'right' : undefined;
    const hiding = direction ? sideVisible(hovered, direction === 'left') : nodeState(relation).visible;
    if (hiding === undefined) return;
    if (graph) graph.byId.get(String(node[options.nodeId]))!.collapsed = !closed;
    else if (relation === 'children') setClosed(node, !closed, !!hovered.compact);
    if (relation !== 'children' && groupsView) groupsView.change(node, relation, hiding, direction);
    else {
      if (relation === 'siblings' && parent) filterPeers(parent.node, node, hiding, direction);
      if (relation === 'parent' && parent && hiding) isolate(hitPath(hovered));
      else if (relation !== 'children' && layout.node === node && !hiding) revealParent();
    }
    if (relation !== 'children' || !deferLayout('visibility', node, hitX)) {
      layout = visibleLayout();
      const point = findCenter(node);
      redraw(previous, point?.x);
    }
    view.dispatchEvent(nodeEvent(chart, (hiding ? 'hide-' : 'show-') + relation + '.orgchart', node, { node, data: snapshotOf(node) }));
  }
  controls.addEventListener('click', event => {
    if (isElementNode(event.target) && event.target !== controls) toggle(event.target);
  }, { signal: renderer.signal });
  controls.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (isHtmlElement(event.target)) event.target.click();
    }
  }, { signal: renderer.signal });
  let ready = false, pending = !!background;
  function initialized() {
    if (!ready || pending || renderer.signal.aborted) return;
    options.initCompleted?.(view);
    view.dispatchEvent(createTriggeredEvent('init.orgchart'));
  }
  function deferLayout(reason: 'visibility' | 'edit' | 'filter', anchor?: LayoutNode, anchorX?: number) {
    if (!options.workerLayout || pending || options.canvasAutoSize || isolated.length || filtered.size ||
      chart.interaction.included?.size === 0) {
      if (flushLayout) {
        scheduler.invalidate();
        flushLayout = undefined;
      }
      return false;
    }
    const included = chart.interaction.included;
    const include = included && ((node: LayoutNode) => included.has(String(node[options.nodeId])));
    const current = () => flushLayout === flush && !renderer.signal.aborted;
    const finish = (box?: Box, error?: unknown, synchronous = false) => {
      if (!current()) return;
      flushLayout = undefined;
      const previous = project(anchorX ?? center(layout), 0);
      layout = box ?? visibleLayout();
      redraw(previous, anchor ? findCenter(anchor)?.x : center(layout));
      view.dispatchEvent(createTriggeredEvent('layout.orgchart', { worker: !!box, stale: false, reason, synchronous, error }));
    };
    // Synchronous geometry consumers must never observe the preceding revision.
    const flush = () => {
      scheduler.invalidate();
      finish(undefined, undefined, true);
    };
    flushLayout = flush;
    if (layoutGraph) startGraphWorker(scheduler, layoutGraph.ranks, width, current, (span, error) =>
      finish(span !== undefined && current() ? visibleLayout(undefined, span) : undefined, error));
    else if (family) startFamilyWorker(scheduler, scene, family, compactAt, isClosed, options.verticalLevel, current, finish, include);
    else startTreeWorker(scheduler, scene.metrics, root, compactAt, isClosed, options.verticalLevel, finish, include);
    return true;
  }
  if (background) {
    const placeholder = layout;
    const current = () => layout === placeholder;
    const finish = (result?: Box, error?: unknown) => {
      if (renderer.signal.aborted) return;
      const stale = !current();
      if (!stale) {
        const previous = project(center(layout), 0);
        layout = result ?? visibleLayout();
        redraw(previous);
      }
      pending = false;
      view.dispatchEvent(createTriggeredEvent('layout.orgchart', { worker: !!result && !stale, stale, error }));
      initialized();
    };
    if (layoutGraph) startGraphWorker(scheduler, layoutGraph.ranks, width, current, (span, error) => {
      finish(span !== undefined && current() ? visibleLayout(undefined, span) : undefined, error);
    });
    else if (family) startFamilyWorker(scheduler, scene, family, compactAt, isClosed, options.verticalLevel, current, finish);
    else startTreeWorker(scheduler, scene.metrics, root, compactAt, isClosed, options.verticalLevel, finish);
  }
  renderer.ready(() => { ready = true; initialized(); });
  const validatePatch = template && ((id: OrgChart.Id, draft: OrgChart.NodeData) => {
      if (graph) {
        const vertex = graphVertex(graph, id);
        template(draft, vertex.rank + 1);
        template.invalidate(vertex.data);
        return;
      }
      const path = locate(id);
      template(draft, path.length, path[path.length - 2]);
      if (family) template.invalidate(path[path.length - 1]);
    });
  function invalidateCard(node: OrgChart.NodeData) {
    template?.invalidate(node);
    cards.remove(node);
  }
  const nodes: NodeOperations = {
    getHierarchy(includeNodeData) {
      if (family) {
        const key = options.nodeId;
        let missing = false;
        const exportGroups = (rows: OrgChart.NodeData[][]): CanvasRecord[][] => rows.map(group => group.map(member => {
          const { children, ...fields } = member;
          const id = member[key];
          if (id == null || id === '') missing = true;
          const result: CanvasRecord = { ...(includeNodeData ? fields : {}), id: String(id) };
          if (children?.length && isFamilySource(children)) result.children = exportGroups(children);
          return result;
        }));
        const result = exportGroups(family);
        return missing ? missingId : result;
      }
      return canvasData(root, options.nodeId, includeNodeData) ?? missingId;
    },
    getNodeState(nodeEl, relation) {
      if (typeof nodeEl !== 'object') return stateById(canvasId(nodeEl), relation ?? 'self');
      if (nodeEl === controls) return nodeState(relation ?? 'self');
      const data = nodeEl && getState(nodeEl, 'sourceData');
      if (data && view.contains(nodeEl) && nodeEl.classList.contains('oc-canvas-card')) {
        return stateById(canvasId(data[options.nodeId]), relation ?? 'self');
      }
      return { exist: false, visible: false };
    },
    hideParent(nodeEl) {
      return setRelatedHidden(canvasId(nodeEl), 'parent', true);
    },
    showParent(nodeEl) {
      return setRelatedHidden(canvasId(nodeEl), 'parent', false);
    },
    hideChildren(nodeEl) {
      return setChildrenHidden(canvasId(nodeEl), true);
    },
    showChildren(nodeEl) {
      return setChildrenHidden(canvasId(nodeEl), false);
    },
    hideSiblings(nodeEl, direction) {
      return setRelatedHidden(canvasId(nodeEl), 'siblings', true, direction);
    },
    showSiblings(nodeEl, direction) {
      return setRelatedHidden(canvasId(nodeEl), 'siblings', false, direction);
    },
    flatRows: family || graph ? undefined : () => {
      const rows: CanvasRow[] = [];
      return canvasData(root, options.nodeId, true, rows) ? rows : missingId;
    }
  };
  return { applyChanges, reset, capture, setScale, configure, refresh, exportSize, vector,
    stageMutation(change: Mutation) {
      if (change.kind === 'transfer') return refresh(change.copies, change.removed, change.newRoot);
      if (change.kind === 'invalidate') return invalidateCard(change.node);
      if (change.kind === 'fields') {
        validatePatch?.(change.id, change.draft);
        return (data: OrgChart.NodeData) => {
          if (family || graph) invalidateCard(data);
          if (family) refresh(new Map());
        };
      }
      if (family) refresh(new Map(), change.kind === 'structure' && change.action === 'remove' ? change.target : undefined);
      return;
    },
    refreshMarks(reflow: boolean) {
      if (reflow) {
        if (deferLayout('filter')) return;
        const previous = project(center(layout), 0);
        layout = visibleLayout();
        redraw(previous);
      } else layer.forceUpdate();
    },
    nodes,
    browser: {
      snapshot, menuTarget, captureMenu: true, renderOverview,
      requireElements(operation: 'tree' | 'relations') {
        throw new Error(operation === 'tree' ? 'This operation requires DOM nodes. Edit the tree and call init({ data }) instead.'
          : 'Canvas has no per-node elements. Use getHierarchy() or getFlatDatasource() instead.');
      },
      observeOverview: () => undefined,
      bindClipboardPointer() {},
      syncAccessibility() {},
      hitId(event: PointerEvent) {
        const value = hitAt(pointerPoint(event))?.node[options.nodeId];
        return typeof value === 'number' || typeof value === 'string' ? value : undefined;
      },
      inside(rect: DOMRect) {
        flushLayout?.();
        const bounds = view.getBoundingClientRect();
        if (viewport.scaleX < 0.5 || !options.visibleLevel || chart.interaction.included?.size === 0) return [];
        return canvasMarquee(scene, layout,
          camera.logical(Math.max(rect.left - bounds.left, 0), Math.max(rect.top - bounds.top, 0)),
          camera.logical(Math.min(rect.right - bounds.left, bounds.width), Math.min(rect.bottom - bounds.top, bounds.height)),
          options.nodeId);
      }
    },
    panBy(dx: number, dy: number) {
      viewport.set({ x: viewport.x + dx, y: viewport.y + dy, scale: viewport.scaleX });
    },
    centerNode(node: OrgChart.NodeData, path?: OrgChart.NodeData[], duration = 0) {
      flushLayout?.();
      if (!options.visibleLevel || !view.clientWidth || !view.clientHeight) return false;
      const point = findCenter(node, path);
      if (!point) return false;
      hover();
      const local = camera.local(project(point.x, point.y));
      const { x, y, scaleX } = viewport;
      const dx = view.clientWidth / 2 - local.x, dy = view.clientHeight / 2 - local.y;
      chart.interaction.stopAnimation = animateChart(view, duration, t => viewport.set({ x: x + t * dx, y: y + t * dy, scale: scaleX }));
      return true;
    },
    syncTextLayer, invalidateCard,
    graphRect(vertex: GraphVertex): GraphRect | undefined {
      flushLayout?.();
      const box = members.get(vertex.data);
      return box && [box.x - width / 2, box.y, box.x + width / 2, box.y + height];
    },
    clipboardIds(explicit?: string[]) {
      if (explicit) throw new TypeError('Canvas clipboard operations use the current card selection');
      return selectedIds();
    },
    projectGraphSelection: () => layer.forceUpdate(),
    overviewScale: (scale: number) => scale, minimapViewport: camera.minimapViewport,
    minimapBounds: camera.minimapBounds, moveFromMinimap,
    projectSelection() {
      layer.forceUpdate();
    },
    destroy: () => renderer.destroy(cards, avatars) };
}

function canvasId(target: HTMLElement | OrgChart.Id) {
  if ((typeof target === 'string' && target.length) || (typeof target === 'number' && Number.isFinite(target))) return target;
  throw new TypeError('Canvas requires a nonempty string or finite numeric node ID');
}
