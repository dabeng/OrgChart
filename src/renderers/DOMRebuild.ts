import type OrgChart = require('../orgchart');
import { type ActiveChart } from '../core/ChartState';
import { childrenOf, findAll, getChildNodesContainer, getDocument, getState, setState } from '../core/Elements';
import type { Branches } from '../core/Options';
import { insertSiblings, moveSibling } from '../interactions/DragDrop';
import { type TransitionCancel } from '../core/Options';
import { compactColumns, usesCompactLayout } from '../models/LayoutRules';
import { hasHybridNodes, type DataBranch } from '../models/TreeData';
import { prepareNodeData } from '../core/TreeAdapter';

export function projectMove(chart: ActiveChart, node: OrgChart.NodeData, target: OrgChart.NodeData, position?: OrgChart.SiblingPosition) {
  const family = chart.tree?.family;
  if (family) {
    const selected = chart.rendererView?.selection();
    const layer = chart.chart.querySelector<HTMLElement>(':scope > .nodes');
    if (!layer) throw new Error('Missing family chart layer');
    prepareNodeData(family, true);
    layer.replaceChildren();
    chart.nodeIndex = new WeakMap();
    chart.buildHierarchy(layer, family);
    if (selected) chart.nodeIndex.get(selected)?.classList.add('focused');
    chart.tree?.groupsView?.apply(chart);
    return;
  }
  const card = chart.nodeIndex.get(node), zone = chart.nodeIndex.get(target);
  if (!card || !zone) throw new Error('Missing move endpoint');
  if (position) return moveSibling(chart, card, zone, position);
  const parent = chart.getParent(card);
  if (chart.options.compact || chart.options.verticalLevel || chart.chart.querySelector('.node.compact, .nodes.vertical')
    || hasHybridNodes(chart.datasource)) {
    return rebuildFromData(chart, target, null, getCommonAncestorData(chart, parent, zone) || chart.datasource);
  }
  const hierarchy = card.closest('.hierarchy');
  if (!hierarchy) throw new Error('Missing hierarchy for moved node');
  let destination = zone.parentElement?.querySelector(':scope > .nodes');
  if (!destination) {
    destination = getDocument().createElement('ul');
    destination.className = 'nodes';
    zone.after(destination);
  }
  const previous = hierarchy.parentElement;
  destination.appendChild(hierarchy);
  if (previous?.matches('.nodes') && !previous.querySelector(':scope > .hierarchy')) previous.remove();
  destination.classList.remove('hidden');
  zone.closest('.hierarchy')?.classList.remove('isChildrenCollapsed');
  chart.getChildren(zone).forEach(child => {
    child.classList.remove('slide-up', 'sliding');
    child.closest('.hierarchy')?.classList.remove('isCollapsedDescendant');
  });
  chart.refreshNodeControls(parent);
  chart.refreshNodeControls(zone);
  synchronizeNodeData(chart, card, chart.getUpperLevel(card), target);
}

export function projectStructure(chart: ActiveChart, card: HTMLElement, action: OrgChart.Relation | 'remove',
  inserted?: OrgChart.NodeData | Branches, position?: OrgChart.SiblingPosition) {
  const node = getState(card, 'sourceData');
  const parent = chart.getParent(card);
  const parentData = parent && getState(parent, 'sourceData');
  if (position && Array.isArray(inserted)) return insertSiblings(chart, card, inserted, position);
  if (chart.domFamily || chart.options.compact || chart.chart.querySelector('.node.compact')) {
    if (action === 'children') return rebuildFromData(chart, node);
    if (action === 'remove') return rebuildFromData(chart, null, null, parentData);
    if (inserted && !Array.isArray(inserted)) return rebuildFromData(chart, inserted, parent ? null : chart.datasource);
    return rebuildFromData(chart, parentData);
  }
  const hierarchy = card.closest('.hierarchy');
  if (action === 'remove') {
    if (chart.getNodeState(card, 'siblings').exist) hierarchy?.remove();
    else hierarchy?.parentElement?.remove();
    chart.refreshNodeControls(parent);
  } else if (action === 'children' && Array.isArray(inserted)) {
    chart.buildChildNode(hierarchy, inserted);
    chart.refreshNodeControls(card);
  } else if (action === 'parent' && inserted && !Array.isArray(inserted)) {
    chart.buildParentNode(card, inserted);
    getState(card, 'nodeData').parentId = node.parentId;
    card.setAttribute('data-parent', node.parentId);
    chart.refreshNodeControls(chart.getParent(card));
  } else if (inserted) {
    if (!Array.isArray(inserted)) {
      chart.buildParentNode(card, inserted);
      const parentCard = chart.nodeIndex.get(inserted);
      const layer = hierarchy?.parentElement;
      if (!parentCard || !layer) throw new Error('Missing parent or child container');
      let before = true;
      for (const sibling of inserted.children?.flat() ?? []) {
        if (sibling === node) { before = false; continue; }
        const item = getDocument().createElement('li');
        item.className = 'hierarchy';
        if (before) layer.insertBefore(item, hierarchy);
        else layer.appendChild(item);
        chart.buildHierarchy(item, sibling);
      }
      synchronizeNodeData(chart, card, chart.getUpperLevel(card), inserted);
      chart.refreshNodeControls(parentCard);
      return;
    }
    chart.buildSiblingNode(hierarchy, inserted);
    const container = card.closest('.nodes');
    if (container) setState(container, 'siblingsLoaded', true);
    chart.refreshNodeControls(chart.getParent(card));
  }
}

