window.relationshipRouting = (() => {
  const edgeKey = ({ from, to }) => `${from}:${to}`;
  const canonical = id => id.replace(/^before-/, '');
  const svgNode = (tag, attrs = {}) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    return node;
  };
  function runs(d) {
    const parts = [];
    for (const [, cmd, args] of d.matchAll(/([MHV])\s*([^MHV]+)/g)) {
      const [x, y] = args.trim().split(/\s+/).map(Number);
      if (cmd === 'M') parts.push([[x, y]]);
      else {
        const run = parts.at(-1), [px, py] = run.at(-1);
        run.push(cmd === 'H' ? [x, py] : [px, x]);
      }
    }
    return parts;
  }
  const segments = parts => parts.flatMap(run => run.slice(1).map((b, i) => [run[i], b]));
  const span = (value, a, b, pad = 0) => value > Math.min(a, b) - pad && value < Math.max(a, b) + pad;
  function crossing([a, b], [c, d]) {
    if ((a[0] === b[0]) === (c[0] === d[0])) return null;
    const [v, w, h, j] = a[0] === b[0] ? [a, b, c, d] : [c, d, a, b];
    return span(v[0], h[0], j[0]) && span(h[1], v[1], w[1]) ? [v[0], h[1]] : null;
  }
  function tooClose([a, b], [c, d]) {
    for (const axis of [0, 1]) {
      const other = 1 - axis;
      if (a[axis] !== b[axis] || c[axis] !== d[axis] || Math.abs(a[axis] - c[axis]) >= 5) continue;
      if (Math.max(Math.min(a[other], b[other]), Math.min(c[other], d[other])) <
        Math.min(Math.max(a[other], b[other]), Math.max(c[other], d[other]))) return true;
    }
    return false;
  }
  function pathData(parts, radius = 0, cubic = false) {
    const pair = point => point.join(' ');
    const toward = (from, to, distance) => from.map((value, i) => value + Math.sign(to[i] - value) * distance);
    const length = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
    return parts.map(run => {
      let d = `M ${pair(run[0])}`;
      for (let i = 1; i < run.length; i++) {
        const a = run[i - 1], b = run[i], c = run[i + 1];
        const r = c && (a[0] === b[0]) !== (b[0] === c[0]) ? Math.min(radius, length(a, b) / 3, length(b, c) / 3) : 0;
        if (!r) d += ` L ${pair(b)}`;
        else {
          d += ` L ${pair(toward(b, a, r))}`;
          d += cubic ? ` C ${pair(toward(b, a, r * .38))} ${pair(toward(b, c, r * .38))} ${pair(toward(b, c, r))}` :
            ` Q ${pair(b)} ${pair(toward(b, c, r))}`;
        }
      }
      return d;
    }).join(' ');
  }
  function gapCrossings(route, cuts) {
    const parts = [[route[0]]];
    segments([route]).forEach(([a, b], i) => {
      const axis = a[0] === b[0] ? 1 : 0, sign = Math.sign(b[axis] - a[axis]);
      const near = cuts[i].map(p => p[axis]).sort((x, y) => sign * (x - y));
      const point = value => axis ? [a[0], value] : [value, a[1]];
      for (const value of [...new Set(near)]) {
        const part = parts.at(-1);
        if ((value - sign * 3 - part.at(-1)[axis]) * sign > 0) {
          part.push(point(value - sign * 3));
          parts.push([point(value + sign * 3)]);
        } else {
          part[0] = point(value + sign * 3);
        }
      }
      parts.at(-1).push(b);
    });
    return parts;
  }
  function capture(chart) {
    const stage = chart.querySelector('.graph-stage');
    return {
      width: stage.offsetWidth, height: stage.offsetHeight,
      cards: Array.from(stage.querySelectorAll('.node'), card => ({
        id: canonical(card.id), x: card.offsetLeft, y: card.offsetTop, w: card.offsetWidth, h: card.offsetHeight
      })),
      routes: new Map(Array.from(stage.querySelectorAll('path[data-from]'), path => [
        edgeKey({ from: canonical(path.dataset.from), to: canonical(path.dataset.to) }), runs(path.getAttribute('d'))
      ]))
    };
  }
  function stable(base, graph) {
    const cards = base.cards.filter(card => graph.nodes.some(node => node.id === card.id));
    const routes = new Map(), occupied = [];
    const retained = new Map(graph.edges.flatMap(edge => {
      const key = edgeKey(edge), route = base.routes.get(key);
      return route ? [[key, route]] : [];
    }));
    for (const edge of graph.edges) {
      const key = edgeKey(edge), route = retained.get(key);
      if (!route) continue;
      const neighbors = [...retained].flatMap(([other, parts]) => other === key ? [] : segments(parts));
      const visible = [];
      for (const run of route) {
        const tail = visible.at(-1), a = tail?.at(-1), b = run[0];
        // A gap belonging to a deleted crossing must not look like a broken connection.
        if (a && a[1] === b[1] && !neighbors.some(line => crossing([a, b], line))) tail.push(...run);
        else visible.push([...run]);
      }
      routes.set(key, visible);
      occupied.push(...segments(visible));
    }
    let width = base.width;
    for (const edge of graph.edges) {
      const key = edgeKey(edge);
      if (routes.has(key)) continue;
      const a = cards.find(card => card.id === edge.from), b = cards.find(card => card.id === edge.to);
      const startY = a.y + a.h, endY = b.y;
      if (endY - startY < 20) return null;
      const nextRow = Math.min(endY, ...cards.filter(card => card.y > a.y).map(card => card.y));
      const lastRow = Math.max(startY, ...cards.filter(card => card.y < b.y).map(card => card.y + card.h));
      const lanes = (lo, hi) => Array.from({ length: Math.max(0, Math.floor((hi - lo - 12) / 6) + 1) }, (_, i) => lo + 6 + 6 * i);
      const ports = card => lanes(card.x, card.x + card.w);
      const laneX = width + 10;
      let best;
      for (const y1 of lanes(startY, nextRow)) for (const y2 of lanes(lastRow, endY)) {
        if (y2 - y1 < 6) continue;
        for (const x1 of ports(a)) for (const x2 of ports(b)) {
          const route = [[x1, startY], [x1, y1], [laneX, y1], [laneX, y2], [x2, y2], [x2, endY]];
          const lines = segments([route]);
          if (lines.some(line => occupied.some(other => tooClose(line, other)))) continue;
          if (lines.some(([p, q]) => cards.some(({ x, y, w, h }) => p[0] === q[0] ?
            span(p[0], x, x + w) && Math.max(p[1], q[1]) > y && Math.min(p[1], q[1]) < y + h :
            span(p[1], y, y + h) && Math.max(p[0], q[0]) > x && Math.min(p[0], q[0]) < x + w))) continue;
          const cuts = lines.map(line => occupied.map(other => crossing(line, other)).filter(Boolean));
          if (cuts.some((hits, i) => hits.some(point => lines[i].some(end =>
            Math.abs(end[0] - point[0]) + Math.abs(end[1] - point[1]) < 8)))) continue;
          const score = cuts.flat().length * 100 + y2 - y1 + Math.abs(x1 - a.x - a.w / 2) + Math.abs(x2 - b.x - b.w / 2);
          if (!best || score < best.score) best = { route, lines, cuts, score };
        }
      }
      if (!best) return null;
      occupied.push(...best.lines);
      routes.set(key, gapCrossings(best.route, best.cuts));
      width = laneX + 10;
    }
    return { cards, routes, width, height: Math.max(0, ...cards.map(card => card.y + card.h)) };
  }
  function connectionPreview(base, graph, edge) {
    const key = edgeKey(edge);
    const retained = stable(base, { ...graph, edges: [...graph.edges, edge] });
    if (retained) return retained.routes.get(key);

    const { cards } = base;
    const source = cards.find(card => card.id === edge.from), target = cards.find(card => card.id === edge.to);
    const clearance = 6;
    const ports = ({ x, y, w, h }, preferred) => {
      const positions = {
        bottom: [[x + w / 2, y + h], [0, clearance]], top: [[x + w / 2, y], [0, -clearance]],
        left: [[x, y + h / 2], [-clearance, 0]], right: [[x + w, y + h / 2], [clearance, 0]]
      };
      return [...new Set([preferred, 'right', 'left', 'bottom', 'top'])].map(side => {
        const [p, [dx, dy]] = positions[side];
        return [p, [p[0] + dx, p[1] + dy]];
      });
    };
    const down = source.y + source.h + clearance <= target.y;
    for (const [from, start] of ports(source, down ? 'bottom' : source.x <= target.x ? 'right' : 'left')) {
      for (const [to, end] of ports(target, down ? 'top' : source.x <= target.x ? 'left' : 'right')) {
        const route = previewBetween(base, source, target, from, start, to, end, clearance);
        if (route) return route;
      }
    }
    return null;
  }
  function previewBetween(base, source, target, from, start, to, end, clearance) {
    if ([...start, ...end].some(n => n < 0)) return null;
    const { cards } = base;
    const obstacles = cards.map(({ x, y, w, h }) => [x - clearance, y - clearance, x + w + clearance, y + h + clearance]);
    const blocked = ([a, b], [l, t, r, d]) => a[0] === b[0] ?
      span(a[0], l, r) && Math.max(a[1], b[1]) > t && Math.min(a[1], b[1]) < d :
      span(a[1], t, d) && Math.max(a[0], b[0]) > l && Math.min(a[0], b[0]) < r;
    const portBlocked = (line, card) => cards.some(other => other !== card && blocked(line,
      [other.x, other.y, other.x + other.w, other.y + other.h]));
    if (portBlocked([from, start], source) || portBlocked([end, to], target)) return null;
    const xs = [...new Set([0, start[0], end[0], ...obstacles.flatMap(r => [r[0], r[2]])])].filter(x => x >= 0).sort((a, b) => a - b);
    const ys = [...new Set([0, start[1], end[1], ...obstacles.flatMap(r => [r[1], r[3]])])].filter(y => y >= 0).sort((a, b) => a - b);
    const occupied = [...base.routes.values()].flatMap(segments);
    const pending = [], costs = new Map();
    function queue(x, y, direction, cost, route) {
      const state = `${x}:${y}:${direction}`;
      if (cost >= (costs.get(state) ?? Infinity)) return;
      costs.set(state, cost);
      pending.push({ x, y, direction, cost, route, state });
    }
    queue(xs.indexOf(start[0]), ys.indexOf(start[1]), from[0] === start[0] ? 1 : 0, 0, [from, start]);
    while (pending.length) {
      pending.sort((a, b) => b.cost - a.cost);
      const { x, y, direction, cost, route, state } = pending.pop();
      if (cost !== costs.get(state)) continue;
      const a = [xs[x], ys[y]];
      if (a[0] === end[0] && a[1] === end[1]) {
        const points = [...route, to].reduce((result, point) => {
          const a = result.at(-2), b = result.at(-1);
          if (a && (a[0] === b[0] && b[0] === point[0] || a[1] === b[1] && b[1] === point[1])) result.pop();
          result.push(point);
          return result;
        }, []);
        return gapCrossings(points, segments([points]).map(line => occupied.map(other => crossing(line, other))
          .filter(point => point && line.every(p => Math.abs(p[0] - point[0]) + Math.abs(p[1] - point[1]) > 4))));
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= xs.length || ny < 0 || ny >= ys.length) continue;
        const b = [xs[nx], ys[ny]], line = [a, b];
        if (obstacles.some(rect => blocked(line, rect))) continue;
        const dist = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
        const axis = dx ? 0 : 1;
        queue(nx, ny, axis, cost + dist * (occupied.some(other => tooClose(line, other)) ? 3 : 1) +
          (axis === direction ? 0 : 16), [...route, b]);
      }
    }
    return null;
  }
  function strokePattern(edge) {
    const pattern = edge.appearance?.pattern ?? (edge.kind === 'Backup' ? 'dashed' : 'solid');
    return pattern === 'dashed' ? '6 4' : pattern === 'dotted' ? '1 4' : 'none';
  }
  function annotationRoute(parts) {
    let total = 0;
    const spans = segments(parts).flatMap(([a, b]) => {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!length) return [];
      const span = { a, length, start: total, dx: (b[0] - a[0]) / length, dy: (b[1] - a[1]) / length };
      total += length;
      return [span];
    });
    return { spans, total };
  }
  function annotationAnchor(parts, point) {
    const { spans, total } = annotationRoute(parts);
    let best;
    for (const { a: [x, y], length, start, dx, dy } of spans) {
      const along = Math.max(0, Math.min(length, (point.x - x) * dx + (point.y - y) * dy));
      const ox = point.x - x - along * dx, oy = point.y - y - along * dy;
      const distance = Math.hypot(ox, oy);
      if (!best || distance < best.distance) {
        best = { position: (start + along) / total, side: dy * ox - dx * oy < -2 ? -1 : 1, distance };
      }
    }
    return best ? { position: best.position, side: best.side } : { position: 0.5, side: 1 };
  }
  function annotationSymbols(parts, notes, width, top, bottom) {
    if (!notes?.length) return [];
    const { spans, total } = annotationRoute(parts);
    if (!spans.length) return [];
    const placed = [];
    return notes.flatMap(({ text, position, side }) => {
      const distance = position * total;
      const { a, start, length, dx, dy } = spans.find(span => distance <= span.start + span.length) ?? spans.at(-1);
      const along = Math.min(length, distance - start);
      const ax = a[0] + dx * along, ay = a[1] + dy * along;
      if (ay < top || ay >= bottom) return [];
      const offset = 12 + 13 * placed.filter(p => Math.abs(p.x - ax) < 70 && Math.abs(p.y - ay) < 14 && p.side === side).length;
      placed.push({ x: ax, y: ay, side });
      const x = Math.max(4, Math.min(width - 4, ax + dy * side * offset));
      const y = Math.min(bottom - 4, Math.max(top + 12, ay - dx * side * offset + (dy ? 3 : 0)));
      const anchor = x < width / 2 ? 'start' : 'end';
      const room = anchor === 'start' ? width - x - 4 : x - 4;
      const node = svgNode('text', { x, y,
        'text-anchor': anchor, 'font-size': 11, fill: '#171717', stroke: '#fff', 'stroke-width': 3,
        'paint-order': 'stroke', class: 'lab-annotation' });
      node.textContent = text;
      if (text.length * 11 > room) {
        node.setAttribute('textLength', String(Math.min(room, text.length * 6)));
        node.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      }
      return [node];
    });
  }
  function endpointSymbols(parts, appearance, color, top = -Infinity, bottom = Infinity) {
    if (!appearance?.startMarker && !appearance?.endMarker) return [];
    // Crossing gaps split a path into runs, but only the whole edge has endpoints.
    const directions = segments(parts).filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1]);
    if (!directions.length) return [];
    const [start, next] = directions[0], [previous, end] = directions.at(-1);
    return [['start', appearance.startMarker, start, next], ['end', appearance.endMarker, end, previous]]
      .filter(([, marker, [, y]]) => marker && y >= top && y < bottom)
      .map(([side, marker, [x, y], [ix, iy]]) => {
        const angle = Math.atan2(y - iy, x - ix) * 180 / Math.PI;
        const group = svgNode('g', { transform: `translate(${x} ${y}) rotate(${angle})`,
          'data-endpoint': side, 'data-marker': marker, 'pointer-events': 'none', 'aria-hidden': 'true' });
        if (marker === 'circle') group.append(svgNode('circle', { cx: -4, r: 4, fill: color }));
        else group.append(svgNode('path', {
          d: marker === 'diamond' ? 'M 0 0 L -5 -4 L -10 0 L -5 4 Z' :
            marker === 'arrow' ? 'M -8 -4 L -1 0 L -8 4' : 'M 0 0 L -9 -4 L -9 4 Z',
          ...(marker === 'arrow' ? { fill: 'none', stroke: color, 'stroke-width': 1.6 } : { fill: color })
        }));
        return group;
      });
  }
  function directionSymbol(parts, color, top = -Infinity, bottom = Infinity) {
    const { spans } = annotationRoute(parts);
    const run = [...spans].reverse().find(span => span.length >= 24) ??
      spans.reduce((best, span) => !best || span.length > best.length ? span : best, null);
    if (!run) return [];
    const { a, dx, dy, length } = run;
    const distance = length >= 24 ? length - 13 : length / 2;
    const x = a[0] + distance * dx, y = a[1] + distance * dy;
    if (y < top || y >= bottom) return [];
    return [svgNode('path', { class: 'lab-direction', d: 'M -5 -4 L 4 0 L -5 4 Z', fill: color,
      'pointer-events': 'none', transform: `translate(${x} ${y}) rotate(${Math.atan2(dy, dx) * 180 / Math.PI})` })];
  }
  return { capture, stable, connectionPreview, pathData, segments, svgNode, edgeKey, canonical, strokePattern, annotationAnchor, annotationSymbols, endpointSymbols, directionSymbol };
})();
