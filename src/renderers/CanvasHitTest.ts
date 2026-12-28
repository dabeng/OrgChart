import { type LayoutNode, type LayoutBox, LayoutScene } from '../layout/LayoutEngine';
import { type CanvasPoint, clampValue } from './CanvasView';
import { type NavigationId } from './ChartNavigation';
import { graphSegments } from '../layout/GraphGeometry';

export interface CanvasHit { node: LayoutNode; parent?: LayoutBox; level: number; x: number; y: number; closed: boolean; compact?: boolean }

export function canvasCenter(scene: LayoutScene, node: LayoutNode, box: LayoutBox, x = 0, y = 0, path?: LayoutNode[]): CanvasPoint | undefined {
  const { members, center } = scene;
  const { height, column, row, indent, levelGap } = scene.metrics;
  if (scene.kind !== 'tree') {
    const member = members.get(node);
    return member && { x: member.x, y: member.y + height / 2 };
  }
  if (box.node === node) return { x: x + center(box), y: y + height / 2 };
  if (box.leaves) {
    const i = box.leaves.indexOf(node);
    if (i < 0) return;
    if (box.columns) return {
      x: x + ((i + 1) % box.columns + 0.5) * column,
      y: y + Math.floor((i + 1) / box.columns) * row + height / 2
    };
    return {
      x: x + (box.vertical ? indent + column / 2 : (i + 0.5) * column),
      y: y + levelGap + (box.vertical ? i * row : 0) + height / 2
    };
  }
  for (const child of box.children) {
    if (path && path[child.level - 1] !== child.node) continue;
    const point = canvasCenter(scene, node, child, x + child.x, y + child.y, path);
    if (point) return point;
  }
  return;
}

export function canvasMarquee(scene: LayoutScene, layout: LayoutBox, a: CanvasPoint, b: CanvasPoint, nodeId: string) {
  const left = Math.min(a.x, b.x), right = Math.max(a.x, b.x);
  const top = Math.min(a.y, b.y), bottom = Math.max(a.y, b.y);
  const { column, height, levelGap, row, indent } = scene.metrics;
  const ids: NavigationId[] = [];
  function add(node: LayoutNode, x: number, y: number) {
    const id = node[nodeId];
    if (x >= left && x <= right && y >= top && y <= bottom &&
      (typeof id === 'number' || typeof id === 'string')) ids.push(id);
  }
  function visit(box: LayoutBox, x: number, y: number) {
    if (x > right || y > bottom || x + box.width < left || y + box.height < top) return;
    add(box.node, x + scene.center(box), y + height / 2);
    for (const child of box.children) visit(child, x + child.x, y + child.y);
    const { leaves, columns, vertical } = box;
    if (!leaves) return;
    const cols = columns || (vertical ? 1 : leaves.length);
    const startX = x + (vertical && !columns ? indent : 0) + column / 2;
    const startY = y + (columns ? 0 : levelGap) + height / 2;
    const last = Math.floor((leaves.length - (columns ? 0 : 1)) / cols);
    const firstCol = Math.max(0, Math.floor((left - startX) / column));
    const lastCol = Math.min(cols - 1, Math.ceil((right - startX) / column));
    for (let r = Math.max(0, Math.floor((top - startY) / row)); r <= last && startY + r * row <= bottom; r++) {
      for (let c = firstCol; c <= lastCol; c++) {
        const node = leaves[r * cols + c - (columns ? 1 : 0)];
        if (node) add(node, startX + c * column, startY + r * row);
      }
    }
  }
  if (scene.kind === 'tree') visit(layout, 0, 0);
  else for (const box of scene.query(left, top, right, bottom)) add(box.node, box.x, box.y + height / 2);
  return ids;
}

export function canvasHit(scene: LayoutScene, layout: LayoutBox, point: CanvasPoint, labels: boolean): CanvasHit | undefined {
  const { members, center } = scene;
  const { width, height, gutter, column, row, indent, levelGap } = scene.metrics;
  const contains = (x: number, y: number) => Math.abs(point.x - x) <= width / 2 + gutter &&
    point.y >= y - gutter && point.y <= y + height + gutter;
  if (scene.kind !== 'tree') {
    for (const member of scene.query(point.x, point.y, point.x, point.y)) {
      if ((labels || scene.kind === 'graph' || member.node.children?.length) && contains(member.x, member.y)) return member;
    }
    return;
  }
  let box = layout, x = 0, y = 0;
  // Follow the current layout even if a second gesture precedes the next frame.
  while (true) {
    const cx = x + center(box);
    if ((labels || box.node.children?.length) && contains(cx, y)) {
      return { node: box.node, parent: box.parent, level: box.level, x: cx, y, closed: box.closed, compact: box.compact };
    }
    if (box.columns) {
      if (box.leaves) {
        if (!labels) return;
        const col = Math.floor((point.x - x) / column), r = Math.floor((point.y - y + gutter) / row);
        if (col < 0 || col >= box.columns || r < 0) return;
        const node = box.leaves[r * box.columns + col - 1];
        const leafX = x + (col + 0.5) * column, leafY = y + r * row;
        if (!node || !contains(leafX, leafY)) return;
        return { node, parent: box, level: box.level + 1, x: leafX, y: leafY, closed: false };
      }
      const child = box.children.find(sub => point.x >= x + sub.x && point.x < x + sub.x + sub.width &&
        point.y >= y + sub.y - gutter && point.y < y + sub.y + sub.height + gutter);
      if (!child) return;
      box = child;
      x += box.x;
      y += box.y;
      continue;
    }
    if (box.leaves) {
      if (!labels) return;
      const i = Math.floor(box.vertical ? (point.y - y - levelGap + gutter) / row : (point.x - x) / column);
      const node = box.leaves[i];
      const leafX = box.vertical ? cx + indent : x + (i + 0.5) * column;
      const leafY = y + levelGap + (box.vertical ? i * row : 0);
      if (!node || !contains(leafX, leafY)) return;
      return { node, parent: box, level: box.level + 1, x: leafX, y: leafY, closed: false };
    }
    const axis = box.vertical ? 'y' : 'x';
    const offset = box.vertical ? point.y - y + gutter : point.x - x;
    let lo = 0, hi = box.children.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (box.children[mid][axis] <= offset) lo = mid + 1;
      else hi = mid;
    }
    if (!lo) return;
    box = box.children[lo - 1];
    x += box.x;
    y += box.y;
  }
}

export function canvasEdgeAt(scene: LayoutScene, point: CanvasPoint, distance: number) {
  let nearest: import('../orgchart').GraphEdge | undefined;
  for (const [points, edge] of scene.graphTargets) {
    for (const [[x, y], [endX, endY]] of graphSegments(points)) {
      const dx = point.x - clampValue(point.x, Math.min(x, endX), Math.max(x, endX));
      const dy = point.y - clampValue(point.y, Math.min(y, endY), Math.max(y, endY));
      const gap = Math.hypot(dx, dy);
      if (gap <= distance) { distance = gap; nearest = edge; }
    }
  }
  return nearest;
}
