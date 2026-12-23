import { type CanvasPoint } from './CanvasView';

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

export interface CanvasFace {
  title?: string;
  content?: string;
  office?: string;
  avatar?: string;
  html?: string;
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
    colors: import('../orgchart').NodeStyle | undefined, face: CanvasFace | undefined) {
    ctx.fillStyle = frame.overview ? line : selected ? colors?.selectedColor ?? focus : active ? colors?.hoverColor ?? highlight :
      colors?.backgroundColor ?? (root ? head : parent ? branch : paper);
    if (!face) {
      ctx.fillRect(x - width / 2, y, width, height);
      return;
    }
    ctx.save();
    ctx.shadowColor = colors?.shadowColor ?? shadow;
    ctx.shadowBlur = (colors?.shadowBlur ?? (active ? 8 : 3)) * base.a;
    ctx.shadowOffsetY = (active ? 4 : 2) * base.d;
    if (colors?.borderRadius || colors?.borderColor || colors?.borderWidth) {
      ctx.beginPath();
      ctx.roundRect(x - width / 2, y, width, height, colors.borderRadius ?? 0);
      ctx.fill();
      if ((colors.borderWidth ?? (colors.borderColor ? 1 : 0)) > 0) {
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = colors.borderColor ?? line;
        ctx.lineWidth = colors.borderWidth ?? 1;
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
    const badge = colors?.badge || face.office;
    const badgeWidth = badge ? Math.min(faceWidth * 0.4, ctx.measureText(badge).width + 8) : 0;
    const titleY = y + (face.content === undefined ? faceHeight : lineHeight) / 2;
    const size = Math.min(lineHeight, colors?.avatarSize ?? lineHeight * 0.9);
    const inset = face.avatar ? size + 4 : 0;
    if (face.avatar) avatarAt(face.avatar, x - faceWidth / 2 + (parent ? 16 : 0) + inset / 2, titleY, size, colors?.avatarRadius);
    const rightInset = badgeWidth + (colors?.statusColor ? 12 : 0);
    const titleWidth = faceWidth - (parent ? 16 : 0) - rightInset - inset;
    if (colors?.textAlign) ctx.textAlign = colors.textAlign;
    const offset = ctx.textAlign === 'left' ? -1 : ctx.textAlign === 'right' ? 1 : 0;
    ctx.fillText(face.title ?? '', x + (parent ? 7 : 0) + (inset - rightInset + offset * titleWidth) / 2, titleY, titleWidth);
    ctx.textAlign = 'center';
    if (colors?.statusColor) {
      ctx.save();
      ctx.fillStyle = colors.statusColor;
      ctx.beginPath();
      ctx.arc(x + faceWidth / 2 - badgeWidth - 6, titleY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (parent) {
      for (let i = -1; i <= 1; i++) ctx.fillRect(x - faceWidth / 2 + 4, titleY - 1 + i * 4, 8, 2);
    }
    if (badge) {
      ctx.save();
      ctx.font = `10px ${fontFamily}`;
      ctx.fillStyle = colors?.badgeColor ?? line;
      const badgeY = colors?.badge ? titleY - lineHeight / 2 : y;
      ctx.fillRect(x + faceWidth / 2 - badgeWidth, badgeY, badgeWidth, lineHeight);
      ctx.fillStyle = colors?.badgeTextColor ?? paper;
      ctx.fillText(badge, x + (faceWidth - badgeWidth) / 2, badgeY + lineHeight / 2, badgeWidth - 4);
      ctx.restore();
    }
    if (face.content !== undefined) {
      ctx.save();
      ctx.font = `${colors?.fontWeight ?? 'normal'} ${colors?.fontSize ?? 11}px ${colors?.fontFamily ?? fontFamily}`;
      ctx.fillStyle = colors?.contentColor ?? (root ? headContent : contentText);
      ctx.textAlign = colors?.textAlign ?? 'center';
      ctx.fillText(face.content, x + offset * faceWidth / 2, y + lineHeight * 1.5, faceWidth);
      ctx.restore();
    }
    ctx.restore();
  }
  return { paintCard, line, text };
}
