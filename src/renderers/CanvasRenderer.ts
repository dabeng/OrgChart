import { type CanvasPoint, type CanvasTransform, CanvasViewport, CanvasProjection, CanvasCards } from './CanvasView';
import { LayoutScene, type LayoutBox, type LayoutNode } from '../layout/LayoutEngine';
import { CanvasAvatarCache, canvasCardPainter } from './CanvasPaint';
import { graphDash } from '../layout/GraphGeometry';
import { drawCanvasScene } from './CanvasConnections';
import { defaultConnectorWidth } from './Drawing';

// Keep the browser adapter local: Leafer's full display types conflict under strict TS.
export type LayerSize = { width: number; height: number };
export interface CanvasLayer {
  set(size: LayerSize): void;
  forceUpdate(): void;
}
export interface CanvasLibrary {
  Rect: new (config: LayerSize & { hittable: boolean }) => CanvasLayer;
  PointerEvent: { TAP: string };
  LeaferEvent: { VIEW_READY: string };
  Leafer: new (config: {
    view: HTMLElement; type: 'design'; move: { drag: boolean; disabled: boolean };
    wheel: { getScale(event: { deltaY: number }): number; disabled: boolean }; zoom: { min: number; max: number; disabled: boolean };
  }) => {
    zoomLayer: CanvasTransform;
    config: {
      move: { drag: boolean; disabled: boolean };
      wheel: { disabled: boolean };
      zoom: { min: number; max: number; disabled: boolean };
    };
    add(layer: CanvasLayer): void;
    forceRender(bounds: CanvasPoint & LayerSize): void;
    on(name: string, listener: (event: { getInnerPoint(layer: CanvasLayer): { x: number; y: number } }) => void): void;
    once(name: string, listener: () => void): void;
    destroy(): void;
  };
}

interface CanvasNavigation {
  pan: boolean;
  zoom: boolean;
  zoominLimit: number;
  zoomoutLimit: number;
}

export class CanvasRenderer {
  readonly engine: InstanceType<CanvasLibrary['Leafer']>;
  readonly camera: CanvasViewport;
  private readonly lifetime: AbortController;
  private readonly theme: MutationObserver;
  get signal() { return this.lifetime.signal; }

  repaintCard(point: CanvasPoint, width: number, height: number) {
    const { scaleX } = this.engine.zoomLayer;
    const { x, y } = this.camera.local(point);
    const w = (width + 40) * scaleX, h = (height + 40) * scaleX;
    this.engine.forceRender({ x: x - w / 2, y: y - h / 2, width: w, height: h });
  }

  attachLayer(size: LayerSize, draw: (ctx: CanvasRenderingContext2D, bounds?: CanvasPoint & LayerSize) => void) {
    class SceneLayer extends this.ui.Rect {
      __draw(canvas: { context: CanvasRenderingContext2D }, options?: { bounds?: CanvasPoint & LayerSize }) {
        draw(canvas.context, options?.bounds);
      }
    }
    const layer = new SceneLayer({ ...size, hittable: false });
    this.engine.add(layer);
    return layer;
  }

