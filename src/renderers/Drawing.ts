import type OrgChart = require('../orgchart');
import type { ResolvedOptions } from '../core/Options';
import { snapshotOf } from '../models/Hierarchy';
import { cardStyle, decorations, describeSurface } from './CardStyle';
import { graphDash, graphSegments, type GraphPoint, type GraphSegment } from '../layout/GraphGeometry';
export { describeSurface };

export const defaultConnectorWidth = 1;

export function describeTemplate(node: OrgChart.NodeData, template: NonNullable<ResolvedOptions['nodeTemplate']>, markup?: string) {
  const html = markup ?? template(node);
  if (typeof html !== 'string') throw new TypeError('nodeTemplate must return a string');
  return { kind: 'html' as const, html };
}

export function overviewCard(x: number, y: number, width: number, height: number, color: string) {
  return { kind: 'overview' as const, x, y, width, height, color };
}

export function legendStroke(dashed: boolean) {
  return dashed ? graphDash : [];
}

export interface CardFace {
  title?: string;
  content?: string;
  avatar?: string;
  office?: string;
  html?: string;
}

export function describeCard(node: OrgChart.NodeData, options: ResolvedOptions, face?: CardFace, styled = true) {
  const colors = styled && options.nodeStyle ? cardStyle(options.nodeStyle(snapshotOf(node))) : undefined;
  return {
    kind: 'node' as const,
    title: face?.title ?? String(node[options.nodeTitle] ?? ''),
    content: face?.content ?? (options.nodeContent === undefined ? undefined : String(node[options.nodeContent] ?? '')),
    avatar: face?.avatar, office: face?.office, html: face?.html, colors
  };
}

export type CardDescription = ReturnType<typeof describeCard>;

export type CardPart =
  | { kind: 'text'; role: 'title' | 'content'; value: string; x: number; y: number; width: number;
      align: 'left' | 'center' | 'right'; color?: string }
  | { kind: 'image'; src: string; x: number; y: number; size: number; radius?: number }
  | { kind: 'status'; color: string; x: number; y: number; radius: number }
  | { kind: 'badge'; value: string; x: number; y: number; width: number; height: number; fill?: string; color?: string }
  | { kind: 'parent'; x: number; y: number };

export type DrawingDescription = CardDescription | CardPart | ReturnType<typeof overviewCard> |
  ReturnType<typeof describeTemplate> | EdgeDescription | RouteDescription | GraphStroke | ReturnType<typeof describeSurface>;

export type GraphStroke = { kind: 'graph-stroke'; from: string; to: string; path: string; dash?: string };
export type DrawingSink<K extends DrawingDescription['kind']> =
  (instruction: Extract<DrawingDescription, { kind: K }>) => void;

// Emit one card in local coordinates. The consumer owns font measurement and the drawing surface.
export function drawParts(face: CardFace, colors: OrgChart.NodeStyle | undefined, width: number, height: number,
  lineHeight: number, parent: boolean, measure: (value: string) => number, emit: DrawingSink<CardPart['kind']>) {
  const { badge, status } = decorations(colors, face.office);
  const badgeWidth = badge ? Math.min(width * 0.4, measure(badge.value) + 8) : 0;
  const titleY = (face.content === undefined ? height : lineHeight) / 2;
  const size = Math.min(lineHeight, colors?.avatarSize ?? lineHeight * 0.9);
  const inset = face.avatar ? size + 4 : 0;
  const rightInset = badgeWidth + (status ? 12 : 0);
  const titleWidth = width - (parent ? 16 : 0) - rightInset - inset;
  const align = colors?.textAlign ?? 'center';
  const offset = align === 'left' ? -1 : align === 'right' ? 1 : 0;
  if (face.avatar) emit({ kind: 'image', src: face.avatar, x: (parent ? 16 : 0) + inset / 2,
    y: titleY, size, radius: colors?.avatarRadius });
  if (titleWidth > 0) emit({ kind: 'text', role: 'title', value: face.title ?? '', align, color: colors?.color,
    x: width / 2 + (parent ? 7 : 0) + (inset - rightInset + offset * titleWidth) / 2, y: titleY, width: titleWidth });
  if (status) emit({ ...status, x: width - badgeWidth - 6, y: titleY, radius: 4 });
  if (parent) emit({ kind: 'parent', x: 4, y: titleY });
  if (badge) emit({ ...badge, x: width - badgeWidth, y: colors?.badge ? titleY - lineHeight / 2 : 0,
    width: badgeWidth, height: lineHeight });
  if (face.content !== undefined) emit({ kind: 'text', role: 'content', value: face.content, align,
    color: colors?.contentColor, x: (1 + offset) * width / 2, y: lineHeight * 1.5, width });
}

