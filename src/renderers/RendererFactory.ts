import type { ChartRenderer, RuntimeChart } from '../core/ChartState';
import { findAll, getDocument, getWindow, isElementNode, isHtmlElement, isListDatasource, setState } from '../core/Elements';
import { changeSelection } from '../core/NodeRef';
import { nativeOf, type ResolvedOptions } from '../core/Options';
import { createTreeModel, prepareNodeData } from '../core/TreeAdapter';
import { cloneDatasource, familyRows, isFamilySource, isPlainObject, normalizeDatasource, type TreeViewport } from '../models/TreeData';
import { canvasLibrary, canvasTemplate, mountCanvasTree } from './CanvasMount';
import { domRenderer, restoreDomViewport } from './DOMRenderer';
import { renderGraph } from './DOMGraph';
import { domNodes } from './DOMNodes';

export function nodeOperations(chart: RuntimeChart) {
  return chart.rendererView ? chart.rendererView.nodes : domNodes;
}

type Source = ReturnType<typeof normalizeDatasource>;
type Request = {
  options: ResolvedOptions;
  normalizedData: Source;
  graph: RuntimeChart['graph'];
  states?: WeakMap<import('../orgchart').NodeData, boolean>;
  viewport?: TreeViewport;
};
interface RendererFactory {
  normalize(chart: RuntimeChart, options: ResolvedOptions): Source;
  prepare(chart: RuntimeChart, request: Request): {
    data: Source;
    borrowed: boolean;
    mount(view: HTMLDivElement): ChartRenderer;
    restore(): void;
  };
}

const dom: RendererFactory = {
  normalize: (_, options) => normalizeDatasource(options.data, options.nodeId),
  prepare(chart, { options, normalizedData, graph, states, viewport }) {
    const reuse = chart.options?.renderer === 'dom' && normalizedData === chart.datasource;
    const data = graph?.data ?? (reuse ? normalizedData : cloneDatasource(normalizedData, states, viewport));
    return {
      data, borrowed: false,
      mount(chartElement) {
        const chartContainerElement = chart.chartContainer;
        let rootElement, rootNodesContainerElement, rootHierarchyElement;
        chart.rendererView = domRenderer(chart, chartElement);
        if (!graph) chart.bindNodeEvents(chartElement);
        if (!graph && (chart.options.draggable || chart.options.sortableSiblings)) {
          chart.bindDragDrop(chartElement);
        }
        chartElement.addEventListener('click', event => {
          const nativeEvent = nativeOf(event);
          const clickTargetElement = isElementNode(nativeEvent.target) ? nativeEvent.target : null;
    
          if (!clickTargetElement || !(typeof clickTargetElement.closest === 'function' && clickTargetElement.closest('.node'))) {
            if (chart.chart !== chartElement) return;
            if (chart.tree || chart.graph) changeSelection(chart);
            // Legacy callers may also mark cards directly without selecting a record.
            findAll(chartElement, '.node.focused').forEach(el => el.classList.remove('focused'));
            const activeElement = getDocument().activeElement;
            if (isHtmlElement(activeElement) && chartElement.contains(activeElement) && activeElement.closest('.node')) {
              activeElement.blur();
            }
          }
        });
        if (typeof getWindow().MutationObserver !== 'undefined') {
          chart.triggerInitEvent();
        }
        const isListElementData = isListDatasource(data);
        const datasource = isListElementData ? chart.buildJsonDS(data.firstElementChild) : data;
        if (!graph) prepareNodeData(datasource);
        chart.datasource = datasource;
        setState(chartElement, 'datasource', datasource);
        chart.options.data = datasource;
        chart.opts.data = datasource;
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
          chart.buildHierarchy(rootElement, datasource);
        }
    
        if (chartContainerElement) {
          chartContainerElement.appendChild(chartElement);
        }
        if (graph) renderGraph(chart, chartElement, graph);
        return chart.rendererView;
      },
      restore() {
        if (options.pan) chart.bindPan();
        if (options.zoom) chart.bindZoom();
        if (viewport) restoreDomViewport(chart, viewport);
      }
    };
  }
};

const canvas: RendererFactory = {
  normalize: (chart, options) => isListDatasource(options.data)
    ? chart.buildJsonDS(options.data.firstElementChild) : normalizeDatasource(options.data, options.nodeId),
  prepare(chart, { options, normalizedData, graph, states, viewport }) {
    const ui = canvasLibrary();
    const family = Array.isArray(normalizedData) && isFamilySource(normalizedData)
      ? familyRows(cloneDatasource(normalizedData, states, viewport), 1, undefined, options.nodeId) : undefined;
    if (!graph && !family && !isPlainObject(normalizedData)) {
      throw new TypeError('Canvas requires a tree, grouped family rows or graph data');
    }
    if (!['t2b', 'b2t', 'l2r', 'r2l'].includes(options.direction)) throw new RangeError('Invalid Canvas direction');
    if (options.canvasAutoSize && !getWindow().ResizeObserver) throw new Error('canvasAutoSize requires ResizeObserver');
    if (options.canvasTemplateMode !== undefined && !['auto', 'native', 'html'].includes(options.canvasTemplateMode)) {
      throw new TypeError('Expected auto, native or html for canvasTemplateMode');
    }
    if (options.canvasTemplateMode === 'native' && options.createNode) throw new TypeError('createNode requires HTML cards');
    const unsupported = (['graphDraggable', 'graphClipboard', 'edgeTypes'] as const)
      .filter(key => options[key] && !graph);
    if (unsupported.length) throw new TypeError('Unsupported Canvas options: ' + unsupported.join(', '));
    const template = graph ? graph.order.length ? canvasTemplate(options, graph.order[0].data) : undefined :
      family ? canvasTemplate(options, family[0][0]) :
      isPlainObject(normalizedData) ? canvasTemplate(options, normalizedData) : undefined;
    const data = graph?.data ?? family ?? normalizedData;
    return {
      data, borrowed: data === normalizedData && isPlainObject(data),
      mount(chartElement) {
        const chartContainerElement = chart.chartContainer;
        if (!chartContainerElement || isListDatasource(data)) throw new TypeError('Canvas requires a chart container and records');
        chart.exportButtonElement?.remove();
        chart.exportButtonElement = null;
        if (Array.isArray(data) || graph || !chart.tree) {
          chart.datasource = data;
          setState(chartElement, 'datasource', data);
        } else chart.tree.replaceRoot(data);
        chartElement.classList.add('orgchart-canvas');
        Object.assign(chartElement.style, { display: 'block', width: '100%', height: '100%', minHeight: '0',
          padding: '0', margin: '0', overflow: 'hidden', position: 'relative',
          transform: options.direction === 't2b' ? '' : 'none', touchAction: 'none' });
        chartContainerElement.appendChild(chartElement);
        return mountCanvasTree(chart, chartElement, chart.tree ?? createTreeModel(chart), options, ui, viewport, template);
      },
      restore() {}
    };
  }
};

const hosts: Record<ResolvedOptions['renderer'], RendererFactory> = { dom, canvas };
export function rendererFactory(name: ResolvedOptions['renderer']) {
  if (!Object.prototype.hasOwnProperty.call(hosts, name)) throw new RangeError('renderer must be dom or canvas');
  return hosts[name];
}
