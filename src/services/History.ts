import type { RuntimeChart } from '../core/ChartState';
import type OrgChart = require('../orgchart');
import { applyPatch, inversePatch, notifyChanges, publishChanges, type Change } from '../core/Changes';
import { resolveRecord } from '../core/NodeRef';
import { applyTreeDelta, captureTreeEdit, patchInTree, roots, type TreeAction, type TreeDelta } from './TreeHistory';
import { applyGraphDelta, graphDelta, type GraphDelta } from './GraphHistory';
import { makeGraph } from '../models/GraphData';
import { setState } from '../core/Elements';
import type { Branches } from '../core/Options';

type Command = { change: Change } & (
  { type: 'fields'; id: OrgChart.Id; patch: OrgChart.NodePatch } |
  { type: 'tree'; delta: TreeDelta } |
  { type: 'graph'; delta: GraphDelta }
);

export interface HistoryState {
  past: Command[][];
  future: Command[][];
  batch?: Command[];
  busy: boolean;
}

function fields(id: OrgChart.Id, patch: OrgChart.NodePatch, kind: 'fields' | 'move' = 'fields'): Command {
  return { type: 'fields', id, patch, change: { kind, id, fields: Object.keys(patch) } };
}

function record(chart: RuntimeChart, commands: Command[]) {
  const edits = chart.edits;
  if (!edits || edits.busy || !commands.length) return;
  if (edits.batch) {
    for (const command of commands) edits.batch.push(command);
    return;
  }
  edits.past.push(commands);
  const limit = typeof chart.options.history === 'number' ? chart.options.history : 30;
  if (edits.past.length > limit) edits.past.splice(0, edits.past.length - limit);
  edits.future.length = 0;
}

export function recordPositions(chart: RuntimeChart, vertices: Iterable<{ data: OrgChart.NodeData }>) {
  if (!chart.edits || chart.edits.busy) return;
  const commands = Array.from(vertices, ({ data }) => {
    const id = data[chart.options.nodeId];
    if (typeof id !== 'number' && typeof id !== 'string') throw new TypeError('Expected a graph node ID');
    return fields(id, inversePatch(data, { graphPosition: undefined }), 'move');
  });
  record(chart, commands);
}

function replaceGraph(chart: RuntimeChart, data: OrgChart.GraphData) {
  const next = makeGraph(data, chart.options);
  if (!next || !chart.graph) throw new TypeError('Expected graph data');
  for (const [key, vertex] of next.byId) vertex.collapsed = chart.graph.byId.get(key)?.collapsed ?? vertex.collapsed;
  Object.assign(chart.graph, next);
  chart.datasource = chart.opts.data = chart.options.data = next.data;
  if (chart.chart) setState(chart.chart, 'datasource', next.data);
}

export function commitGraph(chart: RuntimeChart, data: OrgChart.GraphData) {
  if (!chart.graph || !chart.rendererView || !chart.chart) throw new Error('Expected a mounted graph');
  const before = chart.graph.data;
  const detail: OrgChart.ChangeSet = { source: 'edit', changes: [{ kind: 'replace' }] };
  // Placement is known only after measuring the new cards. Do not record or
  // notify a blocked paste, and keep the current engine and its listeners.
  replaceGraph(chart, data);
  chart.rendererView.applyChanges(detail);
  if (chart.chart.classList.contains('graph-placement-blocked')) {
    replaceGraph(chart, before);
    chart.rendererView.applyChanges(detail);
    return false;
  }
  if (chart.edits && !chart.edits.busy && chart.graph) {
    const delta = graphDelta(chart.graph.data, before, chart.options.nodeId);
    record(chart, [{ type: 'graph', delta, change: { kind: 'replace' } }]);
  }
  notifyChanges(chart, detail);
  return true;
}

