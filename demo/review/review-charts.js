function drawSnapshot(side, graph) {
  const prefix = `${side}-unit-`;
  return new OrgChart(`#${side}-chart`, { data: {
    nodes: graph.nodes.map(n => ({ id: prefix + n.id, name: n.name ?? String(n.id) })),
    edges: graph.edges.map(e => ({ from: prefix + e.from, to: prefix + e.to }))
  } });
}

function markChanges(diff) {
  const { ended, started, changed } = diff.edges;
  for (const side of ['baseline', 'comparison']) {
    const prefix = `${side}-unit-`;
    const panel = document.getElementById(`${side}-chart`);
    const key = (from, to) => JSON.stringify([from, to]);
    const paths = new Map(Array.from(panel.querySelectorAll('path[data-from]'),
      path => [key(path.dataset.from, path.dataset.to), path]));
    const notes = panel.nextElementSibling;
    notes.replaceChildren();
    const baseline = side === 'baseline';
    const names = new Map();
    for (const node of diff.nodes) {
      const name = baseline ? node.before : node.after;
      names.set(node.id, name);
      const card = document.getElementById(prefix + node.id);
      if (card && node.status !== 'unchanged') {
        card.dataset.change = node.status;
        notes.appendChild(document.createElement('li')).textContent = `${name} · ${node.status}`;
      }
    }
    function mark({ from, to, kind }, status) {
      paths.get(key(prefix + from, prefix + to)).dataset.change = status;
      const note = notes.appendChild(document.createElement('li'));
      note.dataset.change = status;
      note.textContent = `${status}: ${names.get(String(from))} → ${names.get(String(to))} · ${kind ?? 'unspecified'}`;
    }
    for (const edge of baseline ? ended : started) mark(edge, baseline ? 'Ended' : 'Started');
    for (const pair of changed) mark(baseline ? pair.before : pair.after, 'Duty changed');
  }
}
