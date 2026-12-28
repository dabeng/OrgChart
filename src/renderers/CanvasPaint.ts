import { type CanvasPoint } from './CanvasView';
import { type CardFace, describeSurface, drawParts, overviewCard } from './Drawing';

interface CanvasAvatar {
  image: HTMLImageElement;
  ready: Promise<void>;
  loaded: boolean;
}

export class CanvasAvatarCache {
  private readonly entries = new Map<string, CanvasAvatar>();
  private readonly pending = new Set<() => void>();
  private readonly visible = new Set<string>();

  constructor(private readonly view: HTMLElement, private readonly repaint: () => void) {}

  beginFrame() { this.visible.clear(); }

  get(src: string, interactive: boolean) {
    if (interactive) this.visible.add(src);
    const cached = this.entries.get(src);
    if (cached) return cached;
    const win = this.view.ownerDocument.defaultView;
    if (!win) throw new Error('Canvas avatars need a browser window');
    const image = this.view.ownerDocument.createElement('img');
    image.crossOrigin = 'anonymous';
    const entry: CanvasAvatar = { image, loaded: false, ready: new Promise<void>(resolve => {
      const cancel = () => finish(false, true);
      const finish = (loaded: boolean, cancelled = false) => {
        image.onload = image.onerror = null;
        win.clearTimeout(timer);
        this.pending.delete(cancel);
        if (!loaded) image.removeAttribute('src');
        entry.loaded = loaded;
        resolve();
        if (cancelled) return;
        if (this.visible.has(src)) this.repaint();
        if (!loaded) this.view.dispatchEvent(new win.CustomEvent('avatarerror.orgchart', { bubbles: true, detail: { src } }));
      };
      const timer = win.setTimeout(() => finish(false), 10000);
      this.pending.add(cancel);
      image.onload = () => finish(!!image.naturalWidth && !!image.naturalHeight);
      image.onerror = () => finish(false);
    }) };
    this.entries.set(src, entry);
    image.src = src;
    return entry;
  }

  trim() {
    for (const src of this.entries.keys()) {
      if (this.entries.size <= 256) break;
      if (!this.visible.has(src)) this.entries.delete(src);
    }
  }

  destroy() {
    for (const cancel of this.pending) cancel();
    this.visible.clear();
    this.entries.clear();
  }
}

interface CanvasPaintFrame {
  base: DOMMatrix;
  width: number;
  height: number;
  faceWidth: number;
  faceHeight: number;
  lineHeight: number;
  fontFamily: string;
  overview: boolean;
  interactive: boolean;
  jobs?: Promise<void>[];
  project?: (x: number, y: number) => CanvasPoint;
}

