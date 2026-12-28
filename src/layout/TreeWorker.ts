import { computeLayout, type LayoutNode, type LayoutBox, type LayoutMetrics, type LayoutInput, type LayoutScene } from './LayoutEngine';
import type { WorkerScheduler } from './WorkerScheduler';
import { familyColumns } from '../models/LayoutRules';
import type { FamilyMember, LayoutJobs, TreeBranch } from './LayoutJob';

function measureFamily(data: LayoutJobs['family'], measure: typeof computeLayout,
  columns: typeof familyColumns) {
  const root = data.groups[0][0];
  const members = new Map<LayoutNode, LayoutBox>();
  const links: LayoutScene['links'] = [];
  const scene = { metrics: data.metrics, members, links, invalidateIndex() {} } as LayoutScene;
  const box = measure(scene, {
    root, family: data.groups, groupsView: { top: () => root, generation: () => ({ groups: data.groups, index: 0 }) },
    options: { visibleLevel: Infinity }, visibility: { filtered: new Set(), hiddenPeers: new WeakSet(), path: [] },
    compactAt: node => !!node.compact, isClosed: node => !!node.collapsed,
    compactColumns: () => 1, isFamilySource: (rows): rows is LayoutNode[][] => Array.isArray(rows[0]),
    childrenOfNode: () => [], familyColumns: columns
  });
  for (const item of members.values()) delete item.node.children;
  return { box, members: [...members.values()], links };
}

export function startFamilyWorker(scheduler: WorkerScheduler, scene: LayoutScene, groups: LayoutNode[][],
  compactAt: LayoutInput['compactAt'], closed: LayoutInput['isClosed'], verticalLevel: number | undefined,
  current: () => boolean, done: (box?: LayoutBox, error?: unknown) => void, include?: LayoutInput['include']) {
  const records: LayoutNode[] = [];
  function pack(rows: LayoutNode[][], level: number, parent?: FamilyMember, owner?: LayoutNode): FamilyMember[][] {
    return rows.map(group => (include ? group.filter(include) : group).map(node => {
      const vertical = !!(parent?.vertical || node.hybrid || node.vertical || (verticalLevel && level + 1 >= verticalLevel));
      const compact = !vertical && compactAt(node, level, !!parent?.compact, owner);
      const result: FamilyMember = { id: records.push(node) - 1, vertical, compact, outsider: !!node.outsider,
        collapsed: closed(node, level, compact) };
      if (!result.collapsed && node.children?.length && Array.isArray(node.children[0])) {
        result.children = pack(node.children as LayoutNode[][], level + 1, result, node);
      }
      return result;
    })).filter(group => group.length);
  }
  const input = { groups: pack(groups, 1), metrics: scene.metrics };
  if (!input.groups.length) return done();
  const code = `self.onmessage=e=>self.postMessage((${measureFamily})(e.data,${computeLayout},${familyColumns}))`;
  scheduler.run<typeof input, ReturnType<typeof measureFamily>>(code, input, (result, error) => {
    if (!result || !current()) return done(undefined, error);
    result.box.node = records[Number(result.box.node.id)];
    scene.invalidateIndex();
    scene.members.clear();
    for (const item of result.members) {
      item.node = records[Number(item.node.id)];
      scene.members.set(item.node, item);
    }
    scene.links.length = 0;
    for (const link of result.links) scene.links.push(link);
    done(result.box);
  });
}

// This function is serialized into a dedicated worker; keep its inputs self-contained.
function measurePackedTree(data: LayoutJobs['tree'], measure: typeof computeLayout) {
  const runs = new WeakSet<LayoutNode>();
  function expand(branch: TreeBranch): LayoutNode {
    const node: LayoutNode = { compact: branch.compact, vertical: branch.vertical, collapsed: branch.closed };
    if (branch.count) {
      node.children = new Array<LayoutNode>(branch.count);
      runs.add(node);
    } else if (branch.children) node.children = branch.children.map(expand);
    return node;
  }
  const root = expand(data.root);
  const scene = { metrics: data.metrics, leafGroups: runs, invalidateIndex() {} } as LayoutScene;
  const box = measure(scene, {
    root, options: { visibleLevel: Infinity }, visibility: { filtered: new Set(), hiddenPeers: new WeakSet(), path: [] },
    compactAt: node => !!node.compact, isClosed: node => !!node.collapsed,
    compactColumns: n => Math.floor(Math.sqrt(n + 1)), isFamilySource: (rows): rows is LayoutNode[][] => Array.isArray(rows[0]),
    childrenOfNode: () => [], familyColumns: () => 1
  });
  function strip(item: LayoutBox) {
    item.node = {};
    delete item.leaves;
    delete item.parent;
    item.children.forEach(strip);
  }
  strip(box);
  return box;
}

export function startTreeWorker(scheduler: WorkerScheduler, metrics: LayoutMetrics, root: LayoutNode,
  compactAt: LayoutInput['compactAt'], closed: LayoutInput['isClosed'], verticalLevel: number | undefined,
  done: (box?: LayoutBox, error?: unknown) => void, include?: LayoutInput['include']) {
  const subsets = include && new WeakMap<LayoutNode, LayoutNode[]>();
  function pack(node: LayoutNode, level: number, parent?: TreeBranch, owner?: LayoutNode): TreeBranch {
    const vertical = !!(parent?.vertical || node.hybrid || node.vertical || (verticalLevel && level + 1 >= verticalLevel));
    const compact = !vertical && compactAt(node, level, !!parent?.compact, owner);
    const result: TreeBranch = { vertical, compact, closed: closed(node, level, compact) };
    const children = include && !result.closed ? (node.children as LayoutNode[] | undefined)?.filter(include) : node.children;
    if (children && subsets) subsets.set(node, children as LayoutNode[]);
    if (!result.closed && children?.length) {
      if (children.every(child => !Array.isArray(child) && !child.children?.length)) result.count = children.length;
      else result.children = children.map(child => {
        if (Array.isArray(child)) throw new TypeError('Expected ordinary tree children');
        return pack(child, level + 1, result, node);
      });
    }
    return result;
  }
  function attach(box: LayoutBox, node: LayoutNode, parent?: LayoutBox) {
    box.node = node;
    box.parent = parent;
    if (box.closed || !node.children?.length) return;
    const children = subsets?.get(node) ?? node.children as LayoutNode[];
    if (!box.children.length) box.leaves = children;
    else box.children.forEach((child, i) => attach(child, children[i], box));
  }
  const input = { metrics, root: pack(root, 1) };
  const code = `self.onmessage=e=>self.postMessage((${measurePackedTree})(e.data,${computeLayout}))`;
  scheduler.run<typeof input, LayoutBox>(code, input, (box, error) => {
    if (box) attach(box, root);
    done(box, error);
  });
}
