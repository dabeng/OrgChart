import { CanvasScene, type CanvasBox, type CanvasNode } from './CanvasLayout';
import { graphDash } from './GraphGeometry';

interface CanvasDrawFrame {
  connector?: import('../orgchart').ConnectorStyle;
  left: number; right: number; top: number; bottom: number;
  scale: number; labels: boolean; line: string; text: string; legendFont: string;
}

export type ConnectionPen = Pick<CanvasRenderingContext2D, 'fillStyle' | 'fillRect' | 'beginPath' | 'moveTo' | 'lineTo' |
  'bezierCurveTo' | 'quadraticCurveTo' | 'stroke' | 'setLineDash' | 'font' | 'textAlign' | 'fillText'>;

export function drawCanvasScene(ctx: ConnectionPen, scene: CanvasScene, layout: CanvasBox, frame: CanvasDrawFrame,
  card: (node: CanvasNode, x: number, y: number, level: number, parent?: CanvasBox) => void) {
  const { links, graphLines, dashedLines, legendItems, center } = scene;
  const { width, height, row, column, indent, gutter, levelGap } = scene.metrics;
  const { left, right, top, bottom, scale, labels, line, text, legendFont } = frame;


  function draw(box: CanvasBox, x: number, y: number) {
    if (x > right || x + box.width < left || y > bottom || y + box.height < top) return;
    const cx = x + center(box);
    card(box.node, cx, y, box.level, box.parent);
    const { leaves, children, vertical } = box;
    const count = leaves?.length ?? children.length;
    if (!count) return;
    if (box.columns) {
      if (!leaves) {
        for (const child of children) draw(child, x + child.x, y + child.y);
      } else if (row * scale < 2) {
        ctx.fillStyle = line;
        ctx.fillRect(x, y, box.width, box.height);
      } else {
        const firstCol = Math.max(0, Math.floor((left - x) / column));
        const endCol = Math.min(box.columns, Math.ceil((right - x) / column));
        const endRow = Math.min(Math.floor(count / box.columns), Math.floor((bottom - y) / row));
        for (let r = Math.max(0, Math.floor((top - y) / row)); r <= endRow; r++) {
          for (let col = firstCol; col < endCol; col++) {
            const leaf = leaves[r * box.columns + col - 1];
            if (leaf) card(leaf, x + (col + 0.5) * column, y + r * row, box.level + 1, box);
          }
        }
      }
      return;
    }
    const first = leaves ? Math.max(0, Math.floor(vertical ? (top - y - levelGap) / row : (left - x) / column)) : 0;
    const end = leaves ? Math.min(count, Math.ceil(vertical ? (bottom - y - levelGap) / row : (right - x) / column)) : count;
    // When rows merge into pixels, paint their combined extent rather than a million subpixel shapes.
    if (leaves && (vertical ? row : column) * scale < 2) {
      ctx.fillStyle = line;
      if (vertical) ctx.fillRect(cx + indent - width / 2, y + levelGap, width, box.height - levelGap);
      else ctx.fillRect(x, y + levelGap, box.width, height);
      return;
    }
    const childX = (i: number) => x + (leaves ? (vertical ? indent + column / 2 : (i + 0.5) * column)
      : children[i].x + center(children[i]));
    const childY = (i: number) => y + (leaves ? levelGap + (vertical ? i * row : 0) : children[i].y);
    const trunk = cx - width / 2 - gutter;
    const split = y + (height + levelGap) / 2;
    ctx.beginPath();
    const route = frame.connector?.route;
    if (!vertical && ((route && route !== 'orthogonal') || frame.connector?.radius)) {
      // A curve can cross this tile even when neither endpoint lies inside it.
      const start = leaves && cx >= left ? 0 : first;
      const stop = leaves && cx <= right ? count : end;
      if (y + height + gutter <= bottom && y + levelGap - gutter >= top) for (let i = start; i < stop; i++) {
        const x1 = cx, y1 = y + height + gutter;
        const x2 = childX(i), y2 = childY(i) - gutter;
        ctx.moveTo(x1, y1);
        if (route === 'straight') ctx.lineTo(x2, y2);
        else if (route === 'bezier') ctx.bezierCurveTo(x1, split, x2, split, x2, y2);
        else {
          const r = Math.min(frame.connector?.radius ?? 0, Math.abs(x2 - x1) / 2, split - y1, y2 - split);
          const dx = Math.sign(x2 - x1) * r;
          ctx.lineTo(x1, split - r);
          ctx.quadraticCurveTo(x1, split, x1 + dx, split);
          ctx.lineTo(x2 - dx, split);
          ctx.quadraticCurveTo(x2, split, x2, split + r);
          ctx.lineTo(x2, y2);
        }
      }
    } else {
      ctx.moveTo(cx, y + height + gutter);
      ctx.lineTo(cx, split);
      if (vertical) {
        ctx.lineTo(trunk, split);
        ctx.lineTo(trunk, childY(count - 1) + height / 2);
      } else {
        ctx.moveTo(Math.min(cx, childX(0)), split);
        ctx.lineTo(Math.max(cx, childX(count - 1)), split);
      }
      for (let i = first; i < end; i++) {
        if (vertical) {
          ctx.moveTo(trunk, childY(i) + height / 2);
          ctx.lineTo(childX(i) - width / 2, childY(i) + height / 2);
        } else {
          ctx.moveTo(childX(i), split);
          ctx.lineTo(childX(i), childY(i) - gutter);
        }
      }
    }
    ctx.stroke();
    for (let i = first; i < end; i++) {
      if (leaves) card(leaves[i], childX(i), childY(i), box.level + 1, box);
      else draw(children[i], x + children[i].x, y + children[i].y);
    }
  }

  if (scene.kind === 'graph') {
    for (const lines of [graphLines, dashedLines]) {
      if (!lines.length) continue;
      ctx.setLineDash(lines === dashedLines || frame.connector?.dashed ? graphDash : []);
      ctx.beginPath();
      for (const points of lines) {
        ctx.moveTo(...points[0]);
        for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const member of scene.query(left, top, right, bottom)) card(member.node, member.x, member.y, member.level);
    if (labels && legendItems.length) {
      ctx.font = legendFont;
      ctx.textAlign = 'left';
      ctx.fillStyle = text;
      for (const item of legendItems) {
        ctx.setLineDash(item.dashed ? graphDash : []);
        ctx.beginPath();
        ctx.moveTo(item.x, item.y);
        ctx.lineTo(item.x + 24, item.y);
        ctx.stroke();
        ctx.fillText(item.label, item.x + 30, item.y, layout.width - item.x - 30);
      }
    }
  } else if (scene.kind === 'family') {
    ctx.beginPath();
    for (const link of links) {
      ctx.moveTo(link.x, link.y);
      ctx.lineTo(link.endX, link.endY);
    }
    ctx.stroke();
    for (const member of scene.query(left, top, right, bottom)) card(member.node, member.x, member.y, member.level, member.parent);
  } else draw(layout, 0, 0);
}