export function canvasCardPainter(ctx: CanvasRenderingContext2D, frame: CanvasPaintFrame,
  avatars: CanvasAvatarCache, css: (name: string, fallback: string) => string) {
  const { base, width, height, faceWidth, faceHeight, lineHeight, fontFamily, project, jobs } = frame;
  const line = css('line-color', '#3a695e');
  const text = css('node-color', '#173c36');
  const paper = css('node-background', '#fff');
  const branch = css('branch-background', paper);
  const head = css('root-background', paper);
  const headText = css('root-color', text);
  const contentText = css('node-content-color', text);
  const headContent = css('root-content-color', contentText);
  const highlight = css('hover-color', '#d7eae1');
  const focus = css('selected-color', '#bfdccd');
  const shadow = css('node-shadow', '').match(/rgba?\([^)]+\)/)?.[0] || 'transparent';

  function avatarAt(src: string, cx: number, cy: number, size: number, rounding?: number) {
    const avatar = avatars.get(src, frame.interactive);
    const radius = size / 2;
    const draw = () => {
      ctx.save();
      ctx.setTransform(base);
      ctx.beginPath();
      ctx.roundRect(cx - radius, cy - radius, size, size, rounding ?? radius);
      ctx.clip();
      if (avatar.loaded) {
        const { naturalWidth: w, naturalHeight: h } = avatar.image;
        const side = Math.min(w, h);
        ctx.drawImage(avatar.image, (w - side) / 2, (h - side) / 2, side, side,
          cx - radius, cy - radius, size, size);
      } else {
        ctx.fillStyle = '#94a3b8';
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(cx, cy - radius / 4, radius / 3, 0, 2 * Math.PI);
        ctx.moveTo(cx - radius * 0.8, cy + radius);
        ctx.arc(cx, cy + radius, radius * 0.8, Math.PI, 2 * Math.PI);
        ctx.fill();
      }
      ctx.restore();
    };
    if (jobs) jobs.push(avatar.ready.then(draw));
    else draw();
  }

  function paintCard(x: number, y: number, root: boolean, parent: boolean, selected: boolean, active: boolean,
    colors: import('../orgchart').NodeStyle | undefined, face: CardFace | undefined) {
    const surface = describeSurface(colors, active, selected);
    ctx.fillStyle = frame.overview ? line : surface.fill ?? (selected ? focus : active ? highlight : root ? head : parent ? branch : paper);
    if (!face) {
      if (frame.overview) {
        const card = overviewCard(x - width / 2, y, width, height, line);
        ctx.fillStyle = card.color;
        ctx.fillRect(card.x, card.y, card.width, card.height);
      } else ctx.fillRect(x - width / 2, y, width, height);
      return;
    }
    ctx.save();
    ctx.shadowColor = surface.shadow ?? shadow;
    ctx.shadowBlur = surface.blur * base.a;
    ctx.shadowOffsetY = surface.offset * base.d;
    if (surface.radius || surface.stroke || surface.width) {
      ctx.beginPath();
      ctx.roundRect(x - width / 2, y, width, height, surface.radius ?? 0);
      ctx.fill();
      if (surface.width && surface.width > 0) {
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = surface.stroke ?? line;
        ctx.lineWidth = surface.width;
        ctx.setLineDash([]);
        ctx.stroke();
      }
    } else ctx.fillRect(x - width / 2, y, width, height);
    ctx.shadowColor = 'transparent';
    if (project) {
      const point = project(x, y + height / 2);
      ctx.setTransform(base);
      x = point.x;
      y = point.y - faceHeight / 2;
    }
    ctx.fillStyle = colors?.color ?? (root ? headText : text);
    ctx.font = `${colors?.fontWeight ?? 'bold'} ${colors?.fontSize ?? 12}px ${colors?.fontFamily ?? fontFamily}`;
    drawParts(face, colors, faceWidth, faceHeight, lineHeight, parent, value => ctx.measureText(value).width, part => {
      const left = x - faceWidth / 2 + part.x, top = y + part.y;
      switch (part.kind) {
        case 'image': return avatarAt(part.src, left, top, part.size, part.radius);
        case 'text':
          if (part.role === 'content') {
            ctx.font = `${colors?.fontWeight ?? 'normal'} ${colors?.fontSize ?? 11}px ${colors?.fontFamily ?? fontFamily}`;
            ctx.fillStyle = part.color ?? (root ? headContent : contentText);
          }
          ctx.textAlign = part.align;
          ctx.fillText(part.value, left, top, part.width);
          ctx.textAlign = 'center';
          break;
        case 'status':
          ctx.save();
          ctx.fillStyle = part.color;
          ctx.beginPath();
          ctx.arc(left, top, part.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        case 'parent':
          for (let i = -1; i <= 1; i++) ctx.fillRect(left, top - 1 + i * 4, 8, 2);
          break;
        case 'badge':
          ctx.font = `10px ${fontFamily}`;
          ctx.fillStyle = part.fill ?? line;
          ctx.fillRect(left, top, part.width, part.height);
          ctx.fillStyle = part.color ?? paper;
          ctx.fillText(part.value, left + part.width / 2, top + part.height / 2, part.width - 4);
          break;
      }
    });
    ctx.restore();
  }
  return { paintCard, line, text };
}
