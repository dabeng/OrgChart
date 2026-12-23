import type OrgChart = require('../orgchart');
import { isFamilySource } from './TreeData';

export type CanvasRecord = OrgChart.HierarchyNode<Record<string, unknown>>;
export type CanvasRow = Record<string, unknown> & { id: OrgChart.Id; parent_id: OrgChart.Id | null };
export const missingId = 'Error: All nodes of orghcart to be exported must have data-id attribute!';

// Walk the source, not the viewport. Flat exports must not allocate a second million-node hierarchy.
export function canvasData(root: OrgChart.NodeData, key: string, includeData: boolean, rows?: CanvasRow[]) {
  function visit(node: OrgChart.NodeData, level: number, parent: OrgChart.Id | null, vertical: boolean): CanvasRecord | null {
    const id = node[key];
    if ((typeof id !== 'number' && typeof id !== 'string') || id === '') return null;
    const record: CanvasRecord = { id: String(id) };
    if (includeData) {
      const { children, ...fields } = node;
      Object.assign(record, fields);
      if (vertical) record.vertical = true;
      if (!rows) {
        record.level = level;
        if (parent !== null) record.parentId = parent;
      }
    }
    if (rows) {
      delete record.level;
      delete record.parentId;
      rows.push(Object.assign(record, { parent_id: parent }));
    }
    if (node.children?.length) {
      if (isFamilySource(node.children)) throw new TypeError('Canvas requires a tree, not family rows');
      const children: CanvasRecord[] = [];
      for (const child of node.children) {
        const result = visit(child, level + 1, id, vertical || !!node.hybrid || !!node.vertical);
        if (!result) return null;
        if (!rows) children.push(result);
      }
      if (!rows) record.children = children;
    }
    return record;
  }
  return visit(root, 1, null, false);
}

export function snapshotOf(data: OrgChart.NodeData): OrgChart.NodeSnapshot {
  const { children, parentId, level, ...fields } = data;
  return fields;
}
