import type OrgChart = require('../orgchart');
import { type RuntimeChart } from './ChartState';
import {
  childrenOf, getChildNodesContainer, getDatasetSnapshot, getElement, getState, getWindow,
  isHtmlElement
} from './Elements';
import {
  changeSelection, getChildren, getParent, getParents, getSiblings, liveNode, relatedData,
  resolveRecord, validateNodeId, nodeEvent
} from './NodeRef';
import { reservedNodeFields } from './ReservedFields';
import { clearGraphMultiSelection, createTextBox, pasteGraphSelection, readClipboard, storeSelection } from '../interactions/Clipboard';
import { chooseNodes, searchChart } from '../interactions/Navigation';
import { graphRelations, graphVertex } from '../models/GraphData';
import { snapshotOf } from '../models/Hierarchy';
import { collectHierarchy } from './TreeAdapter';
import { isPlainObject } from '../models/TreeData';
import { commitBatch } from '../services/History';
import { publishChanges } from './Changes';
import { forgetNote } from '../renderers/SelectionProjection';
import { structure, updateFields } from './Commands';
import type { Branches } from './Options';

// Only the legacy overload accepts a mounted card. IDs go straight to the model.
function editTarget(chart: RuntimeChart, target: OrgChart.Id | HTMLElement) {
  if (typeof target !== 'object') {
    validateNodeId(target);
    return target;
  }
  const record: OrgChart.NodeData = getState(target, 'sourceData');
  if (!record || !chart.chart?.contains(target) || chart.nodeIndex.get(record) !== target) {
    throw new RangeError('Expected a mounted node in this chart');
  }
  return record;
}

