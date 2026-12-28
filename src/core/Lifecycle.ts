import type OrgChart = require('../orgchart');
import { type RuntimeChart } from './ChartState';
import {
  createTriggeredEvent, findAll, getDocument, getState, getWindow, setState
} from './Elements';
import { changeGraphSelection, nodeEvent } from './NodeRef';
import { mergeChartOptions, type TransitionCancel } from './Options';
import { bindClipboard } from '../interactions/Clipboard';
import { bindContextMenu } from '../interactions/ContextMenu';
import { setupNavigation } from '../interactions/Navigation';
import { graphVertex, makeGraph } from '../models/GraphData';
import { snapshotOf } from '../models/Hierarchy';
import { isFamilySource } from '../models/TreeData';
import { createTreeModel } from './TreeAdapter';
import { rendererFactory } from '../renderers/RendererFactory';
import { clampValue } from '../renderers/CanvasView';
import { replay } from '../services/History';
import { releaseNotes } from '../renderers/SelectionProjection';

function releaseChart(orgChart: RuntimeChart) {
  orgChart.interaction.detach();
  const loads = orgChart.childLoads;
  orgChart.childLoads = undefined;
  loads?.forEach(load => load.controller.abort());
  orgChart.rendererView?.destroy();
  orgChart.rendererView = undefined;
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
    const factory = rendererFactory(options.renderer);
    const graph = makeGraph(options.data, options);
    const normalizedData = factory.normalize(this, options);
    const previous = this.tree;
    const switching = (graph ? this.graph : previous) && normalizedData === this.datasource && options.renderer !== this.options.renderer
      && options.visibleLevel === this.options.visibleLevel && options.nodeId === this.options.nodeId;
    const states = switching ? previous?.collapsed : undefined;
    const viewport = switching && this.chartContainer
      ? this.rendererView?.capture() : undefined;
    if (viewport) viewport.scale = clampValue(viewport.scale, options.zoomoutLimit, options.zoominLimit);
    const clipboardEnabled = graph && (options.graphClipboard ?? options.graphDraggable === true);
    const multiIds = switching && clipboardEnabled && this.chart
      ? this.interaction.graphIds(this.options.nodeId) : [];
    if (switching && graph && this.graph) {
      for (const [id, vertex] of graph.byId) vertex.collapsed = graphVertex(this.graph, id).collapsed;
      if (viewport?.selected) viewport.selected = graph.byId.get(String(viewport.selected[options.nodeId]))?.data;
    }
    const host = factory.prepare(this, { options, normalizedData, graph, states, viewport });
    const { data, borrowed } = host;
    options.data = data;
    this.opts = options;
    this.options = options;
    // build the org-chart
    const chartContainerElement = this.chartContainer;
    if (!options.history) this.edits = undefined;
    else if (!this.edits || (!this.edits.busy && normalizedData !== this.datasource && !switching)) {
      this.edits = { past: [], future: [], busy: false };
    }
    releaseChart(this);
    if (!switching) {
      releaseNotes(this);
      this.interaction.reset();
    }
    this.graph = graph;
    const rows = Array.isArray(data) && isFamilySource(data) && data[0]?.length ? data : undefined;
    this.tree = !graph && (rows || !Array.isArray(data))
      ? createTreeModel(this, states, rows, viewport?.visibility, borrowed) : undefined;
    const chartElement = getDocument().createElement('div');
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
    this.interaction.select(viewport?.selected);
    this.rendererView = host.mount(chartElement);
    if (this.textLayer) {
      chartElement.append(this.textLayer);
      this.rendererView.syncTextLayer();
    }
    if (chartContainerElement && clipboardEnabled) {
      bindClipboard(this, chartElement, chartContainerElement);
      changeGraphSelection(this, multiIds);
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

    host.restore();
    setupNavigation(this);
    if (options.minimap) this.attachMinimap();
    return this;
  },
  resetView: function (fit = false) {
    this.interaction.stopAnimation?.();
    if (!this.rendererView) throw new Error('resetView requires an initialized chart');
    this.rendererView.reset(fit);
  },
  resetCanvasView: function (fit = false) {
    if (!this.rendererView || this.options.renderer !== 'canvas') throw new Error('resetCanvasView requires the canvas renderer');
    this.resetView(fit);
  },
  destroy: function (): RuntimeChart {
    releaseChart(this);
    releaseNotes(this);
    this.edits = undefined;
    this.interaction.reset();
    this.tree = undefined;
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
