import type OrgChart = require('../orgchart');
import type { RuntimeChart } from './ChartState';
import { createTriggeredEvent } from './Elements';

export type Change = OrgChart.Change;

export function publishChanges(chart: RuntimeChart, changes: Change[], source: OrgChart.ChangeSet['source'] = 'edit') {
  if (!changes.length) return;
  if (chart.changes) {
    for (const change of changes) chart.changes.push(change);
    return;
  }
  const detail: OrgChart.ChangeSet = { source, changes };
  chart.rendererView?.applyChanges(detail);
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
