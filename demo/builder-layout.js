// Geometry for the builder only. The component's obstacle router remains the fallback.
window.builderLayout = (() => {
  const { edgeKey, segments } = window.relationshipRouting;
  const center = card => card.x + card.w / 2;
  const middle = values => (Math.min(...values) + Math.max(...values)) / 2;
  const pathData = points => points.map(([x, y], i) => !i ? `M ${x} ${y}` :
    points[i - 1][0] === x ? `V ${y}` : `H ${x}`).join(' ');
  const groupBy = (items, key) => {
    const groups = new Map();
    for (const item of items) {
      const id = key(item);
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(item);
    }
    return groups;
  };
  // Only install a family when its strokes have daylight from cards and unrelated lines.
  const bounds = ([a, b]) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  const near = (a, b, pad) => a[0] < b[2] + pad && b[0] < a[2] + pad && a[1] < b[3] + pad && b[1] < a[3] + pad;
  function families({ cards, routes }, edges) {
    const byId = new Map(cards.map(c => [c.id, c]));
    const parents = groupBy(edges, e => e.to), children = groupBy(edges, e => e.from);
    const port = edge => {
      const child = byId.get(edge.to), x = center(child);
      const sources = parents.get(edge.to).map(e => byId.get(e.from)).sort((a, b) => center(a) - center(b));
      const aligned = sources.findIndex(c => center(c) === x);
      const origin = aligned < 0 ? (sources.length - 1) / 2 : aligned;
      const pitch = Math.min(20, (child.w / 2 - 6) / Math.max(1, origin, sources.length - 1 - origin));
      return Math.round(x + (sources.indexOf(byId.get(edge.from)) - origin) * pitch);
    };
    const plans = new Map();
    for (const [id, reports] of children) {
      const shared = reports.length > 1;
      if (!shared && parents.get(reports[0].to).length === 1) continue;
      if (reports.some(e => e.kind !== 'direct' || parents.get(e.to).some(p => p.kind !== 'direct'))) continue;
      const source = byId.get(id), x = center(source), y = source.y + source.h;
      const targets = reports.map(edge => ({ edge, card: byId.get(edge.to), x: port(edge) }));
      const bottom = Math.min(...targets.map(t => t.card.y));
      if (bottom - y < 24 || targets.some((a, i) => targets.slice(i + 1).some(b => Math.abs(a.x - b.x) < 14))) continue;
      const offset = Math.min(shared ? 30 : 16, Math.round((bottom - y) / 2));
      const bar = shared ? bottom - offset : y + offset;
      const xs = [x, ...targets.map(t => t.x)];
      const bus = shared ? `M ${x} ${y} V ${bar} M ${Math.min(...xs)} ${bar} H ${Math.max(...xs)}` : '';
      const paths = new Map(), boxes = [];
      for (const t of targets) {
        const points = [[x, y], [x, bar], [t.x, bar], [t.x, t.card.y]];
        const branch = shared ? points.slice(2) : points;
        paths.set(edgeKey(t.edge), { full: pathData(points), branch: pathData(branch), parts: [branch],
          hit: shared ? `M ${t.x} ${bar + 3} V ${t.card.y}` : pathData(points) });
        for (const segment of segments([points])) {
          const box = bounds(segment);
          if (cards.some(c => c !== source && c !== t.card && near(box, [c.x, c.y, c.x + c.w, c.y + c.h], 6))) {
            paths.clear();
            break;
          }
          boxes.push(box);
        }
        if (!paths.size) break;
      }
      if (paths.size) plans.set(id, { bus, paths, boxes });
    }
    const occupied = [];
    const keepNative = edge => occupied.push(...segments(routes.get(edgeKey(edge))).map(bounds));
    for (const edge of edges) if (!plans.has(edge.from)) keepNative(edge);
    // Rejecting a family restores its native routes, which can in turn block another family.
    let changed;
    do {
      changed = false;
      const accepted = [];
      for (const [id, plan] of plans) {
        if (plan.boxes.some(b => occupied.some(o => near(b, o, 6)) || accepted.some(o => near(b, o, 6)))) {
          plans.delete(id);
          children.get(id).forEach(keepNative);
          changed = true;
        } else accepted.push(...plan.boxes);
      }
    } while (changed);
    return { buses: [...plans.values()].map(p => p.bus).filter(Boolean),
      paths: new Map([...plans.values()].flatMap(p => [...p.paths])) };
  }

  // Build each row over the blocks already laid out below it. Parents sharing a
  // descendant block must be packed together, not given duplicate copies of that subtree.
  function tidy(geometry, edges) {
    const rows = [...groupBy(geometry.cards, c => c.y)].sort(([a], [b]) => b - a);
    const children = groupBy(edges, e => e.from), blocks = new Map();
    let forest = [];
    const pack = (list, gap) => {
      let end = 0;
      const cards = [];
      for (const block of list) {
        cards.push(...block.cards.map(c => ({ ...c, x: c.x + end })));
        end += block.width + gap;
      }
      return { cards, width: Math.max(0, end - gap) };
    };
    for (const [, row] of rows) {
      const groups = [];
      for (const card of row.sort((a, b) => a.x - b.x)) {
        const reports = (children.get(card.id) ?? []).map(e => blocks.get(e.to));
        const related = groups.filter(g => reports.some(block => g.below.has(block)));
        const group = related[0] ?? { parents: [], below: new Set() };
        if (!related.length) groups.push(group);
        for (const other of related.slice(1)) {
          group.parents.push(...other.parents);
          other.below.forEach(b => group.below.add(b));
          groups.splice(groups.indexOf(other), 1);
        }
        group.parents.push(card);
        reports.forEach(b => group.below.add(b));
      }
      const next = groups.map(({ parents, below }) => {
        const lower = pack(forest.filter(b => below.has(b)), below.size > 1 && [...below].some(b => b.cards.length > 1) ? 48 : 32);
        const byId = new Map(lower.cards.map(c => [c.id, c]));
        let end = -32;
        const upper = parents.sort((a, b) => a.x - b.x).map(card => {
          const reports = children.get(card.id) ?? [];
          const wanted = reports.length ? middle(reports.map(e => center(byId.get(e.to)))) - card.w / 2 : 0;
          const x = Math.max(end + 32, wanted);
          end = x + card.w;
          return { ...card, x };
        });
        if (lower.cards.length) {
          const targets = parents.flatMap(c => children.get(c.id) ?? []).map(e => center(byId.get(e.to)));
          const shift = middle(targets) - middle(upper.map(center));
          upper.forEach(c => { c.x = Math.round(c.x + shift); });
        }
        const cards = [...upper, ...lower.cards], left = Math.min(...cards.map(c => c.x));
        cards.forEach(c => { c.x -= left; });
        const block = { cards, width: Math.max(...cards.map(c => c.x + c.w)) };
        cards.forEach(c => blocks.set(c.id, block));
        return block;
      });
      const consumed = new Set(groups.flatMap(g => [...g.below]));
      forest = [...next, ...forest.filter(b => !consumed.has(b))];
    }
    return pack(forest, 48);
  }
  return { families, tidy };
})();