export function treeEdit(chart: RuntimeChart, action: TreeAction, target: OrgChart.Id | OrgChart.NodeData,
  apply: () => void, position?: OrgChart.SiblingPosition) {
  const edits = chart.edits;
  if (edits?.busy) return apply();
  const finish = edits && !chart.graph && captureTreeEdit(chart, action, target, position);
  const id = typeof target === 'object' ? target[chart.options.nodeId] : target;
  const change: Change = { kind: action === 'remove' || action === 'move' ? action : 'insert',
    id: typeof id === 'string' || typeof id === 'number' ? id : undefined };
  apply();
  if (!chart.chart) return;
  if (finish && chart.edits === edits) {
    const delta = finish();
    if (!delta) return;
    record(chart, [{ type: 'tree', change, delta }]);
  }
  publishChanges(chart, [change]);
}

export function editFields<T>(chart: RuntimeChart, apply: () => T, id: OrgChart.Id, patch: OrgChart.NodePatch): T {
  const edits = chart.edits;
  if (edits?.busy) return apply();
  const command = edits && fields(id, inversePatch(resolveRecord(chart, id), patch));
  const result = apply();
  if (command && chart.edits === edits && chart.chart) record(chart, [command]);
  publishChanges(chart, [{ kind: 'fields', id, fields: Object.keys(patch) }]);
  return result;
}

export function commitBatch(chart: RuntimeChart) {
  const edits = chart.edits;
  if (!edits?.batch) return;
  const commands = edits.batch;
  edits.batch = undefined;
  record(chart, commands);
}

// Resolve mixed batches against the evolving draft. Reusing live IDs here would
// bind an edit to the wrong record after removal and reinsertion of the same ID.
function replayStructure(chart: RuntimeChart, commands: Command[]) {
  const key = chart.options.nodeId;
  let graph = chart.graph?.data;
  let tree = roots(chart.datasource);
  const inverse: Command[] = [];
  for (const command of commands) {
    const { change } = command;
    if (command.type === 'graph') {
      if (!graph) throw new TypeError('Graph command requires graph data');
      const next = applyGraphDelta(graph, command.delta, key);
      inverse.push({ type: 'graph', change, delta: graphDelta(next, graph, key) });
      graph = next;
    } else if (command.type === 'tree') {
      const result = applyTreeDelta(tree, command.delta);
      tree = result.list;
      const kind = change.kind === 'insert' ? 'remove' : change.kind === 'remove' ? 'insert' : change.kind;
      inverse.push({ type: 'tree', change: { ...change, kind }, delta: result.inverse });
    } else if (graph) {
      const nodes = graph.nodes.slice();
      const index = nodes.findIndex(node => String(node[key]) === String(command.id));
      if (index < 0) throw new RangeError('Missing graph history target');
      inverse.push({ ...command, patch: inversePatch(nodes[index], command.patch) });
      nodes[index] = { ...nodes[index] };
      applyPatch(nodes[index], command.patch);
      graph = { ...graph, nodes };
    } else {
      const result = patchInTree(tree, key, command.id, command.patch);
      inverse.push({ ...command, patch: result.inverse });
      tree = result.list;
    }
  }
  if (graph && chart.graph) {
    replaceGraph(chart, graph);
  } else {
    const model = chart.tree ?? chart.domFamily;
    if (!model) throw new TypeError('Expected a tree during replay');
    model.restore(tree as Branches);
  }
  return inverse;
}

export function replay(chart: RuntimeChart, undo: boolean) {
  const edits = chart.edits;
  if (!edits || edits.busy || edits.batch) return false;
  const from = undo ? edits.past : edits.future, to = undo ? edits.future : edits.past;
  if (!from.length) return false;
  const commands = from[from.length - 1].slice().reverse();
  let inverse: Command[] = [];
  edits.busy = true;
  try {
    if (commands.every(c => c.type === 'fields')) {
      for (const command of commands) {
        const { id, patch } = command;
        inverse.push({ ...command, patch: inversePatch(resolveRecord(chart, id), patch) });
        chart.updateNode(id, patch);
      }
    } else inverse = replayStructure(chart, commands);
    from.pop();
    to.push(inverse);
  } finally { edits.busy = false; }
  publishChanges(chart, inverse.map(({ change }) => ({ ...change, fields: change.fields?.slice() })), undo ? 'undo' : 'redo');
  return true;
}
