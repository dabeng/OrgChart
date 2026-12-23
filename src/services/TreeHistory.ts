import type OrgChart = require('../orgchart');
import type { RuntimeChart } from '../core/ChartState';
import { applyPatch, inversePatch } from '../core/Changes';
import { cloneDatasource, type DataBranch } from '../models/TreeData';

type Path = number[];
type Node = OrgChart.NodeData;
export type TreeDelta =
  | { op: 'splice'; path: Path; count: number; items: DataBranch[] }
  | { op: 'move'; from: Path; to: Path }
  | { op: 'unwrap'; path: Path; child: Path }
  | { op: 'wrap'; path: Path; child: Path; shell: Node };

// A virtual list puts the ordinary root and grouped rows in the same address space.
export function roots(data: RuntimeChart['datasource']): DataBranch[] {
  return Array.isArray(data) ? data : [data];
}

function children(value: DataBranch): DataBranch[] {
  return Array.isArray(value) ? value : value.children ?? [];
}

function listAt(list: DataBranch[], path: Path) {
  for (const index of path) list = children(list[index]);
  return list;
}

function at(list: DataBranch[], path: Path) {
  return listAt(list, path.slice(0, -1))[path[path.length - 1]];
}

function rewrite(list: DataBranch[], path: Path, count: number, items: DataBranch[], depth = 0): DataBranch[] {
  const index = path[depth];
  if (depth === path.length - 1) {
    if (index < 0 || index + count > list.length) throw new RangeError('Invalid edit location');
    return list.slice(0, index).concat(items, list.slice(index + count));
  }
  const copy = list.slice();
  const current = list[index];
  const next = rewrite(children(current), path, count, items, depth + 1);
  if (Array.isArray(current)) copy[index] = next;
  else {
    const node = { ...current };
    if (next.length) node.children = next as Node['children'];
    else delete node.children;
    copy[index] = node;
  }
  return copy;
}

function findPath(list: DataBranch[], match: (node: Node) => boolean): Path {
  const path: Path = [];
  function visit(rows: DataBranch[]): boolean {
    for (let i = 0; i < rows.length; i++) {
      const item = rows[i];
      path.push(i);
      if (Array.isArray(item) ? visit(item) : match(item) || (item.children && visit(item.children))) return true;
      path.pop();
    }
    return false;
  }
  if (!visit(list)) throw new RangeError('Cannot locate history target');
  return path;
}

export function patchInTree(list: DataBranch[], key: string, id: OrgChart.Id, patch: OrgChart.NodePatch) {
  const path = findPath(list, node => String(node[key]) === String(id));
  const current = at(list, path);
  if (Array.isArray(current)) throw new TypeError('Expected a node');
  return { list: rewrite(list, path, 1, [applyPatch({ ...current }, patch)]), inverse: inversePatch(current, patch) };
}

export function applyTreeDelta(list: DataBranch[], delta: TreeDelta): { list: DataBranch[]; inverse: TreeDelta } {
  if (delta.op === 'move') {
    const { from, to } = delta;
    const unit = at(list, from);
    return { list: rewrite(rewrite(list, from, 1, []), to, 0, [unit]), inverse: { op: 'move', from: to, to: from } };
  }
  const { path } = delta;
  if (delta.op === 'splice') {
    const index = path[path.length - 1];
    const removed = listAt(list, path.slice(0, -1)).slice(index, index + delta.count);
    return {
      list: rewrite(list, path, delta.count, delta.items),
      inverse: { op: 'splice', path, count: delta.items.length, items: cloneDatasource(removed) }
    };
  }
  const { child } = delta;
  const current = at(list, path);
  if (delta.op === 'unwrap') {
    const promoted = at([current], child);
    // Retain the new parent and siblings only, never the promoted subtree.
    const shell = rewrite([current], child, 1, [{}])[0];
    if (Array.isArray(shell)) throw new TypeError('Expected a parent record');
    return { list: rewrite(list, path, 1, [promoted]), inverse: { op: 'wrap', path, child, shell: cloneDatasource(shell) } };
  }
  const wrapped = rewrite([delta.shell], child, 1, [current]);
  return { list: rewrite(list, path, 1, wrapped), inverse: { op: 'unwrap', path, child } };
}

export type TreeAction = 'children' | 'siblings' | 'parent' | 'remove' | 'move';

export function captureTreeEdit(chart: RuntimeChart, action: TreeAction, target: OrgChart.Id | Node,
  position?: OrgChart.SiblingPosition) {
  const list = roots(chart.datasource);
  const grouped = Array.isArray(chart.datasource);
  const model = chart.tree ?? chart.domFamily;
  let node: Node;
  let path: Path;
  if (typeof target === 'object') {
    node = target;
    path = findPath(list, item => item === node);
  } else {
    if (!model) throw new Error('Tree history requires a tree');
    const chain = model.locate(target);
    node = chain[chain.length - 1];
    if (grouped) path = findPath(list, item => item === node);
    else {
      path = [0];
      for (let i = 1; i < chain.length; i++) path.push(children(chain[i - 1]).indexOf(chain[i]));
    }
  }
  const unit = grouped ? path.slice(0, -1) : path;
  if (action === 'move') return (): TreeDelta | undefined => {
    const moved = findPath(roots(chart.datasource), item => item === node);
    const from = grouped ? moved.slice(0, -1) : moved;
    if (from.length === unit.length && from.every((index, i) => index === unit[i])) return;
    return { op: 'move', from, to: unit };
  };
  if (action === 'remove') {
    const single = grouped && listAt(list, unit).length === 1;
    const slot = single ? unit : path;
    const items = cloneDatasource([at(list, slot)]);
    return (): TreeDelta => ({ op: 'splice', path: slot, count: 0, items });
  }
  if (action === 'parent' || (action === 'siblings' && !grouped && path.length === 1)) {
    return (): TreeDelta | undefined => {
      const wrapper = at(roots(chart.datasource), path);
      if (wrapper === node) return;
      const child = findPath(children(wrapper), item => item === node);
      return { op: 'unwrap', path, child: [0, ...child] };
    };
  }
  const owner = action === 'children' ? path : unit.slice(0, -1);
  const length = listAt(list, owner).length;
  const index = position ? unit[unit.length - 1] + Number(position === 'after') : length;
  return (): TreeDelta | undefined => {
    const count = listAt(roots(chart.datasource), owner).length - length;
    if (count > 0) return { op: 'splice', path: [...owner, index], count, items: [] };
    return;
  };
}
