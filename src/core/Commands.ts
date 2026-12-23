import type OrgChart = require('../orgchart');
import type { RuntimeChart } from './ChartState';
import type { Branches } from './Options';
import { treeEdit, recordPositions, editFields } from '../services/History';
import { applyPatch, publishChanges } from './Changes';
import type { GraphVertex } from '../models/GraphData';

type Node = OrgChart.NodeData;

export function structure(chart: RuntimeChart, target: Node | OrgChart.Id, action: OrgChart.Relation | 'remove',
  data?: Node | Branches, position?: OrgChart.SiblingPosition) {
  if (chart.graph) throw new Error('This tree operation is not defined for graphs. Edit nodes/edges and call init({ data }) instead.');
  const model = chart.tree;
  if (!model) throw new Error('Node editing requires an initialized tree');
  const path = model.locate(target);
  const node = path[path.length - 1];
  if (action === 'remove' && chart.childLoads?.size) {
    for (const pending of chart.childLoads.keys()) {
      if (model.locate(pending).includes(node)) chart.cancelLoad(pending);
    }
  }
  treeEdit(chart, action, target, () => {
    if (action === 'remove') {
      model.remove(target);
      chart.rendererView?.stageMutation({ kind: 'structure', action, target: node });
    } else {
      if (!data) throw new TypeError('Missing insertion data');
      const inserted = model.insert(target, action, data, position);
      if (inserted) chart.rendererView?.stageMutation({ kind: 'structure', action, target: node, inserted, position });
    }
  }, position);
}

export function updateFields(chart: RuntimeChart, id: OrgChart.Id, record: Node, patch: OrgChart.NodePatch) {
  return editFields(chart, () => {
    const draft = applyPatch({ ...record }, patch);
    const commit = chart.rendererView?.stageMutation({ kind: 'fields', id, draft, patch });
    const data = chart.tree ? chart.tree.update(id, patch) : applyPatch(record, patch);
    commit?.(data);
    return data;
  }, id, patch);
}

export function moveTree(chart: RuntimeChart, from: Node[], to: Node[], position?: OrgChart.SiblingPosition,
  familyCommit?: () => void) {
  treeEdit(chart, 'move', from[from.length - 1], () => {
    if (familyCommit) familyCommit();
    else {
      if (!chart.tree) throw new Error('Expected a tree');
      chart.tree.move(from, to, position);
    }
    chart.rendererView?.stageMutation({ kind: 'move', node: from[from.length - 1], target: to[to.length - 1], position });
  });
}

export function moveGraph(chart: RuntimeChart, origins: ReadonlyMap<GraphVertex, readonly [number, number]>, dx: number, dy: number) {
  recordPositions(chart, origins.keys());
  for (const [vertex, [x, y]] of origins) vertex.data.graphPosition = { x: x + dx, y: y + dy };
  publishChanges(chart, Array.from(origins.keys(), v => ({ kind: 'move', id: String(v.data[chart.options.nodeId]) })));
}
