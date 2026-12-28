import { type CanvasPoint } from './CanvasView';
import { type LayerSize } from './CanvasRenderer';
import { CanvasAvatarCache } from './CanvasPaint';
import { type ConnectionPen } from './CanvasConnections';
import { type CardDescription, defaultConnectorWidth, describeSurface, drawParts } from './Drawing';

export type CanvasHtmlRenderer = (chart: HTMLElement, options: { x?: number; y?: number; width: number; height: number; scale: number; useCORS: boolean; backgroundColor?: null; onclone(doc: Document): void }) => Promise<HTMLCanvasElement>;
export type ExportRegion = CanvasPoint & LayerSize;

export function boundedExportScale(width: number, height: number, requested: number) {
  return Math.min(Number.isFinite(requested) && requested > 0 ? requested : 1,
    16384 / Math.max(width, height), Math.sqrt(16777216 / (width * height)));
}

interface CanvasExportInput {
  region?: ExportRegion;
  view: HTMLElement;
  size: LayerSize;
  notes: Required<import('../orgchart').TextBox>[];
  padding: number;
  exportScale: number;
  background: string;
  render?: CanvasHtmlRenderer;
  avatars: CanvasAvatarCache;
  signal: AbortSignal;
  paint(ctx: CanvasRenderingContext2D, scale: number, jobs: Promise<void>[], stage: HTMLElement): void;
}