export type EdgeDescription = {
  kind: 'edge'; style?: OrgChart.ConnectorStyle;
  x1: number; y1: number; x2: number; y2: number; split: number;
};

type RouteDescription = { kind: 'route'; points: GraphPoint[]; verticals?: GraphSegment[] };

export function verticalSegments(routes: GraphPoint[][]) {
  return routes.flatMap(route => graphSegments(route).filter(([a, b]) => a[0] === b[0]))
    .sort(([a], [b]) => a[0] - b[0]);
}

// Break horizontal strokes at crossings, never at a shared endpoint.
export function drawRoute(pen: Pick<PathSink, 'moveTo' | 'lineTo'>, { points, verticals }: RouteDescription) {
  pen.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (verticals && a[0] !== b[0] && a[1] === b[1]) {
      const sign = Math.sign(b[0] - a[0]);
      const cuts = new Set<number>();
      const left = Math.min(a[0], b[0]) + 4, right = Math.max(a[0], b[0]) - 4;
      let lo = 0, hi = verticals.length;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (verticals[mid][0][0] <= left) lo = mid + 1;
        else hi = mid;
      }
      for (; lo < verticals.length; lo++) {
        const [c, e] = verticals[lo];
        if (c[0] >= right) break;
        if (a[1] > Math.min(c[1], e[1]) && a[1] < Math.max(c[1], e[1])) cuts.add(c[0]);
      }
      let last = a[0];
      for (const x of [...cuts].sort((l, r) => sign * (l - r))) {
        if ((x - last) * sign > 3) pen.lineTo(x - sign * 3, a[1]);
        pen.moveTo(x + sign * 3, a[1]);
        last = x + sign * 3;
      }
    }
    pen.lineTo(...b);
  }
}

export function graphRoutePath(points: GraphPoint[], verticals: GraphSegment[]) {
  let d = '', lastX = 0, lastY = 0;
  drawRoute({
    moveTo(x, y) {
      d += `${d ? ' ' : ''}M ${x} ${y}`;
      lastX = x; lastY = y;
    },
    lineTo(x, y) {
      d += x === lastX ? ` V ${y}` : y === lastY ? ` H ${x}` : ` L ${x} ${y}`;
      lastX = x; lastY = y;
    }
  }, { kind: 'route', points, verticals });
  return d;
}

interface PathSink {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(a: number, b: number, x: number, y: number): void;
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number): void;
}

export function drawEdge(pen: PathSink, { style, x1, y1, x2, y2, split }: EdgeDescription) {
  pen.moveTo(x1, y1);
  if (style?.route === 'straight') pen.lineTo(x2, y2);
  else if (style?.route === 'bezier') pen.bezierCurveTo(x1, split, x2, split, x2, y2);
  else {
    const r = Math.min(style?.radius ?? 0, Math.abs(x2 - x1) / 2, Math.abs(split - y1), Math.abs(y2 - split));
    const dx = Math.sign(x2 - x1) * r, dy = Math.sign(y2 - y1) * r;
    pen.lineTo(x1, split - dy);
    if (r) pen.quadraticCurveTo(x1, split, x1 + dx, split);
    pen.lineTo(x2 - dx, split);
    if (r) pen.quadraticCurveTo(x2, split, x2, split + dy);
    pen.lineTo(x2, y2);
  }
}