  paint(ctx: CanvasRenderingContext2D, scene: LayoutScene, layout: LayoutBox, frame: {
    connector?: import('../orgchart').ConnectorStyle;
    scale: number; interactive: boolean; overview: boolean; clip?: CanvasPoint & LayerSize;
    faceWidth: number; faceHeight: number; lineHeight: number; fontFamily: string; legendFont: string;
    upright: boolean; jobs?: Promise<void>[]; avatars: CanvasAvatarCache;
    css(name: string, fallback: string): string;
  }, card: (paint: ReturnType<typeof canvasCardPainter>['paintCard'], labels: boolean, node: LayoutNode,
    x: number, y: number, level: number, parent?: LayoutBox) => void) {
    const { scale, interactive, overview, clip, fontFamily, legendFont } = frame;
    const { grid, gutter, width, height } = scene.metrics;
    const { project, unproject, axes } = this.projection;
    const base = ctx.getTransform();
    const { a, d, e, f } = base;
    const margin = 20 * scale;
    const start = clip ? this.camera.logical(clip.x - margin, clip.y - margin) : unproject({ x: (-e - margin) / a, y: (-f - margin) / d });
    const end = clip ? this.camera.logical(clip.x + clip.width + margin, clip.y + clip.height + margin)
      : unproject({ x: (ctx.canvas.width - e + margin) / a, y: (ctx.canvas.height - f + margin) / d });
    const left = Math.min(start.x, end.x), right = Math.max(start.x, end.x);
    const top = Math.min(start.y, end.y), bottom = Math.max(start.y, end.y);
    const labels = !overview && scale >= 0.5;
    const { paintCard, line, text } = canvasCardPainter(ctx, {
      ...frame, base, width, height, project: frame.upright ? undefined : project
    }, frame.avatars, frame.css);
    if (interactive) {
      const viewport = this.engine.zoomLayer;
      let step = grid * scale;
      while (step > 0 && step < 8) step *= 5;
      this.view.style.backgroundSize = `${step * 5}px ${step * 5}px, ${step * 5}px ${step * 5}px, ${step}px ${step}px, ${step}px ${step}px`;
      this.view.style.backgroundPosition = `${viewport.x}px ${viewport.y - (grid * 3 + gutter) * scale}px`;
    }
    ctx.save();
    try {
      const origin = project(0, 0);
      ctx.transform(...axes, origin.x, origin.y);
      ctx.font = `bold 12px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = frame.connector?.color ?? line;
      ctx.lineWidth = frame.connector?.width ?? defaultConnectorWidth;
      if (frame.connector?.dashed) ctx.setLineDash(graphDash);
      drawCanvasScene(ctx, scene, layout, { connector: frame.connector, left, right, top, bottom, scale, labels, line, text, legendFont },
        (node, x, y, level, parent) => {
          if (y + height < top || y > bottom || x + width / 2 < left || x - width / 2 > right) return;
          card(paintCard, labels, node, x, y, level, parent);
        });
    } finally {
      ctx.restore();
    }
  }

  constructor(private readonly view: HTMLElement, private readonly ui: CanvasLibrary, private readonly projection: CanvasProjection,
    options: CanvasNavigation, wheelScale: (event: { deltaY: number }) => number, onTheme: () => void) {
    const win = view.ownerDocument.defaultView;
    if (!win) throw new Error('Canvas needs a browser window');
    this.lifetime = new win.AbortController();
    this.engine = new ui.Leafer({
      view, type: 'design',
      move: { drag: options.pan, disabled: !options.pan },
      wheel: { getScale: wheelScale, disabled: !options.zoom },
      zoom: { min: options.zoomoutLimit, max: options.zoominLimit, disabled: !options.zoom }
    });
    this.camera = new CanvasViewport(view, this.engine.zoomLayer, projection);
    this.theme = new win.MutationObserver(onTheme);
    this.theme.observe(view.ownerDocument.documentElement, { attributes: true, attributeFilter: ['data-oc-theme'] });
  }

  ready(callback: () => void) {
    this.engine.once(this.ui.LeaferEvent.VIEW_READY, () => {
      if (!this.signal.aborted && this.view.isConnected) callback();
    });
  }

  configure(next: CanvasNavigation) {
    const { config } = this.engine;
    Object.assign(config.move, { drag: next.pan, disabled: !next.pan });
    config.wheel.disabled = !next.zoom;
    Object.assign(config.zoom, { disabled: !next.zoom, min: next.zoomoutLimit, max: next.zoominLimit });
  }

  destroy(cards: CanvasCards<LayoutNode>, avatars: CanvasAvatarCache) {
    if (this.signal.aborted) return;
    this.lifetime.abort();
    this.theme.disconnect();
    try {
      cards.destroy();
    } finally {
      avatars.destroy();
      this.engine.destroy();
    }
  }
}
