// Each end of a relationship names the physical sheet containing the other end.
// Measure the same A4 content box on screen and on paper, including wrapped names.
function renderReviewBook(container, diff, sources) {
  const el = (parent, tag, text) => {
    const node = parent.appendChild(document.createElement(tag));
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const people = new Map(diff.nodes.map(node => [node.id, node]));
  const incidents = new Map(diff.nodes.map(node => [node.id, []]));
  const references = [];
  const add = (edge, status, responsibility) => {
    const ref = { number: references.length + 1, ends: [] };
    references.push(ref);
    const from = String(edge.from), to = String(edge.to);
    incidents.get(from).push({ direction: 'To', peer: to, status, responsibility, ref });
    incidents.get(to).push({ direction: 'From', peer: from, status, responsibility, ref });
  };
  const kind = edge => edge.kind === undefined ? '(unspecified)' : edge.kind || '(empty)';
  for (const edge of diff.edges.ended) add(edge, 'Ended', kind(edge));
  for (const edge of diff.edges.started) add(edge, 'Started', kind(edge));
  for (const { before, after } of diff.edges.changed) add(after, 'Duty changed', `${kind(before)} → ${kind(after)}`);
  for (const edge of diff.edges.continuing) add(edge, 'Continuing', kind(edge));
  const label = id => {
    const node = people.get(id);
    return `${node.after ?? node.before} [${id}]`;
  };
  let page = 0;
  const numbers = [];
  const pageFor = (id, continuation) => {
    const sheet = el(container, 'section');
    sheet.className = 'book-sheet';
    sheet.dataset.unit = id;
    sheet.id = `review-sheet-${++page}`;
    sheet.dataset.page = page;
    numbers.push(el(sheet, 'strong', `Relationship review · Sheet ${page}`));
    el(sheet, 'h3', `${label(id)}${continuation ? ' (continued)' : ''}`);
    const node = people.get(id);
    el(sheet, 'p', `${sources} · ${node.status === 'renamed' ? `Renamed: ${node.before} → ${node.after}` : `Roster: ${node.status}`}`);
    el(sheet, 'p', 'From = incoming. To = outgoing. Follow the same R-number on the referenced sheet.');
    const table = el(sheet, 'table');
    const headings = table.createTHead().insertRow();
    for (const title of ['Direction', 'Other endpoint', 'Status', 'Responsibility', 'Reference']) el(headings, 'th', title);
    return { sheet, body: table.createTBody(), page };
  };
  const fits = sheet => sheet.scrollHeight <= sheet.clientHeight && sheet.scrollWidth <= sheet.clientWidth;
  for (const id of [...people.keys()].sort()) {
    let dest = pageFor(id, false);
    const lines = incidents.get(id);
    if (!lines.length) el(dest.sheet, 'p', 'No relationships in either snapshot.');
    if (!fits(dest.sheet)) throw new Error('A sheet heading is too large for A4. Use the complete tables instead.');
    for (const { direction, peer, status, responsibility, ref } of lines) {
      const tr = dest.body.insertRow();
      for (const text of [direction, label(peer), status, responsibility]) tr.insertCell().textContent = text;
      const cell = tr.insertCell();
      el(cell, 'span', `R${ref.number}`);
      const link = el(cell, 'a', 'p. 1');
      if (!fits(dest.sheet) && dest.body.rows.length > 1) {
        tr.remove();
        dest = pageFor(id, true);
        dest.body.append(tr);
      }
      if (!fits(dest.sheet)) throw new Error('One relationship is too large for an A4 sheet. Use the complete tables instead.');
      ref.ends.push({ link, page: dest.page });
    }
  }
  for (const { ends: [a, b] } of references) {
    for (const [end, other] of [[a, b], [b, a]]) {
      end.link.href = `#review-sheet-${other.page}`;
      end.link.textContent = `p. ${other.page}`;
    }
  }
  numbers.forEach((heading, i) => { heading.textContent = `Relationship review · Sheet ${i + 1} of ${page}`; });
  for (const sheet of container.children) {
    if (!fits(sheet)) throw new Error('Page references exceed the available space. Use the complete tables instead.');
  }
  return page;
}
