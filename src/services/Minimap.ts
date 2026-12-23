import { type RuntimeChart } from '../core/ChartState';
import { findAll, getDocument, getState, getWindow, isElementNode, isVisibleElement, setState } from '../core/Elements';
import { wheelScale } from '../interactions/Viewport';
import { clampValue } from '../renderers/CanvasView';

function isTransparentColor(colorValue: string) {
  const normalizedColor = (colorValue || '').replace(/\s+/g, '').toLowerCase();

  return !normalizedColor
    || normalizedColor === 'transparent'
    || normalizedColor === 'rgba(0,0,0,0)'
    || normalizedColor === 'hsla(0,0%,0%,0)';
}

function toReadableMinimapColor(colorValue: string) {
  const rgbaMatch = /^rgba?\(([^)]+)\)$/i.exec((colorValue || '').trim());
  const darkenFactor = 0.68;
  let channelValues;

  if (!rgbaMatch) {
    return colorValue;
  }

  channelValues = rgbaMatch[1].split(',').slice(0, 3).map(function (value) {
    return clampValue(Math.round(parseFloat(value.trim()) * darkenFactor), 0, 255);
  });

  if (channelValues.some(function (value) { return Number.isNaN(value); })) {
    return colorValue;
  }

  return 'rgb(' + channelValues.join(', ') + ')';
}

function getMinimapNodeColor(nodeElement: Element) {
  const fallbackColor = 'rgba(217, 83, 79, 0.8)';
  const titleElement = nodeElement ? nodeElement.querySelector('.title') : null;
  const primaryColor = titleElement ? getWindow().getComputedStyle(titleElement).backgroundColor : '';
  if (!isTransparentColor(primaryColor)) {
    return toReadableMinimapColor(primaryColor);
  }
  const secondaryColorCandidates = [
    nodeElement,
    titleElement,
    nodeElement ? nodeElement.querySelector('.content') : null
  ].flatMap(function (element) {
    const style = element ? getWindow().getComputedStyle(element) : null;

    if (!style) {
      return [];
    }

    return [
      style.backgroundColor,
      style.borderTopColor,
      style.borderRightColor,
      style.borderBottomColor,
      style.borderLeftColor
    ];
  });

  return toReadableMinimapColor((!isTransparentColor(primaryColor) && primaryColor) || secondaryColorCandidates.find(function (color) {
    return !isTransparentColor(color);
  }) || fallbackColor);
}

const MINIMAP_NODE_HEIGHT = 18;

export function renderMinimapNodes(chartElement: HTMLElement, minimapContentElement: HTMLElement, chartRect: DOMRect, chartScale: number) {
  const fragment = getDocument().createDocumentFragment();
  const visibilityCache = new WeakMap();

  findAll(chartElement, '.node').filter(function (nodeElement) {
    return isVisibleElement(nodeElement, visibilityCache);
  }).forEach(function (nodeElement) {
    const nodeRect = nodeElement.getBoundingClientRect();
    const minimapNodeElement = getDocument().createElement('div');
    const nodeTop = (nodeRect.top - chartRect.top) / chartScale;

    minimapNodeElement.className = 'orgchart-minimap-node';
    minimapNodeElement.style.left = Math.max((nodeRect.left - chartRect.left) / chartScale, 0) + 'px';
    minimapNodeElement.style.top = Math.max(nodeTop + ((nodeRect.height / chartScale - MINIMAP_NODE_HEIGHT) / 2), 0) + 'px';
    minimapNodeElement.style.width = Math.max(nodeRect.width / chartScale, 6) + 'px';
    minimapNodeElement.style.height = MINIMAP_NODE_HEIGHT + 'px';
    minimapNodeElement.style.backgroundColor = getMinimapNodeColor(nodeElement);
    fragment.appendChild(minimapNodeElement);
  });

  minimapContentElement.innerHTML = '';
  minimapContentElement.appendChild(fragment);
}

