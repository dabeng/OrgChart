import type OrgChart = require('../orgchart');
import { type RuntimeChart } from './ChartState';
import { getElement, getState, setState } from './Elements';
import { lifecycleMethods } from './Lifecycle';
import { datasourceMethods } from './NodeAPI';
import { InteractionState } from './InteractionState';
import { dragDropMethods, externalDropMethods } from '../interactions/DragDrop';
import { viewportMethods } from '../interactions/Viewport';
import { controlMethods } from '../renderers/DOMControls';
import { nodeOperations } from '../renderers/RendererFactory';
import { compareGraphs } from '../models/GraphData';
import { isPlainObject } from '../models/TreeData';
import { renderingMethods } from '../renderers/DOMBuilder';
import { exportMethods } from '../services/Export';
import { minimapMethods } from '../services/Minimap';

declare const __orgchartCommonJS: boolean;

function isOptions<T extends object>(input: OrgChart.Container | OrgChart.Options<T>): input is OrgChart.Options<T> {
  return isPlainObject(input);
}

export const ChartConstructor = function (this: RuntimeChart | void, ...args: OrgChart.Arguments<Record<string, unknown>>) {
  if (!(this instanceof ChartConstructor)) {
    return Reflect.construct(ChartConstructor, args);
  }
  const [elem, opts] = args;
  if (isOptions(elem) && !opts) {
    this.opts = elem;
    this.chartContainer = getElement(elem.chartContainer || elem.container);
  } else {
    this.chartContainer = getElement(elem);
    this.opts = opts || {};
  }
  this.chart = null;
  // Detached legacy HTMLElement calls are supported before init and after destroy.
  Object.defineProperty(this, 'nodeOperations', { get: () => nodeOperations(this) });
  this.interaction = new InteractionState();
  this.exportButtonElement = null;
  this.defaultOptions = {
    'icons': {
      'theme': 'oci',
      'parentNode': 'oci-menu',
      'expandToUp': 'oci-chevron-up',
      'collapseToDown': 'oci-chevron-down',
      'collapseToLeft': 'oci-chevron-left',
      'expandToRight': 'oci-chevron-right',
      'backToCompact': 'oci-corner-top-left',
      'backToLoose': 'oci-corner-bottom-right',
      'collapsed': 'oci-plus-square',
      'expanded': 'oci-minus-square',
      'spinner': 'oci-spinner'
    },
    'nodeTitle': 'name',
    'nodeId': 'id',
    'toggleSiblingsResp': false,
    'visibleLevel': 999,
    'chartClass': '',
    'exportButton': false,
    'exportButtonName': 'Export',
    'exportFilename': 'OrgChart',
    'exportFileextension': 'png',
    'exportScale': 2,
    'draggable': false,
    'sortableSiblings': false,
    'direction': 't2b',
    'renderer': 'dom',
    'pan': false,
    'graphDraggable': false,
    'minimap': false,
    'zoom': false,
    'zoominLimit': 7,
    'zoomoutLimit': 0.5
  };
  if (this.chartContainer) {
    this.init();
  }
};

if (__orgchartCommonJS) {
  Object.defineProperty(ChartConstructor, '__testing__', {
    value: {
      getState: getState,
      setState: setState
    }
  });
}

export const methods = { ...lifecycleMethods, ...minimapMethods, ...viewportMethods, ...datasourceMethods,
  ...controlMethods, ...dragDropMethods, ...externalDropMethods, ...renderingMethods, ...exportMethods };
ChartConstructor.prototype = { constructor: ChartConstructor, ...methods satisfies Omit<OrgChart, 'chart' | 'chartContainer'> };

export const controller = Object.assign(ChartConstructor, { compareGraphs });
