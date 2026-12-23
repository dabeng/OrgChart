import type OrgChart = require('../orgchart');
import type { methods } from './Controller';
import type { HistoryState } from '../services/History';
import { type Branches, type DefaultOptions, type ResolvedOptions } from './Options';
import { type GraphClipboard } from '../interactions/Clipboard';
import { type CanvasRow } from '../models/Hierarchy';
import { type TreeViewport } from '../models/TreeData';
import type { createTreeModel } from './TreeAdapter';
import { type ExportRegion } from '../renderers/CanvasExport';
import { mountCanvasTree } from '../renderers/CanvasMount';
import { type LayerSize } from '../renderers/CanvasRenderer';
import { type GraphModel, type GraphRect, type GraphVertex } from '../renderers/GraphGeometry';

// Method groups share one prototype at runtime; their receiver is the chart, not the group.
export interface RuntimeChart extends ChartState, Omit<OrgChart, 'chart' | 'chartContainer'>, Omit<typeof methods, keyof OrgChart> {
  init(options?: Partial<OrgChart.Options>): this;
}
export type ActiveChart = RuntimeChart & { chart: HTMLDivElement; chartContainer: HTMLElement };
export type NodeOperations = Pick<OrgChart, 'hideParent' | 'showParent' | 'hideChildren' | 'showChildren' |
  'hideSiblings' | 'showSiblings' | 'getNodeState'> & {
  getHierarchy(include: boolean): OrgChart.Hierarchy<Record<string, unknown>> | string;
  flatRows?(): CanvasRow[] | string;
};
// Synchronous data deltas keep element APIs usable inside a batch. The outer
// ChangeSet commits layout and paint once, without exposing live records publicly.
export type Mutation =
  | { kind: 'fields'; id: OrgChart.Id; draft: OrgChart.NodeData; patch: OrgChart.NodePatch }
  | { kind: 'structure'; target: OrgChart.NodeData; action: OrgChart.Relation | 'remove';
      inserted?: OrgChart.NodeData | Branches; position?: OrgChart.SiblingPosition }
  | { kind: 'move'; node: OrgChart.NodeData; target: OrgChart.NodeData; position?: OrgChart.SiblingPosition }
  | { kind: 'transfer'; copies: Map<OrgChart.NodeData, OrgChart.NodeData>; removed?: OrgChart.NodeData; newRoot?: boolean }
  | { kind: 'invalidate'; node: OrgChart.NodeData };

export interface ChartRenderer {
  nodes: NodeOperations;
  stageMutation(change: Mutation): void | ((record: OrgChart.NodeData) => void);
  applyChanges(changes: OrgChart.ChangeSet): void;
  snapshot(token: string, region?: ExportRegion): Promise<{ canvas: HTMLCanvasElement; scale: number }>;
  exportSize(): LayerSize;
  vector(): string;
  graphRect(vertex: GraphVertex): GraphRect | undefined;
  multiIds(): string[];
  selectIds(ids: string[]): void;
  clipboardIds(selection: Set<HTMLElement>, explicit: boolean): string[];
  syncTextLayer(): void;
  captureMenu: boolean;
  menuTarget(event: MouseEvent, target: Element): OrgChart.ContextTarget | undefined;
  minimapBounds(): LayerSize & { left: number; top: number; scale: number };
  renderOverview(content: HTMLElement, scale: number): void;
  moveFromMinimap(left: number, top: number, scale: number, width: number, height: number): void;
  overviewScale(scale: number): number;
  minimapViewport(bounds: ReturnType<ChartRenderer['minimapBounds']>, scale: number): LayerSize & { left: number; top: number };
  centerNode(data: OrgChart.NodeData, path?: OrgChart.NodeData[], duration?: number): boolean;
  panBy(dx: number, dy: number): void;
  selection(): OrgChart.NodeData | undefined;
  select(data?: OrgChart.NodeData): void;
  capture(container: DOMRect): TreeViewport | undefined;
  setScale(multiplier: number, anchor?: { x: number; y: number }): void;
  reset(fit: boolean): void;
  configure(options: ResolvedOptions, changes: Partial<OrgChart.Options>): void;
  destroy(): void;
}
export interface ChartState {
  edits?: HistoryState;
  changes?: OrgChart.Change[];
  matches?: Set<string>;
  included?: Set<string>;
  picked?: Map<string, OrgChart.Id>;
  disposeNavigation?: () => void;
  stopAnimation?: () => void;
  childLoads?: Map<string, { controller: AbortController; promise: Promise<void> }>;
  rendererView?: ChartRenderer;
  tree?: ReturnType<typeof createTreeModel>;
  domFamily?: ReturnType<typeof createTreeModel>;
  canvasTree?: ReturnType<typeof mountCanvasTree>;
  graph?: GraphModel;
  textLayer?: HTMLDivElement;
  disposeContextMenu?: () => void;
  disposeClipboard?: () => void;
  clipboard?: GraphClipboard;
  chart: HTMLDivElement | null;
  chartContainer: HTMLElement | null;
  opts: Partial<OrgChart.ChartOptions>;
  defaultOptions: DefaultOptions;
  options: ResolvedOptions;
  nodeIndex: WeakMap<object, HTMLElement>;
  datasource: OrgChart.NodeData | Branches | OrgChart.GraphData;
  touchHandled: boolean;
  touchMoved: boolean;
  touchTargetNode: HTMLElement | null;
  touchDragImage?: HTMLElement | null;
  touchDragFrame?: number | null;
  touchDragPoint?: { x: number; y: number } | null;
  touchDragImageOffset?: { x: number; y: number } | null;
  exportButtonElement: HTMLButtonElement | null;
  downloadAnchorElement?: HTMLAnchorElement | null;
  exportMaskElement?: HTMLElement | null;
  exportState?: { active: boolean; mask: HTMLElement; promise?: Promise<HTMLCanvasElement> } | null;
}

