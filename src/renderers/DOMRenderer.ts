import type OrgChart = require('../orgchart');
import { type ActiveChart, type ChartRenderer, type RuntimeChart } from '../core/ChartState';
import { projectMove, projectStructure, rebuildFromData } from './DOMRebuild';
import { renderGraph } from './DOMGraph';
import { findAll, getState, getWindow, isVisibleElement } from '../core/Elements';
import { type ResolvedOptions } from '../core/Options';
import { contextTarget } from '../interactions/ContextMenu';
import { scaleDomChart } from '../interactions/Viewport';
import { graphVertex } from '../models/GraphData';
import { snapshotOf } from '../models/Hierarchy';
import { childrenOfNode, isFamilySource, treeVisibility, type TreeViewport } from '../models/TreeData';
import { boundedExportScale, type ExportRegion, vectorChart } from './CanvasExport';
import { type CanvasNode } from './CanvasLayout';
import { clampValue, type CanvasPoint } from './CanvasView';
import { animateChart } from './ChartNavigation';
import { domNodes, prepareDomCard } from './DOMNodes';
import { applyChartTransform, cardRect, getChartTransform } from './DOMViewport';
import { renderMinimapNodes } from '../services/Minimap';

import { htmlRenderer } from '../services/Dependencies';
// Transfer a card's center relative to the container, not the renderer-specific translation.
function captureDomViewport(chart: RuntimeChart, container: DOMRect): TreeViewport | undefined {
  const model = chart.tree ?? chart.domFamily;
  if (!chart.chart || (!model && !chart.graph)) return;
  const selected = chart.chart.querySelector<HTMLElement>('.node.focused');
  const visibility = treeVisibility();
  if (model?.groupsView && model.family) {
    const current = model.groupsView.visibility;
    visibility.path.push(...current.path);
    function copyHidden(groups: OrgChart.NodeData[][]) {
      for (const group of groups) for (const member of group) {
        if (current.hiddenPeers.has(member)) visibility.hiddenPeers.add(member);
        if (member.children?.length && isFamilySource(member.children)) copyHidden(member.children);
      }
    }
    copyHidden(model.family);
  }
  // Read the intent classes, which are set before the hide animations finish.
  for (const el of !model || model.family ? [] : findAll(chart.chart, '.hierarchy.isCollapsedSibling > .node')) {
    const parent = chart.getParent(el);
    if (!parent) continue;
    visibility.hiddenPeers.add(getState(el, 'sourceData'));
    visibility.filtered.add(getState(parent, 'sourceData'));
  }
  const isolated = !model || model.family ? [] : findAll(chart.chart, '.hierarchy.isAncestorsCollapsed > .node')
    .filter(el => !el.closest('.isCollapsedSibling') && chart.getParent(el));
  const root = chart.graph?.order[0]?.data ?? model?.groupsView?.top() ?? model?.root();
  const top = isolated[isolated.length - 1] ?? (root && chart.nodeIndex.get(root));
  if (model && isolated.length) {
    visibility.path.push(model.root(), ...isolated.map(el => getState(el, 'sourceData')));
  }
  const anchor = selected && chart.getNodeState(selected).visible &&
    !selected.closest('.isCollapsedSibling, .slide-down') ? selected : top;
  if (!anchor) return;
  const rect = cardRect(anchor);
  return {
    visibility, scale: getChartTransform(chart.chart).scale,
    x: rect.left + rect.width / 2 - container.left,
    y: rect.top + rect.height / 2 - container.top,
    selected: selected ? getState(selected, 'sourceData') : undefined,
    anchorSelection: anchor === selected
  };
}

