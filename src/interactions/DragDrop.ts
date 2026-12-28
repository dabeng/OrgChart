import type OrgChart = require('../orgchart');
import { type ActiveChart, type RuntimeChart } from '../core/ChartState';
import {
  childrenOf, createEventLike, createTriggeredEvent, findAll, getChildNodesContainer, getDocument,
  getElement, getState, getWindow, isElementNode, isStyledElement, setState
} from '../core/Elements';
import { nodeDropEvent } from '../core/NodeRef';
import { nativeOf, type Branches, type DragAction, type NodeAction, type TouchAction, type Wrapped } from '../core/Options';
import { allowsDrop, dropSnapshots } from '../models/DropPolicy';
import { compactColumns } from '../models/LayoutRules';
import { findDataLocation } from '../models/TreeData';
import { prepareNodeData } from '../core/TreeAdapter';
import { getChartTransform } from '../renderers/DOMViewport';
import { moveTree } from '../core/Commands';

// Move a whole subtree, not just its visible card. Compact children have no hierarchy wrapper.
function siblingUnit(node: HTMLElement) {
  const parent = node.parentElement;
  return parent?.matches('.node') ? node : parent?.matches('.hierarchy:not(.spouse)') ? parent : null;
}

function sortablePair(source: HTMLElement, target: HTMLElement) {
  const unit = siblingUnit(source);
  return source !== target && !!unit && unit.parentElement === siblingUnit(target)?.parentElement;
}

function sortAxis(chart: RuntimeChart, target: HTMLElement) {
  const verticalList = !!target.closest('.nodes.vertical');
  const dir = chart.options.direction;
  const rotated = dir === 'l2r' || dir === 'r2l';
  return { verticalList, screenY: verticalList !== rotated, reverse: dir === 'b2t' || (dir === 'r2l' && verticalList) };
}

function dropIntent(chart: ActiveChart, target: HTMLElement, point: { clientX?: number; clientY?: number }):
  { marker: string; position?: OrgChart.SiblingPosition } | null {
  const source: HTMLElement | null = getState(chart.chart, 'dragged');
  if (!target.classList.contains('allowedDrop') || target.closest('.orgchart') !== chart.chart) return null;
  const inside = chart.options.draggable ? { marker: 'inside' } : null;
  if (!source) return null;
  const { verticalList, screenY, reverse } = sortAxis(chart, target);
  const r = target.getBoundingClientRect();
  const coord = screenY ? point.clientY : point.clientX;
  const size = screenY ? r.height : r.width;
  if (coord === undefined || !size) return inside;
  const siblings = chart.tree?.family ? chart.getParent(source) === chart.getParent(target) : sortablePair(source, target);
  return resolveDrop((coord - (screenY ? r.top : r.left)) / size, chart.options.draggable,
    siblings, verticalList, reverse);
}

export function resolveDrop(fraction: number, draggable: boolean, siblings: boolean, verticalList: boolean, reverse = false) {
  if (draggable && fraction > 0.25 && fraction < 0.75) return { marker: 'inside', position: undefined };
  if (!siblings) return null;
  const before = (fraction < 0.5) !== reverse;
  return { position: before ? 'before' as const : 'after' as const,
    marker: verticalList ? (before ? 'top' : 'bottom') : (before ? 'left' : 'right') };
}

function markDrop(chart: ActiveChart, target?: HTMLElement | null, marker?: string) {
  const previous: HTMLElement | undefined = getState(chart.chart, 'dropMarker');
  if (previous !== target || !marker) previous?.removeAttribute('data-oc-drop');
  if (target && marker) target.setAttribute('data-oc-drop', marker);
  setState(chart.chart, 'dropMarker', marker ? target : null);
}

// A gap belongs to adjacent siblings only, not to an arbitrary node at the same depth.
function gapTarget(chart: ActiveChart, element: Element, point: { clientX: number; clientY: number }) {
  const source: HTMLElement | null = getState(chart.chart, 'dragged');
  const layer = source && siblingUnit(source)?.parentElement;
  if (!source || !layer || (element !== layer && element.parentElement !== layer)) return null;
  const { screenY } = sortAxis(chart, source);
  const along = screenY ? point.clientY : point.clientX;
  const across = screenY ? point.clientX : point.clientY;
  let prev: HTMLElement | null = null, next: HTMLElement | null = null;
  let left = Infinity, right = Infinity;
  for (const peer of [source, ...chart.getSiblings(source)]) {
    const r = peer.getBoundingClientRect();
    if (!r.width || !r.height || across < (screenY ? r.left : r.top) || across > (screenY ? r.right : r.bottom)) continue;
    const a = along - (screenY ? r.bottom : r.right);
    const b = (screenY ? r.top : r.left) - along;
    if (a < 0 && b < 0) return null;
    if (a >= 0 && a < left) { prev = peer; left = a; }
    if (b >= 0 && b < right) { next = peer; right = b; }
  }
  if (!prev || !next) return null;
  return prev === source || (next !== source && right < left) ? next : prev;
}

