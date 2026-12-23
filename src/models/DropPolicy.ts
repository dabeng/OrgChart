import type OrgChart = require('../orgchart');
import { type ResolvedOptions } from '../core/Options';
import { snapshotOf } from './Hierarchy';

export function allowsDrop(options: ResolvedOptions, source: OrgChart.NodeData, parent: OrgChart.NodeData | null | undefined, target: OrgChart.NodeData) {
  return !options.canDrop || options.canDrop(dropSnapshots(source, parent ?? null, target));
}

export function dropSnapshots(source: OrgChart.NodeData, parent: OrgChart.NodeData | null, target: OrgChart.NodeData) {
  return { draggedData: snapshotOf(source), parentData: parent ? snapshotOf(parent) : null, targetData: snapshotOf(target) };
}
