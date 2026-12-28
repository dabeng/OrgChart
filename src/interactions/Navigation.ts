import type OrgChart = require('../orgchart');
import { type RuntimeChart } from '../core/ChartState';
import { createTriggeredEvent } from '../core/Elements';
import { changeSelection } from '../core/NodeRef';
import { editingControl } from './Clipboard';
import { graphVertex } from '../models/GraphData';
import { snapshotOf } from '../models/Hierarchy';
import { type LayoutNode } from '../layout/LayoutEngine';
import { bindChartNavigation } from '../renderers/ChartNavigation';
import { visibleGraph } from '../layout/GraphGeometry';

export function markCard(chart: RuntimeChart, node: HTMLElement, id: string) {
  node.classList.toggle('oc-match', !!chart.interaction.matches?.has(id));
  node.classList.toggle('oc-picked', !!chart.interaction.picked?.has(id));
  node.classList.toggle('oc-filtered', !!chart.interaction.included && !chart.interaction.included.has(id));
  if (chart.options.enhancedInteractions) {
    node.setAttribute('role', chart.graph ? 'option' : 'treeitem');
    node.setAttribute('aria-selected', String(chart.interaction.isSelected(id, chart.options.nodeId, chart.graph?.byId.get(id)?.data)));
  }
}

export function refreshMarks(chart: RuntimeChart, reflow: boolean) {
  chart.rendererView?.refreshMarks(reflow);
}

export function searchChart(chart: RuntimeChart, query: OrgChart.NodeQuery, filter: boolean) {
  if (!chart.rendererView) throw new Error('Search requires an initialized chart');
  if (typeof query !== 'string' && typeof query !== 'function') throw new TypeError('Expected search text or a predicate');
  const { nodeId, nodeTitle, nodeContent } = chart.options;
  const term = typeof query === 'string' ? query.trim().toLowerCase() : '';
  const results: OrgChart.Id[] = [];
  const include = new Set<string>();
  const match = (node: LayoutNode) => {
    const id = node[nodeId];
    const found = typeof query === 'function' ? query(snapshotOf(node)) :
      String(id).toLowerCase().includes(term) || String(node[nodeTitle] ?? '').toLowerCase().includes(term) ||
      (nodeContent !== undefined && String(node[nodeContent] ?? '').toLowerCase().includes(term));
    if (found && (typeof id === 'string' || typeof id === 'number')) results.push(id);
    return found;
  };
  function visit(node: LayoutNode): boolean {
    let keep = match(node);
    if (node.children) for (const child of node.children) {
      if (Array.isArray(child)) {
        for (const member of child) if (visit(member)) keep = true;
      } else if (visit(child)) keep = true;
    }
    if (keep && filter) include.add(String(node[nodeId]));
    return keep;
  }
  if (term || typeof query === 'function') {
    if (chart.graph) {
      const ancestors = chart.graph.order.filter(v => match(v.data));
      while (filter && ancestors.length) {
        const v = ancestors.pop()!;
        const key = String(v.data[nodeId]);
        if (include.has(key)) continue;
        include.add(key);
        for (const parent of v.parents) ancestors.push(parent);
      }
    } else {
      const model = chart.tree;
      if (!model) throw new Error('Search requires a tree or graph');
      if (model.family) for (const group of model.family) for (const node of group) visit(node);
      else visit(model.root());
    }
  } else filter = false;
  const reflow = chart.interaction.search(results, filter ? include : undefined);
  refreshMarks(chart, reflow);
  return results;
}

export function chooseNodes(chart: RuntimeChart, ids: OrgChart.Id[], toggle: boolean) {
  if (!chart.chart || !chart.rendererView || chart.graph) throw new Error('Tree selection requires a tree or family');
  const next = toggle ? new Map(chart.interaction.picked) : new Map<string, OrgChart.Id>();
  const selected = chart.interaction.selection()?.[chart.options.nodeId];
  if (toggle && (typeof selected === 'string' || typeof selected === 'number')) next.set(String(selected), selected);
  for (const id of ids) {
    const key = String(id);
    if (!toggle || !next.delete(key)) next.set(key, id);
  }
  chart.interaction.picked = undefined;
  changeSelection(chart);
  chart.interaction.picked = next;
  refreshMarks(chart, false);
  chart.chart.dispatchEvent(createTriggeredEvent('multiselectionchange.orgchart', { ids: [...next.values()] }));
}

