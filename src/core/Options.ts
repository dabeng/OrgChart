import type OrgChart = require('../orgchart');
import { type CanvasHtmlRenderer } from '../renderers/CanvasExport';

export type PdfDocument = { addPage(): void; addImage(image: string, format: string, x: number, y: number, width: number, height: number): void; save(filename: string): void };
type PdfConstructor = new (options: { orientation: string; unit: string; format: number[] }) => PdfDocument;
type Renderer = CanvasHtmlRenderer;
export type ChartWindow = Window & typeof globalThis & { jsPDF?: PdfConstructor; jspdf?: { jsPDF: PdfConstructor }; html2canvas?: Renderer };

export type Branches = OrgChart.Branches<Record<string, unknown>>;
export type DefaultOptions = Required<Omit<OrgChart.ChartOptions, 'data' | 'chartContainer' | 'container' | 'verticalLevel' |
  'history' | 'workerLayout' | 'connectorStyle' | 'nodeContent' | 'drag' | 'compact' | 'createNode' | 'nodeTemplate' | 'canvasTemplateMode' | 'canvasAutoSize' | 'nodeStyle' | 'canDrop' | 'dropCriteria' | 'initCompleted' | 'dataFormat' | 'edgeTypes' | 'contextMenu' | 'graphClipboard' | 'enhancedInteractions'>> &
  { icons: Record<OrgChart.Icon, string>; visibleLevel: number };
export type ResolvedOptions = OrgChart.ChartOptions & DefaultOptions & { ajaxURL?: unknown };
export type Wrapped<E> = E | { originalEvent: E };
export function nativeOf<E extends object>(event: Wrapped<E>): E {
  return 'originalEvent' in event ? event.originalEvent : event;
}
export interface NodeAction {
  clientX?: number;
  clientY?: number;
  originalEvent?: NodeAction;
  type?: string;
  target?: EventTarget | null;
  currentTarget?: EventTarget | null;
  node?: HTMLElement | null;
  nodeContainer?: Element | null;
  compactNode?: HTMLElement;
  parent?: Element | null;
  edge?: Element | null;
  topEdge?: Element | null;
  toggleButton?: HTMLElement | null;
  animatedNode?: Element | null;
  animatedNodes?: Element[];
  visibleNodes?: Element[];
  siblingNodes?: Element[];
  vNodes?: Element[];
  direction?: 'left' | 'right';
  dropZone?: HTMLElement;
}
export type PanEndAction = { chart?: HTMLElement | null; currentTarget?: EventTarget | null; originalEvent?: PanEndAction };
export type DragAction = Wrapped<DragEvent> & { sourceNode?: HTMLElement; draggedNode?: HTMLElement; dropZone?: HTMLElement };
export type TouchAction = Wrapped<TouchEvent> & { draggedNode?: HTMLElement };
export type TransitionCancel = (() => void) & { element: HTMLElement };

export function mergeObjects(...objects: object[]) {
  return Object.assign({}, ...objects);
}

export function mergeChartOptions(defaults: DefaultOptions, ...overridesList: (Partial<OrgChart.ChartOptions> | undefined)[]): ResolvedOptions {
  const options = mergeObjects({}, defaults);
  options.icons = mergeObjects({}, defaults.icons);
  overridesList.forEach(function (overrides) {
    if (!overrides) {
      return;
    }
    Object.assign(options, overrides, { icons: mergeObjects({}, options.icons, overrides.icons ?? {}) });
    if (Object.prototype.hasOwnProperty.call(overrides, 'drag')
      && !Object.prototype.hasOwnProperty.call(overrides, 'draggable')) {
      options.draggable = overrides.drag;
    }
    if (Object.prototype.hasOwnProperty.call(overrides, 'visibleLevel')
      && overrides.visibleLevel === true) {
      options.visibleLevel = defaults.visibleLevel;
    }
  });
  options.visibleLevel = options.visibleLevel === true ? defaults.visibleLevel
    : options.visibleLevel === false ? 1 : Number(options.visibleLevel);
  if (!Number.isInteger(options.visibleLevel) || options.visibleLevel < 0) {
    throw new RangeError('visibleLevel must be a nonnegative integer or boolean');
  }
  options.zoomoutLimit = Number(options.zoomoutLimit);
  options.zoominLimit = Number(options.zoominLimit);
  if (!Number.isFinite(options.zoomoutLimit) || !Number.isFinite(options.zoominLimit)
    || options.zoomoutLimit <= 0 || options.zoominLimit < options.zoomoutLimit) {
    throw new RangeError('zoom limits must be positive and zoomoutLimit must not exceed zoominLimit');
  }
  if (!['t2b', 'b2t', 'l2r', 'r2l'].includes(options.direction)) {
    throw new RangeError('direction must be t2b, b2t, l2r, or r2l');
  }
  return options;
}
