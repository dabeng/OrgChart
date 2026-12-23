import type OrgChart = require('../orgchart');
import { applyPatch, inversePatch } from '../core/Changes';

type Graph = OrgChart.GraphData;
type Entries<T> = { index: number; item: T }[];

export interface GraphDelta {
  remove: string[];
  nodes: Entries<Graph['nodes'][number]>;
  edges: Entries<OrgChart.GraphEdge>;
  positions: { id: string; patch: OrgChart.NodePatch }[];
}

// Clipboard edits only add/remove vertices and their incident edges. Placement
// can also pin previously automatic positions on the surviving vertices.
export function graphDelta(current: Graph, desired: Graph, key: string): GraphDelta {
  const live = new Map(current.nodes.map(node => [String(node[key]), node]));
  const added = new Set<string>();
  const result: GraphDelta = { remove: [], nodes: [], edges: [], positions: [] };
  desired.nodes.forEach((node, index) => {
    const id = String(node[key]);
    const other = live.get(id);
    if (!other) {
      added.add(id);
      result.nodes.push({ index, item: node });
      return;
    }
    live.delete(id);
    const a = node.graphPosition, b = other.graphPosition;
    if (a?.x !== b?.x || a?.y !== b?.y || ('graphPosition' in node) !== ('graphPosition' in other)) {
      result.positions.push({ id, patch: inversePatch(node, { graphPosition: undefined }) });
    }
  });
  result.remove = [...live.keys()];
  desired.edges.forEach((item, index) => {
    if (added.has(String(item.from)) || added.has(String(item.to))) result.edges.push({ index, item });
  });
  return result;
}

function merge<T>(existing: T[], inserted: Entries<T>) {
  const result: T[] = [];
  let cursor = 0;
  for (const { index, item } of inserted) {
    while (result.length < index && cursor < existing.length) result.push(existing[cursor++]);
    if (result.length !== index) throw new RangeError('Invalid graph edit location');
    result.push(item);
  }
  while (cursor < existing.length) result.push(existing[cursor++]);
  return result;
}

export function applyGraphDelta(current: Graph, delta: GraphDelta, key: string): Graph {
  const removed = new Set(delta.remove);
  const positions = new Map(delta.positions.map(({ id, patch }) => [id, patch]));
  const nodes = current.nodes.filter(node => !removed.has(String(node[key]))).map(node => {
    const patch = positions.get(String(node[key]));
    if (!patch) return node;
    const next = { ...node };
    applyPatch(next, patch);
    return next;
  });
  const edges = current.edges.filter(edge => !removed.has(String(edge.from)) && !removed.has(String(edge.to)));
  return { nodes: merge(nodes, delta.nodes), edges: merge(edges, delta.edges) };
}