let navigationSequence = 0;
export function setupNavigation(chart: RuntimeChart) {
  const root = chart.chart, container = chart.chartContainer;
  if (!root || !container) return;
  if (chart.options.enhancedInteractions || chart.interaction.matches || chart.interaction.included || chart.interaction.picked) {
    chart.rendererView?.browser.syncAccessibility();
  }
  if (!chart.options.enhancedInteractions) return;
  const { nodeId, nodeTitle } = chart.options;
  const proxy = root.ownerDocument.createElement('span');
  proxy.id = `oc-active-${++navigationSequence}`;
  proxy.style.cssText = 'position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden';
  proxy.setAttribute('role', chart.graph ? 'option' : 'treeitem');
  root.append(proxy);
  function accessible() {
    const node = chart.interaction.selection();
    if (!node) { root?.removeAttribute('aria-activedescendant'); proxy.hidden = true; return; }
    const el = chart.nodeIndex.get(node);
    proxy.hidden = !!el?.id;
    proxy.textContent = String(node[nodeTitle] ?? node[nodeId]);
    proxy.setAttribute('aria-selected', 'true');
    root?.setAttribute('aria-activedescendant', el?.id || proxy.id);
    chart.rendererView?.browser.syncAccessibility();
  }
  root.addEventListener('selectionchange.orgchart', accessible);
  accessible();
  const cleanup = bindChartNavigation({
    root, container, editing: editingControl, tree: !chart.graph,
    draggable: !!(chart.graph ? chart.options.graphDraggable : chart.options.draggable || chart.options.sortableSiblings),
    hit: event => chart.rendererView?.browser.hitId(event),
    inside: rect => chart.rendererView?.browser.inside(rect) ?? [],
    choose: (ids, toggle) => chooseNodes(chart, ids, toggle),
    pan(dx, dy) { if (chart.options.pan) chart.rendererView?.panBy(dx, dy); },
    key(key) {
      if (key === 'Escape') return chart.clearSelection();
      const selected = chart.interaction.selection();
      const id = selected?.[nodeId];
      function focus(value: unknown) {
        if ((typeof value === 'string' || typeof value === 'number') && chart.centerNode(value, 150)) chart.selectNode(value);
      }
      if (typeof id === 'string' || typeof id === 'number') {
        const state = chart.getNodeState(id, 'children');
        if (key === ' ') {
          if (!chart.graph) chooseNodes(chart, [id], true);
          return;
        }
        if (key === 'Enter') {
          if (state.exist) state.visible ? chart.hideChildren(id) : chart.showChildren(id);
          return;
        }
        if (key === 'ArrowLeft') {
          if (state.visible) return chart.hideChildren(id);
          return focus(chart.getParents(id)[0]?.[nodeId]);
        }
        if (key === 'ArrowRight') {
          if (!state.exist) return;
          if (!state.visible) return chart.showChildren(id);
          if (chart.graph) {
            const child = [...graphVertex(chart.graph, id).children.keys()].find(v => !chart.interaction.included || chart.interaction.included.has(String(v.data[nodeId])));
            return focus(child?.data[nodeId]);
          }
        }
      }
      const model = chart.tree;
      function* visit(node: LayoutNode): Generator<LayoutNode> {
        if (chart.interaction.included && !chart.interaction.included.has(String(node[nodeId]))) return;
        yield node;
        if (node.children?.length && chart.getNodeState(String(node[nodeId]), 'children').visible) {
          for (const child of node.children) {
            if (Array.isArray(child)) { for (const member of child) yield* visit(member); }
            else yield* visit(child);
          }
        }
      }
      function* visible() {
        if (model?.family) {
          for (const group of model.family) for (const member of group) yield* visit(member);
        } else if (model) yield* visit(model.root());
        else if (chart.graph) {
          const vertices = visibleGraph(chart.graph, chart.options.visibleLevel);
          for (const v of chart.graph.order) if (vertices.has(v)) yield* visit(v.data);
        }
      }
      let previous: LayoutNode | undefined;
      for (const node of visible()) {
        if (key !== 'End' && (!selected || key === 'Home' || previous === selected)) return focus(node[nodeId]);
        if (key === 'ArrowUp' && node === selected) return focus(previous?.[nodeId]);
        previous = node;
      }
      if (key === 'End') focus(previous?.[nodeId]);
    }
  });
  chart.interaction.disposeNavigation = () => {
    cleanup();
    root.removeEventListener('selectionchange.orgchart', accessible);
    proxy.remove();
  };
}
