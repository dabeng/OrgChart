import type OrgChart = require('../orgchart');
import { isPlainObject } from './TreeData';

export interface GraphVertex {
  data: OrgChart.GraphData['nodes'][number];
  parents: Set<GraphVertex>;
  children: Map<GraphVertex, OrgChart.GraphEdge>;
  rank: number;
  collapsed: boolean;
}
export interface GraphModel {
  data: OrgChart.GraphData;
  byId: Map<string, GraphVertex>;
  order: GraphVertex[];
  highlight?: (vertex?: GraphVertex) => void;
  refresh?: () => void;
  dispose?: () => void;
}

export function makeGraph(data: OrgChart.DataSource, opts: OrgChart.ChartOptions & { nodeId: string; visibleLevel: number }): GraphModel | undefined {
  const format = opts.dataFormat ?? 'auto';
  if (format === 'tree') return;
  if (format !== 'auto' && format !== 'graph') throw new TypeError('dataFormat must be auto, tree or graph');
  if (format === 'auto' && (!isPlainObject(data) || !('nodes' in data && 'edges' in data) || 'children' in data
    || (opts.nodeId !== 'nodes' && opts.nodeId !== 'edges' && opts.nodeId in data))) return;
  if (opts.edgeTypes !== undefined) {
    if (!isPlainObject(opts.edgeTypes)) throw new TypeError('edgeTypes must be a mapping of relationship types');
    for (const [kind, style] of Object.entries(opts.edgeTypes)) {
      if (!isPlainObject(style) || (style.label !== undefined && typeof style.label !== 'string')
        || (style.lineStyle !== undefined && style.lineStyle !== 'solid' && style.lineStyle !== 'dashed')) {
        throw new TypeError(`Invalid edgeTypes entry: ${kind}; expected a label and/or a solid or dashed lineStyle`);
      }
    }
  }
  if (opts.direction !== 't2b' || opts.compact || opts.verticalLevel || opts.draggable || opts.sortableSiblings) {
    throw new Error('Graph mode uses a top-down layout without tree drag or sibling sorting');
  }
  const graph = indexGraph(data, opts.nodeId, opts.visibleLevel);
  if (opts.graphDraggable || opts.graphClipboard) {
    for (const [id, vertex] of graph.byId) {
      const position = vertex.data.graphPosition;
      if (position === undefined) continue;
      if (!isPlainObject(position) || !Number.isFinite(position.x) || !Number.isFinite(position.y) ||
        position.x < 0 || position.y < 0) {
        throw new TypeError(`Invalid graphPosition for ${id}; expected nonnegative finite x and y coordinates`);
      }
      vertex.data.graphPosition = { x: Math.round(position.x), y: Math.round(position.y) };
    }
  }
  return graph;
}

