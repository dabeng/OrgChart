import type OrgChart = require('../orgchart');
import { cloneDatasource, detachFamilyMember, familyRows, findDataLocation, isFamilySource, treeVisibility, type DataLocation } from './TreeData';
type Branches = OrgChart.Branches<Record<string, unknown>>;

export function insertFamily(rows: OrgChart.NodeData[][], path: OrgChart.NodeData[], relation: OrgChart.Relation,
  data: Branches, key: string, position?: OrgChart.SiblingPosition) {
  const node = path[path.length - 1];
  const owner = relation === 'children' ? node : path[path.length - 2];
  const siblings = owner ? owner.children ?? [] : rows;
  if (siblings.length && !isFamilySource(siblings)) throw new TypeError('Expected grouped family rows');
  const groups = cloneDatasource(data).map(item => Array.isArray(item) ? item : [item]);
  familyRows(groups, path.length + Number(relation === 'children'), owner?.[key], key);
  const index = position ? siblings.findIndex(group => Array.isArray(group) && group.includes(node)) : siblings.length;
  if (index < 0) throw new RangeError('Expected a family group anchor');
  const next = siblings.length && isFamilySource(siblings) ? siblings : [];
  next.splice(index + Number(position === 'after'), 0, ...groups);
  if (owner) owner.children = next;
  return { owner, groups };
}

export function removeFamilyMember(rows: OrgChart.NodeData[][], member: OrgChart.NodeData) {
  const location = findDataLocation(rows, member);
  if (!location) throw new RangeError('Expected a family member');
  detachFamilyMember(location);
  return location;
}

type Generation = ReturnType<ReturnType<typeof familyVisibility>['generation']>;

export function moveFamilyGroup(from: Generation, to: Generation, target: OrgChart.NodeData,
  position?: OrgChart.SiblingPosition) {
  const [group] = from.groups.splice(from.index, 1);
  if (position) {
    const at = to.index + Number(position === 'after') - Number(from.index < to.index);
    from.groups.splice(at, 0, group);
  } else {
    if (from.parent && !from.groups.length) delete from.parent.children;
    const children = target.children;
    if (children && isFamilySource(children)) children.push(group);
    else target.children = [group];
  }
}

export function familyVisibility(rows: OrgChart.NodeData[][], visibility = treeVisibility()) {
  const { path, hiddenPeers } = visibility;
  function generation(node: OrgChart.NodeData) {
    const location = findDataLocation(rows, node);
    if (!location) throw new RangeError('Expected a family member');
    const groups = location.parent?.children ?? rows;
    if (!isFamilySource(groups)) throw new TypeError('Expected grouped family rows');
    return { groups, index: location.outerIndex, parent: location.parent };
  }
  function top() {
    return path[path.length - 1] ?? rows.find(group => !hiddenPeers.has(group[0]))?.[0] ?? rows[0][0];
  }
  function peers(node: OrgChart.NodeData) {
    const { groups, index } = generation(node);
    return groups.filter((_, i) => i !== index);
  }
  function sideVisible(node: OrgChart.NodeData, left: boolean) {
    const { groups, index } = generation(node);
    const neighbor = groups[index + (left ? -1 : 1)];
    return neighbor && !hiddenPeers.has(neighbor[0]) && !(path.length && groups[index].includes(top()));
  }
  function change(node: OrgChart.NodeData, relation: 'parent' | 'siblings', hide: boolean, direction?: 'left' | 'right') {
    const { groups, index, parent } = generation(node);
    const atTop = path.length > 0 && groups[index].includes(top());
    if (relation === 'parent' && (!parent || hide === atTop)) return;
    if (relation === 'siblings' && hide && atTop) return;
    if (relation === 'siblings' || hide) {
      groups.forEach((group, i) => {
        if (i === index || (direction === 'left' && i > index) || (direction === 'right' && i < index)) return;
        for (const member of group) {
          if (hide) hiddenPeers.add(member);
          else hiddenPeers.delete(member);
        }
      });
    }
    if (relation === 'parent' && hide) {
      path.length = 0;
      path.push(node);
      for (let owner = parent; owner; owner = generation(owner).parent) {
        path.unshift(owner);
        if (generation(owner).parent) for (const group of peers(owner)) for (const peer of group) hiddenPeers.add(peer);
      }
    } else if (!hide && atTop) {
      path.pop();
      if (path.length === 1) path.length = 0;
    }
  }
  function removed(member: OrgChart.NodeData, location: DataLocation) {
    if (path.includes(member)) path.length = 0;
    const remaining = location.parent ? location.parent.children : rows;
    if (remaining?.length && isFamilySource(remaining) && remaining.every(group => hiddenPeers.has(group[0]))) {
      for (const group of remaining) for (const peer of group) hiddenPeers.delete(peer);
    }
  }
  return { visibility, generation, top, peers, sideVisible, change, removed };
}