export function moveSibling(chart: ActiveChart, source: HTMLElement, target: HTMLElement, position: OrgChart.SiblingPosition) {
  if (!sortablePair(source, target)) return;
  const unit = siblingUnit(source)!;
  const anchor = siblingUnit(target)!;
  anchor.parentNode!.insertBefore(unit, position === 'before' ? anchor : anchor.nextSibling);
  chart.refreshNodeControls(chart.getParent(target));
}

export function insertSiblings(chart: ActiveChart, node: HTMLElement, data: Branches, position: OrgChart.SiblingPosition) {
  const record = getState(node, 'sourceData');
  const location = findDataLocation(chart.datasource, record);
  if (!location?.list || chart.nodeIndex.get(record) !== node || !chart.chart.contains(node)) {
    throw new RangeError('Positioned insertion requires a sibling list in this chart');
  }
  if (!data.length) return;
  const grouped = !!location.outerList;
  if (!grouped && data.some(Array.isArray)) throw new TypeError('Expected an array of sibling nodes');
  const entries = grouped ? data.map(item => Array.isArray(item) ? item : [item]) : data;
  const list = location.outerList || location.list;
  const groupAnchor = grouped ? location.list[position === 'before' ? 0 : location.list.length - 1] : record;
  const anchorNode = chart.nodeIndex.get(groupAnchor);
  const anchor = anchorNode?.parentElement?.matches('.node') ? anchorNode : anchorNode?.parentElement;
  if (!anchor?.parentElement) throw new RangeError('Sibling anchor is no longer rendered');

  // Render only the new branches, using the existing builder for vertical, compact and family layouts.
  const staging = node.ownerDocument.createElement('li');
  const stageNode = staging.appendChild(node.ownerDocument.createElement('div'));
  const parent = location.parent;
  const parentNode = parent ? chart.nodeIndex.get(parent) : null;
  prepareNodeData(entries);
  if (parent) {
    const parentId = parent[chart.options.nodeId];
    if (parentId !== undefined) entries.flat().forEach(child => { child.parentId = parentId; });
    chart.buildInferiorNodes(staging, stageNode, { ...parent, children: entries }, record.level - 1);
  } else {
    chart.buildHierarchy(staging, entries);
  }
  const container = parent ? staging.querySelector(':scope > .nodes') || stageNode : staging;
  if (!parent) stageNode.remove();
  const fragment = node.ownerDocument.createDocumentFragment();
  fragment.append(...Array.from(container.children));
  anchor.parentElement.insertBefore(fragment, position === 'before' ? anchor : anchor.nextSibling);
  for (const child of entries.flat()) {
    chart.nodeIndex.get(child)?.classList.toggle('slide-up', node.classList.contains('slide-up'));
  }
  if (parentNode?.classList.contains('compact')) {
    parentNode.style.gridTemplateColumns = `repeat(${compactColumns(list.length)}, auto)`;
    const layer = getChildNodesContainer(parentNode);
    if (layer && isStyledElement(layer)) layer.style.setProperty('--compact-columns', String(Math.ceil(Math.sqrt(list.length))));
  }
  chart.handleCompactNodes();
  chart.refreshNodeControls(parentNode);
}

