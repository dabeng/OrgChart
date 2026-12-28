import { type RuntimeChart } from '../core/ChartState';
import { getDocument, getElement, getState, isElementNode, setState } from '../core/Elements';
import { nativeOf, type PanEndAction, type Wrapped } from '../core/Options';
import { clampValue } from '../renderers/CanvasView';
import { applyChartTransform, getChartTransform } from '../renderers/DOMViewport';

export function wheelScale(event: { deltaY: number }) {
  return 1 + (event.deltaY > 0 ? -0.2 : 0.2);
}

export const viewportMethods = {
  panStartHandler: function (e: Wrapped<MouseEvent | TouchEvent> & { chart?: HTMLElement }) {
    const orgChart = this;
    const nativeEvent = nativeOf(e);
    if ('button' in nativeEvent && nativeEvent.button === 2) return;
    const chartElement = getElement(e.chart || nativeEvent.currentTarget);
    const targetElement = isElementNode(nativeEvent.target) ? nativeEvent.target : null;
    if (!chartElement) {
      return;
    }
    this.panEndHandler({ chart: chartElement });
    if ((targetElement && typeof targetElement.closest === 'function' && targetElement.closest('.node, .oc-text-box')) || ('touches' in nativeEvent && nativeEvent.touches.length > 1)) {
      setState(chartElement, 'panning', false);
      return;
    } else {
      chartElement.style.cursor = 'move';
      setState(chartElement, 'panning', true);
    }
    const chartTransform = getChartTransform(chartElement);
    const point = 'targetTouches' in nativeEvent ? nativeEvent.targetTouches[0] : nativeEvent;
    const startX = typeof point.pageX === 'number' ? point.pageX : point.clientX;
    const startY = typeof point.pageY === 'number' ? point.pageY : point.clientY;
    const beforeRect = chartElement.getBoundingClientRect();
    applyChartTransform(chartElement, chartTransform, chartTransform.scale, chartTransform.translateX, chartTransform.translateY);
    const afterRect = chartElement.getBoundingClientRect();
    chartTransform.translateX += beforeRect.left - afterRect.left;
    chartTransform.translateY += beforeRect.top - afterRect.top;
    applyChartTransform(chartElement, chartTransform, chartTransform.scale, chartTransform.translateX, chartTransform.translateY);
    const panMoveHandler = function (event: MouseEvent | TouchEvent) {
      if (!getState(chartElement, 'panning') || ('targetTouches' in event && event.targetTouches.length !== 1)) {
        return;
      }
      const currentPoint = 'targetTouches' in event ? event.targetTouches[0] : event;
      const currentX = typeof currentPoint.pageX === 'number' ? currentPoint.pageX : currentPoint.clientX;
      const currentY = typeof currentPoint.pageY === 'number' ? currentPoint.pageY : currentPoint.clientY;
      applyChartTransform(chartElement, chartTransform, chartTransform.scale,
        chartTransform.translateX + currentX - startX, chartTransform.translateY + currentY - startY);
      orgChart.scheduleMinimapUpdate();
    };

    setState(chartElement, 'panMoveHandler', panMoveHandler);
    chartElement.addEventListener('mousemove', panMoveHandler);
    chartElement.addEventListener('touchmove', panMoveHandler);
  },
  //
  panEndHandler: function (e: PanEndAction) {
    const nativeEvent = e.originalEvent || e;
    const chartElement = getElement(e.chart || nativeEvent.chart || nativeEvent.currentTarget);
    let panMoveHandler;

    if (!chartElement) {
      return;
    }

    if (getState(chartElement, 'panning') || getState(chartElement, 'panMoveHandler')) {
      panMoveHandler = getState(chartElement, 'panMoveHandler');
      setState(chartElement, 'panning', false);
      chartElement.style.cursor = 'default';
      if (panMoveHandler) {
        chartElement.removeEventListener('mousemove', panMoveHandler);
        chartElement.removeEventListener('touchmove', panMoveHandler);
        setState(chartElement, 'panMoveHandler', null);
      }
    }
  },
  //
  bindPan: function () {
    const orgChart = this;
    const chartContainerElement = this.chartContainer;
    const chartElement = this.chart;
    let panStartBoundHandler;
    let panEndBoundHandler;

    if (!chartContainerElement || !chartElement) {
      return;
    }

    this.unbindPan();
    setState(chartElement, 'panOriginalOverflow', chartContainerElement.style.overflow);
    setState(chartElement, 'panManagedOverflow', true);
    chartContainerElement.style.overflow = 'hidden';
    panStartBoundHandler = function (event: MouseEvent | TouchEvent) {
      orgChart.panStartHandler({
        chart: chartElement,
        originalEvent: event
      });
    };
    panEndBoundHandler = function () {
      orgChart.panEndHandler({
        chart: chartElement
      });
    };

    setState(chartElement, 'panStartBoundHandler', panStartBoundHandler);
    setState(chartElement, 'panEndBoundHandler', panEndBoundHandler);
    chartElement.addEventListener('mousedown', panStartBoundHandler);
    chartElement.addEventListener('touchstart', panStartBoundHandler);
    getDocument().addEventListener('mouseup', panEndBoundHandler);
    getDocument().addEventListener('touchend', panEndBoundHandler);
    getDocument().addEventListener('touchcancel', panEndBoundHandler);
  },
  //
  unbindPan: function () {
    const chartContainerElement = this.chartContainer;
    const chartElement = this.chart;
    let panStartBoundHandler;
    let panEndBoundHandler;

    if (!chartContainerElement || !chartElement) {
      return;
    }

    if (getState(chartElement, 'panManagedOverflow')) {
      chartContainerElement.style.overflow = getState(chartElement, 'panOriginalOverflow') || '';
      setState(chartElement, 'panManagedOverflow', false);
    }
    panStartBoundHandler = getState(chartElement, 'panStartBoundHandler');
    panEndBoundHandler = getState(chartElement, 'panEndBoundHandler');
    if (panStartBoundHandler) {
      chartElement.removeEventListener('mousedown', panStartBoundHandler);
      chartElement.removeEventListener('touchstart', panStartBoundHandler);
      setState(chartElement, 'panStartBoundHandler', null);
    }
    if (panEndBoundHandler) {
      getDocument().removeEventListener('mouseup', panEndBoundHandler);
      getDocument().removeEventListener('touchend', panEndBoundHandler);
      getDocument().removeEventListener('touchcancel', panEndBoundHandler);
      setState(chartElement, 'panEndBoundHandler', null);
    }
  },
  //
  zoomWheelHandler: function (e: Wrapped<WheelEvent> & { orgChart: RuntimeChart }) {
    const nativeEvent = nativeOf(e);
    const orgChart = e.orgChart;
    const chartContainerElement = orgChart ? orgChart.chartContainer : null;
    const chartContainerRect = chartContainerElement && typeof chartContainerElement.getBoundingClientRect === 'function'
      ? chartContainerElement.getBoundingClientRect()
      : null;
    const hasPointerPosition = nativeEvent && typeof nativeEvent.clientX === 'number' && typeof nativeEvent.clientY === 'number';
    let zoomAnchor: { x: number; y: number } | null = null;

    if (!orgChart || !orgChart.chart || !chartContainerElement) {
      return;
    }

    if (chartContainerRect && hasPointerPosition) {
      if (nativeEvent.clientX < chartContainerRect.left || nativeEvent.clientX > chartContainerRect.right
        || nativeEvent.clientY < chartContainerRect.top || nativeEvent.clientY > chartContainerRect.bottom) {
        return;
      }

      zoomAnchor = {
        x: nativeEvent.clientX,
        y: nativeEvent.clientY
      };
    }

    if (nativeEvent && typeof nativeEvent.preventDefault === 'function') {
      nativeEvent.preventDefault();
    }
    const newScale = wheelScale(nativeEvent);
    orgChart.setChartScale(orgChart.chart, newScale, zoomAnchor ?? undefined);
  },
  //
  zoomStartHandler: function (e: Wrapped<TouchEvent> & { orgChart: RuntimeChart }) {
    let orgChart;
    let chartElement;
    let dist;
    let pinchCenter;
    const nativeEvent = nativeOf(e);

    if(nativeEvent.touches && nativeEvent.touches.length === 2) {
      orgChart = e.orgChart;
      chartElement = orgChart.chart;
      if (!chartElement) {
        return;
      }
      setState(chartElement, 'pinching', true);
      dist = orgChart.getPinchDist(nativeEvent);
      pinchCenter = orgChart.getPinchCenter(nativeEvent);
      setState(chartElement, 'pinchDistStart', dist);
      setState(chartElement, 'pinchDistEnd', dist);
      setState(chartElement, 'pinchCenterStart', pinchCenter);
      setState(chartElement, 'pinchCenterEnd', pinchCenter);
    }
  },
  zoomingHandler: function (e: Wrapped<TouchEvent> & { orgChart: RuntimeChart }) {
    const nativeEvent = nativeOf(e);
    const orgChart = e.orgChart;
    const chartElement = orgChart.chart;
    let dist;
    let pinchCenter;

    if(chartElement && getState(chartElement, 'pinching') && nativeEvent.touches && nativeEvent.touches.length === 2) {
      dist = orgChart.getPinchDist(nativeEvent);
      pinchCenter = orgChart.getPinchCenter(nativeEvent);
      setState(chartElement, 'pinchDistEnd', dist);
      setState(chartElement, 'pinchCenterEnd', pinchCenter);
    }
  },
  zoomEndHandler: function (e: { orgChart: RuntimeChart }) {
    const orgChart = e.orgChart;
    const chartElement = orgChart.chart;
    let diff;
    let pinchCenter;

    if(chartElement && getState(chartElement, 'pinching')) {
      setState(chartElement, 'pinching', false);
      diff = getState(chartElement, 'pinchDistEnd') - getState(chartElement, 'pinchDistStart');
      pinchCenter = getState(chartElement, 'pinchCenterEnd') || getState(chartElement, 'pinchCenterStart') || null;
      if (diff > 0) {
        orgChart.setChartScale(orgChart.chart, 1.2, pinchCenter);
      } else if (diff < 0) {
        orgChart.setChartScale(orgChart.chart, 0.8, pinchCenter);
      }
    }
  },
  //
  bindZoom: function () {
    const orgChart = this;
    const chartContainerElement = this.chartContainer;
    const chartElement = this.chart;
    let zoomWheelBoundHandler;
    let zoomStartBoundHandler;
    let zoomingBoundHandler;
    let zoomEndBoundHandler;

    if (!chartContainerElement || !chartElement) {
      return;
    }

    this.unbindZoom();
    zoomWheelBoundHandler = function (event: WheelEvent) {
      orgChart.zoomWheelHandler({
        orgChart: orgChart,
        originalEvent: event
      });
    };
    zoomStartBoundHandler = function (event: TouchEvent) {
      orgChart.zoomStartHandler({
        orgChart: orgChart,
        originalEvent: event
      });
    };
    zoomingBoundHandler = function (event: TouchEvent) {
      orgChart.zoomingHandler({
        orgChart: orgChart,
        originalEvent: event
      });
    };
    zoomEndBoundHandler = function () {
      orgChart.zoomEndHandler({
        orgChart: orgChart
      });
    };

    setState(chartElement, 'zoomWheelBoundHandler', zoomWheelBoundHandler);
    setState(chartElement, 'zoomStartBoundHandler', zoomStartBoundHandler);
    setState(chartElement, 'zoomingBoundHandler', zoomingBoundHandler);
    setState(chartElement, 'zoomEndBoundHandler', zoomEndBoundHandler);
    chartContainerElement.addEventListener('wheel', zoomWheelBoundHandler);
    chartContainerElement.addEventListener('touchstart', zoomStartBoundHandler);
    getDocument().addEventListener('touchmove', zoomingBoundHandler);
    getDocument().addEventListener('touchend', zoomEndBoundHandler);
  },
  unbindZoom: function () {
    const chartContainerElement = this.chartContainer;
    const chartElement = this.chart;
    let zoomWheelBoundHandler;
    let zoomStartBoundHandler;
    let zoomingBoundHandler;
    let zoomEndBoundHandler;

    if (!chartContainerElement || !chartElement) {
      return;
    }

    zoomWheelBoundHandler = getState(chartElement, 'zoomWheelBoundHandler');
    zoomStartBoundHandler = getState(chartElement, 'zoomStartBoundHandler');
    zoomingBoundHandler = getState(chartElement, 'zoomingBoundHandler');
    zoomEndBoundHandler = getState(chartElement, 'zoomEndBoundHandler');
    if (zoomWheelBoundHandler) {
      chartContainerElement.removeEventListener('wheel', zoomWheelBoundHandler);
      setState(chartElement, 'zoomWheelBoundHandler', null);
    }
    if (zoomStartBoundHandler) {
      chartContainerElement.removeEventListener('touchstart', zoomStartBoundHandler);
      setState(chartElement, 'zoomStartBoundHandler', null);
    }
    if (zoomingBoundHandler) {
      getDocument().removeEventListener('touchmove', zoomingBoundHandler);
      setState(chartElement, 'zoomingBoundHandler', null);
    }
    if (zoomEndBoundHandler) {
      getDocument().removeEventListener('touchend', zoomEndBoundHandler);
      setState(chartElement, 'zoomEndBoundHandler', null);
    }
  },
  //
  getPinchDist: function (e: Wrapped<TouchEvent>) {
    const nativeEvent = nativeOf(e);

    return Math.sqrt((nativeEvent.touches[0].clientX - nativeEvent.touches[1].clientX) * (nativeEvent.touches[0].clientX - nativeEvent.touches[1].clientX) +
    (nativeEvent.touches[0].clientY - nativeEvent.touches[1].clientY) * (nativeEvent.touches[0].clientY - nativeEvent.touches[1].clientY));
  },
  getPinchCenter: function (e: Wrapped<TouchEvent>) {
    const nativeEvent = nativeOf(e);

    return {
      x: (nativeEvent.touches[0].clientX + nativeEvent.touches[1].clientX) / 2,
      y: (nativeEvent.touches[0].clientY + nativeEvent.touches[1].clientY) / 2
    };
  },
  //
  setChartScale: function (chartEl: HTMLElement | null, newScale: number, zoomAnchor?: { x: number; y: number }) {
    this.interaction.stopAnimation?.();
    const chartElement = getElement(chartEl);
    if (!chartElement || !Number.isFinite(newScale) || newScale <= 0) return;
    if (chartElement === this.chart && this.rendererView) this.rendererView.setScale(newScale, zoomAnchor);
    else scaleDomChart(this, chartElement, newScale, zoomAnchor);
  },
  //
} satisfies ThisType<RuntimeChart>;

export function scaleDomChart(chart: RuntimeChart, element: HTMLElement, factor: number, anchor?: { x: number; y: number }) {
  const opts = getState(element, 'options');
  const transform = getChartTransform(element);
  const scale = clampValue(transform.scale * factor, opts.zoomoutLimit, opts.zoominLimit);
  if (scale === transform.scale) return;
  let { translateX, translateY } = transform;
  const before = element.getBoundingClientRect?.();
  const container = !anchor && chart.chartContainer?.getBoundingClientRect?.();
  if (container) anchor = { x: container.left + container.width / 2, y: container.top + container.height / 2 };
  applyChartTransform(element, transform, scale, translateX, translateY);
  if (anchor && before && typeof anchor.x === 'number' && typeof anchor.y === 'number' && transform.scale !== 0) {
    const ratio = scale / transform.scale;
    const after = element.getBoundingClientRect();
    translateX += anchor.x + (before.left - anchor.x) * ratio - after.left;
    translateY += anchor.y + (before.top - anchor.y) * ratio - after.top;
    applyChartTransform(element, transform, scale, translateX, translateY);
  }
  chart.scheduleMinimapUpdate();
}
