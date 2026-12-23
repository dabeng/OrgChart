import { getWindow } from '../core/Elements';
import type { ChartWindow } from '../core/Options';
import type { CanvasLibrary } from '../renderers/CanvasRenderer';
import type { CanvasHtmlRenderer } from '../renderers/CanvasExport';

type PDF = NonNullable<ChartWindow['jsPDF']>;
interface Loaders {
  html(): Promise<CanvasHtmlRenderer>;
  pdf(): Promise<PDF>;
  canvas(): Promise<CanvasLibrary>;
}

let loaders: Loaders | undefined;
let pending: Promise<void> | undefined;
let pdf: PDF | undefined;
let html: CanvasHtmlRenderer | undefined;
export let canvasEngine: CanvasLibrary | undefined;

export function installLoaders(dependencies: Loaders) {
  loaders = dependencies;
}

export function loadCanvas(): Promise<void> {
  if (canvasEngine) return Promise.resolve();
  if (!loaders) throw new Error('Canvas loader requires the light module entry');
  return pending ??= loaders.canvas().then(engine => {
    canvasEngine = engine;
  }).finally(() => { pending = undefined; });
}

export function pdfConstructor() {
  const win = getWindow();
  return win.jsPDF ?? win.jspdf?.jsPDF ?? pdf;
}

export async function ensurePDF() {
  if (!pdfConstructor() && loaders) pdf = await loaders.pdf();
}

declare const html2canvas: CanvasHtmlRenderer | undefined;
export function htmlRenderer(): CanvasHtmlRenderer | undefined {
  const provided = getWindow().html2canvas ?? (typeof html2canvas === 'function' ? html2canvas : undefined);
  if (provided || !loaders) return provided;
  const source = loaders;
  return async (element, options) => {
    const render = html ??= await source.html();
    return render(element, options);
  };
}
