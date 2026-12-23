import type OrgChart = require('../orgchart');
import { familyVisibility, insertFamily, moveFamilyGroup, removeFamilyMember } from './FamilyModel';
import {
  childrenOfNode, cloneDatasource, familyRows, findDataLocation, isFamilySource,
  type treeVisibility
} from './TreeData';

type Branches = OrgChart.Branches<Record<string, unknown>>;
interface TreeSource {
  readonly nodeId: string;
  readonly visibleLevel: number;
  readonly copyOnWrite: boolean;
  root(): OrgChart.NodeData;
  replaceRoot(data: OrgChart.NodeData): void;
  applyPatch(node: OrgChart.NodeData, patch: OrgChart.NodePatch): OrgChart.NodeData;
  changed(copies: Map<OrgChart.NodeData, OrgChart.NodeData>, removed?: OrgChart.NodeData, newRoot?: boolean): void;
  childrenChanged(node: OrgChart.NodeData): void;
  emptied(): void;
}

export function createTreeModel(source: TreeSource, collapsed = new WeakMap<OrgChart.NodeData, boolean>(), family?: OrgChart.NodeData[][], visibility?: ReturnType<typeof treeVisibility>) {
  const paths = new Map<string, OrgChart.NodeData[]>();
  const blockSize = 256;
  type LeafRange = { min: string; max: string };
  const ranges = new WeakMap<OrgChart.NodeData[], (LeafRange | null)[]>();
  const groupsView = family && familyVisibility(family, visibility);

  function root() {
    if (family) return family[0][0];
    return source.root();
  }

  function replaceRoot(data: OrgChart.NodeData) {
    paths.clear();
    source.replaceRoot(data);
  }

  function locate(id: OrgChart.Id | OrgChart.NodeData) {
    const key = String(id);
    const cached = typeof id !== 'object' && paths.get(key);
    if (cached) return cached;
    const path: OrgChart.NodeData[] = [];
    const field = source.nodeId;
    // Only completed leaf blocks can be skipped. Copy-on-write edits replace the
    // affected child arrays, so unchanged branches retain their summaries.
    function scan(children: OrgChart.NodeData[]): boolean {
      let blocks = ranges.get(children);
      if (!blocks) ranges.set(children, blocks = []);
      for (let start = 0; start < children.length; start += blockSize) {
        const index = start / blockSize;
        const range = blocks[index];
        if (range && (key < range.min || key > range.max)) continue;
        const end = Math.min(start + blockSize, children.length);
        let min: string | undefined, max = '', leafOnly = range === undefined;
        for (let i = start; i < end; i++) {
          const child = children[i];
          if (child.children?.length) {
            leafOnly = false;
            if (visit(child)) return true;
            continue;
          }
          const value = child[field];
          if (value == null) continue;
          const id = String(value);
          if (id === key) {
            path.push(child);
            return true;
          }
          if (leafOnly) {
            if (min === undefined || id < min) min = id;
            if (id > max) max = id;
          }
        }
        if (range === undefined) blocks[index] = leafOnly && min !== undefined ? { min, max } : null;
      }
      return false;
    }
    function visit(node: OrgChart.NodeData): boolean {
      path.push(node);
      const value = node[field];
      if (typeof id === 'object' ? node === id : value != null && String(value) === key) return true;
      if (node.children?.length) {
        const children = family ? node.children.flat() : childrenOfNode(node);
        if (!family && typeof id !== 'object' && source.copyOnWrite && children.length >= blockSize ? scan(children) : children.some(visit)) return true;
      }
      path.pop();
      return false;
    }
    if (!(family ? family.some(group => group.some(visit)) : visit(root()))) throw new RangeError(`Node ID not found: ${key}`);
    // In-place edits can invalidate cached paths.
    if (source.copyOnWrite && typeof id !== 'object') {
      if (paths.size >= 512) paths.clear();
      paths.set(key, path);
    }
    return path;
  }

  function related(id: OrgChart.Id, relation: OrgChart.Relation) {
    const path = locate(id);
    const node = path[path.length - 1], parent = path[path.length - 2];
    if (relation === 'parent') return parent ? [parent] : [];
    if (family) {
      if (relation === 'children') return node.children?.flat() ?? [];
      const groups = parent ? parent.children : family;
      return groups?.flat().filter(peer => peer !== node) ?? [];
    }
    if (relation === 'children') return childrenOfNode(node);
    return parent ? childrenOfNode(parent).filter(child => child !== node) : [];
  }

  function isClosed(node: OrgChart.NodeData, level: number, compact = false) {
    return collapsed.get(node) ?? (compact || node.collapsed === true || level >= source.visibleLevel);
  }

  // Owned records retain identity. Borrowed input is never mutated.
  type Target = OrgChart.NodeData | OrgChart.Id;
  function change(target: Target, mutate: (draft: OrgChart.NodeData) => void) {
    const path = locate(target);
    const node = path[path.length - 1];
    if (!source.copyOnWrite) {
      mutate(node);
      return node;
    }
    const draft = { ...node };
    mutate(draft);
    commit(path, draft);
    return draft;
  }

  function commit(path: OrgChart.NodeData[], replacement?: OrgChart.NodeData) {
    const target = path[path.length - 1];
    if (!replacement && target === root()) {
      source.emptied();
      return;
    }
    const copies = new Map<OrgChart.NodeData, OrgChart.NodeData>();
    if (replacement) copies.set(target, replacement);
    for (let i = path.length - 2; i >= 0; i--) {
      const parent = path[i], child = path[i + 1];
      const next = childrenOfNode(parent).slice();
      const index = next.indexOf(child);
      const updated = copies.get(child);
      const copy = { ...parent };
      copy.children = next;
      if (updated) next[index] = updated;
      else detach(copy, child);
      copies.set(parent, copy);
    }
    publish(copies, replacement ? undefined : target);
  }

  function publish(copies: Map<OrgChart.NodeData, OrgChart.NodeData>, removed?: OrgChart.NodeData) {
    for (const [node, copy] of copies) {
      const closed = collapsed.get(node);
      if (closed !== undefined) collapsed.set(copy, closed);
    }
    replaceRoot(copies.get(root())!);
    source.changed(copies, removed);
  }

  function planFamilyMove(node: OrgChart.NodeData, target: OrgChart.NodeData, position?: OrgChart.SiblingPosition) {
    if (!groupsView || !family) return;
    const from = groupsView.generation(node);
    const group = from.groups[from.index];
    const { path, hiddenPeers } = groupsView.visibility;
    if (group.includes(path[path.length - 1]) || findDataLocation(group, target)) return;
    const to = groupsView.generation(target);
    if (position ? from.groups !== to.groups : from.parent === target) return;
    const commit = () => {
      if (from.groups[from.index] !== group || !to.groups[to.index]?.includes(target)
        || !findDataLocation(family, target) || findDataLocation(group, target)) return;
      moveFamilyGroup(from, to, target, position);
      if (!position) {
        collapsed.set(target, false);
        if (from.groups.every(row => hiddenPeers.has(row[0]))) {
          for (const row of from.groups) for (const member of row) hiddenPeers.delete(member);
        }
        for (const member of group) delete member.parentId;
        familyRows([group], Number(target.level) + 1, target[source.nodeId], source.nodeId);
        if (from.parent) source.childrenChanged(from.parent);
        source.childrenChanged(target);
      }
      paths.clear();
      return true;
    };
    return { group, parent: from.parent, commit };
  }

  function move(from: OrgChart.NodeData[], to: OrgChart.NodeData[], position?: OrgChart.SiblingPosition) {
    const node = from[from.length - 1], parent = from[from.length - 2];
    const target = to[to.length - 1];
    if (!parent || to.includes(node) || from[0] !== root() || to[0] !== root()) return;
    if (position && parent !== to[to.length - 2]) return;
    if (!source.copyOnWrite) {
      detach(parent, node);
      insertChildren(position ? parent : target, [node], target, position);
      if (!position) node.parentId = target[source.nodeId];
      return;
    }
    const copies = new Map<OrgChart.NodeData, OrgChart.NodeData>();
    function draft(path: OrgChart.NodeData[], count: number) {
      let previous: OrgChart.NodeData | undefined;
      for (let i = 0; i < count; i++) {
        const original = path[i];
        let copy = copies.get(original);
        if (!copy) {
          copy = { ...original, children: childrenOfNode(original).slice() };
          copies.set(original, copy);
          if (previous) {
            const children = childrenOfNode(previous);
            children[children.indexOf(original)] = copy;
          }
        }
        previous = copy;
      }
      return copies.get(path[count - 1])!;
    }
    const origin = draft(from, from.length - 1);
    const destination = position ? origin : draft(to, to.length);
    detach(origin, node);
    insertChildren(destination, [node], target, position);
    publish(copies);
  }

  function update(target: Target, patch: OrgChart.NodePatch) {
    return change(target, draft => source.applyPatch(draft, patch));
  }

  function insertChildren(draft: OrgChart.NodeData, entries: Branches, anchor?: OrgChart.NodeData, position?: OrgChart.SiblingPosition) {
    if (isFamilySource(entries) || entries.some(Array.isArray)) throw new TypeError('Expected an array of child nodes');
    if (!entries.length) return;
    const children = childrenOfNode(draft);
    const index = anchor && position ? children.indexOf(anchor) + Number(position === 'after') : children.length;
    draft.children = [...children.slice(0, index), ...entries, ...children.slice(index)];
  }

  function wrapRoot(parent: OrgChart.NodeData, siblings: Branches = []) {
    if (isFamilySource(siblings) || siblings.some(Array.isArray)) throw new TypeError('Expected an array of sibling nodes');
    const children = siblings.slice();
    children.splice(Math.ceil(children.length / 2), 0, root());
    parent.children = children;
    replaceRoot(parent);
    source.changed(new Map(), undefined, true);
  }

  function insert(id: Target, relation: OrgChart.Relation, data: OrgChart.NodeData | Branches, position?: OrgChart.SiblingPosition) {
    const path = locate(id);
    const node = path[path.length - 1];
    if (position !== undefined && (position !== 'before' && position !== 'after' || !Array.isArray(data))) {
      throw new TypeError('Expected addSiblings(anchor, nodes, "before" or "after")');
    }
    if (relation === 'parent' && !Array.isArray(data) && (family || node !== root())) {
      const wrapper = cloneDatasource(data);
      wrapper.children = family ? [[node]] : [node];
      if (family) {
        const location = findDataLocation(family, node);
        if (!location?.list) throw new RangeError('Missing parent slot');
        familyRows([[wrapper]], path.length, location.parent?.[source.nodeId], source.nodeId);
        location.list[location.index] = wrapper;
        paths.clear();
        source.childrenChanged(node);
      } else if (source.copyOnWrite) {
        const owner = path[path.length - 2];
        const children = childrenOfNode(owner).slice();
        children[children.indexOf(node)] = wrapper;
        commit(path.slice(0, -1), { ...owner, children });
        source.childrenChanged(node);
      } else {
        const siblings = childrenOfNode(path[path.length - 2]);
        siblings[siblings.indexOf(node)] = wrapper;
        node.parentId = wrapper[source.nodeId];
      }
      return wrapper;
    }
    if (family) {
      if (!Array.isArray(data)) throw new TypeError('Expected grouped family rows');
      if (!data.length) return;
      const { owner, groups } = insertFamily(family, path, relation, data, source.nodeId, position);
      if (owner) source.childrenChanged(owner);
      paths.clear();
      return groups;
    }
    if (!Array.isArray(data)) {
      if (node !== root()) throw new RangeError('Expected a parent record for the root');
      const parent = cloneDatasource(data);
      wrapRoot(parent, relation === 'siblings' ? parent.children : undefined);
      if (!source.copyOnWrite) node.parentId = parent[source.nodeId];
      return parent;
    }
    const entries = cloneDatasource(data);
    if (relation === 'children') {
      change(id, draft => insertChildren(draft, entries));
      return entries;
    }
    const parent = path[path.length - 2];
    if (!parent) throw new RangeError('Sibling insertion requires a parent');
    if (isFamilySource(data) || data.some(Array.isArray)) throw new TypeError('Expected an array of sibling nodes');
    if (!data.length) return;
    const draft = source.copyOnWrite ? { ...parent, children: childrenOfNode(parent).slice() } : parent;
    insertChildren(draft, entries, node, position);
    if (source.copyOnWrite) commit(path.slice(0, -1), draft);
    return entries;
  }

  function detach(parent: OrgChart.NodeData, target: OrgChart.NodeData) {
    const children = childrenOfNode(parent);
    const index = children.indexOf(target);
    if (index < 0) throw new RangeError('Node is not a child of this parent');
    children.splice(index, 1);
    if (!children.length) delete parent.children;
  }

  function remove(target: Target) {
    if (family) {
      const path = typeof target === 'object' ? [target] : locate(target);
      const member = path[path.length - 1];
      const location = removeFamilyMember(family, member);
      if (location.parent) source.childrenChanged(location.parent);
      groupsView?.removed(member, location);
      paths.clear();
      if (!family.length) return source.emptied();
      source.changed(new Map(), member);
      return;
    }
    const path = locate(target);
    if (source.copyOnWrite) return commit(path);
    const parent = path[path.length - 2];
    if (parent) detach(parent, path[path.length - 1]);
    else source.emptied();
  }

  function restore(rows: OrgChart.NodeData[] | OrgChart.NodeData[][]) {
    paths.clear();
    if (family && isFamilySource(rows)) {
      family.length = 0;
      for (const group of rows) family.push(group);
      familyRows(family, 1, undefined, source.nodeId);
    } else if (!family && !isFamilySource(rows) && rows.length === 1) replaceRoot(rows[0]);
    else throw new TypeError('History tree shape mismatch');
  }

  return { root, family, groupsView, planFamilyMove, replaceRoot, restore, locate, related, collapsed, isClosed, update, insert, remove, move };
}
