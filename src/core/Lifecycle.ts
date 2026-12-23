import type OrgChart = require('../orgchart');
import { type RuntimeChart } from './ChartState';
import {
  createTriggeredEvent, findAll, getDocument, getState, getWindow, isElementNode, isHtmlElement,
  isListDatasource, setState
} from './Elements';
import { changeSelection, nodeEvent } from './NodeRef';
import { mergeChartOptions, nativeOf, type TransitionCancel } from './Options';
import { bindClipboard } from '../interactions/Clipboard';
import { bindContextMenu } from '../interactions/ContextMenu';
import { setupNavigation } from '../interactions/Navigation';
import { graphVertex, makeGraph } from '../models/GraphData';
import { snapshotOf } from '../models/Hierarchy';
import { cloneDatasource, familyRows, isFamilySource, isPlainObject, normalizeDatasource } from '../models/TreeData';
import { createTreeModel, prepareNodeData } from './TreeAdapter';
import { canvasLibrary, canvasTemplate, mountCanvasTree } from '../renderers/CanvasMount';
import { clampValue } from '../renderers/CanvasView';
import { renderGraph } from '../renderers/DOMGraph';
import { domRenderer, restoreDomViewport } from '../renderers/DOMRenderer';
import { replay } from '../services/History';

function releaseChart(orgChart: RuntimeChart) {
  orgChart.disposeNavigation?.();
  orgChart.stopAnimation?.();
  orgChart.disposeNavigation = orgChart.stopAnimation = undefined;
  const loads = orgChart.childLoads;
  orgChart.childLoads = undefined;
  loads?.forEach(load => load.controller.abort());
  orgChart.rendererView?.destroy();
  orgChart.rendererView = undefined;
  orgChart.canvasTree = undefined;
  orgChart.disposeContextMenu?.();
  orgChart.disposeClipboard?.();
  orgChart.disposeClipboard = undefined;
  orgChart.disposeContextMenu = undefined;
  orgChart.graph?.dispose?.();
  orgChart.graph = undefined;
  orgChart.detachMinimap();
  if (!orgChart.chart) {
    return;
  }
  const initObserver = getState(orgChart.chart, 'initMutationObserver');
  if (initObserver) {
    initObserver.disconnect();
  }
  const transitions = getState(orgChart.chart, 'pendingTransitions');
  if (transitions) {
    transitions.forEach(function (cancel: TransitionCancel) { cancel(); });
  }
  orgChart.touchHandled = false;
  orgChart.touchTargetNode = null;
  if (orgChart.exportState) {
    orgChart.exportState.active = false;
    orgChart.exportState.mask.remove();
    orgChart.chartContainer?.classList.remove('canvasContainer');
    orgChart.exportState = null;
  }
  orgChart.chart.remove();
}