export async function exportCanvas(input: CanvasExportInput) {
  const { view, size, notes, padding, exportScale, background, render, avatars, signal } = input;
  for (const note of notes) {
    size.width = Math.max(size.width, note.x + note.width);
    size.height = Math.max(size.height, note.y + note.height);
  }
  const { x, y: offsetY, width: w, height: h } = input.region ??
    { x: 0, y: 0, width: size.width + padding * 2, height: size.height + padding * 2 };
  const scale = boundedExportScale(w, h, exportScale);
  const canvas = view.ownerDocument.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(w * scale));
  canvas.height = Math.max(1, Math.floor(h * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Cannot create Canvas export context');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.translate(padding - x, padding - offsetY);
  const jobs: Promise<void>[] = [];
  const stage = view.ownerDocument.createElement('div');
  input.paint(ctx, scale, jobs, stage);
  if (jobs.length) await Promise.all(jobs);
  signal.throwIfAborted();
  avatars.trim();
  if (stage.childElementCount) {
    if (!render) throw new Error('Canvas HTML card export requires html2canvas');
    Object.assign(stage.style, { position: 'absolute', left: '-100000px', top: '0',
      width: `${size.width}px`, height: `${size.height}px`, pointerEvents: 'none' });
    view.appendChild(stage);
    try {
      const crop = input.region ? { x: x - padding, y: offsetY - padding, width: w, height: h } : size;
      const image = await render(stage, { ...crop, scale, backgroundColor: null, useCORS: true, onclone() {} });
      signal.throwIfAborted();
      if (input.region) ctx.drawImage(image, x - padding, offsetY - padding, w, h);
      else ctx.drawImage(image, 0, 0, size.width, size.height);
    } finally {
      stage.remove();
    }
  }
  for (const note of notes) {
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.fillRect(note.x, note.y, note.width, note.height);
    ctx.strokeStyle = '#94a3b8';
    ctx.strokeRect(note.x, note.y, note.width, note.height);
    ctx.beginPath();
    ctx.rect(note.x, note.y, note.width, note.height);
    ctx.clip();
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = '#18364f';
    ctx.textBaseline = 'top';
    let y = note.y + 7;
    for (const paragraph of note.text.split('\n')) {
      let line = '';
      for (const char of paragraph) {
        if (ctx.measureText(line + char).width > note.width - 14) {
          ctx.fillText(line, note.x + 7, y);
          y += 19.6;
          line = '';
        }
        line += char;
      }
      ctx.fillText(line, note.x + 7, y);
      y += 19.6;
      if (y >= note.y + note.height) break;
    }
    ctx.restore();
  }
  return { canvas, scale };
}

// Keep paths and text editable. Never serialize user template markup or event handlers.
export function vectorChart(doc: Document, size: LayerSize, style: import('../orgchart').ConnectorStyle | undefined) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size.width} ${size.height}`);
  svg.setAttribute('width', String(size.width));
  svg.setAttribute('height', String(size.height));
  const paths = doc.createElementNS(ns, 'g');
  svg.append(paths);
  function element(name: string, values: Record<string, string | number>, parent: SVGElement = svg) {
    const part = doc.createElementNS(ns, name);
    for (const [key, value] of Object.entries(values)) part.setAttribute(key, String(value));
    parent.appendChild(part);
    return part;
  }
  const line = style?.color ?? '#3a695e';
  function path(d: string, dash = style?.dashed ? '6 4' : 'none') {
    if (d) element('path', { d, fill: 'none', stroke: line, 'stroke-width': style?.width ?? defaultConnectorWidth, 'stroke-dasharray': dash }, paths);
  }
  function card(rect: ExportRegion, description: Partial<CardDescription> & { title: string }) {
    const { content, colors } = description;
    const { x, y, width, height } = rect;
    const group = element('svg', { x, y, width, height, overflow: 'hidden' });
    const surface = describeSurface(colors);
    element('rect', { width, height, rx: surface.radius ?? 0, fill: surface.fill ?? '#eef6f4',
      stroke: surface.stroke ?? line, 'stroke-width': surface.width ?? 1 }, group);
    // Structural SVG excludes external images and interactive controls.
    drawParts({ ...description, avatar: undefined }, colors, width, height, content === undefined ? height : height / 2,
      false, value => value.length * 6, part => {
      if (part.kind === 'badge') {
        element('rect', { x: part.x, y: part.y, width: part.width, height: part.height, fill: part.fill ?? line }, group);
        element('text', { x: part.x + part.width / 2, y: part.y + part.height / 2, 'dominant-baseline': 'central',
          'text-anchor': 'middle', 'font-size': 10, fill: part.color ?? '#fff' }, group).textContent = part.value;
      }
      if (part.kind === 'status') element('circle', { cx: part.x, cy: part.y, r: part.radius, fill: part.color }, group);
      if (part.kind !== 'text') return;
      const { align } = part;
      element('text', { x: part.x + (align === 'left' ? 4 : align === 'right' ? -4 : 0),
        y: part.y, 'dominant-baseline': 'central',
        'text-anchor': align === 'left' ? 'start' : align === 'right' ? 'end' : 'middle',
        'font-family': colors?.fontFamily ?? 'sans-serif', 'font-size': colors?.fontSize ?? 12,
        'font-weight': colors?.fontWeight ?? (part.role === 'content' ? 'normal' : 'bold'),
        fill: part.color ?? '#18364f' }, group).textContent = part.value;
    });
  }
  function pen(project: (x: number, y: number) => CanvasPoint): ConnectionPen {
    let d = '', dash = style?.dashed ? '6 4' : 'none';
    function point(x: number, y: number) {
      const p = project(x, y);
      return `${p.x} ${p.y}`;
    }
    return {
      fillStyle: line, font: '', textAlign: 'center',
      beginPath() { d = ''; },
      moveTo(x, y) { d += `M${point(x, y)}`; },
      lineTo(x, y) { d += `L${point(x, y)}`; },
      quadraticCurveTo(a, b, x, y) { d += `Q${point(a, b)} ${point(x, y)}`; },
      bezierCurveTo(a, b, c, e, x, y) { d += `C${point(a, b)} ${point(c, e)} ${point(x, y)}`; },
      stroke() { path(d, dash); },
      setLineDash(values) { dash = Array.from(values).join(' ') || 'none'; },
      fillText(text, x, y) { element('text', { ...project(x, y), 'font-size': 12 }).textContent = text; },
      fillRect(x, y, width, height) { element('rect', { ...project(x, y), width, height, fill: line }); }
    };
  }
  return { pen, path, card, serialize: () => new doc.defaultView!.XMLSerializer().serializeToString(svg) };
}