export function restoreDomViewport(chart: RuntimeChart, state: TreeViewport) {
  const model = chart.tree ?? chart.domFamily;
  if (!chart.chart || !chart.chartContainer || (!model && !chart.graph)) return;
  const { path, filtered, hiddenPeers } = state.visibility;
  model?.groupsView?.apply(chart);
  for (const parent of filtered) {
    const peers = childrenOfNode(parent);
    const first = peers.findIndex(peer => !hiddenPeers.has(peer));
    let last = peers.length - 1;
    while (last >= 0 && hiddenPeers.has(peers[last])) last--;
    peers.forEach((peer, i) => {
      const group = chart.nodeIndex.get(peer)?.closest('.hierarchy');
      if (!group) return;
      if (hiddenPeers.has(peer)) group.classList.add('hidden', 'isCollapsedSibling');
      else {
        if (i === first && i > 0) group.classList.add('isSiblingsCollapsed', 'left-sibs');
        if (i === last && i < peers.length - 1) group.classList.add('isSiblingsCollapsed', 'right-sibs');
      }
    });
  }
  for (let i = 1; model && !model.family && i < path.length; i++) {
    chart.nodeIndex.get(path[i - 1])?.classList.add('hidden', 'slide-down');
    chart.nodeIndex.get(path[i])?.closest('.hierarchy')?.classList.add('isAncestorsCollapsed');
  }
  const selected = state.selected && chart.nodeIndex.get(state.selected);
  if (selected) chart.rendererView?.select(state.selected);
  const root = chart.graph?.order[0]?.data ?? model?.groupsView?.top() ?? path[path.length - 1] ?? model?.root();
  const anchor = state.anchorSelection && selected ? selected : root && chart.nodeIndex.get(root);
  if (!anchor) return;
  const transform = getChartTransform(chart.chart);
  applyChartTransform(chart.chart, transform, state.scale, 0, 0);
  const rect = cardRect(anchor);
  const container = chart.chartContainer.getBoundingClientRect();
  applyChartTransform(chart.chart, transform, state.scale,
    container.left + state.x - rect.left - rect.width / 2,
    container.top + state.y - rect.top - rect.height / 2);
}

function domExportSize(sourceChartElement: HTMLElement, options: ResolvedOptions) {
  const horizontal = options.direction === 'l2r' || options.direction === 'r2l';
  const width = horizontal ? sourceChartElement.clientHeight : sourceChartElement.clientWidth;
  const height = horizontal ? sourceChartElement.clientWidth : sourceChartElement.clientHeight;
  return { width, height };
}

async function domSnapshot(sourceChartElement: HTMLElement, options: ResolvedOptions, exportToken: string, region?: ExportRegion) {
  const { width, height } = region ?? domExportSize(sourceChartElement, options);
  const requestedScale = options.exportScale;
  // Limit each edge and the total backing store *before* html2canvas allocates it.
  const exportScale = boundedExportScale(width, height, requestedScale);
  const renderer = htmlRenderer();
  if (typeof renderer !== 'function') {
    throw new Error('Chart export requires html2canvas');
  }
  const canvas = await renderer(sourceChartElement, {
    ...region, width, height, scale: exportScale, useCORS: true,
    onclone(cloneDoc) {
      const cloned = cloneDoc.querySelector<HTMLElement>('[data-orgchart-export="' + exportToken + '"]');
      const container = cloned ? cloned.parentElement : cloneDoc.querySelector<HTMLElement>('.canvasContainer');
      if (!container) return;
      container.style.overflow = 'visible';
      const visible = cloned ?? findAll(container, '.orgchart').find(el => !el.classList.contains('hidden'));
      if (visible) visible.style.transform = '';
    }
  });

  return { canvas, scale: exportScale };
}

