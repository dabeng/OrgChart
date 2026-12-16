window.relationshipMapSheets = (graph, geometry, freePlacement = false) => {
  const { svgNode, edgeKey, pathData, segments, strokePattern, annotationSymbols, endpointSymbols } = window.relationshipRouting;
  const rows = freePlacement ? [0] : [...new Set(geometry.cards.map(card => card.y))].sort((a, b) => a - b);
  const routes = graph.edges.map((edge, i) => ({
    edge, number: `R${i + 1}`, parts: geometry.routes.get(edgeKey(edge))
  }));
  const boundaries = rows.slice(1).map((nextY, i) => {
    const bottom = Math.max(...geometry.cards.filter(card => card.y === rows[i]).map(card => card.y + card.h));
    const candidates = Array.from({ length: nextY - bottom - 2 }, (_, index) => bottom + index + 1.5);
    const expected = routes.filter(({ edge }) => geometry.cards.find(card => card.id === edge.from).y < nextY &&
      geometry.cards.find(card => card.id === edge.to).y >= nextY);
    for (const y of candidates.sort((a, b) => Math.abs(a - (bottom + nextY) / 2) - Math.abs(b - (bottom + nextY) / 2))) {
      const crossings = expected.map(route => {
        const hits = segments(route.parts).filter(([a, b]) => Math.min(a[1], b[1]) < y && y < Math.max(a[1], b[1]));
        return hits.length === 1 ? { ...route, x: hits[0][0][0] } : null;
      });
      if (crossings.every(Boolean)) return { y, crossings };
    }
    throw new Error(`No unambiguous continuation boundary above row ${i + 2}.`);
  });
  const limits = [{ y: -8, crossings: [] }, ...boundaries, { y: geometry.height + 8, crossings: [] }];
  const text = (parent, tag, content) => {
    const el = document.createElement(tag);
    el.textContent = content;
    parent.append(el);
    return el;
  };
  return rows.map((row, i) => {
    const page = i + 1, top = limits[i], bottom = limits[i + 1];
    const section = document.createElement('article');
    section.className = 'lab-sheet';
    section.id = `map-page-${page}`;
    text(section, 'h3', `Relationship map — page ${page} of ${rows.length}`);
    text(section, 'p', `${freePlacement ? 'Free layout: position does not indicate rank.' : 'Layered layout: managers above their reports.'} Arrows point from manager to report.`);
    text(section, 'p', 'Default styles: solid for Owner, dashed for Backup. Custom styles can override these. A gap at a crossing is not a connection.');
    const markers = (rail, destination, side) => rail.crossings.map(({ edge, number, x }) => ({
      edge, number, x, destination, side
    })).sort((a, b) => a.x - b.x);
    const incoming = markers(top, page - 1, 'From'), outgoing = markers(bottom, page + 1, 'To');
    const width = Math.max(geometry.width, 32 * (Math.max(incoming.length, outgoing.length) + 1));
    const drawing = svgNode('svg', {
      viewBox: `-8 ${top.y - 22} ${width + 16} ${bottom.y - top.y + 44}`, role: 'img',
      'aria-label': `Vector relationship diagram for page ${page}`
    });
    const band = svgNode('svg', { x: 0, y: top.y, width: geometry.width, height: bottom.y - top.y,
      viewBox: `0 ${top.y} ${geometry.width} ${bottom.y - top.y}`, overflow: 'hidden' });
    for (const { edge, parts } of routes) {
      band.append(svgNode('path', { d: pathData(parts), fill: 'none', stroke: edge.appearance?.color ?? '#171717',
        'stroke-width': edge.appearance?.width ?? 1.7, 'stroke-dasharray': strokePattern(edge) }));
    }
    for (const { edge, parts } of routes) {
      band.append(...endpointSymbols(parts, edge.appearance, edge.appearance?.color ?? '#171717', top.y, bottom.y));
      band.append(...window.relationshipRouting.directionSymbol(parts, edge.appearance?.color ?? '#171717', top.y, bottom.y));
      band.append(...annotationSymbols(parts, edge.appearance?.annotations, geometry.width, top.y, bottom.y));
    }
    for (const { id, x, y, w, h } of geometry.cards.filter(card => freePlacement || card.y === row)) {
      band.append(svgNode('rect', { x, y, width: w, height: h, fill: 'white', stroke: '#171717' }));
      const name = svgNode('text', { x: x + w / 2, y: y + h / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central' });
      name.textContent = id;
      band.append(name);
    }
    drawing.append(band);
    for (const [entries, y, dir] of [[incoming, top.y, -1], [outgoing, bottom.y, 1]]) {
      entries.forEach(({ x, number }, index) => {
        const tick = (index + 1) * width / (entries.length + 1);
        drawing.append(svgNode('path', { d: `M ${x} ${y} L ${tick} ${y + dir * 9}`, fill: 'none', stroke: '#171717' }));
        const ref = svgNode('text', { x: tick, y: y + dir * 14, 'text-anchor': 'middle',
          'dominant-baseline': 'central', 'font-size': 11 });
        ref.textContent = number;
        drawing.append(ref);
      });
    }
    section.append(drawing);
    if (incoming.length || outgoing.length) {
      const list = text(section, 'ul', '');
      for (const { edge, number, destination, side } of [...incoming, ...outgoing]) {
        const item = text(list, 'li', `${number} ${edge.from} → ${edge.to} (${edge.kind}) — `);
        const link = text(item, 'a', `${side} page ${destination}`);
        link.href = `#map-page-${destination}`;
        link.dataset.ref = number;
      }
    }
    const local = routes.filter(({ edge }) => geometry.cards.some(card =>
      (freePlacement || card.y === row) && (card.id === edge.from || card.id === edge.to)));
    if (local.length) text(section, 'p', `Endpoints on this sheet: ${local.map(({ number, edge }) =>
      `${number} ${edge.from} → ${edge.to}`).join('; ')}.`);
    return section;
  });
};