export const lifecycleMethods = {
  canUndo: function () { return !!this.edits?.past.length; },
  canRedo: function () { return !!this.edits?.future.length; },
  undo: function () { return replay(this, true); },
  redo: function () { return replay(this, false); },
  clearHistory: function () {
    if (this.edits) this.edits.past.length = this.edits.future.length = 0;
  },
  //
  init: function (opts?: Partial<OrgChart.Options>): RuntimeChart {
    const options = mergeChartOptions(this.defaultOptions, this.opts, opts);
    const connector = options.connectorStyle;
    if (connector && ((connector.width !== undefined && !(Number.isFinite(connector.width) && connector.width > 0)) ||
      (connector.radius !== undefined && !(Number.isFinite(connector.radius) && connector.radius >= 0)) ||
      (connector.route && !['orthogonal', 'straight', 'bezier'].includes(connector.route)))) {
      throw new RangeError('Invalid connector style');
    }
    if (typeof options.history === 'number' && (!Number.isSafeInteger(options.history) || options.history < 1)) {
      throw new RangeError('history must be a boolean or a positive integer');
    }
    if (options.renderer !== 'dom' && options.renderer !== 'canvas') throw new RangeError('renderer must be dom or canvas');
    const graph = makeGraph(options.data, options);
    const normalizedData = options.renderer === 'canvas' && isListDatasource(options.data)
      ? this.buildJsonDS(options.data.firstElementChild) : normalizeDatasource(options.data, options.nodeId);
    const ui = options.renderer === 'canvas' ? canvasLibrary() : undefined;
    const previous = this.tree ?? this.domFamily;
    const switching = (graph ? this.graph : previous) && normalizedData === this.datasource && options.renderer !== this.options.renderer
      && options.visibleLevel === this.options.visibleLevel && options.nodeId === this.options.nodeId;
    const states = switching ? previous?.collapsed : undefined;
    const viewport = switching && this.chartContainer
      ? this.rendererView?.capture(this.chartContainer.getBoundingClientRect()) : undefined;
    if (viewport) viewport.scale = clampValue(viewport.scale, options.zoomoutLimit, options.zoominLimit);
    const family = ui && Array.isArray(normalizedData) && isFamilySource(normalizedData)
      ? familyRows(cloneDatasource(normalizedData, states, viewport), 1, undefined, options.nodeId) : undefined;
    const clipboardEnabled = graph && (options.graphClipboard ?? options.graphDraggable === true);
    const multiIds = switching && clipboardEnabled && this.chart
      ? this.rendererView?.multiIds() ?? [] : [];
    if (switching && graph && this.graph) {
      for (const [id, vertex] of graph.byId) vertex.collapsed = graphVertex(this.graph, id).collapsed;
      if (viewport?.selected) viewport.selected = graph.byId.get(String(viewport.selected[options.nodeId]))?.data;
    }
    if (ui && !graph && !family && !isPlainObject(normalizedData)) {
      throw new TypeError('Canvas requires a tree, grouped family rows or graph data');
    }
    if (ui) {
      if (!['t2b', 'b2t', 'l2r', 'r2l'].includes(options.direction)) throw new RangeError('Invalid Canvas direction');
      if (options.canvasAutoSize && !getWindow().ResizeObserver) throw new Error('canvasAutoSize requires ResizeObserver');
      if (options.canvasTemplateMode !== undefined && !['auto', 'native', 'html'].includes(options.canvasTemplateMode)) {
        throw new TypeError('Expected auto, native or html for canvasTemplateMode');
      }
      if (options.canvasTemplateMode === 'native' && options.createNode) throw new TypeError('createNode requires HTML cards');
      const unsupported = (['graphDraggable', 'graphClipboard', 'edgeTypes'] as const)
        .filter(key => options[key] && !graph);
      if (unsupported.length) throw new TypeError('Unsupported Canvas options: ' + unsupported.join(', '));
    }
    const template = !ui ? undefined : graph ? graph.order.length ? canvasTemplate(options, graph.order[0].data) : undefined :
      family ? canvasTemplate(options, family[0][0]) :
      ui && isPlainObject(normalizedData) ? canvasTemplate(options, normalizedData) : undefined;
    // Canvas reads the caller's tree directly. The DOM builder annotates its own copy.
    const reuseOwned = !ui && !this.canvasTree && normalizedData === this.datasource;
    const data = graph?.data ?? family ?? (ui || reuseOwned ? normalizedData : cloneDatasource(normalizedData, states, viewport));
    // A UL is converted into owned records below, even when the element itself was reused.
    const borrowed = !reuseOwned && data === normalizedData && isPlainObject(data);
    options.data = data;
    this.opts = options;
    this.options = options;
    // build the org-chart
    const chartContainerElement = this.chartContainer;
    let chartElement;
    let rootElement;
    let rootNodesContainerElement;
    let rootHierarchyElement;

    if (!options.history) this.edits = undefined;
    else if (!this.edits || (!this.edits.busy && normalizedData !== this.datasource && !switching)) {
      this.edits = { past: [], future: [], busy: false };
    }
    releaseChart(this);
    if (!switching) {
      this.included = this.matches = undefined;
      this.picked = undefined;
    }
    this.graph = graph;
    const rows = Array.isArray(data) && isFamilySource(data) && data[0]?.length ? data : undefined;
    this.tree = !graph && (rows || !Array.isArray(data))
      ? createTreeModel(this, states, rows, viewport?.visibility, borrowed) : undefined;
    this.domFamily = !ui && rows ? this.tree : undefined;
    chartElement = getDocument().createElement('div');
    chartElement.className = 'orgchart' + (this.options.chartClass !== '' ? ' ' + this.options.chartClass : '') + (this.options.direction !== 't2b' ? ' ' + this.options.direction : '');
    setState(chartElement, 'options', this.options);
    if (connector?.color) chartElement.style.setProperty('--oc-line-color', connector.color);
    if (connector?.width) chartElement.style.setProperty('--oc-link-width', `${connector.width}px`);
    if (connector?.dashed) chartElement.classList.add('oc-dashed');
    this.chart = chartElement;
    this.nodeIndex = new WeakMap();
    this.touchHandled = false;
    this.touchMoved = false;
    this.touchTargetNode = null;
    if (ui && (this.tree || graph) && chartContainerElement && !isListDatasource(data)) {
      this.exportButtonElement?.remove();
      this.exportButtonElement = null;
      if (Array.isArray(data) || graph || !this.tree) {
        this.datasource = data;
        setState(chartElement, 'datasource', data);
      } else this.tree.replaceRoot(data);
      chartElement.classList.add('orgchart-canvas');
      Object.assign(chartElement.style, { display: 'block', width: '100%', height: '100%', minHeight: '0',
        padding: '0', margin: '0', overflow: 'hidden', position: 'relative',
        transform: options.direction === 't2b' ? '' : 'none', touchAction: 'none' });
      chartContainerElement.appendChild(chartElement);
      this.canvasTree = mountCanvasTree(this, chartElement, this.tree ?? createTreeModel(this), options, ui, viewport, template);
      this.rendererView = this.canvasTree;
      if (this.textLayer) {
        chartElement.append(this.textLayer);
        this.rendererView.syncTextLayer();
      }
      if (clipboardEnabled) {
        bindClipboard(this, chartElement, chartContainerElement);
        this.rendererView.selectIds(multiIds);
      } else this.clipboard = undefined;
      if (options.contextMenu) bindContextMenu(this, chartElement, chartContainerElement, options.contextMenu);
      if (options.minimap) this.attachMinimap();
      if (options.exportButton) this.attachExportButton();
      setupNavigation(this);
      return this;
    }
    this.rendererView = domRenderer(this, chartElement);
    if (!graph) this.bindNodeEvents(chartElement);
    if (!graph && (this.options.draggable || this.options.sortableSiblings)) {
      this.bindDragDrop(chartElement);
    }
    chartElement.addEventListener('click', event => {
      const nativeEvent = nativeOf(event);
      const clickTargetElement = isElementNode(nativeEvent.target) ? nativeEvent.target : null;

      if (!clickTargetElement || !(typeof clickTargetElement.closest === 'function' && clickTargetElement.closest('.node'))) {
        if (this.chart !== chartElement) return;
        if (this.tree || this.domFamily || this.graph) changeSelection(this);
        else findAll(chartElement, '.node.focused').forEach(el => el.classList.remove('focused'));
        const activeElement = getDocument().activeElement;
        if (isHtmlElement(activeElement) && chartElement.contains(activeElement) && activeElement.closest('.node')) {
          activeElement.blur();
        }
      }
    });
    if (typeof getWindow().MutationObserver !== 'undefined') {
      this.triggerInitEvent();
    }
    const isListElementData = isListDatasource(data);
    const datasource = isListElementData ? this.buildJsonDS(data.firstElementChild) : data;
    if (!graph) prepareNodeData(datasource);
    this.datasource = datasource;
    setState(chartElement, 'datasource', datasource);
    this.options.data = datasource;
    this.opts.data = datasource;
    if (!graph) {
      rootNodesContainerElement = getDocument().createElement('ul');
      rootNodesContainerElement.className = 'nodes';
      chartElement.appendChild(rootNodesContainerElement);
      if (!isListElementData && Array.isArray(datasource)) {
        rootElement = rootNodesContainerElement;
      } else {
        rootHierarchyElement = getDocument().createElement('li');
        rootHierarchyElement.className = 'hierarchy';
        rootNodesContainerElement.appendChild(rootHierarchyElement);
        rootElement = rootHierarchyElement;
      }
      this.buildHierarchy(rootElement, datasource);
    }

    if (chartContainerElement) {
      chartContainerElement.appendChild(chartElement);
    }
    if (graph) renderGraph(this, chartElement, graph);
    if (this.textLayer) {
      this.rendererView.syncTextLayer();
      chartElement.append(this.textLayer);
    }
    if (graph && chartContainerElement && clipboardEnabled) {
      bindClipboard(this, chartElement, chartContainerElement);
      this.rendererView.selectIds(multiIds);
    } else this.clipboard = undefined;
    if (chartContainerElement && options.contextMenu) bindContextMenu(this, chartElement, chartContainerElement, options.contextMenu);

    // append the export button
    if (this.options.exportButton) {
      if (!this.exportButtonElement || !this.exportButtonElement.parentElement) {
        this.attachExportButton();
      } else {
        this.exportButtonElement.textContent = this.options.exportButtonName;
      }
    } else if (this.exportButtonElement) {
      this.exportButtonElement.remove();
      this.exportButtonElement = null;
    }

    if (this.options.pan) {
      this.bindPan();
    }

    if (this.options.zoom) {
      this.bindZoom();
    }

    if (viewport) restoreDomViewport(this, viewport);
    setupNavigation(this);
    if (this.options.minimap) {
      this.attachMinimap();
    }

    return this;
  },
  resetView: function (fit = false) {
    this.stopAnimation?.();
    if (!this.rendererView) throw new Error('resetView requires an initialized chart');
    this.rendererView.reset(fit);
  },
  resetCanvasView: function (fit = false) {
    if (!this.canvasTree) throw new Error('resetCanvasView requires the canvas renderer');
    this.resetView(fit);
  },
  destroy: function (): RuntimeChart {
    releaseChart(this);
    this.edits = undefined;
    this.included = this.matches = undefined;
    this.picked = undefined;
    this.tree = undefined;
    this.domFamily = undefined;
    this.textLayer = undefined;
    this.clipboard = undefined;
    if (this.exportButtonElement) {
      this.exportButtonElement.remove();
      this.exportButtonElement = null;
    }
    if (this.exportMaskElement) {
      this.exportMaskElement.remove();
      this.exportMaskElement = null;
    }
    if (this.downloadAnchorElement) {
      this.downloadAnchorElement.remove();
      this.downloadAnchorElement = null;
    }
    this.chart = null;
    this.nodeIndex = new WeakMap();
    return this;
  },
  handleCompactNodes: function () {
    const chartElement = this.chart;

    if (!chartElement) {
      return;
    }
    // caculate the compact nodes' level which is used to add different styles
    findAll(chartElement, '.node.compact').forEach(function (compactNodeEl) {
      let compactAncestorCount = 0;
      let currentAncestorElement = compactNodeEl.parentElement;

      while (currentAncestorElement) {
        if (currentAncestorElement.classList && currentAncestorElement.classList.contains('compact')) {
          compactAncestorCount += 1;
        }
        currentAncestorElement = currentAncestorElement.parentElement;
      }

      compactNodeEl.classList.add(compactAncestorCount % 2 === 0 ? 'even' : 'odd');
    }); // the following code snippets are kept only as a reminder for a future native-DOM approach
      // that would add direction arrows for the top compact node once the styles are corrected.
  },
  //
  triggerInitEvent: function () {
    const orgChart = this;
    const chartElement = this.chart;
    if (!chartElement || !this.chartContainer) return;
    const options = this.options;
    const MutationObserverCtor = getWindow().MutationObserver;
    const mo = new MutationObserverCtor(function (mutations) {
      mo.disconnect();
      setState(chartElement, 'initMutationObserver', null);
      initTime:
      for (let i = 0; i < mutations.length; i++) {
        for (let j = 0; j < mutations[i].addedNodes.length; j++) {
          if (mutations[i].addedNodes[j] === chartElement) {
            orgChart.handleCompactNodes();
            if (!chartElement.isConnected) {
              break initTime;
            }
            if (options.initCompleted && typeof options.initCompleted === 'function') {
              options.initCompleted(chartElement);
            }
            chartElement.dispatchEvent(createTriggeredEvent('init.orgchart'));
            break initTime;
          }
        }
      }
    });
    setState(chartElement, 'initMutationObserver', mo);
    mo.observe(this.chartContainer, { childList: true });
  },
  triggerShowEvent: function (targetEl: HTMLElement, rel: OrgChart.Relation) {
    if (targetEl && typeof targetEl.dispatchEvent === 'function') {
      const node = getState(targetEl, 'sourceData');
      targetEl.dispatchEvent(nodeEvent(this, 'show-' + rel + '.orgchart', node, node ? { node, data: snapshotOf(node) } : undefined));
    }
  },
  triggerHideEvent: function (targetEl: HTMLElement, rel: OrgChart.Relation) {
    if (targetEl && typeof targetEl.dispatchEvent === 'function') {
      const node = getState(targetEl, 'sourceData');
      targetEl.dispatchEvent(nodeEvent(this, 'hide-' + rel + '.orgchart', node, node ? { node, data: snapshotOf(node) } : undefined));
    }
  },
  // add export button for orgchart
  attachExportButton: function () {
    const orgChart = this;
    const chartContainerElement = this.chartContainer;
    let exportButtonElement;

    if (!chartContainerElement || !chartContainerElement.parentElement) {
      return;
    }

    exportButtonElement = getDocument().createElement('button');
    exportButtonElement.className = 'oc-export-btn';
    exportButtonElement.textContent = this.options.exportButtonName;
    setState(exportButtonElement, 'orgChart', this);
    exportButtonElement.addEventListener('click', function (event) {
      event.preventDefault();
      const result = orgChart.export();
      if (result && typeof result.catch === 'function') {
        result.catch(function () {});
      }
    });
    this.exportButtonElement = exportButtonElement;
    chartContainerElement.insertAdjacentElement('afterend', exportButtonElement);
  },
  setOptions: function (opts: Partial<OrgChart.Options> | keyof OrgChart.Options, val?: OrgChart.Options[keyof OrgChart.Options]): RuntimeChart {
    const overrides = typeof opts === 'string' ? { [opts]: val } : opts;
    if (!overrides || typeof overrides !== 'object') {
      return this;
    }
    const options = mergeChartOptions(this.defaultOptions, this.opts, this.options, overrides);
    const needsRebuild = Object.keys(overrides).some(function (key) {
      return !['pan', 'zoom', 'minimap', 'zoominLimit', 'zoomoutLimit', 'exportScale', 'exportFilename', 'exportFileextension'].includes(key);
    });
    if (needsRebuild) {
      return this.init(options);
    }
    this.opts = options;
    this.options = options;
    if (this.chart) {
      setState(this.chart, 'options', options);
    }
    this.rendererView?.configure(options, overrides);
    if (Object.prototype.hasOwnProperty.call(overrides, 'minimap')) {
      if (options.minimap) {
        this.attachMinimap();
      } else {
        this.detachMinimap();
      }
    }
    return this;
  },
} satisfies ThisType<RuntimeChart>;