export function getCommonAncestorData(orgChart: OrgChart, firstNode: HTMLElement | null, secondNode: HTMLElement | null) {
  const ancestors = new Set();
  let current = firstNode;
  while (current) {
    ancestors.add(current);
    current = orgChart.getParent(current);
  }
  current = secondNode;
  while (current) {
    if (ancestors.has(current)) {
      return getState(current, 'sourceData');
    }
    current = orgChart.getParent(current);
  }
  return null;
}

export function synchronizeNodeData(orgChart: ActiveChart, node: HTMLElement, level: number, parentData: OrgChart.NodeData | null) {
  const data = getState(node, 'sourceData');
  if (!data) {
    return;
  }
  data.level = level;
  if (parentData && parentData[orgChart.options.nodeId] !== undefined) {
    data.parentId = parentData[orgChart.options.nodeId];
    node.setAttribute('data-parent', data.parentId);
  } else {
    delete data.parentId;
    node.removeAttribute('data-parent');
  }
  const stored = Object.assign({}, data);
  delete stored.children;
  setState(node, 'nodeData', stored);
  Object.assign(node, { __ocNodeData: stored });
  orgChart.getChildren(node).forEach(function (child) {
    synchronizeNodeData(orgChart, child, level + 1, data);
  });
}

export function rebuildFromData(orgChart: ActiveChart, expandedData?: DataBranch | null, updatedDatasource?: OrgChart.DataSource | null, affectedData?: DataBranch | null) {
  const chartElement = orgChart.chart;
  const datasource = updatedDatasource || getState(chartElement, 'datasource') || orgChart.options.data;
  const expansionStates = new Map();
  const transform = chartElement.style.transform;
  const transformOrigin = chartElement.style.transformOrigin;
  const scrollLeft = orgChart.chartContainer.scrollLeft;
  const scrollTop = orgChart.chartContainer.scrollTop;
  const activeElement = getDocument().activeElement as HTMLElement | null;
  const focusedNode = activeElement && activeElement.closest ? activeElement.closest('.node') : null;
  const hadFocus = !!focusedNode && chartElement.contains(focusedNode);
  const focusedData = focusedNode ? getState(focusedNode, 'sourceData') : null;
  const focusControl = activeElement ? ['topEdge', 'bottomEdge', 'leftEdge', 'rightEdge', 'toggleBtn', 'backToCompactSymbol', 'backToLooseSymbol']
    .find(function (className) { return activeElement.classList.contains(className); }) : null;
  const rebuildData = affectedData || expandedData;
  let rebuildNode = !updatedDatasource && rebuildData ? orgChart.nodeIndex.get(rebuildData) ?? null : null;
  while (rebuildNode?.parentElement?.classList.contains('node')) {
    rebuildNode = rebuildNode.parentElement;
  }
  const oldNodes: HTMLElement[] = [];
  const pendingNodes = rebuildNode ? [rebuildNode] : findAll(chartElement, '.node');
  if (rebuildNode) {
    let node: HTMLElement | undefined;
    while ((node = pendingNodes.pop()) !== undefined) {
      oldNodes.push(node);
      Array.prototype.push.apply(pendingNodes, orgChart.getChildren(node));
    }
  } else {
    Array.prototype.push.apply(oldNodes, pendingNodes);
  }
  oldNodes.forEach(function (nodeElement) {
    const hierarchy = nodeElement.closest('.hierarchy');
    expansionStates.set(getState(nodeElement, 'sourceData'), {
      visible: orgChart.getNodeState(nodeElement).visible,
      focused: nodeElement.classList.contains('focused'),
      selected: nodeElement.classList.contains('selected'),
      controls: nodeElement.classList.contains('controls-active'),
      hidden: nodeElement.classList.contains('hidden'),
      hierarchyHidden: hierarchy && hierarchy.classList.contains('hidden'),
      hierarchyClasses: hierarchy ? ['isSiblingsCollapsed', 'left-sibs', 'right-sibs', 'isAncestorsCollapsed']
        .filter(function (className) { return hierarchy.classList.contains(className); }) : [],
      expanded: nodeElement.classList.contains('compact')
        ? nodeElement.classList.contains('looseMode')
        : orgChart.getNodeState(nodeElement, 'children').visible
    });
  });
  if (rebuildNode) {
    const data = getState(rebuildNode, 'sourceData');
    const parent = orgChart.getParent(rebuildNode);
    const parentData = parent ? getState(parent, 'sourceData') : null;
    const level = orgChart.getUpperLevel(rebuildNode);
    const layer = getChildNodesContainer(rebuildNode);
    const oldNodeSet = new Set(oldNodes);
    const transitions = getState(chartElement, 'pendingTransitions');
    if (transitions) {
      transitions.forEach(function (cancel: TransitionCancel) {
        if (oldNodeSet.has(cancel.element)) {
          cancel();
        }
      });
    }
    oldNodes.slice(1).forEach(function (node) { orgChart.nodeIndex.delete(getState(node, 'sourceData')); });
    if (layer) {
      layer.remove();
    }
    childrenOf(rebuildNode).filter(function (child) { return child.matches('.node, .nodes'); })
      .forEach(function (child) { child.remove(); });
    prepareNodeData(data, true);
    data.level = level;
    if (parentData && (parentData.hybrid || parentData.vertical)) {
      data.vertical = true;
    } else if (parentData && parentData.compact) {
      data.compact = !!(data.children && data.children.length);
      data.associatedCompact = !data.compact;
    }
    if ((orgChart.options.compact === true && data.children && data.children.length)
      || (typeof orgChart.options.compact === 'function' && orgChart.options.compact(data))) {
      data.compact = true;
    }
    const compact = !!(data.children && data.children.length) && usesCompactLayout(data, orgChart.options, level);
    rebuildNode.classList.toggle('compact', compact);
    rebuildNode.style.gridTemplateColumns = compact ? 'repeat(' + compactColumns(data.children.length) + ', auto)' : '';
    rebuildNode.classList.remove('sliding');
    if (data.children && data.children.length) {
      data.children.flat().forEach(function (child: OrgChart.NodeData) { child.parentId = data[orgChart.options.nodeId]; });
      orgChart.buildInferiorNodes(rebuildNode.parentElement, rebuildNode, data, level);
    }
    synchronizeNodeData(orgChart, rebuildNode, level, parentData);
    orgChart.handleCompactNodes();
    orgChart.refreshNodeControls(rebuildNode);
  } else {
    prepareNodeData(datasource, true);
    const layer = chartElement.querySelector<HTMLElement>(':scope > .nodes');
    if (!layer) throw new Error('Missing tree layer');
    layer.replaceChildren();
    orgChart.nodeIndex = new WeakMap();
    const root = Array.isArray(datasource) ? layer : layer.appendChild(getDocument().createElement('li'));
    if (root !== layer) root.className = 'hierarchy';
    orgChart.buildHierarchy(root, datasource);
    orgChart.handleCompactNodes();
    orgChart.refreshNodeControls();
  }
  orgChart.chart.style.transform = transform;
  orgChart.chart.style.transformOrigin = transformOrigin;
  const restoredNodes = rebuildNode ? [rebuildNode] : findAll(orgChart.chart, '.node');
  if (rebuildNode) {
    const pending = orgChart.getChildren(rebuildNode);
    let node: HTMLElement | undefined;
    while ((node = pending.pop()) !== undefined) {
      restoredNodes.push(node);
      Array.prototype.push.apply(pending, orgChart.getChildren(node));
    }
  }
  restoredNodes.forEach(function (nodeElement) {
    const nodeData = getState(nodeElement, 'sourceData');
    const state = expansionStates.get(nodeData);
    const expanded = nodeData === expandedData || (state && state.expanded);
    if (state) {
      nodeElement.classList.toggle('focused', state.focused);
      nodeElement.classList.toggle('selected', state.selected);
      nodeElement.classList.toggle('hidden', state.hidden);
      const hierarchy = nodeElement.closest('.hierarchy');
      if (hierarchy) {
        hierarchy.classList.toggle('hidden', !!state.hierarchyHidden);
        state.hierarchyClasses.forEach(function (className: string) { hierarchy.classList.add(className); });
      }
    }
    if (state && state.visible) {
      nodeElement.classList.remove('slide-up');
    }
    if (nodeElement.classList.contains('compact')) {
      if (expanded && orgChart.getChildren(nodeElement).length) {
        orgChart.backToLooseHandler({ compactNode: nodeElement });
      }
    } else {
      const childContainer = getChildNodesContainer(nodeElement);
      if (childContainer && (state || nodeData === expandedData)) {
        childContainer.classList.toggle('hidden', !expanded);
        nodeElement.closest('.hierarchy')?.classList.toggle('isChildrenCollapsed', !expanded);
        if (expanded) {
          orgChart.getChildren(nodeElement).forEach(function (child) { child.classList.remove('slide-up'); });
        }
      }
    }
  });
  expansionStates.forEach(function (state, data) {
    const node = orgChart.nodeIndex.get(data);
    if (node && state.controls) {
      orgChart.nodeEnterLeaveHandler({ type: 'mouseenter', node: node });
    }
  });
  const focusTarget = focusedData ? orgChart.nodeIndex.get(focusedData) : null;
  if (focusTarget && hadFocus) {
    const control = focusControl ? focusTarget.querySelector<HTMLElement>(':scope > .' + focusControl) : null;
    (control || focusTarget).focus({ preventScroll: true });
  }
  orgChart.chartContainer.scrollLeft = scrollLeft;
  orgChart.chartContainer.scrollTop = scrollTop;
}