export const datasourceMethods = {
  hideParent(node: HTMLElement | OrgChart.Id) { return this.nodeOperations.hideParent.call(this, node); },
  showParent(node: HTMLElement | OrgChart.Id) { return this.nodeOperations.showParent.call(this, node); },
  hideChildren(node: HTMLElement | OrgChart.Id) { return this.nodeOperations.hideChildren.call(this, node); },
  showChildren(node: HTMLElement | OrgChart.Id) { return this.nodeOperations.showChildren.call(this, node); },
  hideSiblings(node: HTMLElement | OrgChart.Id, direction?: 'left' | 'right') {
    return this.nodeOperations.hideSiblings.call(this, node, direction);
  },
  showSiblings(node: HTMLElement | OrgChart.Id, direction?: 'left' | 'right') {
    return this.nodeOperations.showSiblings.call(this, node, direction);
  },
  addChildren(target: HTMLElement | OrgChart.Id, data: Branches) {
    structure(this, editTarget(this, target), 'children', data);
  },
  addParent(target: HTMLElement | OrgChart.Id, data: OrgChart.NodeData) {
    structure(this, editTarget(this, target), 'parent', data);
  },
  addSiblings(target: HTMLElement | OrgChart.Id, data: OrgChart.NodeData | Branches, position?: OrgChart.SiblingPosition) {
    structure(this, editTarget(this, target), 'siblings', data, position);
  },
  removeNodes(target: HTMLElement | OrgChart.Id) {
    structure(this, editTarget(this, target), 'remove');
  },
  searchNodes: function (query: OrgChart.NodeQuery) { return searchChart(this, query, false); },
  filterNodes: function (query: OrgChart.NodeQuery) { return searchChart(this, query, true); },
  clearFilter: function () { searchChart(this, '', false); },
  selectNodes: function (ids: OrgChart.Id[]) {
    for (const id of ids) { validateNodeId(id); resolveRecord(this, id); }
    chooseNodes(this, ids, false);
  },
  getSelectedIds: function () {
    const id = this.interaction.selection()?.[this.options.nodeId];
    if (this.interaction.picked?.size) return [...this.interaction.picked.values()];
    if (typeof id === 'string' || typeof id === 'number') return [id];
    return this.rendererView ? this.interaction.graphIds(this.options.nodeId) : [];
  },
  batch: function (callback: () => void) {
    if (!this.rendererView) throw new Error('batch requires an initialized chart');
    if (typeof callback !== 'function' || Object.prototype.toString.call(callback) === '[object AsyncFunction]') {
      throw new TypeError('batch requires a synchronous callback');
    }
    const outer = this.changes;
    if (!outer) {
      if (this.edits && !this.edits.busy) this.edits.batch = [];
      this.changes = [];
    }
    try {
      const result: unknown = callback();
      if (result && typeof result === 'object' && 'then' in result) throw new TypeError('batch cannot return a promise');
    } finally {
      if (!outer) {
        commitBatch(this);
        const changes = this.changes;
        this.changes = undefined;
        if (changes) publishChanges(this, changes);
      }
    }
  },
  cancelLoad: function (id: OrgChart.Id) {
    validateNodeId(id);
    const key = String(id);
    const entry = this.childLoads?.get(key);
    if (!entry) return false;
    this.childLoads?.delete(key);
    entry.controller.abort();
    return true;
  },
  loadChildren: function (id: OrgChart.Id, loader: OrgChart.ChildLoader): Promise<void> {
    validateNodeId(id);
    if (this.graph) throw new TypeError('loadChildren requires a tree or family');
    if (typeof loader !== 'function') throw new TypeError('loadChildren requires a loader');
    const key = String(id);
    const loads = this.childLoads ??= new Map<string, { controller: AbortController; promise: Promise<void> }>();
    const pending = loads.get(key);
    if (pending) return pending.promise;
    const ref = this.getNodeRef(id);
    const controller = new (getWindow().AbortController)();
    const { signal } = controller;
    const cancelled = new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
    const request = Promise.resolve().then(() => {
      signal.throwIfAborted();
      return loader(ref, signal);
    });
    const promise = Promise.race([request, cancelled]).then(children => {
      signal.throwIfAborted();
      if (!Array.isArray(children)) throw new TypeError('Child loader must return an array');
      resolveRecord(this, id);
      if (children.length) this.addChildren(id, children);
    }).finally(() => {
      if (loads.get(key)?.controller === controller) loads.delete(key);
    });
    loads.set(key, { controller, promise });
    return promise;
  },
  getNodeRef: function (id: OrgChart.Id) {
    validateNodeId(id);
    resolveRecord(this, id);
    return liveNode(this, id);
  },
  centerNode: function (id: OrgChart.Id, duration = 0) {
    if (!Number.isFinite(duration) || duration < 0) throw new RangeError('Expected a nonnegative duration in milliseconds');
    this.interaction.stopAnimation?.();
    const view = this.rendererView;
    const model = this.tree;
    if (!view || (!model && !this.graph)) throw new Error('centerNode requires an initialized chart');
    validateNodeId(id);
    if (this.interaction.included && !this.interaction.included.has(String(id))) { resolveRecord(this, id); return false; }
    if (this.graph) return view.centerNode(graphVertex(this.graph, id).data, undefined, duration);
    const path = model!.locate(id);
    return view.centerNode(path[path.length - 1], path, duration);
  },
  selectNode: function (id: OrgChart.Id) {
    const model = this.tree;
    if (!model && !this.graph) throw new Error('Selection requires an initialized chart');
    validateNodeId(id);
    if (this.graph) {
      const vertex = graphVertex(this.graph, id);
      clearGraphMultiSelection(this);
      return changeSelection(this, vertex.data);
    }
    const path = model!.locate(id);
    changeSelection(this, path[path.length - 1]);
  },
  clearSelection: function () {
    clearGraphMultiSelection(this);
    changeSelection(this);
    this.graph?.highlight?.();
  },
  getSelectedNode: function () {
    if (!this.rendererView) throw new Error('Selection requires an initialized chart');
    const selected = this.interaction.selection();
    return selected ? snapshotOf(selected) : null;
  },
  updateNode: function (id: OrgChart.Id, patch: OrgChart.NodePatch): HTMLElement | null {
    if (!isPlainObject(patch)) throw new TypeError('updateNode requires a patch object');
    if ((typeof id !== 'string' || !id.length) && (typeof id !== 'number' || !Number.isFinite(id))) {
      throw new TypeError('updateNode requires a nonempty string or finite numeric node ID');
    }
    const chart = this.chart;
    if (!chart) return null;
    const opts = this.options;
    const keys = Object.keys(patch);
    for (const key of keys) {
      if (key === opts.nodeId || reservedNodeFields.some(field => field === key)
        || ['__proto__', 'constructor', 'prototype'].includes(key)) {
        throw new TypeError(`updateNode cannot change "${key}"`);
      }
    }
    let record: OrgChart.NodeData;
    try {
      record = resolveRecord(this, id);
    } catch (error) {
      // The legacy DOM API returns null when no card matches the ID.
      if (error instanceof RangeError && this.rendererView?.browser.cardForId) return null;
      throw error;
    }
    const card = this.rendererView?.browser.cardForId?.(id) ?? null;
    if (!keys.length) return card;
    const data = updateFields(this, id, record, patch);
    (card ?? chart).dispatchEvent(nodeEvent(this, 'update.orgchart', data,
      { node: card, data: !card && this.graph ? snapshotOf(data) : data }));
    return card;
  },
  buildJsonDS: function (liEl: Element | null) {
    const orgChart = this;
    const liElement = getElement(liEl);
    let childListElement;

    if (!liElement) {
      return {};
    }

    childListElement = childrenOf(liElement).find(function (childEl) {
      return childEl.tagName === 'UL';
    }) || null;

    const jsonNodeData: OrgChart.NodeData & { children?: OrgChart.NodeData[] } = {
      name: (liElement.firstChild?.textContent ?? '').trim(), ...getDatasetSnapshot(liElement)
    };
    if (childListElement) {
      childrenOf(childListElement).forEach(function (childEl) {
        if (childEl.tagName !== 'LI') {
          return;
        }
        if (!jsonNodeData.children) {
          jsonNodeData.children = [];
        }
        jsonNodeData.children.push(orgChart.buildJsonDS(childEl));
      });
    }

    return jsonNodeData;
  },
  loopChart: function (chartEl: Element | undefined, includeNodeData: boolean) {
    const chartElement = getElement(chartEl);
    let nodeElement;

    includeNodeData = (includeNodeData !== null && includeNodeData !== undefined) ? includeNodeData : false;

    if (!chartElement) {
      return {};
    }

    nodeElement = chartElement.classList && chartElement.classList.contains('node')
      ? chartElement
      : chartElement.classList && chartElement.classList.contains('hierarchy')
        ? childrenOf(chartElement).find(function (childEl) {
          return childEl.classList && childEl.classList.contains('node');
        })
        : chartElement.querySelector('.node');
    if (!nodeElement || !isHtmlElement(nodeElement)) {
      return {};
    }

    return collectHierarchy(this, nodeElement, includeNodeData);
  },
  //
  addTextBox: function (options: OrgChart.TextBox): HTMLDivElement {
    if (!this.chart) throw new Error('addTextBox() requires an initialized chart');
    return createTextBox(this, this.chart, options);
  },
  copySelection: function (items?: HTMLElement[]) { return storeSelection(this, 'copy', items); },
  cutSelection: function (items?: HTMLElement[]) { return storeSelection(this, 'cut', items); },
  deleteSelection: function () { return storeSelection(this, 'delete'); },
  pasteSelection: function (point?: OrgChart.GraphPosition) { return pasteGraphSelection(this, point); },
  canPaste: function () { return !!readClipboard(this); },
  getTextBoxes: function (): Required<OrgChart.TextBox>[] {
    if (!this.textLayer) return [];
    return Array.from(this.textLayer.querySelectorAll<HTMLElement>('.oc-text-box'), box => ({
      x: parseFloat(box.style.left), y: parseFloat(box.style.top),
      width: box.offsetWidth, height: box.offsetHeight, text: box.querySelector('textarea')!.value
    }));
  },
  removeTextBox: function (box: HTMLElement): void {
    if (!this.textLayer || box.parentElement !== this.textLayer) throw new Error('Text box does not belong to this chart');
    forgetNote(this, box);
    box.remove();
    if (!this.textLayer.childElementCount) {
      this.textLayer.remove();
      this.textLayer = undefined;
    }
  },
  getGraph: function (): OrgChart.GraphData {
    if (!this.graph) throw new Error('getGraph() requires a graph datasource');
    return { nodes: this.graph.data.nodes.map(node => isPlainObject(node.graphPosition)
      ? { ...node, graphPosition: { ...node.graphPosition } } : { ...node }), edges: this.graph.data.edges.map(edge => ({ ...edge })) };
  },
  getEdges: function (filter: Partial<OrgChart.GraphEdge> = {}): OrgChart.GraphEdge[] {
    if (!this.graph) throw new Error('getEdges() requires a graph datasource');
    return this.graph.data.edges.filter(edge =>
      (filter.from === undefined || String(filter.from) === String(edge.from)) &&
      (filter.to === undefined || String(filter.to) === String(edge.to)) &&
      (filter.kind === undefined || filter.kind === edge.kind)
    ).map(edge => ({ ...edge }));
  },
  getParents,
  getHierarchy: function (includeNodeData = false) {
    if (this.graph) return 'Error: graph data has no single hierarchy; use getGraph()';
    return this.nodeOperations.getHierarchy.call(this, includeNodeData);
  },
  getFlatDatasource: function () {
    const direct = this.nodeOperations.flatRows;
    if (direct) return direct();
    const hierarchy = this.getHierarchy(true);
    if (typeof hierarchy === 'string') {
      return hierarchy;
    }
    const records: (Record<string, unknown> & { id: OrgChart.Id; parent_id: OrgChart.Id | null; family_id?: string })[] = [];
    const nodeId = this.options.nodeId;
    let familyIndex = 0;
    const flatten = function (data: OrgChart.Hierarchy<Record<string, unknown>>, parentId: OrgChart.Id | null, familyId: string | undefined) {
      if (Array.isArray(data)) {
        data.forEach(function (group) {
          const groupId = 'family-' + (++familyIndex);
          group.forEach(function (member) {
            flatten(member, parentId, groupId);
          });
        });
        return;
      }
      const record = Object.assign({}, data, { parent_id: parentId });
      delete record.children;
      delete record.level;
      delete record.parentId;
      if (familyId !== undefined) {
        record.family_id = familyId;
      }
      records.push(record);
      const id = data[nodeId];
      const childParentId = typeof id === 'number' || typeof id === 'string' ? id : data.id;
      (data.children || []).forEach(function (child) {
        flatten(Array.isArray(child) ? [child] : child, childParentId, undefined);
      });
    };
    flatten(hierarchy, null, undefined);
    return records;
  },
  // detect the exist/display state of related node
  getNodeState: function (nodeEl: HTMLElement | OrgChart.Id, relation?: OrgChart.Relation | 'self') {
    const state = this.nodeOperations.getNodeState.call(this, nodeEl, relation);
    if (this.interaction.included && typeof nodeEl !== 'object' && !this.interaction.included.has(String(nodeEl))) return { ...state, visible: false };
    return state;
  },
  getParent, getChildren, getSiblings,
  getRelatedNodes,
} satisfies ThisType<RuntimeChart>;

