import type OrgChart = require('../orgchart');
import type { RuntimeChart } from './ChartState';
import { applyPatch } from './Changes';
import { findAll, getState, setState } from './Elements';
import { allowsDrop } from '../models/DropPolicy';
import { isFamilySource, isPlainObject, type treeVisibility } from '../models/TreeData';
import { createTreeModel as createModel } from '../models/TreeModel';
import { placeFamilyGroups } from '../renderers/DOMFamily';

export function requireTree(chart: RuntimeChart) {
  if (chart.canvasTree) throw new Error('This operation requires DOM nodes. Edit the tree and call init({ data }) instead.');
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

function applyFamilyVisibility(chart: RuntimeChart, rows: OrgChart.NodeData[][], { path, hiddenPeers }: ReturnType<typeof treeVisibility>) {
  if (!chart.chart) return;
  for (const el of findAll(chart.chart, '.family-filtered')) el.classList.remove('hidden', 'family-filtered');
  for (const el of findAll(chart.chart, '.family-isolated')) el.classList.remove('isAncestorsCollapsed', 'family-isolated');
  function hide(el?: Element | null) {
    if (el && !el.classList.contains('hidden')) el.classList.add('hidden', 'family-filtered');
  }
  function visit(groups: OrgChart.NodeData[][], depth: number) {
    const owner = path[depth];
    for (const group of groups) {
      for (const member of group) {
        const card = chart.nodeIndex.get(member);
        const wrapper = card?.closest('.hierarchy');
        if (hiddenPeers.has(member) || (owner && !group.includes(owner))) {
          hide(wrapper);
          continue;
        }
        if (owner && depth < path.length - 1) {
          if (member !== owner && group.length !== 2) hide(wrapper);
          else hide(card);
          if (member !== owner) {
            if (wrapper) for (const layer of findAll(wrapper, ':scope > .nodes')) {
              if (getState(layer, 'parentData') === member) hide(layer);
            }
            continue;
          }
        } else if (owner) wrapper?.classList.add('isAncestorsCollapsed', 'family-isolated');
        if (member.children?.length && isFamilySource(member.children)) visit(member.children, depth + 1);
      }
    }
  }
  visit(rows, 0);
  for (const layer of findAll(chart.chart, '.nodes.family-stack, .nodes.compact-family')) {
    const children = getState(layer, 'parentData')?.children;
    if (children && isFamilySource(children)) placeFamilyGroups(chart, layer, children);
  }
  chart.refreshNodeControls();
  chart.scheduleMinimapUpdate(true);
}

export function createTreeModel(chart: RuntimeChart, collapsed = new WeakMap<OrgChart.NodeData, boolean>(), family?: OrgChart.NodeData[][],
  visibility?: ReturnType<typeof treeVisibility>, borrowed = false) {
  const { planFamilyMove, groupsView: groups, ...model } = createModel({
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
    changed: (copies, removed, newRoot) => chart.rendererView?.stageMutation({ kind: 'transfer', copies, removed, newRoot }),
    childrenChanged: node => chart.rendererView?.stageMutation({ kind: 'invalidate', node }),
    emptied: () => chart.destroy()
  }, collapsed, family, visibility);

  const groupsView = family && groups && {
    ...groups,
    apply: (owner: RuntimeChart) => applyFamilyVisibility(owner, family, groups.visibility)
  };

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
