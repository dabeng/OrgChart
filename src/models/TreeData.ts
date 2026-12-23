import type OrgChart = require('../orgchart');

export const isPlainObject = (value: unknown): value is Record<string, unknown> => Object.prototype.toString.call(value) === '[object Object]';

export function isFamilySource(rows: OrgChart.Branches<Record<string, unknown>>): rows is OrgChart.NodeData[][] {
  return Array.isArray(rows[0]);
}

export function childrenOfNode(node: OrgChart.NodeData) {
  const children = node.children ?? [];
  if (isFamilySource(children)) throw new TypeError('Expected a single tree, not family rows');
  return children;
}

export function familyRows(data: OrgChart.Branches<Record<string, unknown>>, level = 1, parentId?: unknown, key = 'id'): OrgChart.NodeData[][] {
  if (!isFamilySource(data)) throw new TypeError('Expected grouped family rows');
  for (const group of data) {
    if (!Array.isArray(group) || !group.length) throw new TypeError('Expected a nonempty family group');
    for (const member of group) {
      if (!isPlainObject(member) || member.hybrid || member.vertical) {
        throw new TypeError('Canvas family groups require ordinary member records');
      }
      member.level = level;
      if (parentId !== undefined) member.parentId = parentId;
      if (member.children?.length) familyRows(member.children, level + 1, member[key], key);
    }
  }
  return data;
}

export function normalizeDatasource(data: OrgChart.DataSource<Record<string, unknown>>, nodeId: string) {
  if (!Array.isArray(data) || isFamilySource(data)) {
    return data;
  }
  if (!data.length) {
    return {};
  }
  type FlatTree = Record<string, unknown> & { children?: FlatTree[] };
  const nodes = new Map<string, FlatTree>();
  const roots: FlatTree[] = [];
  data.forEach(function (row) {
    const id = row && row[nodeId];
    if (!isPlainObject(row) || (typeof id !== 'string' && typeof id !== 'number')
      || id === '' || (typeof id === 'number' && !Number.isFinite(id))) {
      throw new TypeError('Flat datasource rows must have a nonempty string or finite numeric node ID');
    }
    const key = String(id);
    if (nodes.has(key)) {
      throw new Error('Duplicate node ID in flat datasource: ' + key);
    }
    // Flat rows derive children exclusively from parent_id.
    const { children: _children, ...record } = row;
    nodes.set(key, record);
  });
  nodes.forEach(function (node) {
    if (node.parent_id === null || node.parent_id === undefined) {
      roots.push(node);
    } else {
      const parent = nodes.get(String(node.parent_id));
      if (!parent) {
        throw new Error('Missing parent in flat datasource: ' + node.parent_id);
      }
      (parent.children ??= []).push(node);
    }
  });
  if (roots.length !== 1) {
    throw new Error('Flat datasource must contain exactly one root');
  }
  const pending = [roots[0]];
  let visitedCount = 0;
  let node: FlatTree | undefined;
  while ((node = pending.pop()) !== undefined) {
    visitedCount += 1;
    if (node.children) {
      for (const child of node.children) pending.push(child);
    }
  }
  if (visitedCount !== nodes.size) {
    throw new Error('Flat datasource contains a cycle');
  }
  return roots[0];
}

export function treeVisibility() {
  const hiddenPeers = new WeakSet<OrgChart.NodeData>();
  const filtered = new Set<OrgChart.NodeData>();
  const path: OrgChart.NodeData[] = [];
  function transfer(node: OrgChart.NodeData, copy: OrgChart.NodeData) {
    if (hiddenPeers.has(node)) hiddenPeers.add(copy);
    if (filtered.delete(node)) filtered.add(copy);
    const index = path.indexOf(node);
    if (index >= 0) path[index] = copy;
  }
  function filterPeers(parent: OrgChart.NodeData, node: OrgChart.NodeData, hidden: boolean, direction?: 'left' | 'right') {
    const children = childrenOfNode(parent);
    const index = children.indexOf(node);
    children.forEach((peer, i) => {
      if (peer === node || !direction || (direction === 'left' ? i < index : i > index)) {
        if (hidden && peer !== node) hiddenPeers.add(peer);
        else hiddenPeers.delete(peer);
      }
    });
    if (children.some(peer => hiddenPeers.has(peer))) filtered.add(parent);
    else filtered.delete(parent);
  }
  return { path, hiddenPeers, filtered, transfer, filterPeers };
}

export interface TreeViewport {
  visibility: ReturnType<typeof treeVisibility>;
  scale: number;
  x: number;
  y: number;
  selected?: OrgChart.NodeData;
  anchorSelection: boolean;
}

export function cloneDatasource<T>(data: T, states?: WeakMap<OrgChart.NodeData, boolean>, viewport?: TreeViewport): T;
export function cloneDatasource(data: unknown, states?: WeakMap<OrgChart.NodeData, boolean>, viewport?: TreeViewport): unknown {
  if (Array.isArray(data)) {
    return data.map(item => cloneDatasource(item, states, viewport));
  }
  if (!isPlainObject(data)) {
    return data;
  }
  const copy = Object.assign({}, data);
  viewport?.visibility.transfer(data, copy);
  if (viewport && viewport.selected === data) viewport.selected = copy;
  const closed = states?.get(data);
  if (closed !== undefined) states?.set(copy, closed);
  if (Array.isArray(data.children)) {
    copy.children = data.children.map(child => cloneDatasource(child, states, viewport));
  }
  return copy;
}

export type DataBranch = OrgChart.NodeData | DataBranch[];
export interface DataLocation {
  parent: OrgChart.NodeData | null;
  list: DataBranch[] | null;
  index: number;
  outerList: DataBranch[] | null;
  outerIndex: number;
}
export function findDataLocation(datasource: DataBranch, target: OrgChart.NodeData): DataLocation | null {
  const visit = function (data: DataBranch, parent: OrgChart.NodeData | null, list: DataBranch[] | null,
    index: number, outerList: DataBranch[] | null, outerIndex: number): DataLocation | null {
    if (Array.isArray(data)) {
      for (const [itemIndex, item] of data.entries()) {
        const found = visit(item, parent, data, itemIndex, list, index);
        if (found) return found;
      }
    } else if (data === target) {
      return { parent, list, index, outerList, outerIndex };
    } else if (data?.children) {
      return visit(data.children, data, null, -1, null, -1);
    }
    return null;
  };
  return visit(datasource, null, null, -1, null, -1);
}

export function detachFamilyMember(location: DataLocation) {
  const { list, index, outerList, outerIndex, parent } = location;
  if (!list) throw new RangeError('Expected a family member');
  list.splice(index, 1);
  if (!list.length && outerList) outerList.splice(outerIndex, 1);
  if (parent?.children && !parent.children.length) delete parent.children;
}

export function hasHybridNodes(data: DataBranch): boolean {
  if (Array.isArray(data)) {
    return data.some(hasHybridNodes);
  }
  return !!data && (data.hybrid === true || (Array.isArray(data.children) && data.children.some(hasHybridNodes)));
}
