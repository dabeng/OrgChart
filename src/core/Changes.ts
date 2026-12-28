import type OrgChart = require('../orgchart');
import type { RuntimeChart } from './ChartState';
import { createTriggeredEvent } from './Elements';

export type Change = OrgChart.Change;

export function projectChanges(chart: RuntimeChart, detail: OrgChart.ChangeSet) {
  const state = chart.interaction;
  if (detail.changes.some(change => change.kind === 'replace' || detail.source !== 'edit' && !change.fields)) {
    const id = state.selected?.[chart.options.nodeId];
    state.replaceGraph([]);
    state.focus = undefined;
    state.select();
    if (detail.source !== 'edit' && (typeof id === 'string' || typeof id === 'number')) {
      if (chart.graph) state.select(chart.graph.byId.get(String(id))?.data);
      else if (chart.tree) {
        try {
          const path = chart.tree.locate(id);
          state.select(path[path.length - 1]);
        } catch (error) {
          if (!(error instanceof RangeError)) throw error;
        }
      }
    }
  }
  chart.rendererView?.applyChanges(detail);
}

export function publishChanges(chart: RuntimeChart, changes: Change[], source: OrgChart.ChangeSet['source'] = 'edit') {
  if (!changes.length) return;
  if (chart.changes) {
    for (const change of changes) chart.changes.push(change);
    return;
  }
  const detail: OrgChart.ChangeSet = { source, changes };
  const tree = chart.tree;
  const removing = tree && changes.some(change => change.kind === 'remove' || source !== 'edit' && !change.fields);
  const pruned = removing && chart.interaction.prune(id => {
    try {
      tree.locate(id);
      return true;
    } catch (error) {
      if (error instanceof RangeError) return false;
      throw error;
    }
  });
  projectChanges(chart, detail);
  if (removing && chart.interaction.selected) {
    const selected = chart.interaction.selected;
    const id = selected[chart.options.nodeId];
    try {
      tree.locate(typeof id === 'string' || typeof id === 'number' ? id : selected);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      chart.interaction.select();
    }
  }
  if (pruned) chart.chart?.dispatchEvent(createTriggeredEvent('multiselectionchange.orgchart',
    { ids: [...chart.interaction.picked!.values()] }));
  notifyChanges(chart, detail);
}

export function notifyChanges(chart: RuntimeChart, detail: OrgChart.ChangeSet) {
  if (chart.changes) {
    for (const change of detail.changes) chart.changes.push(change);
    return;
  }
  if (chart.options.minimap) chart.scheduleMinimapUpdate(true);
  chart.chart?.dispatchEvent(createTriggeredEvent('changeset.orgchart', detail));
}

// An absent field and an own property with value undefined have different snapshot semantics.
const removals = new WeakMap<OrgChart.NodePatch, string[]>();

export function inversePatch(node: OrgChart.NodeData, patch: OrgChart.NodePatch) {
  const previous: OrgChart.NodePatch = {};
  const absent: string[] = [];
  for (const key of Object.keys(patch)) {
    previous[key] = node[key];
    if (!Object.prototype.hasOwnProperty.call(node, key)) absent.push(key);
  }
  if (absent.length) removals.set(previous, absent);
  return previous;
}

export function applyPatch(node: OrgChart.NodeData, patch: OrgChart.NodePatch) {
  Object.assign(node, patch);
  const absent = removals.get(patch);
  if (absent) for (const key of absent) delete node[key];
  return node;
}