export const dragDropMethods = {
  createGhostNode: function (event: DragAction) {
    const nativeEvent = nativeOf(event);
    const sourceNodeEl = event.sourceNode || getElement(nativeEvent.target);
    const chartElement = sourceNodeEl && typeof sourceNodeEl.closest === 'function'
      ? sourceNodeEl.closest<HTMLElement>('.orgchart')
      : null;
    const opts = this.options;
    const origEvent = nativeEvent;
    const isFirefox = /firefox/.test(getWindow().navigator.userAgent.toLowerCase());
    let sourceRect;
    let isVerticalChartDirection;
    let scaleFactor;
    let ghostNodeEl, nodeCoverEl;

    if (!sourceNodeEl || !chartElement || !origEvent.dataTransfer) {
      return;
    }

    if (!getDocument().querySelector('.ghost-node')) {
      ghostNodeEl = getDocument().createElementNS("http://www.w3.org/2000/svg", "svg");
      if (!ghostNodeEl.classList) return;
      ghostNodeEl.classList.add('ghost-node');
      nodeCoverEl = getDocument().createElementNS('http://www.w3.org/2000/svg','rect');
      ghostNodeEl.appendChild(nodeCoverEl);
      chartElement.appendChild(ghostNodeEl);
    } else {
      ghostNodeEl = chartElement.querySelector('.ghost-node');
      nodeCoverEl = ghostNodeEl ? ghostNodeEl.firstElementChild : null;
    }

    if (!ghostNodeEl || !nodeCoverEl) {
      return;
    }

    sourceRect = sourceNodeEl.getBoundingClientRect();
    isVerticalChartDirection = opts.direction === 't2b' || opts.direction === 'b2t';
    scaleFactor = getChartTransform(chartElement).scale;
    ghostNodeEl.setAttribute('width', String(isVerticalChartDirection ? sourceRect.width : sourceRect.height));
    ghostNodeEl.setAttribute('height', String(isVerticalChartDirection ? sourceRect.height : sourceRect.width));
    nodeCoverEl.setAttribute('x',String(5 * scaleFactor));
    nodeCoverEl.setAttribute('y',String(5 * scaleFactor));
    nodeCoverEl.setAttribute('width', String(120 * scaleFactor));
    nodeCoverEl.setAttribute('height', String(40 * scaleFactor));
    nodeCoverEl.setAttribute('rx', String(4 * scaleFactor));
    nodeCoverEl.setAttribute('ry', String(4 * scaleFactor));
    nodeCoverEl.setAttribute('stroke-width', String(1 * scaleFactor));
    let xOffset = origEvent.offsetX * scaleFactor;
    let yOffset = origEvent.offsetY * scaleFactor;
    if (opts.direction === 'l2r') {
      xOffset = origEvent.offsetY * scaleFactor;
      yOffset = origEvent.offsetX * scaleFactor;
    } else if (opts.direction === 'r2l') {
      xOffset = sourceRect.width - origEvent.offsetY * scaleFactor;
      yOffset = origEvent.offsetX * scaleFactor;
    } else if (opts.direction === 'b2t') {
      xOffset = sourceRect.width - origEvent.offsetX * scaleFactor;
      yOffset = sourceRect.height - origEvent.offsetY * scaleFactor;
    }
    if (isFirefox) { // hack for old version of Firefox(< 48.0)
      nodeCoverEl.setAttribute('fill', 'rgb(255, 255, 255)');
      nodeCoverEl.setAttribute('stroke', 'rgb(191, 0, 0)');
      const ghostNodeImageEl = getDocument().createElement('img');
      ghostNodeImageEl.src = 'data:image/svg+xml;utf8,' + (new XMLSerializer()).serializeToString(ghostNodeEl);
      origEvent.dataTransfer.setDragImage(ghostNodeImageEl, xOffset, yOffset);
    } else {
      // IE/Edge do not support this, so only use it if we can
      if (origEvent.dataTransfer.setDragImage)
        origEvent.dataTransfer.setDragImage(ghostNodeEl, xOffset, yOffset);
    }
  },
  // get the level amount of a hierachy
  getUpperLevel: function (nodeEl: HTMLElement) {
    const nodeElement = getElement(nodeEl);
    let currentElement;
    let levelCount = 0;

    if (!nodeElement || !nodeElement.matches('.node')) {
      return 0;
    }

    currentElement = nodeElement;
    while (currentElement) {
      levelCount += 1;
      currentElement = this.getParent(currentElement);
    }

    return levelCount;
  },
  // get the level amount of a hierachy
  getLowerLevel: function (nodeEl: HTMLElement) {
    const nodeElement = getElement(nodeEl);
    let levelCount = 1;
    let currentLevelNodes;

    if (!nodeElement || !nodeElement.matches('.node')) {
      return 0;
    }

    currentLevelNodes = this.getChildren(nodeElement);
    while (currentLevelNodes.length) {
      const nextLevelNodes: HTMLElement[] = [];
      levelCount += 1;
      currentLevelNodes.forEach(function (this: ActiveChart, childNodeEl: HTMLElement) {
        Array.prototype.push.apply(nextLevelNodes, this.getChildren(childNodeEl));
      }, this);
      currentLevelNodes = nextLevelNodes;
    }

    return levelCount;
  },
  // get nodes in level order traversal
  getLevelOrderNodes: function (rootEl: HTMLElement) {
    const rootElement = getElement(rootEl);
    let pendingNodeElements: HTMLElement[] = [];
    const nodesByLevel: HTMLElement[][] = [];
    if (!rootElement) {
      return [];
    }

    pendingNodeElements.push(rootElement);
    while(pendingNodeElements.length) {
      const levelNodeElements = pendingNodeElements;
      pendingNodeElements = [];
      levelNodeElements.forEach(function (this: ActiveChart, node) {
        Array.prototype.push.apply(pendingNodeElements, this.getChildren(node));
      }, this);
      nodesByLevel.push(levelNodeElements);
    }
    return nodesByLevel;
  },
  //
  filterAllowedDropNodes: function (draggedEl: HTMLElement | null) {
    const draggedNodeEl = getElement(draggedEl);
    const opts = this.options;
    const chartElement = this.chart;
    if (!chartElement) {
      return;
    }

    // what is being dragged?  a node, or something within a node?
    const draggableHostEl = draggedNodeEl?.closest?.('[draggable]');
    const draggedRoot = draggableHostEl?.classList.contains('node') ? draggedNodeEl?.closest<HTMLElement>('.node') : null;
    const draggedParentNodeEl = draggedNodeEl ? this.getParent(draggedNodeEl) : null;
    const pendingNodes = draggedRoot ? [draggedRoot] : [];
    const excludedNodeEls = new Set<HTMLElement>();
    let currentNode: HTMLElement | undefined;
    while ((currentNode = pendingNodes.pop()) !== undefined) {
      excludedNodeEls.add(currentNode);
      Array.prototype.push.apply(pendingNodes, this.getChildren(currentNode));
    }
    setState(chartElement, 'dragged', draggedNodeEl);
    const source = draggedRoot && getState(draggedRoot, 'sourceData');
    const parent = draggedParentNodeEl && getState(draggedParentNodeEl, 'sourceData');
    const family = this.tree?.family ? this.tree : undefined;
    findAll(chartElement, '.node').forEach(function (node) {
      node.classList.remove('allowedDrop');
      if (family && source) {
        const target = getState(node, 'sourceData');
        if (target && ((opts.sortableSiblings && family.familyDrop(source, target, 'before'))
          || (opts.draggable && family.familyDrop(source, target)))) node.classList.add('allowedDrop');
        return;
      }
      if (!excludedNodeEls.has(node) && (!opts.sortableSiblings || opts.draggable
        || (draggedRoot && sortablePair(draggedRoot, node)))) {
        const target = getState(node, 'sourceData');
        if (source && target && !allowsDrop(opts, source, parent, target)) return;
        if (opts.dropCriteria) {
          if (draggedNodeEl && opts.dropCriteria(draggedNodeEl, draggedParentNodeEl, node)) {
            node.classList.add('allowedDrop');
          }
        } else {
          node.classList.add('allowedDrop');
        }
      }
    });
  },
  //
  dragstartHandler: function (event: DragAction) {
    const nativeEvent = nativeOf(event);
    const draggedNodeEl = event.draggedNode || getElement(nativeEvent.target);
    const chartElement = this.chart;
    const transformValue = chartElement
      ? (chartElement.style.transform || getWindow().getComputedStyle(chartElement).transform || 'none')
      : 'none';

    if (!nativeEvent.dataTransfer || !draggedNodeEl) return;
    nativeEvent.dataTransfer.setData('text/html', 'hack for firefox');
    // if users enable zoom or direction options
    if (transformValue !== 'none') {
      this.createGhostNode({
        sourceNode: draggedNodeEl,
        originalEvent: nativeEvent
      });
    }
    this.filterAllowedDropNodes(draggedNodeEl);
  },
  //
  dragoverHandler: function (event: DragAction) {
    const nativeEvent = nativeOf(event);
    const dropZoneEl = event.dropZone || getElement(nativeEvent.currentTarget);

    const sorting = this.options.sortableSiblings && getState(this.chart, 'dragged')?.matches('.node');
    const intent = sorting && dropZoneEl ? dropIntent(this, dropZoneEl, nativeEvent) : null;
    if (sorting) markDrop(this, dropZoneEl, intent?.marker);
    if (!dropZoneEl?.classList.contains('allowedDrop') || (sorting && !intent)) {
      if (nativeEvent.dataTransfer) nativeEvent.dataTransfer.dropEffect = 'none';
    } else {
      // default action for drag-and-drop of div is not to drop, so preventing default action for nodes which have allowedDrop class
      //to fix drag and drop on IE and Edge
      if (typeof nativeEvent.preventDefault === 'function') {
        nativeEvent.preventDefault();
      }
    }
  },
  //
  dragendHandler: function () {
    const chartElement = this.chart;

    if (!chartElement) {
      return;
    }

    if (this.options.sortableSiblings) {
      markDrop(this);
      setState(chartElement, 'dragged', null);
    }
    findAll(chartElement, '.allowedDrop').forEach(function (node) {
      node.classList.remove('allowedDrop');
    });
  },
  // when user drops the node, it will be removed from original parent node and be added to new parent node
  dropHandler: async function (event: NodeAction) {
    const nativeEvent = event.originalEvent || event;
    const chartElement = this.chart;
    const dropZoneEl = event.dropZone || getElement(nativeEvent.currentTarget);
    const draggedEl = chartElement ? getElement(getState(chartElement, 'dragged')) : null;
    let draggedParentNodeEl;

    // Pass on drops which are not nodes (since they are not our doing)
    if (!draggedEl || !draggedEl.classList || !draggedEl.classList.contains('node')) {
      if (chartElement) {
        chartElement.dispatchEvent(createTriggeredEvent('otherdropped.orgchart', {
          'draggedItem': draggedEl,
          'dropZone': dropZoneEl
        }));
      }
      return;
    }

    if (!dropZoneEl || !dropZoneEl.classList || !dropZoneEl.classList.contains('allowedDrop')) {
        // We are trying to drop a node into a node which isn't allowed
        // IE/Edge have a habit of allowing this, so we need our own double-check
        return;
    }

    draggedParentNodeEl = this.getParent(draggedEl);
    const intent = this.options.sortableSiblings ? dropIntent(this, dropZoneEl, nativeEvent) : null;
    if (this.options.sortableSiblings && !intent) return;
    const position = intent?.position;
    const dropEvent = createEventLike('nodedrop.orgchart');
    let commitFamily: (() => void) | undefined;
    if (chartElement) {
      const source = getState(draggedEl, 'sourceData');
      const target = getState(dropZoneEl, 'sourceData');
      const parent = draggedParentNodeEl && getState(draggedParentNodeEl, 'sourceData');
      if (this.tree?.family) {
        commitFamily = this.tree.familyDrop(source, target, position);
        if (!commitFamily) return;
      } else if (source && target && !allowsDrop(this.options, source, parent, target)) return;
      const triggeredDropEvent = nodeDropEvent(this, source, parent, target, {
        ...(source && target ? dropSnapshots(source, parent, target) : {}),
        'draggedNode': draggedEl,
        'dragZone': draggedParentNodeEl,
        'dropZone': dropZoneEl,
        ...(position ? { position } : {})
      });

      triggeredDropEvent.delegateTarget = chartElement;
      chartElement.dispatchEvent(triggeredDropEvent);
      dropEvent.defaultPrevented = triggeredDropEvent.defaultPrevented;
    }
    if (dropEvent.isDefaultPrevented()) {
      return;
    }
    if (this.options.sortableSiblings) this.dragendHandler();
    if (this.chart !== chartElement) return;
    const sourceData = getState(draggedEl, 'sourceData');
    const targetData = getState(dropZoneEl, 'sourceData');
    if (commitFamily) return moveTree(this, [sourceData], [targetData], position, commitFamily);
    if (!this.tree || !sourceData || !targetData) return;
    const from = this.tree.locate(sourceData), to = this.tree.locate(targetData);
    if (to.includes(sourceData)) return;
    moveTree(this, from, to, position);
  },
  //
  touchstartHandler: function (event: TouchAction) {
    const nativeEvent = nativeOf(event);

    if (this.touchHandled)
      return;

    if ('touches' in nativeEvent && nativeEvent.touches.length > 1)
      return;

    this.touchHandled = true;
    this.touchMoved = false; // this is so we can work out later if this was a 'press' or a 'drag' touch
    if (typeof nativeEvent.preventDefault === 'function') {
      nativeEvent.preventDefault();
    }
  },
  //
  touchmoveHandler: function (event: TouchAction) {
    const nativeEvent = nativeOf(event);
    const draggedNodeEl = event.draggedNode || getElement(nativeEvent.currentTarget || nativeEvent.target);
    const chartElement = this.chart;
    let cachedDraggedNodeEl;
    let touchedElement;
    let candidateDropNodeEl;

    if (!this.touchHandled)
      return;

    if ('touches' in nativeEvent && nativeEvent.touches.length > 1)
      return;

    if (typeof nativeEvent.preventDefault === 'function') {
      nativeEvent.preventDefault();
    }

    if (!this.touchMoved) {
      // we do not bother with createGhostNode (dragstart does) since the touch event does not have a dataTransfer property
      this.filterAllowedDropNodes(draggedNodeEl);  // will also cache the dragged node on the chart element for us
      // create an image which can be used to illustrate the drag (our own createGhostNode)
      cachedDraggedNodeEl = chartElement ? getElement(getState(chartElement, 'dragged')) : null;
      if (!cachedDraggedNodeEl) {
        return;
      }
      this.touchDragImage = this.createDragImage(nativeEvent, cachedDraggedNodeEl);
    }
    this.touchMoved = true;

    // move our dragimage so it follows our finger
    this.moveDragImage(nativeEvent, this.touchDragImage ?? null);

    touchedElement = getDocument().elementFromPoint(nativeEvent.touches[0].clientX, nativeEvent.touches[0].clientY);
    candidateDropNodeEl = touchedElement && typeof touchedElement.closest === 'function'
      ? touchedElement.closest<HTMLDivElement>('div.node')
      : null;
    if (this.options.sortableSiblings) {
      const point = nativeEvent.touches[0];
      candidateDropNodeEl = touchedElement && gapTarget(this, touchedElement, point) || candidateDropNodeEl;
      const intent = candidateDropNodeEl && dropIntent(this, candidateDropNodeEl, point);
      markDrop(this, candidateDropNodeEl, intent?.marker);
      if (!intent) candidateDropNodeEl = null;
    }
    if (candidateDropNodeEl && candidateDropNodeEl.classList && candidateDropNodeEl.classList.contains('allowedDrop')) {
      this.touchTargetNode = candidateDropNodeEl;
    } else {
      this.touchTargetNode = null;
    }
  },
  //
  touchendHandler: function (event: TouchAction) {
    const nativeEvent = nativeOf(event);
    let firstTouch;
    let targetEl;
    let fakeMouseClickEvent;

    if (!this.touchHandled) {
        return;
    }

    this.destroyDragImage();
    if (this.touchMoved) {
        // we've had movement, so this was a 'drag' touch
        if (this.touchTargetNode) {
          const point = this.options.sortableSiblings && nativeEvent.changedTouches?.[0];
          const syntheticDropEvent = { dropZone: this.touchTargetNode, ...(point ? { clientX: point.clientX, clientY: point.clientY } : {}) };
          this.dropHandler(syntheticDropEvent);
          this.touchTargetNode = null;
        }
        this.dragendHandler();
    } else {
        // we did not move, so this was a 'press' touch (fake a click)
        firstTouch = nativeEvent.changedTouches[0];
        targetEl = nativeEvent.target;
        fakeMouseClickEvent = new (getWindow().MouseEvent)('click', {
          bubbles: true,
          cancelable: true,
          view: getWindow(),
          screenX: firstTouch.screenX,
          screenY: firstTouch.screenY,
          clientX: firstTouch.clientX,
          clientY: firstTouch.clientY,
          ctrlKey: nativeEvent.ctrlKey,
          altKey: nativeEvent.altKey,
          shiftKey: nativeEvent.shiftKey,
          metaKey: nativeEvent.metaKey,
          button: 0
        });
        targetEl?.dispatchEvent(fakeMouseClickEvent);
    }

    this.touchHandled = false;
  },
  //
  createDragImage: function (event: Wrapped<TouchEvent>, sourceEl: HTMLElement) {
    const clonePreview = function (element: Element): HTMLElement {
      const clone = element.cloneNode(false) as HTMLElement;
      Array.from(element.childNodes).forEach(function (child) {
        if (isElementNode(child) && child.matches('.node, .nodes')) {
          return;
        }
        clone.appendChild(isElementNode(child) ? clonePreview(child) : child.cloneNode(true));
      });
      return clone;
    };
    const dragImageEl = clonePreview(sourceEl);
    this.copyStyle(sourceEl, dragImageEl);
    if (sourceEl.querySelector(':scope > .node, :scope > .nodes')) {
      const style = getWindow().getComputedStyle(sourceEl);
      const title = sourceEl.querySelector<HTMLElement>(':scope > .title');
      const content = sourceEl.querySelector<HTMLElement>(':scope > .content');
      const horizontalInset = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
        + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
      const verticalInset = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
        + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
      if (title) {
        dragImageEl.style.width = (Math.max(title.offsetWidth, content ? content.offsetWidth : 0) + horizontalInset) + 'px';
        dragImageEl.style.height = (title.offsetHeight + (content ? content.offsetHeight : 0) + verticalInset) + 'px';
        dragImageEl.style.display = 'block';
      }
    }
    dragImageEl.style.top = dragImageEl.style.left = '-9999px';
    const sourceRect = sourceEl.getBoundingClientRect();
    const sourcePoint = this.getTouchPoint(event);
    this.touchDragImageOffset = { x: sourcePoint.x - sourceRect.left, y: sourcePoint.y - sourceRect.top };
    dragImageEl.style.opacity = '0.5';
    getDocument().body.appendChild(dragImageEl);
    return dragImageEl;
  },
  //
  destroyDragImage: function () {
    if (this.touchDragFrame !== undefined && this.touchDragFrame !== null) {
      if (getWindow().cancelAnimationFrame) {
        getWindow().cancelAnimationFrame(this.touchDragFrame);
      } else {
        getWindow().clearTimeout(this.touchDragFrame);
      }
    }
    if (this.touchDragImage && this.touchDragImage.parentElement)
      this.touchDragImage.parentElement.removeChild(this.touchDragImage);
    this.touchDragImageOffset = null;
    this.touchDragImage = null;
    this.touchDragFrame = null;
    this.touchDragPoint = null;
  },
  //
  copyStyle: function (sourceEl: Element, targetEl: HTMLElement | SVGElement | MathMLElement) {
    // remove potentially troublesome attributes
    const badAttributes = ['id', 'class', 'style', 'draggable'];
    badAttributes.forEach(function (attributeName) {
        targetEl.removeAttribute(attributeName);
    });
    // copy canvas content
    if (sourceEl instanceof HTMLCanvasElement && targetEl instanceof HTMLCanvasElement) {
      const sourceCanvas = sourceEl;
      const targetCanvas = targetEl;
      targetCanvas.width = sourceCanvas.width;
      targetCanvas.height = sourceCanvas.height;
      targetCanvas.getContext('2d')?.drawImage(sourceCanvas, 0, 0);
    }
    // copy style (without transitions)
    const computedStyle = getWindow().getComputedStyle(sourceEl);
    ['display', 'box-sizing', 'position', 'top', 'left', 'right', 'bottom', 'width', 'height', 'min-width',
      'max-width', 'min-height', 'max-height', 'margin', 'padding', 'border', 'border-radius', 'background',
      'color', 'font', 'line-height', 'text-align', 'text-overflow', 'white-space', 'overflow', 'opacity',
      'transform', 'transform-origin', 'grid-template-columns', 'gap', 'align-items', 'justify-content', 'box-shadow']
      .forEach(function (property) { targetEl.style.setProperty(property, computedStyle.getPropertyValue(property)); });
    targetEl.style.pointerEvents = 'none';
    // and repeat for all children
    childrenOf(sourceEl).filter(child => !child.matches('.node, .nodes'))
      .forEach((child, index) => {
        const target = targetEl.children[index];
        if (target && isStyledElement(target)) this.copyStyle(child, target);
      });
  },
  //
  getTouchPoint: function (event: Wrapped<TouchEvent | MouseEvent>) {
    const nativeEvent = nativeOf(event);
    const point = 'touches' in nativeEvent ? nativeEvent.touches[0] : nativeEvent;
    return {
      x: point.clientX,
      y: point.clientY
    };
  },
  //
  moveDragImage: function (event: Wrapped<TouchEvent | MouseEvent>, dragImageEl: HTMLElement | null) {
    if (!event || !dragImageEl)
      return;
    const orgChartMaster = this;
    this.touchDragPoint = this.getTouchPoint(event);
    if (this.touchDragFrame !== undefined && this.touchDragFrame !== null) {
      return;
    }
    const schedule = getWindow().requestAnimationFrame
      ? getWindow().requestAnimationFrame.bind(getWindow())
      : function (callback: FrameRequestCallback) { return getWindow().setTimeout(callback, 0); };
    this.touchDragFrame = schedule(function () {
      orgChartMaster.touchDragFrame = null;
      const touchPoint = orgChartMaster.touchDragPoint;
      const dragImageStyle = dragImageEl.style;
      dragImageStyle.position = 'fixed';
      dragImageStyle.pointerEvents = 'none';
      dragImageStyle.zIndex = '999999';
      if (touchPoint && orgChartMaster.touchDragImageOffset) {
        dragImageStyle.left = '0';
        dragImageStyle.top = '0';
        dragImageStyle.transform = 'translate(' + Math.round(touchPoint.x - orgChartMaster.touchDragImageOffset.x)
          + 'px, ' + Math.round(touchPoint.y - orgChartMaster.touchDragImageOffset.y) + 'px)';
      }
    });
  },
  //
  bindDragDrop: function (nodeEl: HTMLElement) {
    const nodeElement = getElement(nodeEl);

    if (!nodeElement) {
      return;
    }
    if (getState(nodeElement, 'dragDropBound')) {
      return;
    }
    setState(nodeElement, 'dragDropBound', true);

    const bind = <K extends keyof HTMLElementEventMap>(eventType: K, handler: (event: {
      draggedNode: HTMLElement; dropZone: HTMLElement; originalEvent: HTMLElementEventMap[K]
    }) => void) => {
      nodeElement.addEventListener(eventType, event => {
        let node = isElementNode(event.target) ? event.target.closest<HTMLElement>('.node') : null;
        if (this.options.sortableSiblings && (eventType === 'dragover' || eventType === 'drop')
          && isElementNode(event.target) && 'clientX' in event && 'clientY' in event) {
          node = gapTarget(this, event.target, event) || node;
          if (!node) markDrop(this);
        }
        if (node && (!this.options.sortableSiblings || node.closest('.orgchart') === this.chart)
          && (nodeElement === this.chart || node === nodeElement)) {
          handler.call(this, { draggedNode: node, dropZone: node, originalEvent: event });
        }
      }, { passive: false });
    };
    bind('dragstart', this.dragstartHandler);
    bind('dragover', this.dragoverHandler);
    bind('dragend', this.dragendHandler);
    if (this.options.sortableSiblings) {
      nodeElement.addEventListener('dragleave', event => {
        const marked: HTMLElement | null = getState(nodeElement, 'dropMarker');
        if (marked && (!isElementNode(event.relatedTarget) || !marked.contains(event.relatedTarget))) markDrop(this);
      });
    }
    bind('drop', this.dropHandler);
    bind('touchstart', this.touchstartHandler);
    bind('touchmove', this.touchmoveHandler);
    bind('touchend', this.touchendHandler);
    bind('touchcancel', () => {
      this.destroyDragImage();
      this.touchHandled = false;
      this.touchTargetNode = null;
      this.dragendHandler();
    });
  },
  // create node
} satisfies ThisType<ActiveChart>;

