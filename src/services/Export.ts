import type OrgChart = require('../orgchart');
import { type RuntimeChart } from '../core/ChartState';
import { createTriggeredEvent, findAll, getDocument, getWindow } from '../core/Elements';
import { type PdfDocument } from '../core/Options';
import { ensurePDF, pdfConstructor } from './Dependencies';

let exportSequence = 0;

function getPngDataURL(canvas: HTMLCanvasElement) {
  const url = canvas.toDataURL('image/png');
  const prefix = 'data:image/png;base64,';
  if (!url.startsWith(prefix) || url.length === prefix.length) {
    throw new Error('Chart export failed: the browser could not encode the canvas as a PNG');
  }
  return url;
}

async function renderTiles(chart: RuntimeChart, settings: OrgChart.TileOptions) {
  const { width = 2048, height = 2048, signal, onTile, onProgress } = settings;
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0) || typeof onTile !== 'function') {
    throw new TypeError('Expected positive integer tile dimensions and an onTile callback');
  }
  const source = chart.chart, adapter = chart.rendererView;
  if (!source || !adapter) throw new Error('Export requires an initialized chart');
  const size = adapter.exportSize();
  const columns = Math.ceil(size.width / width), rows = Math.ceil(size.height / height);
  const total = columns * rows;
  if (!Number.isSafeInteger(total) || total < 1) throw new RangeError('Invalid export dimensions');
  const token = String(++exportSequence);
  function check() {
    signal?.throwIfAborted();
    if (chart.rendererView !== adapter) throw new Error('Chart changed during export');
  }
  for (let index = 0; index < total; index++) {
    check();
    const x = index % columns * width, y = Math.floor(index / columns) * height;
    const region = { x, y, width: Math.min(width, size.width - x), height: Math.min(height, size.height - y) };
    const old = source.getAttribute('data-orgchart-export');
    source.setAttribute('data-orgchart-export', token);
    let image;
    try {
      image = await adapter.browser.snapshot(token, region);
    } finally {
      if (old === null) source.removeAttribute('data-orgchart-export');
      else source.setAttribute('data-orgchart-export', old);
    }
    check();
    await onTile({ ...region, ...image, index, total });
    check();
    onProgress?.(index + 1, total);
    check();
    if (index + 1 < total) await new Promise<void>(resolve => getWindow().setTimeout(resolve, 0));
  }
  return total;
}