// A minimum-size handle must still reach both ends of a very large tree.
export const minimapMethods = {
  attachMinimap: function () {
    const orgChart = this;
    const chartContainerElement = this.chartContainer;
    const chartElement = this.chart;
    let minimapElement;
    let minimapStageElement;
    let minimapContentElement;
    let minimapViewportElement;
    let minimapWheelBoundHandler;
    let minimapPointerDownBoundHandler;
    let minimapViewportChangeBoundHandler;
    let minimapMutationObserver;
    let minimapResizeObserver;

    if (!chartContainerElement || !chartElement) {
      return;
    }

    this.detachMinimap();
    if (!getWindow().getComputedStyle(chartContainerElement).position || getWindow().getComputedStyle(chartContainerElement).position === 'static') {
      setState(chartContainerElement, 'minimapOriginalPosition', chartContainerElement.style.position || '');
      setState(chartContainerElement, 'minimapManagedPosition', true);
      chartContainerElement.style.position = 'relative';
    }

    minimapElement = getDocument().createElement('div');
    minimapElement.className = 'orgchart-minimap';
    minimapStageElement = getDocument().createElement('div');
    minimapStageElement.className = 'orgchart-minimap-stage';
    minimapContentElement = getDocument().createElement('div');
    minimapContentElement.className = 'orgchart-minimap-content';
    minimapViewportElement = getDocument().createElement('div');
    minimapViewportElement.className = 'orgchart-minimap-viewport';

    minimapStageElement.appendChild(minimapContentElement);
    minimapStageElement.appendChild(minimapViewportElement);
    minimapElement.appendChild(minimapStageElement);
    chartContainerElement.appendChild(minimapElement);

    minimapWheelBoundHandler = function (event: WheelEvent) {
      orgChart.minimapWheelHandler(event);
    };
    minimapPointerDownBoundHandler = function (event: MouseEvent) {
      orgChart.minimapStartHandler(event);
    };
    minimapViewportChangeBoundHandler = function () {
      orgChart.scheduleMinimapUpdate();
    };

    minimapElement.addEventListener('wheel', minimapWheelBoundHandler, { passive: false });
    minimapViewportElement.addEventListener('mousedown', minimapPointerDownBoundHandler);
    chartContainerElement.addEventListener('scroll', minimapViewportChangeBoundHandler);
    getWindow().addEventListener('resize', minimapViewportChangeBoundHandler);

    if (!this.canvasTree && typeof getWindow().MutationObserver !== 'undefined') {
      minimapMutationObserver = new (getWindow().MutationObserver)(function (mutations) {
        const controlsSelector = '.edge, .toggleBtn, .backToCompactSymbol, .backToLooseSymbol';
        const needsRefresh = mutations.some(function (mutation) {
          if (mutation.type === 'childList') {
            return Array.from(mutation.addedNodes).concat(Array.from(mutation.removedNodes)).some(function (node) {
              return !isElementNode(node) || !node.matches(controlsSelector);
            });
          }
          if (!isElementNode(mutation.target) || mutation.target.matches(controlsSelector)) {
            return false;
          }
          const layoutClasses = function (value: string | null) {
            return (value || '').split(/\s+/).filter(function (className) {
              return className && !['controls-active', 'focused', 'allowedDrop', 'currentDropTarget'].includes(className);
            }).sort().join(' ');
          };
          return layoutClasses(mutation.oldValue) !== layoutClasses(mutation.target.getAttribute('class'));
        });
        if (needsRefresh) {
          orgChart.scheduleMinimapUpdate(true);
        }
      });
      minimapMutationObserver.observe(chartElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeOldValue: true,
        attributeFilter: ['class']
      });
    }
    if (typeof getWindow().ResizeObserver !== 'undefined') {
      minimapResizeObserver = new (getWindow().ResizeObserver)(function () {
        orgChart.scheduleMinimapUpdate(true);
      });
      minimapResizeObserver.observe(chartContainerElement);
      minimapResizeObserver.observe(chartElement);
    }

    setState(chartElement, 'minimapElement', minimapElement);
    setState(chartElement, 'minimapStageElement', minimapStageElement);
    setState(chartElement, 'minimapContentElement', minimapContentElement);
    setState(chartElement, 'minimapViewportElement', minimapViewportElement);
    setState(chartElement, 'minimapWheelBoundHandler', minimapWheelBoundHandler);
    setState(chartElement, 'minimapPointerDownBoundHandler', minimapPointerDownBoundHandler);
    setState(chartElement, 'minimapViewportChangeBoundHandler', minimapViewportChangeBoundHandler);
    setState(chartElement, 'minimapMutationObserver', minimapMutationObserver || null);
    setState(chartElement, 'minimapResizeObserver', minimapResizeObserver || null);

    this.updateMinimap(true);
  },
  detachMinimap: function () {
    const chartContainerElement = this.chartContainer;
    const chartElement = this.chart;
    let minimapElement;
    let minimapViewportElement;
    let minimapWheelBoundHandler;
    let minimapPointerDownBoundHandler;
    let minimapMoveBoundHandler;
    let minimapEndBoundHandler;
    let minimapMutationObserver;
    let minimapViewportChangeBoundHandler;
    let minimapResizeObserver;

    if (chartElement) {
      const frame = getState(chartElement, 'minimapFrame');
      if (frame !== null && frame !== undefined) {
        if (getWindow().cancelAnimationFrame) {
          getWindow().cancelAnimationFrame(frame);
        } else {
          getWindow().clearTimeout(frame);
        }
        setState(chartElement, 'minimapFrame', null);
      }
      minimapElement = getState(chartElement, 'minimapElement');
      minimapViewportElement = getState(chartElement, 'minimapViewportElement');
      minimapWheelBoundHandler = getState(chartElement, 'minimapWheelBoundHandler');
      minimapPointerDownBoundHandler = getState(chartElement, 'minimapPointerDownBoundHandler');
      minimapMoveBoundHandler = getState(chartElement, 'minimapMoveBoundHandler');
      minimapEndBoundHandler = getState(chartElement, 'minimapEndBoundHandler');
      minimapMutationObserver = getState(chartElement, 'minimapMutationObserver');
      minimapViewportChangeBoundHandler = getState(chartElement, 'minimapViewportChangeBoundHandler');
      minimapResizeObserver = getState(chartElement, 'minimapResizeObserver');

      if (minimapElement && minimapWheelBoundHandler) {
        minimapElement.removeEventListener('wheel', minimapWheelBoundHandler);
      }
      if (minimapViewportElement && minimapPointerDownBoundHandler) {
        minimapViewportElement.removeEventListener('mousedown', minimapPointerDownBoundHandler);
      }
      if (minimapMoveBoundHandler) {
        getDocument().removeEventListener('mousemove', minimapMoveBoundHandler);
      }
      if (minimapEndBoundHandler) {
        getDocument().removeEventListener('mouseup', minimapEndBoundHandler);
      }
      if (minimapMutationObserver) {
        minimapMutationObserver.disconnect();
      }
      if (minimapViewportChangeBoundHandler) {
        chartContainerElement?.removeEventListener('scroll', minimapViewportChangeBoundHandler);
        getWindow().removeEventListener('resize', minimapViewportChangeBoundHandler);
      }
      if (minimapResizeObserver) {
        minimapResizeObserver.disconnect();
      }
      if (minimapElement && minimapElement.parentElement) {
        minimapElement.remove();
      }

      [
        'minimapElement',
        'minimapStageElement',
        'minimapContentElement',
        'minimapViewportElement',
        'minimapWheelBoundHandler',
        'minimapPointerDownBoundHandler',
        'minimapMoveBoundHandler',
        'minimapEndBoundHandler',
        'minimapMutationObserver',
        'minimapViewportChangeBoundHandler',
        'minimapResizeObserver',
        'minimapDragState',
        'minimapScale',
        'minimapOffsetX',
        'minimapOffsetY',
        'minimapContentWidth',
        'minimapContentHeight'
      ].forEach(function (key) {
        setState(chartElement, key, null);
      });
    }

    if (chartContainerElement && getState(chartContainerElement, 'minimapManagedPosition')) {
      chartContainerElement.style.position = getState(chartContainerElement, 'minimapOriginalPosition') || '';
      setState(chartContainerElement, 'minimapManagedPosition', null);
      setState(chartContainerElement, 'minimapOriginalPosition', null);
    }
  },
  minimapWheelHandler: function (event: WheelEvent) {
    const chartContainerElement = this.chartContainer;

    if (!this.chart || !chartContainerElement) {
      return;
    }
    if (typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    if (typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }

    this.setChartScale(this.chart, wheelScale(event), {
      x: chartContainerElement.getBoundingClientRect().left + (chartContainerElement.clientWidth / 2),
      y: chartContainerElement.getBoundingClientRect().top + (chartContainerElement.clientHeight / 2)
    });
  },
  minimapStartHandler: function (event: MouseEvent) {
    const chartElement = this.chart;
    const minimapViewportElement = chartElement ? getState(chartElement, 'minimapViewportElement') : null;
    const minimapMoveBoundHandler = this.minimapMoveHandler.bind(this);
    const minimapEndBoundHandler = this.minimapEndHandler.bind(this);
    const viewportRect = minimapViewportElement ? minimapViewportElement.getBoundingClientRect() : null;

    if (!chartElement || !minimapViewportElement || !viewportRect) {
      return;
    }
    if (typeof event.preventDefault === 'function') {
      event.preventDefault();
    }

    setState(chartElement, 'minimapDragState', {
      startClientX: event.clientX,
      startClientY: event.clientY,
      startLeft: viewportRect.left,
      startTop: viewportRect.top,
      viewportWidth: viewportRect.width,
      viewportHeight: viewportRect.height
    });
    setState(chartElement, 'minimapMoveBoundHandler', minimapMoveBoundHandler);
    setState(chartElement, 'minimapEndBoundHandler', minimapEndBoundHandler);
    getDocument().addEventListener('mousemove', minimapMoveBoundHandler);
    getDocument().addEventListener('mouseup', minimapEndBoundHandler);
  },
  minimapMoveHandler: function (event: MouseEvent) {
    const chartElement = this.chart;
    const dragState = chartElement ? getState(chartElement, 'minimapDragState') : null;
    const minimapStageElement = chartElement ? getState(chartElement, 'minimapStageElement') : null;
    let stageRect;

    if (!chartElement || !dragState || !minimapStageElement) {
      return;
    }

    stageRect = minimapStageElement.getBoundingClientRect();
    this.moveChartFromMinimap(
      dragState.startLeft + (event.clientX - dragState.startClientX) - stageRect.left,
      dragState.startTop + (event.clientY - dragState.startClientY) - stageRect.top,
      dragState.viewportWidth,
      dragState.viewportHeight
    );
  },
  minimapEndHandler: function () {
    const chartElement = this.chart;
    if (!chartElement) return;
    const minimapMoveBoundHandler = chartElement ? getState(chartElement, 'minimapMoveBoundHandler') : null;
    const minimapEndBoundHandler = chartElement ? getState(chartElement, 'minimapEndBoundHandler') : null;

    if (minimapMoveBoundHandler) {
      getDocument().removeEventListener('mousemove', minimapMoveBoundHandler);
      setState(chartElement, 'minimapMoveBoundHandler', null);
    }
    if (minimapEndBoundHandler) {
      getDocument().removeEventListener('mouseup', minimapEndBoundHandler);
      setState(chartElement, 'minimapEndBoundHandler', null);
    }
    if (chartElement) {
      setState(chartElement, 'minimapDragState', null);
    }
  },
  moveChartFromMinimap: function (stageLeft: number, stageTop: number, viewportWidth: number, viewportHeight: number) {
    const chartElement = this.chart;
    const chartContainerElement = this.chartContainer;
    const minimapStageElement = chartElement ? getState(chartElement, 'minimapStageElement') : null;
    const minimapScale = chartElement ? getState(chartElement, 'minimapScale') : null;
    const minimapOffsetX = chartElement ? getState(chartElement, 'minimapOffsetX') : 0;
    const minimapOffsetY = chartElement ? getState(chartElement, 'minimapOffsetY') : 0;
    if (!chartElement || !chartContainerElement || !minimapStageElement || !minimapScale) return;
    this.rendererView?.moveFromMinimap(stageLeft - minimapOffsetX, stageTop - minimapOffsetY,
      minimapScale, viewportWidth, viewportHeight);
  },
  scheduleMinimapUpdate: function (forceRefresh?: boolean) {
    const chart = this.chart;
    if (!chart || !this.options.minimap || !getState(chart, 'minimapElement')) {
      return;
    }
    setState(chart, 'minimapNeedsRefresh', !!forceRefresh || !!getState(chart, 'minimapNeedsRefresh'));
    if (getState(chart, 'minimapFrame') !== null && getState(chart, 'minimapFrame') !== undefined) {
      return;
    }
    const schedule = getWindow().requestAnimationFrame
      ? getWindow().requestAnimationFrame.bind(getWindow())
      : function (callback: FrameRequestCallback) { return getWindow().setTimeout(callback, 0); };
    setState(chart, 'minimapFrame', schedule(function (this: RuntimeChart) {
      setState(chart, 'minimapFrame', null);
      const refresh = getState(chart, 'minimapNeedsRefresh');
      setState(chart, 'minimapNeedsRefresh', false);
      if (this.chart === chart && this.options.minimap) {
        this.updateMinimap(refresh);
      }
    }.bind(this)));
  },
  updateMinimap: function (forceRefresh?: boolean) {
    const chartElement = this.chart;
    const chartContainerElement = this.chartContainer;
    if (!this.options || !this.options.minimap || !chartElement || !chartContainerElement
      || !getState(chartElement, 'minimapElement')) {
      return;
    }
    const minimapStageElement = chartElement ? getState(chartElement, 'minimapStageElement') : null;
    const minimapContentElement = chartElement ? getState(chartElement, 'minimapContentElement') : null;
    const minimapViewportElement = chartElement ? getState(chartElement, 'minimapViewportElement') : null;
    const renderer = this.rendererView;
    if (!renderer || !minimapStageElement || !minimapContentElement || !minimapViewportElement) return;
    const bounds = renderer.minimapBounds();
    const { width: contentWidth, height: contentHeight } = bounds;
    const stageWidth = minimapStageElement.clientWidth || 180;
    const stageHeight = minimapStageElement.clientHeight || 120;
    const minimapScale = Math.min(stageWidth / Math.max(contentWidth, 1), stageHeight / Math.max(contentHeight, 1));
    const minimapOffsetX = (stageWidth - contentWidth * minimapScale) / 2;
    const minimapOffsetY = (stageHeight - contentHeight * minimapScale) / 2;
    if (forceRefresh || !minimapContentElement.firstElementChild) {
      renderer.renderOverview(minimapContentElement, minimapScale);
    }
    const minimapElement = getState(chartElement, 'minimapElement');
    minimapElement.style.transform = 'translate(' + chartContainerElement.scrollLeft + 'px, ' + chartContainerElement.scrollTop + 'px)';

    const contentScale = renderer.overviewScale(minimapScale);
    minimapContentElement.style.width = contentWidth * contentScale + 'px';
    minimapContentElement.style.height = contentHeight * contentScale + 'px';
    minimapContentElement.style.transformOrigin = '0 0';
    minimapContentElement.style.transform = 'translate(' + minimapOffsetX + 'px, ' + minimapOffsetY + 'px) scale(' + (minimapScale / contentScale) + ')';

    const { left: viewportLeft, top: viewportTop, width: viewportWidth, height: viewportHeight } =
      renderer.minimapViewport(bounds, minimapScale);
    minimapViewportElement.style.width = viewportWidth + 'px';
    minimapViewportElement.style.height = viewportHeight + 'px';
    minimapViewportElement.style.transform = 'translate(' + (minimapOffsetX + viewportLeft) + 'px, ' + (minimapOffsetY + viewportTop) + 'px)';

    setState(chartElement, 'minimapScale', minimapScale);
    setState(chartElement, 'minimapOffsetX', minimapOffsetX);
    setState(chartElement, 'minimapOffsetY', minimapOffsetY);
    setState(chartElement, 'minimapContentWidth', contentWidth);
    setState(chartElement, 'minimapContentHeight', contentHeight);
  },
  //
} satisfies ThisType<RuntimeChart>;
