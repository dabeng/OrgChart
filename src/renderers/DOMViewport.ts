// DOM transforms are read in the chart element’s own document.

export function getChartTransform(chartElement: HTMLElement) {
  let currentTransform;
  let matrixValues = [1, 0, 0, 1, 0, 0];
  let currentScale = 1;
  let currentTranslateX = 0;
  let currentTranslateY = 0;

  if (!chartElement) {
    return {
      scale: currentScale,
      translateX: currentTranslateX,
      translateY: currentTranslateY,
      matrix: matrixValues
    };
  }

  currentTransform = chartElement.ownerDocument.defaultView?.getComputedStyle(chartElement).transform || chartElement.style.transform || 'none';
  if (currentTransform && currentTransform !== 'none') {
    if (currentTransform.indexOf('matrix3d(') === 0) {
      matrixValues = currentTransform.slice(9, -1).split(',').map(function (value) {
        return parseFloat(value.trim());
      });
      currentScale = Math.hypot(matrixValues[0], matrixValues[1], matrixValues[2]) || 1;
      currentTranslateX = matrixValues[12] || 0;
      currentTranslateY = matrixValues[13] || 0;
    } else if (currentTransform.indexOf('matrix(') === 0) {
      matrixValues = currentTransform.slice(7, -1).split(',').map(function (value) {
        return parseFloat(value.trim());
      });
      currentScale = Math.hypot(matrixValues[0], matrixValues[1]) || 1;
      currentTranslateX = matrixValues[4] || 0;
      currentTranslateY = matrixValues[5] || 0;
    } else if (currentTransform.indexOf('scale3d(') === 0) {
      matrixValues = currentTransform.slice(8, -1).split(',').map(function (value) {
        return parseFloat(value.trim());
      });
      currentScale = Math.abs(matrixValues[0]) || 1;
      matrixValues = [matrixValues[0], 0, 0, 0, 0, matrixValues[1], 0, 0, 0, 0, matrixValues[2], 0, 0, 0, 0, 1];
    } else if (currentTransform.indexOf('scale(') === 0) {
      matrixValues = currentTransform.slice(6, -1).split(',').map(function (value) {
        return parseFloat(value.trim());
      });
      currentScale = Math.abs(matrixValues[0]) || 1;
      matrixValues = [matrixValues[0], 0, 0, matrixValues[1] === undefined ? matrixValues[0] : matrixValues[1], 0, 0];
    }
  }

  return {
    scale: currentScale,
    translateX: currentTranslateX,
    translateY: currentTranslateY,
    matrix: matrixValues
  };
}

export function applyChartTransform(chartElement: HTMLElement, chartTransform: ReturnType<typeof getChartTransform>,
  scale: number, translateX: number, translateY: number) {
  const matrixValues = chartTransform.matrix.slice();
  const scaleRatio = scale / chartTransform.scale;
  const is3d = matrixValues.length === 16;
  const linearIndexes = is3d ? [0, 1, 2, 4, 5, 6, 8, 9, 10] : [0, 1, 2, 3];

  linearIndexes.forEach(function (index) {
    matrixValues[index] *= scaleRatio;
  });
  matrixValues[is3d ? 12 : 4] = translateX;
  matrixValues[is3d ? 13 : 5] = translateY;
  chartElement.style.transformOrigin = '0 0';
  chartElement.style.transform = (is3d ? 'matrix3d(' : 'matrix(') + matrixValues.join(', ') + ')';
}

export function cardRect(node: HTMLElement) {
  const face = node.matches('.compact.looseMode') && node.querySelector(':scope > .title');
  return (face || node).getBoundingClientRect();
}