export function domRenderer(chart: RuntimeChart, view: HTMLDivElement): ChartRenderer {
  return {
    nodes: domNodes,
    stageMutation(change) {
      if (change.kind === 'fields') return prepareDomCard(chart, change.id, change.draft, change.patch);
      if (change.kind === 'move') return projectMove(chart as ActiveChart, change.node, change.target, change.position);
      if (change.kind === 'structure') {
        const card = chart.nodeIndex.get(change.target);
        if (!card) throw new Error('Missing structural edit target');
        projectStructure(chart as ActiveChart, card, change.action, change.inserted, change.position);
      }
      return;
    },
    applyChanges({ source, changes }) {
      if (changes.some(change => change.kind === 'replace' || source !== 'edit' && !change.fields)) {
        const selected = view.querySelector<HTMLElement>('.node.focused')?.id;
        if (chart.graph) {
          chart.graph.dispose?.();
          view.querySelectorAll(':scope > .graph-stage, :scope > .graph-legend').forEach(layer => layer.remove());
          chart.nodeIndex = new WeakMap();
          renderGraph(chart, view, chart.graph);
          this.syncTextLayer();
        } else rebuildFromData(chart as ActiveChart);
        if (selected && source !== 'edit') findAll(view, '.node').find(node => node.id === selected)?.classList.add('focused');
        return;
      }
      if (chart.graph && changes.some(change => change.fields)) chart.graph.refresh?.();
    },
    snapshot: (token, region) => domSnapshot(view, chart.options, token, region),
    exportSize: () => domExportSize(view, chart.options),
    vector() {
      const options = chart.options;
      const size = domExportSize(view, options);
      const bounds = view.getBoundingClientRect();
      const scale = getChartTransform(view).scale;
      const output = vectorChart(view.ownerDocument, size, options.connectorStyle);
      const points = new Map<HTMLElement, CanvasPoint>();
      for (const el of findAll(view, '.node')) {
        if (!isVisibleElement(el) || el.classList.contains('oc-filtered')) continue;
        const data: CanvasNode = getState(el, 'sourceData');
        if (!data) continue;
        const r = cardRect(el);
        const width = r.width / scale, height = r.height / scale;
        const x = (r.left - bounds.left) / scale, y = (r.top - bounds.top) / scale;
        points.set(el, { x: x + width / 2, y: y + height / 2 });
        output.card({ x, y, width, height }, String(data[options.nodeTitle] ?? ''),
          options.nodeContent ? String(data[options.nodeContent] ?? '') : undefined, options.nodeStyle?.(snapshotOf(data)));
      }
      if (chart.graph) {
        for (const path of view.querySelectorAll<SVGPathElement>('.graph-lines path')) {
          if (!path.closest('.hidden, .oc-filtered')) output.path(path.getAttribute('d') ?? '', path.getAttribute('stroke-dasharray') ?? undefined);
        }
      } else for (const [node, p] of points) {
        const parent = chart.getParent(node);
        const a = parent && points.get(parent);
        if (a) output.path(`M${a.x} ${a.y}V${(a.y + p.y) / 2}H${p.x}V${p.y}`);
      }
      for (const note of chart.getTextBoxes()) output.card(note, note.text, undefined);
      return output.serialize();
    },
    graphRect(vertex) {
      const card = chart.nodeIndex.get(vertex.data);
      if (!card || card.classList.contains('hidden')) return;
      return [card.offsetLeft, card.offsetTop, card.offsetLeft + card.offsetWidth, card.offsetTop + card.offsetHeight];
    },
    multiIds: () => findAll(view, '.graph-stage > .node.selected').map(node => node.id),
    selectIds(ids) {
      if (!chart.graph) return;
      for (const node of findAll(view, '.graph-stage > .node.selected')) node.classList.remove('selected');
      for (const id of ids) chart.nodeIndex.get(graphVertex(chart.graph, id).data)?.classList.add('selected');
    },
    clipboardIds: selection => Array.from(selection).filter(item => item.matches('.node')).map(item => item.id),
    syncTextLayer() {
      if (!chart.textLayer) return;
      for (const key of ['transform', 'transform-origin', 'z-index', 'width', 'height']) chart.textLayer.style.removeProperty(key);
    },
    captureMenu: false,
    menuTarget: (_, target) => contextTarget(chart, target),
    minimapBounds() {
      const { scale } = getChartTransform(view);
      const rect = view.getBoundingClientRect();
      return { scale, left: rect.left, top: rect.top,
        width: scale && rect.width ? rect.width / scale : view.scrollWidth || view.offsetWidth || 1,
        height: scale && rect.height ? rect.height / scale : view.scrollHeight || view.offsetHeight || 1 };
    },
    overviewScale: () => 1,
    renderOverview(content) {
      renderMinimapNodes(view, content, view.getBoundingClientRect(), getChartTransform(view).scale || 1);
    },
    minimapViewport(bounds, scale) {
      const rect = chart.chartContainer!.getBoundingClientRect();
      return {
        left: clampValue((rect.left - bounds.left) / bounds.scale, 0, bounds.width) * scale,
        top: clampValue((rect.top - bounds.top) / bounds.scale, 0, bounds.height) * scale,
        width: Math.max(Math.min(bounds.width, rect.width / bounds.scale) * scale, 12),
        height: Math.max(Math.min(bounds.height, rect.height / bounds.scale) * scale, 12)
      };
    },
    moveFromMinimap(left, top, scale, width, height) {
      const container = chart.chartContainer!.getBoundingClientRect();
      const transform = getChartTransform(view);
      const x = clampValue(left / scale, 0, Math.max(getState(view, 'minimapContentWidth') - width / scale, 0));
      const y = clampValue(top / scale, 0, Math.max(getState(view, 'minimapContentHeight') - height / scale, 0));
      applyChartTransform(view, transform, transform.scale, transform.translateX, transform.translateY);
      const rect = view.getBoundingClientRect();
      applyChartTransform(view, transform, transform.scale,
        transform.translateX + container.left - x * transform.scale - rect.left,
        transform.translateY + container.top - y * transform.scale - rect.top);
      chart.scheduleMinimapUpdate();
    },
    panBy(dx, dy) {
      const transform = getChartTransform(view);
      applyChartTransform(view, transform, transform.scale, transform.translateX + dx, transform.translateY + dy);
      chart.scheduleMinimapUpdate();
    },
    centerNode(data, _path, duration = 0) {
      const node = chart.nodeIndex.get(data);
      const container = chart.chartContainer;
      if (!container || !node || !view.contains(node) || !isVisibleElement(node)) return false;
      const rect = cardRect(node);
      if (!rect.width || !rect.height) return false;
      const bounds = container.getBoundingClientRect();
      const transform = getChartTransform(view);
      const dx = bounds.left + (bounds.width - rect.width) / 2 - rect.left;
      const dy = bounds.top + (bounds.height - rect.height) / 2 - rect.top;
      chart.stopAnimation = animateChart(view, duration, t => {
        applyChartTransform(view, transform, transform.scale, transform.translateX + dx * t, transform.translateY + dy * t);
        chart.scheduleMinimapUpdate();
      });
      return true;
    },
    selection() {
      const node = view.querySelector<HTMLElement>('.node.focused');
      return node ? getState(node, 'sourceData') : undefined;
    },
    select(data) {
      const node = data && chart.nodeIndex.get(data);
      if (data && !node) throw new Error('Selected node is not mounted');
      findAll(view, '.node.focused').forEach(el => el.classList.remove('focused'));
      node?.classList.add('focused');
      chart.graph?.highlight?.(node ? chart.graph.byId.get(node.id) : undefined);
    },
    capture: container => captureDomViewport(chart, container),
    setScale: (factor, anchor) => scaleDomChart(chart, view, factor, anchor),
    reset(fit) {
      const container = chart.chartContainer;
      if (!container) throw new Error('resetView requires a chart container');
      const transform = getChartTransform(view);
      const { zoomoutLimit, zoominLimit } = chart.options;
      const bounds = view.getBoundingClientRect();
      const scale = clampValue(fit && bounds.width && bounds.height
        ? transform.scale * Math.min((container.clientWidth - 40) / bounds.width,
          (container.clientHeight - 40) / bounds.height) : 1, zoomoutLimit, zoominLimit);
      applyChartTransform(view, transform, scale, 0, 0);
      const rect = container.getBoundingClientRect();
      const box = view.getBoundingClientRect();
      const root = chart.tree && chart.nodeIndex.get(chart.tree.root());
      const anchor = !fit && root && !root.closest('.hidden') ? root.getBoundingClientRect() : box;
      const direction = chart.options.direction;
      const horizontal = direction === 'l2r' || direction === 'r2l';
      const dx = fit || !horizontal ? rect.left + rect.width / 2 - anchor.left - anchor.width / 2
        : direction === 'l2r' ? rect.left + container.clientLeft - box.left : rect.right - container.clientLeft - box.right;
      const dy = fit || horizontal ? rect.top + rect.height / 2 - anchor.top - anchor.height / 2
        : direction === 'b2t' ? rect.bottom - container.clientTop - box.bottom : rect.top + container.clientTop - box.top;
      applyChartTransform(view, transform, scale, dx, dy);
      chart.scheduleMinimapUpdate();
    },
    configure(options, changes) {
      if (Object.prototype.hasOwnProperty.call(changes, 'pan')) {
        if (options.pan) chart.bindPan();
        else {
          chart.panEndHandler({ chart: view });
          chart.unbindPan();
        }
      }
      if (Object.prototype.hasOwnProperty.call(changes, 'zoom')) {
        if (options.zoom) chart.bindZoom();
        else chart.unbindZoom();
      }
      if ('zoominLimit' in changes || 'zoomoutLimit' in changes) scaleDomChart(chart, view, 1);
    },
    destroy() {
      chart.panEndHandler({ chart: view });
      chart.unbindPan();
      chart.unbindZoom();
      chart.destroyDragImage();
    }
  };
}
