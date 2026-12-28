import type { LayoutMetrics } from './LayoutEngine';

// Only geometry crosses the worker boundary. Business records, predicates and visibility maps stay local.
export interface TreeBranch {
  vertical: boolean;
  compact: boolean;
  closed: boolean;
  count?: number;
  children?: TreeBranch[];
}

export type FamilyMember = {
  id: number;
  vertical: boolean;
  compact: boolean;
  outsider: boolean;
  collapsed: boolean;
  children?: FamilyMember[][];
};

export interface RankSlot {
  rank: number;
  width: number;
  height: number;
  x: number;
  up: RankSlot[];
  down: RankSlot[];
}

export interface LayoutJobs {
  tree: { root: TreeBranch; metrics: LayoutMetrics };
  family: { groups: FamilyMember[][]; metrics: LayoutMetrics };
  graph: { ranks: RankSlot[][] };
}