export const externalDropMethods = {
  hideDropZones: function () {
    const chartElement = this.chart;

    if (!chartElement) {
      return;
    }

    // Remove all the 'this is a drop zone' indicators
    findAll(chartElement, '.allowedDrop').forEach(function (node) {
      node.classList.remove('allowedDrop');
    });
  },
  //
  showDropZones: function (draggedEl: HTMLElement) {
    // Highlight all the 'drop zones', and set dragged, so that the drop/enter can work out what happens later
    // TODO: This assumes all nodes are droppable: it doesn't run the custom isDroppable function - it should!
    const draggedNodeEl = getElement(draggedEl);
    const chartElement = this.chart;

    if (!chartElement) {
      return;
    }

    findAll(chartElement, '.node').forEach(function (node) {
      node.classList.add('allowedDrop');
    });
    setState(chartElement, 'dragged', draggedNodeEl);
  },
  //
  processExternalDrop: function (dropTargetEl: HTMLElement, draggedEl: HTMLElement) {
    const dropZoneEl = getElement(dropTargetEl);
    const droppedOnNodeEl = dropZoneEl && typeof dropZoneEl.closest === 'function'
      ? dropZoneEl.closest('.node')
      : null;
    let draggedNodeEl;
    const chartElement = this.chart;

    // Allow an external drop event to be handled by one of our nodes
    if (draggedEl && chartElement) {
      draggedNodeEl = getElement(draggedEl);
      setState(chartElement, 'dragged', draggedNodeEl);
    }
    if (!droppedOnNodeEl) {
      return;
    }
    // would like to just call 'dropZoneHandler', but I can't reach it from here
    // instead raise a drop event on the node element
    droppedOnNodeEl.dispatchEvent(createTriggeredEvent('drop'));
  },
  //
} satisfies ThisType<RuntimeChart>;