export function indexGraph(data: unknown, nodeId: string, visibleLevel = Infinity): GraphModel {
  if (!isPlainObject(data) || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw new TypeError('Graph data requires nodes and edges arrays');
  const graph: GraphModel = { data: { nodes: [], edges: [] }, byId: new Map(), order: [] };
  const validId = (id: unknown): id is OrgChart.Id => typeof id === 'string' ? id.length > 0 : typeof id === 'number' && Number.isFinite(id);
  for (const item of data.nodes) {
    if (!isPlainObject(item) || !validId(item[nodeId])) throw new TypeError('Graph nodes require a nonempty string or finite numeric ID');
    if ('children' in item || 'parent_id' in item) throw new Error('Graph nodes use edges, not children or parent_id');
    const id = String(item[nodeId]);
    if (graph.byId.has(id)) throw new Error('Duplicate graph node ID: ' + id);
    const record = { ...item };
    graph.data.nodes.push(record);
    graph.byId.set(id, { data: record, parents: new Set(), children: new Map(), rank: 0, collapsed: item.collapsed === true });
  }
  for (const edge of data.edges) {
    if (!isPlainObject(edge) || !validId(edge.from) || !validId(edge.to)) throw new TypeError('Graph edges require from and to node IDs');
    const from = graph.byId.get(String(edge.from)), to = graph.byId.get(String(edge.to));
    if (!from || !to) throw new Error(`Unknown graph edge endpoint: ${edge.from} -> ${edge.to}`);
    if (from.children.has(to)) throw new Error(`Duplicate graph edge: ${edge.from} -> ${edge.to}`);
    if (edge.kind !== undefined && typeof edge.kind !== 'string') throw new TypeError('Graph edge kind must be a string');
    const record: OrgChart.GraphEdge = { ...edge, from: edge.from, to: edge.to };
    from.children.set(to, record);
    to.parents.add(from);
    graph.data.edges.push(record);
  }
  // Longest-path rank: a card is below every parent, including parents reached on a deeper path.
  const remaining = new Map<GraphVertex, number>();
  for (const v of graph.byId.values()) {
    remaining.set(v, v.parents.size);
    if (!v.parents.size) graph.order.push(v);
  }
  for (let i = 0; i < graph.order.length; i++) {
    const v = graph.order[i];
    for (const child of v.children.keys()) {
      child.rank = Math.max(child.rank, v.rank + 1);
      const n = remaining.get(child)! - 1;
      remaining.set(child, n);
      if (!n) graph.order.push(child);
    }
  }
  if (graph.order.length !== graph.byId.size) throw new Error('Graph contains a reporting cycle');
  for (const v of graph.order) if (v.rank + 1 >= visibleLevel) v.collapsed = true;
  return graph;
}

export function compareGraphs(before: OrgChart.GraphData, after: OrgChart.GraphData,
  { nodeId = 'id', nodeTitle = 'name' }: OrgChart.ReviewOptions = {}): OrgChart.GraphDiff {
  const old = indexGraph(before, nodeId), next = indexGraph(after, nodeId);
  const name = (vertex: GraphVertex | undefined, id: string) => {
    if (!vertex) return undefined;
    const value = vertex.data[nodeTitle];
    if (value !== undefined && typeof value !== 'string') throw new TypeError(`Expected a string ${nodeTitle} on node ${id}`);
    return value ?? id;
  };
  const nodes: OrgChart.NodeDifference[] = [];
  for (const id of new Set([...old.byId.keys(), ...next.byId.keys()])) {
    const before = name(old.byId.get(id), id), after = name(next.byId.get(id), id);
    nodes.push({ id, before, after, status: before === undefined ? 'added' : after === undefined ? 'removed'
      : before !== after ? 'renamed' : 'unchanged' });
  }
  const lookup = (graph: GraphModel, edge: OrgChart.GraphEdge) => {
    const to = graph.byId.get(String(edge.to));
    return to && graph.byId.get(String(edge.from))?.children.get(to);
  };
  const edges: OrgChart.GraphDiff['edges'] = { started: [], ended: [], changed: [], continuing: [] };
  for (const edge of old.data.edges) if (!lookup(next, edge)) edges.ended.push(edge);
  for (const edge of next.data.edges) {
    const previous = lookup(old, edge);
    if (!previous) edges.started.push(edge);
    else if (previous.kind !== edge.kind) edges.changed.push({ before: previous, after: edge });
    else edges.continuing.push(edge);
  }
  return { nodes, edges };
}

export function graphVertex(graph: GraphModel, id: OrgChart.Id) {
  const vertex = graph.byId.get(String(id));
  if (!vertex) throw new RangeError(`Node ID not found: ${id}`);
  return vertex;
}

export function graphRelations(v: GraphVertex, relation: OrgChart.Relation) {
  if (relation === 'parent') return Array.from(v.parents);
  if (relation === 'children') return Array.from(v.children.keys());
  return Array.from(new Set(Array.from(v.parents).flatMap(p => Array.from(p.children.keys())).filter(s => s !== v)));
}
