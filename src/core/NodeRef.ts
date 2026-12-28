import type OrgChart = require('../orgchart');
import { type RuntimeChart } from './ChartState';
import { createTriggeredEvent, getState, getWindow } from './Elements';
import { refreshMarks } from '../interactions/Navigation';
import { graphRelations, graphVertex } from '../models/GraphData';
import { snapshotOf } from '../models/Hierarchy';
import { type GraphVertex } from '../layout/GraphGeometry';

export function resolveRecord(chart: RuntimeChart, id: OrgChart.Id) {
  if (!chart.rendererView) throw new Error('Node access requires an initialized chart');
  if (chart.graph) return graphVertex(chart.graph, id).data;
  const model = chart.tree;
  if (!model) throw new Error('Node access requires a tree or graph');
  const path = model.locate(id);
  return path[path.length - 1];
}

export function liveNode(chart: RuntimeChart, id: OrgChart.Id): OrgChart.NodeRef {
  const read = () => resolveRecord(chart, id);
  return Object.freeze({
    id,
    get data() { return snapshotOf(read()); },
    get element() { return chart.nodeIndex.get(read()) ?? null; },
    state(relation?: OrgChart.Relation | 'self') { read(); return chart.getNodeState(id, relation); },
    select() { chart.selectNode(id); },
    center(duration?: number) { return chart.centerNode(id, duration); },
    update(patch: OrgChart.NodePatch) { read(); chart.updateNode(id, patch); },
    parents() { read(); return chart.getParents(id); },
    children() { read(); return chart.getChildren(id); },
    siblings() { read(); return chart.getSiblings(id); }
  });
}

function eventRef(chart: RuntimeChart, data?: OrgChart.NodeSnapshot | null) {
  const id = data?.[chart.options.nodeId];
  return (typeof id === 'string' && id.length) || (typeof id === 'number' && Number.isFinite(id))
    ? liveNode(chart, id) : null;
}

export function nodeEvent(chart: RuntimeChart, name: string, data: OrgChart.NodeSnapshot | undefined, detail?: object) {
  return Object.assign(createTriggeredEvent(name, detail), { ref: eventRef(chart, data) });
}

export function nodeDropEvent(chart: RuntimeChart, source: OrgChart.NodeData | undefined, parent: OrgChart.NodeData | null | undefined,
  target: OrgChart.NodeData | undefined, detail: object) {
  return Object.assign(nodeEvent(chart, 'nodedrop.orgchart', source, detail), {
    parentRef: eventRef(chart, parent), targetRef: eventRef(chart, target)
  });
}

export function graphMoveEvent(chart: RuntimeChart, target: HTMLElement, name: string, vertex: GraphVertex,
  x: number, y: number, blocked: boolean) {
  const detail = { id: vertex.data[chart.options.nodeId], x, y, blocked };
  const event = new (getWindow().CustomEvent)(name, { bubbles: true, detail });
  target.dispatchEvent(Object.assign(event, { ref: eventRef(chart, vertex.data) }));
}

export function changeGraphSelection(chart: RuntimeChart, ids: string[]) {
  const graph = chart.graph;
  if (!graph || !chart.rendererView) return;
  const previous = chart.interaction.replaceGraph(ids.map(id => graphVertex(graph, id).data));
  chart.rendererView.projectGraphSelection(previous);
}

export function changeSelection(chart: RuntimeChart, data?: OrgChart.NodeData) {
  const view = chart.rendererView;
  if ((!chart.tree && !chart.graph) || !view || !chart.chart) throw new Error('Selection requires an initialized chart');
  if (chart.interaction.picked?.size) {
    chart.interaction.picked.clear();
    refreshMarks(chart, false);
    chart.chart.dispatchEvent(createTriggeredEvent('multiselectionchange.orgchart', { ids: [] }));
  }
  const previous = chart.interaction.selection();
  if (previous === data) return;
  chart.interaction.select(data);
  try {
    view.projectSelection(previous);
  } catch (error) {
    chart.interaction.select(previous);
    throw error;
  }
  chart.chart.dispatchEvent(nodeEvent(chart, 'selectionchange.orgchart', data, {
    data: data ? snapshotOf(data) : null,
    previous: previous ? snapshotOf(previous) : null
  }));
}

export function relatedData(chart: RuntimeChart, id: OrgChart.Id, relation: OrgChart.Relation) {
  if (chart.graph) return graphRelations(graphVertex(chart.graph, id), relation).map(peer => snapshotOf(peer.data));
  if (chart.tree) return chart.tree.related(id, relation).map(snapshotOf);
  const node = chart.rendererView?.browser.cardForId?.(id);
  if (!node) throw new RangeError(`Node ID not found: ${id}`);
  const elements = relation === 'parent' ? chart.getParents(node) : chart.getRelatedNodes(node, relation);
  return elements.map(el => snapshotOf(getState(el, 'sourceData')));
}

export function getParents(this: RuntimeChart, node: OrgChart.Id): OrgChart.NodeSnapshot[];
export function getParents(this: RuntimeChart, node: HTMLElement): HTMLElement[];
export function getParents(this: RuntimeChart, node: HTMLElement | OrgChart.Id) {
  if (typeof node === 'string' || typeof node === 'number') return relatedData(this, node, 'parent');
  if (this.graph) {
    const v = this.graph.byId.get(node.id);
    if (!v || this.nodeIndex.get(v.data) !== node) return [];
    return Array.from(v.parents, parent => this.nodeIndex.get(parent.data)!);
  }
  const parent = this.getParent(node);
  return parent ? [parent] : [];
}

export function getParent(this: RuntimeChart, node: OrgChart.Id): OrgChart.NodeSnapshot | null;
export function getParent(this: RuntimeChart, node: HTMLElement): HTMLElement | null;
export function getParent(this: RuntimeChart, node: HTMLElement | OrgChart.Id) {
  if (typeof node !== 'string' && typeof node !== 'number') return this.getRelatedNodes(node, 'parent');
  const parents = relatedData(this, node, 'parent');
  return parents.length === 1 ? parents[0] : null;
}

export function getChildren(this: RuntimeChart, node: OrgChart.Id): OrgChart.NodeSnapshot[];
export function getChildren(this: RuntimeChart, node: HTMLElement): HTMLElement[];
export function getChildren(this: RuntimeChart, node: HTMLElement | OrgChart.Id) {
  return typeof node === 'string' || typeof node === 'number' ? relatedData(this, node, 'children') : this.getRelatedNodes(node, 'children');
}

export function getSiblings(this: RuntimeChart, node: OrgChart.Id): OrgChart.NodeSnapshot[];
export function getSiblings(this: RuntimeChart, node: HTMLElement): HTMLElement[];
export function getSiblings(this: RuntimeChart, node: HTMLElement | OrgChart.Id) {
  return typeof node === 'string' || typeof node === 'number' ? relatedData(this, node, 'siblings') : this.getRelatedNodes(node, 'siblings');
}

export function validateNodeId(id: OrgChart.Id) {
  if (!(typeof id === 'string' && id.length || typeof id === 'number' && Number.isFinite(id))) {
    throw new TypeError('Expected a nonempty string or finite numeric node ID');
  }
}
