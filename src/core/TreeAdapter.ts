import type OrgChart = require('../orgchart');
import type { RuntimeChart } from './ChartState';
import { applyPatch } from './Changes';
import { getState, setState } from './Elements';
import { allowsDrop } from '../models/DropPolicy';
import { findDataLocation, isPlainObject, type treeVisibility } from '../models/TreeData';
import { createTreeModel as createModel } from '../models/TreeModel';

export function requireTree(chart: RuntimeChart) {
  chart.rendererView?.browser.requireElements('tree');
  if (chart.graph) throw new Error('This tree operation is not defined for graphs. Edit nodes/edges and call init({ data }) instead.');
}

const nodeLayoutStore = new WeakMap<object, Record<string, unknown>>();
const layoutKeys = ['compact', 'associatedCompact', 'vertical', 'level', 'parentId'];

export function prepareNodeData(data: unknown, resetLayout = false) {
  if (Array.isArray(data)) {
    data.forEach(item => prepareNodeData(item, resetLayout));
    return;
  }
  if (!isPlainObject(data)) return;
  let layout = nodeLayoutStore.get(data);
  if (!layout) {
    layout = {};
    for (const key of layoutKeys) {
      if (Object.prototype.hasOwnProperty.call(data, key)) layout[key] = data[key];
    }
    nodeLayoutStore.set(data, layout);
  }
  if (resetLayout) {
    delete layout.level;
    delete layout.parentId;
  }
  for (const key of layoutKeys) {
    if (Object.prototype.hasOwnProperty.call(layout, key)) data[key] = layout[key];
    else delete data[key];
  }
  if (Array.isArray(data.children)) data.children.forEach(child => prepareNodeData(child, resetLayout));
}

export function collectHierarchy(chart: RuntimeChart, node: HTMLElement, includeNodeData: boolean): OrgChart.HierarchyNode<Record<string, unknown>> {
  const result: OrgChart.HierarchyNode<Record<string, unknown>> = {
    id: node.id, ...(includeNodeData ? getState(node, 'nodeData') : {})
  };
  const children = chart.getChildren(node);
  if (children.length) {
    result.children = children.map(child => collectHierarchy(chart, child, includeNodeData));
  }
  return result;
}

export function createTreeModel(chart: RuntimeChart, collapsed = new WeakMap<OrgChart.NodeData, boolean>(), family?: OrgChart.NodeData[][],
  visibility?: ReturnType<typeof treeVisibility>, borrowed = false) {
  const { planFamilyMove, groupsView, ...model } = createModel({
    get nodeId() { return chart.options.nodeId; },
    get visibleLevel() { return chart.options.visibleLevel; },
    copyOnWrite: borrowed,
    root() {
      const data = chart.datasource;
      if (Array.isArray(data) || chart.graph) throw new TypeError('Expected a single tree');
      return data;
    },
    replaceRoot(data) {
      chart.datasource = chart.opts.data = chart.options.data = data;
      if (chart.chart) setState(chart.chart, 'datasource', data);
    },
    applyPatch,
    changed(copies, removed, newRoot) {
      const state = chart.interaction;
      if (state.selected) state.select(copies.get(state.selected) ?? state.selected);
      if (removed && state.selected && findDataLocation(removed, state.selected)) state.select();
      chart.rendererView?.stageMutation({ kind: 'transfer', copies, removed, newRoot });
    },
    childrenChanged: node => chart.rendererView?.stageMutation({ kind: 'invalidate', node }),
    emptied: () => chart.destroy()
  }, collapsed, family, visibility);

  function recordCollapse(element: HTMLElement, hidden: boolean) {
    const data = getState(element, 'sourceData');
    if (isPlainObject(data)) collapsed.set(data, hidden);
  }

  function familyDrop(source: OrgChart.NodeData, target: OrgChart.NodeData, position?: OrgChart.SiblingPosition,
    element = (node: OrgChart.NodeData) => chart.nodeIndex.get(node)) {
    if (!groupsView || !family) return;
    const move = planFamilyMove(source, target, position);
    if (!move) return;
    const opts = chart.options;
    for (const member of move.group) {
      if (!allowsDrop(opts, member, move.parent, target)) return;
      if (opts.dropCriteria) {
        const card = element(member), zone = element(target);
        const parent = move.parent && element(move.parent);
        if (!card || !zone || !opts.dropCriteria(card, parent ?? null, zone)) return;
      }
    }
    return move.commit;
  }

  return { ...model, groupsView, familyDrop, recordCollapse };
}