export const exportMethods = {
  exportSVG: function (filename?: string) {
    if (!this.rendererView) throw new Error('Export requires an initialized chart');
    const xml = this.rendererView.vector();
    if (filename) {
      const win = getWindow();
      const url = win.URL.createObjectURL(new win.Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
      const link = getDocument().createElement('a');
      link.download = filename + '.svg';
      link.href = url;
      try { link.click(); } finally { win.setTimeout(() => win.URL.revokeObjectURL(url), 1000); }
    }
    return xml;
  },
  exportTiles: function (settings: OrgChart.TileOptions) { return renderTiles(this, settings); },
  exportPages: async function (settings: OrgChart.PageOptions = {}) {
    const { width = 794, height = 1123, margin = 32, orientation = 'portrait' } = settings;
    const landscape = orientation === 'landscape';
    const w = landscape ? Math.max(width, height) : Math.min(width, height);
    const h = landscape ? Math.min(width, height) : Math.max(width, height);
    if (![width, height, margin].every(Number.isSafeInteger) || margin < 0 || Math.min(w, h) <= margin * 2 ||
      Math.max(w, h) > 10800 || !['landscape', 'portrait'].includes(orientation)) throw new RangeError('Invalid PDF page dimensions');
    settings.signal?.throwIfAborted();
    await ensurePDF();
    const PDF = pdfConstructor();
    if (!PDF) throw new Error('PDF export requires jsPDF');
    const pdf = new PDF({ orientation, unit: 'px', format: [w, h] });
    const total = await renderTiles(this, { ...settings, width: w - 2 * margin, height: h - 2 * margin,
      onTile(tile) {
        if (tile.index) pdf.addPage();
        pdf.addImage(getPngDataURL(tile.canvas), 'png', margin, margin, tile.width, tile.height);
      }
    });
    settings.signal?.throwIfAborted();
    pdf.save((settings.filename ?? this.options.exportFilename) + '.pdf');
    return total;
  },
  exportPDF: function(canvas: HTMLCanvasElement, exportFilename: string, exportScale = 1){
    let doc: PdfDocument;
    const scale = exportScale > 0 ? exportScale : 1;
    // jsPDF clamps each page edge independently at 14,400 pt (10,800 of its default px units).
    // Fit both the page and its image uniformly so the far edge isn't silently cropped.
    const pageScale = Math.min(1 / scale, 10800 / Math.max(canvas.width, canvas.height));
    const docWidth = canvas.width * pageScale;
    const docHeight = canvas.height * pageScale;
    const PDF = pdfConstructor();
    if (typeof PDF !== 'function') {
      throw new Error('PDF export requires jsPDF');
    }

    const png = getPngDataURL(canvas);
    if (docWidth > docHeight) {
      doc = new PDF({
        orientation: 'landscape',
        unit: 'px',
        format: [docWidth, docHeight]
      });
    } else {
      doc = new PDF({
        orientation: 'portrait',
        unit: 'px',
        format: [docHeight, docWidth]
      });
    }
    doc.addImage(png, 'png', 0, 0, docWidth, docHeight);
    doc.save(exportFilename + '.pdf');
  },
  //
  exportPNG: function(canvas: HTMLCanvasElement & { msToBlob?: () => Blob }, exportFilename: string){
    const navigatorObject: Navigator & { msSaveBlob?: (blob: Blob, name: string) => void } = getWindow().navigator;
    const chartContainerElement = this.chartContainer;
    let downloadButtonClassName;
    let downloadAnchorElement;

    if (!chartContainerElement) {
      return;
    }

    if (typeof navigatorObject.msSaveBlob === 'function' && typeof canvas.msToBlob === 'function') {
      const blob = canvas.msToBlob();
      if (!blob || blob.size === 0) throw new Error('Chart export failed: the browser returned an empty PNG');
      navigatorObject.msSaveBlob(blob, exportFilename + '.png');
    } else {
      const url = getPngDataURL(canvas);
      downloadButtonClassName = 'download-btn' + (this.options.chartClass !== '' ? ' ' + this.options.chartClass : '');
      const chartClassNames = this.options.chartClass.split(/\s+/).filter(Boolean);
      downloadAnchorElement = findAll<HTMLAnchorElement>(chartContainerElement, 'a.download-btn').find(function (anchorElement) {
        return chartClassNames.every(function (className: string) {
          return anchorElement.classList.contains(className);
        });
      });

      if (!downloadAnchorElement) {
        downloadAnchorElement = getDocument().createElement('a');
        downloadAnchorElement.className = downloadButtonClassName;
        chartContainerElement.appendChild(downloadAnchorElement);
      }

      this.downloadAnchorElement = downloadAnchorElement;
      downloadAnchorElement.setAttribute('download', exportFilename + '.png');
      downloadAnchorElement.setAttribute('href', url);
      downloadAnchorElement.click();
    }
  },
  //
  export: function (exportFilename?: string, exportFileextension?: OrgChart.Extension): Promise<HTMLCanvasElement> | false {
    const orgChart = this;
    const chartContainerElement = this.chartContainer;
    let maskElement;
    let sourceChartElement;

    exportFilename = (typeof exportFilename !== 'undefined') ?  exportFilename : this.options.exportFilename;
    const extension: OrgChart.Extension = exportFileextension ?? this.options.exportFileextension;
    if ((this.exportState && this.exportState.active) || (chartContainerElement
      && findAll(chartContainerElement, '.spinner').some(function (spinner) {
        return !spinner.closest('.mask.hidden');
      }))) {
      return false;
    }

    sourceChartElement = this.chart;
    if (!chartContainerElement || !sourceChartElement || !chartContainerElement.contains(sourceChartElement)) {
      return false;
    }

    maskElement = chartContainerElement.querySelector<HTMLElement>('.mask');
    if (!maskElement) {
      maskElement = getDocument().createElement('div');
      maskElement.className = 'mask';
      maskElement.insertAdjacentHTML('beforeend', `<i class="${this.options.icons.theme} ${this.options.icons.spinner} spinner"></i>`);
      chartContainerElement.appendChild(maskElement);
    } else {
      maskElement.classList.remove('hidden');
    }
    this.exportMaskElement = maskElement;
    const exportState: { active: boolean; mask: HTMLElement; promise?: Promise<HTMLCanvasElement> } = { active: true, mask: maskElement };
    this.exportState = exportState;
    const exportToken = String(++exportSequence);
    const originalExportToken = sourceChartElement.getAttribute('data-orgchart-export');
    sourceChartElement.setAttribute('data-orgchart-export', exportToken);
    chartContainerElement.classList.add('canvasContainer');
    const adapter = orgChart.rendererView;
    const result = Promise.resolve().then(async function () {
      if (extension.toLowerCase() === 'pdf') await ensurePDF();
      if (!exportState.active || !adapter || orgChart.rendererView !== adapter) {
        throw new Error('Chart was destroyed during export');
      }
      return adapter.browser.snapshot(exportToken);
    })
    .then(function ({ canvas, scale: exportScale }) {
      if (!exportState.active || orgChart.chart !== sourceChartElement) {
        throw new Error('Chart was destroyed during export');
      }

      if (extension.toLowerCase() === 'pdf') {
        orgChart.exportPDF(canvas, exportFilename, exportScale);
      } else {
        orgChart.exportPNG(canvas, exportFilename);
      }

      return canvas;
    }).catch(function (error) {
      sourceChartElement.dispatchEvent(createTriggeredEvent('export-error.orgchart', { error: error }));
      throw error;
    }).finally(function () {
      exportState.active = false;
      maskElement.classList.add('hidden');
      if (originalExportToken === null) {
        sourceChartElement.removeAttribute('data-orgchart-export');
      } else {
        sourceChartElement.setAttribute('data-orgchart-export', originalExportToken);
      }
      if (orgChart.exportState === exportState) {
        chartContainerElement.classList.remove('canvasContainer');
        orgChart.exportState = null;
      }
    });
    exportState.promise = result;
    return result;
  }
} satisfies ThisType<RuntimeChart>;