function getRelatedNodes(this: RuntimeChart, node: OrgChart.Id, relation: 'parent'): OrgChart.NodeSnapshot | null;
function getRelatedNodes(this: RuntimeChart, node: OrgChart.Id, relation: 'children' | 'siblings'): OrgChart.NodeSnapshot[];
function getRelatedNodes(this: RuntimeChart, node: OrgChart.Id, relation: OrgChart.Relation): OrgChart.NodeSnapshot | OrgChart.NodeSnapshot[] | null;
function getRelatedNodes(this: RuntimeChart, node: HTMLElement, relation: 'parent'): HTMLElement | null;
function getRelatedNodes(this: RuntimeChart, node: HTMLElement, relation: 'children' | 'siblings'): HTMLElement[];
function getRelatedNodes(this: RuntimeChart, node: HTMLElement, relation: OrgChart.Relation): HTMLElement | HTMLElement[] | null;
function getRelatedNodes(this: RuntimeChart, nodeEl: HTMLElement | OrgChart.Id, relation: OrgChart.Relation) {
  if (typeof nodeEl === 'string' || typeof nodeEl === 'number') {
    const records = relatedData(this, nodeEl, relation);
    return relation === 'parent' ? (records.length === 1 ? records[0] : null) : records;
  }
  this.rendererView?.browser.requireElements('relations');
  const nodeElement = getElement(nodeEl);
  let nodesContainerEl;
  let childNodesContainerElement;
  let hierarchyEl;

  if (!nodeElement || !nodeElement.classList || !nodeElement.classList.contains('node')) {
    return relation === 'parent' ? null : [];
  }

  if (this.graph) {
    const v = this.graph.byId.get(nodeElement.id);
    if (!v || this.nodeIndex.get(v.data) !== nodeElement) return relation === 'parent' ? null : [];
    if (relation === 'parent') return v.parents.size === 1 ? this.getParents(nodeElement)[0] : null;
    return graphRelations(v, relation).map(peer => this.nodeIndex.get(peer.data)!);
  }
  if (relation === 'parent') {
    if (nodeElement.parentElement && nodeElement.parentElement.classList.contains('node')) {
      return nodeElement.parentElement;
    }
    nodesContainerEl = nodeElement.closest('.nodes');
    const parentData = nodesContainerEl ? getState(nodesContainerEl, 'parentData') : null;
    if (parentData) {
      return this.nodeIndex.get(parentData) || null;
    }
    const previous = nodesContainerEl?.previousElementSibling ?? null;
    return isHtmlElement(previous) ? previous : null;
  } else if (relation === 'children') {
    const nestedNodeElements = childrenOf(nodeElement).filter(function (childElement) {
      return childElement.classList.contains('node');
    });
    if (nestedNodeElements.length) {
      return nestedNodeElements.filter(isHtmlElement);
    }
    childNodesContainerElement = getChildNodesContainer(nodeElement);

    if (!childNodesContainerElement) {
      return [];
    }

    return childrenOf(childNodesContainerElement).filter(function (childEl) {
      return childEl.classList && childEl.classList.contains('hierarchy');
    }).flatMap(function (childHierarchyEl) {
      return childrenOf(childHierarchyEl).filter(isHtmlElement).filter(function (element) { return element.classList.contains('node'); });
    });
  } else if (relation === 'siblings') {
    if (nodeElement.parentElement && nodeElement.parentElement.classList.contains('node')) {
      return childrenOf(nodeElement.parentElement).filter(isHtmlElement).filter(function (siblingElement) {
        return siblingElement !== nodeElement && siblingElement.classList.contains('node');
      });
    }
    hierarchyEl = nodeElement.closest('.hierarchy');
    if (!hierarchyEl || !hierarchyEl.parentElement) {
      return [];
    }

    return childrenOf(hierarchyEl.parentElement).filter(function (siblingEl) {
      return siblingEl.classList.contains('hierarchy');
    }).flatMap(function (siblingHierarchyEl) {
      return childrenOf(siblingHierarchyEl).filter(isHtmlElement).filter(function (element) {
        return element !== nodeElement && element.classList.contains('node');
      });
    });
  }

  return [];
}
