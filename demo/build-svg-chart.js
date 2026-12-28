(() => {
  const workspace = document.getElementById('workspace');
  const viewport = workspace.closest('.builder-viewport');
  const tools = document.getElementById('builder-tools');
  const status = document.getElementById('builder-status');
  const tidy = document.getElementById('tidy-layout');
  const nodeButton = tools.querySelector('[data-node]');
  const greedy = tools.querySelector('[name="box-mode"][value="greedy"]');
  const actions = document.getElementById('line-actions');
  const routing = window.relationshipRouting;
  const layout = window.builderLayout;
  const options = {
    graphDraggable: true,
    edgeTypes: {
      direct: { label: 'Reports to', lineStyle: 'solid' },
      matrix: { label: 'Matrix reports to', lineStyle: 'dashed' }
    },
    createNode(card, data) {
      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'builder-handle';
      handle.title = `Connect from ${data.name} (Shift for matrix)`;
      handle.setAttribute('aria-label', handle.title);
      card.append(handle);
    }
  };
  const chart = new OrgChart(workspace, { ...options, contextMenu, data: { nodes: [], edges: [] } });
  const svg = () => chart.chart.querySelector('.graph-lines');
  const selectedLines = () => svg().querySelectorAll('.builder-selected-line');
  const selectedKeys = () => new Set(Array.from(selectedLines(), lineKey));
  function clearLines() {
    for (const line of selectedLines()) line.classList.remove('builder-selected-line');
  }
  const local = (x, y) => new DOMPoint(x, y).matrixTransform(svg().getScreenCTM().inverse());
  const cardAt = (x, y) => document.elementFromPoint(x, y)?.closest('#workspace .node');
  const distance = (start, event) => Math.hypot(event.clientX - start.x, event.clientY - start.y);
  let nextId = 1, paletteDrag, connection, source, marquee;
  let suppressClick = false;

  function announce(message, error = false) {
    status.classList.toggle('builder-error', error);
    status.textContent = message;
  }
  status.closest('.builder').addEventListener('pointerdown', () => status.classList.remove('builder-error'));
  function clearPaletteDrag() {
    const drag = paletteDrag;
    paletteDrag = undefined;
    drag?.ghost?.remove();
    if (drag?.button.hasPointerCapture(drag.id)) drag.button.releasePointerCapture(drag.id);
  }
  function clearConnection() {
    const drag = connection;
    connection = undefined;
    drag?.guide?.remove();
    if (drag?.capture.hasPointerCapture(drag.id)) drag.capture.releasePointerCapture(drag.id);
    workspace.querySelector('.builder-target')?.classList.remove('builder-target');
  }
  function resetSelection() {
    clearConnection();
    clearBoxSelection();
    clearLines();
    source = undefined;
    nodeButton.setAttribute('aria-pressed', 'false');
  }
  function drawNotes(overlay, path, edge) {
    const length = path.getTotalLength();
    edge.appearance.annotations.forEach(({ text, position }, index) => {
      const { x, y } = path.getPointAtLength(position * length);
      const bubble = document.createElement('span');
      bubble.className = 'builder-line-note';
      bubble.dataset.edge = lineKey(path);
      bubble.dataset.ocFrom = edge.from;
      bubble.dataset.ocTo = edge.to;
      bubble.dataset.note = index;
      bubble.textContent = text;
      overlay.append(bubble);
      const { offsetWidth: width, offsetHeight: height } = bubble;
      const left = x + 8 + width > chart.chart.clientWidth, below = y < height + 4;
      bubble.toggleAttribute('data-left', left);
      bubble.toggleAttribute('data-below', below);
      bubble.style.left = `${left ? x - width - 8 : x + 8}px`;
      bubble.style.top = `${below ? y + 4 : y - height - 4}px`;
    });
  }
  const rendered = new Map();
  const lineKey = path => path.dataset.edge ?? routing.edgeKey(path.dataset);
  function redrawLines() {
    const layer = svg();
    const selected = selectedKeys();
    clearLines();
    rendered.clear();
    layer.querySelector('.builder-arrows')?.remove();
    const stage = layer.parentElement;
    let overlay = stage.querySelector('.builder-notes-layer');
    if (!overlay) {
      overlay = stage.appendChild(document.createElement('div'));
      overlay.className = 'builder-notes-layer';
    }
    overlay.replaceChildren();
    const edges = chart.getGraph().edges;
    const annotated = new Map(edges.filter(edge => edge.appearance?.annotations?.length).map(edge => [routing.edgeKey(edge), edge]));
    const group = routing.svgNode('g', { class: 'builder-arrows', 'aria-hidden': 'true' });
    const geometry = routing.capture(chart.chart);
    const family = layout.families(geometry, edges);
    for (const d of family.buses) group.append(routing.svgNode('path', { class: 'builder-bus', d }));
    for (const path of layer.querySelectorAll('path[data-from][d]')) {
      const key = routing.edgeKey(path.dataset), route = family.paths.get(key);
      path.style.visibility = route ? 'hidden' : '';
      const ink = route ? group.appendChild(routing.svgNode('path', { class: 'builder-branch', d: route.branch, 'data-edge': key })) : path;
      const parts = route?.parts ?? geometry.routes.get(key);
      rendered.set(key, { ink, parts });
      if (selected.has(key)) ink.classList.add('builder-selected-line');
      if (path.dataset.kind === 'matrix') {
        group.append(...routing.directionSymbol(parts, getComputedStyle(path).stroke));
      }
      const hit = routing.svgNode('path', { class: 'graph-hit', d: route?.hit ?? path.getAttribute('d'), fill: 'none',
        stroke: 'transparent', 'stroke-width': 12, 'data-edge': key,
        'data-oc-from': path.dataset.from, 'data-oc-to': path.dataset.to });
      hit.addEventListener('pointerenter', () => ink.classList.add('builder-hover-line'));
      hit.addEventListener('pointerleave', () => ink.classList.remove('builder-hover-line'));
      group.append(hit);
    }
    layer.append(group);
    for (const [key, { ink }] of rendered) {
      if (annotated.has(key)) drawNotes(overlay, ink, annotated.get(key));
    }
  }
  const observed = new WeakMap();
  const geometryValue = el => el.matches('path') ? el.getAttribute('d') : `${el.offsetLeft},${el.offsetTop},${el.offsetWidth},${el.offsetHeight}`;
  const observer = new MutationObserver(records => {
    let changed = false;
    for (const el of new Set(records.map(r => r.target))) {
      const value = geometryValue(el);
      if (observed.get(el) !== value) {
        observed.set(el, value);
        changed = true;
      }
    }
    // A renderer measurement can temporarily reset and restore the same geometry.
    // Keep the live hit target in place between pointerdown and click in that case.
    if (changed) redrawLines();
  });
  function refresh() {
    observer.disconnect();
    redrawLines();
    for (const el of chart.chart.querySelectorAll('path[data-from], .graph-stage > .node')) {
      observed.set(el, geometryValue(el));
      observer.observe(el, { attributes: true, attributeFilter: [el.matches('path') ? 'd' : 'style'] });
    }
    tidy.disabled = !chart.getGraph().nodes.length;
  }
  refresh();

  function placedGraph() {
    const graph = chart.getGraph();
    const cards = new Map(routing.capture(chart.chart).cards.map(card => [card.id, card]));
    for (const node of graph.nodes) {
      const { x, y } = cards.get(node.id);
      node.graphPosition = { x, y };
    }
    return graph;
  }
  function apply(data, preservePositions) {
    const before = chart.getGraph();
    try {
      chart.init({ data });
    } catch (error) {
      announce(error.message, true);
      return false;
    }
    if (preservePositions && chart.chart.classList.contains('graph-placement-blocked')) {
      chart.init({ data: before });
      refresh();
      announce('There is not enough room for that placement or route. Try another position or tidy the layout.', true);
      return false;
    }
    refresh();
    return true;
  }
  function addCard(x, y) {
    const graph = placedGraph();
    const node = { name: `Node ${nextId}`, id: `builder-${nextId}`,
      graphPosition: { x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) } };
    graph.nodes.push(node);
    if (!apply(graph, true)) return;
    nextId++;
    resetSelection();
    announce(`Added ${node.name}.`);
  }
  // Measure with the commit renderer and the builder's styles without changing the editable graph.
  function measureGraph(data, read) {
    const sample = new OrgChart(document.getElementById('route-measure'), {
      ...options, data, createNode(card, node) {
        options.createNode(card, node);
        card.id = `before-${node.id}`;
      }
    });
    try {
      return read(sample.chart);
    } finally { sample.destroy(); }
  }
  function endpoint(from, card, kind, preview) {
    if (!card || from === card.id) return { error: 'Choose a different destination card.' };
    const graph = placedGraph();
    const edge = { from, to: card.id, kind };
    const data = { ...graph, edges: [...graph.edges, edge] };
    try {
      OrgChart.compareGraphs(graph, data);
    } catch (error) {
      return { error: error.message };
    }
    if (!preview) return { data };
    const path = measureGraph(data, el => {
      if (el.classList.contains('graph-placement-blocked')) return null;
      return layout.families(routing.capture(el), data.edges).paths.get(routing.edgeKey(edge))?.full ??
        el.querySelector(`path[data-from="${edge.from}"][data-to="${edge.to}"]`)?.getAttribute('d');
    });
    return path ? { data, path } : { error: 'No clear route. Move a card or tidy the layout.' };
  }
  function link(result) {
    if (!result.data) { announce(result.error, true); return; }
    if (apply(result.data, true)) {
      announce('Reporting line added.');
    }
  }
  tools.addEventListener('click', event => {
    if (suppressClick) return;
    const button = event.target.closest('button');
    if (!button) return;
    resetSelection();
    if (button === tidy) {
      const graph = chart.getGraph();
      for (const node of graph.nodes) delete node.graphPosition;
      const { cards, width } = layout.tidy(measureGraph(graph, routing.capture), graph.edges);
      const paperWidth = Math.max(width, parseFloat(getComputedStyle(workspace).minWidth));
      const dx = Math.round((paperWidth - width) / 2);
      const dy = parseFloat(getComputedStyle(chart.chart).getPropertyValue('--oc-grid-step'));
      const positions = new Map(cards.map(({ id, x, y }) => [id, { x: x + dx, y: y + dy }]));
      for (const node of graph.nodes) node.graphPosition = positions.get(node.id);
      if (apply(graph, true)) {
        viewport.scrollTo((viewport.scrollWidth - viewport.clientWidth) / 2, 0);
        announce('Layout tidied. Reporting relationships are unchanged.');
      }
    } else {
      nodeButton.setAttribute('aria-pressed', 'true');
      announce('Click an empty spot on the grid or press Enter on the canvas.');
    }
  });

  tools.addEventListener('pointerdown', event => {
    const button = event.target.closest('[data-node]');
    if (paletteDrag || !button || event.button !== 0 || !event.isPrimary) return;
    paletteDrag = { button, id: event.pointerId, x: event.clientX, y: event.clientY };
    button.setPointerCapture(event.pointerId);
  });
  tools.addEventListener('pointermove', event => {
    const drag = paletteDrag;
    if (drag?.id !== event.pointerId || (!drag.ghost && distance(drag, event) < 5)) return;
    if (!drag.ghost) {
      drag.ghost = document.createElement('div');
      drag.ghost.className = 'builder-node-preview';
      drag.ghost.setAttribute('aria-hidden', 'true');
      drag.ghost.textContent = drag.button.dataset.node;
      document.body.append(drag.ghost);
    }
    drag.ghost.style.left = `${event.clientX}px`;
    drag.ghost.style.top = `${event.clientY}px`;
  });
  tools.addEventListener('lostpointercapture', event => {
    if (paletteDrag?.id === event.pointerId) clearPaletteDrag();
  });
  function skipClick() {
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
  }
  tools.addEventListener('pointerup', event => {
    const drag = paletteDrag;
    if (drag?.id !== event.pointerId) return;
    clearPaletteDrag();
    if (distance(drag, event) < 5) return;
    skipClick();
    if (!workspace.contains(document.elementFromPoint(event.clientX, event.clientY))) {
      announce('Drop the node inside the grid.', true);
      return;
    }
    const point = local(event.clientX, event.clientY);
    addCard(point.x, point.y);
  });

  const selectable = ':is(.graph-stage > .node, .oc-text-box)';
  const boxedCards = () => chart.chart.querySelectorAll(`${selectable}.selected`);
  function clearBoxSelection() {
    for (const card of boxedCards()) card.classList.remove('selected');
  }
  function boxPoint(event) {
    const r = chart.chart.getBoundingClientRect();
    return { x: Math.max(0, Math.min(event.clientX - r.left, r.width)),
      y: Math.max(0, Math.min(event.clientY - r.top, r.height)) };
  }
  function updateMarquee(event) {
    const drag = marquee;
    if (!drag.box && distance(drag, event) < 5) return;
    if (!drag.box) {
      drag.box = chart.chart.appendChild(document.createElement('div'));
      drag.box.className = 'builder-selection-box';
      drag.box.setAttribute('aria-hidden', 'true');
    }
    const end = boxPoint(event);
    const x = Math.min(drag.start.x, end.x), right = Math.max(drag.start.x, end.x);
    const y = Math.min(drag.start.y, end.y), bottom = Math.max(drag.start.y, end.y);
    Object.assign(drag.box.style, { left: `${x}px`, top: `${y}px`, width: `${right - x}px`, height: `${bottom - y}px` });
    const origin = chart.chart.getBoundingClientRect();
    for (const card of chart.chart.querySelectorAll(selectable)) {
      const r = card.getBoundingClientRect();
      const hit = greedy.checked ? r.right >= origin.left + x && r.left <= origin.left + right &&
        r.bottom >= origin.top + y && r.top <= origin.top + bottom :
        r.left >= origin.left + x && r.right <= origin.left + right && r.top >= origin.top + y && r.bottom <= origin.top + bottom;
      card.classList.toggle('selected', hit);
    }
  }
  function endMarquee(cancelled) {
    const drag = marquee;
    marquee = undefined;
    drag.box?.remove();
    if (workspace.hasPointerCapture(drag.id)) workspace.releasePointerCapture(drag.id);
    if (!drag.box) return;
    if (cancelled) clearBoxSelection();
    else announce(`${boxedCards().length} nodes selected.`);
    skipClick();
  }
  tools.addEventListener('change', event => {
    if (event.target.name === 'box-mode' && (source || nodeButton.ariaPressed === 'true')) resetSelection();
  });
  workspace.addEventListener('pointerdown', event => {
    if (event.button === 0 && !event.target.matches(lineTarget)) clearLines();
  }, true);
  workspace.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('.oc-text-box')) return;
    clearBoxSelection();
    if (event.pointerType === 'mouse' && !marquee && !connection && !paletteDrag && !source &&
      nodeButton.ariaPressed !== 'true' && !event.target.closest(`.node, ${lineTarget}`)) {
      chart.clearSelection();
      workspace.focus({ preventScroll: true });
      marquee = { id: event.pointerId, x: event.clientX, y: event.clientY, start: boxPoint(event) };
      workspace.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    if (connection || !event.target.matches('.builder-handle')) return;
    resetSelection();
    connection = { id: event.pointerId, from: event.target.closest('.node').id, kind: event.shiftKey ? 'matrix' : 'direct',
      x: event.clientX, y: event.clientY, capture: event.target };
    event.target.setPointerCapture(event.pointerId);
  });
  workspace.addEventListener('pointermove', event => {
    if (marquee?.id === event.pointerId) return updateMarquee(event);
    const drag = connection;
    if (drag?.id !== event.pointerId || (!drag.guide && distance(drag, event) < 5)) return;
    const target = cardAt(event.clientX, event.clientY);
    if (!drag.result || drag.target !== target) {
      drag.target?.classList.remove('builder-target');
      drag.target = target;
      drag.result = endpoint(drag.from, target, drag.kind, true);
      if (drag.result.path) target.classList.add('builder-target');
    }
    if (!drag.guide) {
      drag.guide = routing.svgNode('path', { class: 'builder-guide', fill: 'none',
        'stroke-dasharray': '4 3', 'stroke-width': 1 });
      svg().append(drag.guide);
    }
    if (drag.result.path) drag.guide.setAttribute('d', drag.result.path);
    else if (target) drag.guide.removeAttribute('d');
    else {
      const a = local(drag.x, drag.y), b = local(event.clientX, event.clientY);
      drag.guide.setAttribute('d', `M ${a.x} ${a.y} L ${b.x} ${b.y}`);
    }
  });
  workspace.addEventListener('pointerup', event => {
    if (marquee?.id === event.pointerId) {
      updateMarquee(event);
      endMarquee(false);
      return;
    }
    const drag = connection;
    if (drag?.id !== event.pointerId) return;
    const dragged = drag.guide || distance(drag, event) >= 5;
    clearConnection();
    if (!dragged) return;
    skipClick();
    const target = cardAt(event.clientX, event.clientY);
    link(drag.result && drag.target === target ? drag.result : endpoint(drag.from, target, drag.kind, false));
  });
  workspace.addEventListener('lostpointercapture', event => {
    if (marquee?.id === event.pointerId) endMarquee(true);
    if (connection?.id === event.pointerId) clearConnection();
  });
  function finishLink(card) {
    const result = endpoint(source.card.id, card, source.kind, false);
    resetSelection();
    link(result);
  }
  function selectLine(key, toggle = false) {
    if (!toggle || !selectedLines().length) resetSelection();
    const { ink } = rendered.get(key);
    ink.classList.toggle('builder-selected-line', !toggle || !ink.classList.contains('builder-selected-line'));
    workspace.focus({ preventScroll: true });
  }
  workspace.addEventListener('mousedown', event => {
    // Keep focus from changing the selection before the menu resolves its target.
    if (event.button === 2 && !event.target.closest('textarea, input, [contenteditable]')) event.preventDefault();
  });
  workspace.addEventListener('focusin', event => {
    if (event.target.closest('.oc-text-box')) resetSelection();
    if (event.target.closest('.node')) {
      clearBoxSelection();
      clearLines();
    }
  }, true);
  function deleteLines(keys) {
    const graph = placedGraph();
    graph.edges = graph.edges.filter(edge => !keys.has(routing.edgeKey(edge)));
    if (!apply(graph, true)) return;
    resetSelection();
    workspace.focus({ preventScroll: true });
    announce(keys.size === 1 ? 'Reporting line deleted.' : `${keys.size} reporting lines deleted.`);
  }
  let noteDraft;
  const fields = actions.elements;
  const lineTarget = '.graph-hit, .builder-line-note';
  actions.addEventListener('beforetoggle', event => {
    if (event.newState === 'closed') noteDraft = undefined;
  });
  function positionPopup(menu, { clientX, clientY }) {
    const root = document.documentElement;
    menu.style.left = `${Math.max(0, Math.min(clientX, root.clientWidth - menu.offsetWidth))}px`;
    menu.style.top = `${Math.max(0, Math.min(clientY, root.clientHeight - menu.offsetHeight))}px`;
  }
  let edgeRequest;
  workspace.addEventListener('orgchart:contextmenuopen', ({ detail }) => {
    if (detail.originalEvent !== edgeRequest) return;
    edgeRequest = undefined;
    detail.menu.classList.add('builder-edge-menu');
  });
  function dismissProperties() {
    actions.hidePopover();
    workspace.focus({ preventScroll: true });
  }
  actions.querySelector('[value="cancel"]').addEventListener('click', dismissProperties);
  actions.addEventListener('submit', event => {
    event.preventDefault();
    const { key, index, anchor } = noteDraft;
    const graph = placedGraph();
    const edge = graph.edges.find(item => routing.edgeKey(item) === key);
    if (!edge) return announce('That reporting line no longer exists.', true);
    edge.kind = fields.kind.value;
    const notes = [...(edge.appearance?.annotations ?? [])];
    const text = fields.annotation.value.trim();
    if (index >= 0 && !text) notes.splice(index, 1);
    else if (text) notes[index >= 0 ? index : notes.length] = { ...anchor, text };
    edge.appearance = { ...edge.appearance, annotations: notes };
    if (apply(graph, true)) {
      dismissProperties();
      announce('Reporting line updated.');
    }
  });
  function startLink(card, kind) {
    resetSelection();
    source = { card, kind };
    announce(`Source: ${card.querySelector('.title').textContent}. Select the report.`);
  }
  workspace.addEventListener('orgchart:clipboard', ({ detail: { action, count } }) => {
    if (action !== 'copy') {
      clearConnection();
      source = undefined;
      nodeButton.setAttribute('aria-pressed', 'false');
      refresh();
      workspace.focus({ preventScroll: true });
    }
    const verb = { copy: 'Copied', cut: 'Cut', paste: 'Pasted' }[action];
    announce(`${verb} ${count} ${count === 1 ? 'item' : 'items'}.`);
  });
  workspace.addEventListener('orgchart:clipboardblocked', ({ detail }) => {
    if (detail?.error) {
      announce('The clipboard does not contain valid chart items.', true);
      return;
    }
    refresh();
    announce('Not enough room. Right-click an empty spot to paste.', true);
  });
  function deleteNodes(cards) {
    const ids = new Set(cards.filter(card => card.matches('.node')).map(card => card.id));
    if (ids.size) {
      const graph = placedGraph();
      graph.nodes = graph.nodes.filter(node => !ids.has(node.id));
      graph.edges = graph.edges.filter(edge => !ids.has(edge.from) && !ids.has(edge.to));
      if (!apply(graph, true)) return false;
    }
    for (const card of cards) if (card.matches('.oc-text-box')) chart.removeTextBox(card);
    resetSelection();
    workspace.focus({ preventScroll: true });
    announce(`Deleted ${cards.length} ${cards.length === 1 ? 'node' : 'nodes'} and associated reporting lines.`);
    return true;
  }
  function goToCard(card) {
    resetSelection();
    card.focus({ preventScroll: true });
    card.classList.add('selected');
    card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function contextItems(item, event) {
    const items = new Set(boxedCards());
    const active = chart.chart.querySelector('.node.graph-selected');
    if (active) items.add(active);
    if (!items.has(item) && !event.ctrlKey && !event.metaKey) items.clear();
    items.add(item);
    // A focused text box releases its selection on blur. Restore the resolved
    // group only after moving focus to the workspace, before the popover opens.
    workspace.focus({ preventScroll: true });
    resetSelection();
    for (const el of items) el.classList.add('selected');
    return Array.from(items);
  }
  function contextMenu({ type, originalEvent, node, textBox, edge }) {
    if (connection || marquee || paletteDrag) return null;
    const point = local(originalEvent.clientX, originalEvent.clientY);
    if (type === 'canvas') {
      workspace.focus({ preventScroll: true });
      resetSelection();
      return [
        { label: 'Add node here', action: () => addCard(point.x, point.y) },
        { label: 'Add text box', action: () => chart.addTextBox(boxPoint(originalEvent)) },
        { label: 'Cut', disabled: true, action: () => chart.cutSelection() },
        { label: 'Copy', disabled: true, action: () => chart.copySelection() },
        ...(chart.canPaste() ? [{ label: 'Paste', action: () => chart.pasteSelection(point) }] : []),
        { label: 'Delete', disabled: true, action: () => deleteNodes(Array.from(boxedCards())) },
        { label: 'Tidy layout', disabled: tidy.disabled, action: () => tidy.click() }
      ];
    }
    if (type === 'textBox' && textBox.matches('.editing')) return null;
    if (type === 'node' || type === 'textBox') {
      const items = contextItems(node ?? textBox, originalEvent);
      return [
        { label: 'Cut', action: () => chart.cutSelection(items) },
        { label: 'Copy', action: () => {
          chart.copySelection(items);
          workspace.focus({ preventScroll: true });
        } },
        { label: 'Delete', action: () => deleteNodes(items) }
      ];
    }
    // Preserve native editing menus unless the host supplies its own response.
    if (type !== 'edge') return null;
    edgeRequest = originalEvent;
    const key = routing.edgeKey(edge);
    if (!rendered.get(key).ink.classList.contains('builder-selected-line')) selectLine(key);
    const keys = selectedKeys();
    const lineActions = [
      { label: 'Cut', disabled: true, action: () => chart.cutSelection() },
      { label: 'Copy', disabled: true, action: () => chart.copySelection() },
      { label: 'Delete', action: () => deleteLines(keys) }
    ];
    if (keys.size > 1) return lineActions;
    const from = document.getElementById(edge.from), to = document.getElementById(edge.to);
    return [
      { label: `Go to source [${from.querySelector('.title').textContent}]`, action: () => goToCard(from) },
      { label: `Go to target [${to.querySelector('.title').textContent}]`, action: () => goToCard(to) },
      ...lineActions
    ];
  }
  workspace.addEventListener('dblclick', event => {
    const { target, clientX, clientY } = event;
    if (!target.matches(lineTarget) || connection || marquee || paletteDrag) return;
    const key = target.dataset.edge;
    const edge = chart.getGraph().edges.find(item => routing.edgeKey(item) === key);
    const point = local(clientX, clientY);
    selectLine(key);
    const path = rendered.get(key).ink;
    const notes = edge.appearance?.annotations ?? [];
    const anchor = routing.annotationAnchor(rendered.get(key).parts, point);
    let index = -1, nearest = 14;
    if (target.hasAttribute('data-note')) index = Number(target.dataset.note);
    else {
      const length = path.getTotalLength();
      notes.forEach((note, i) => {
        const distance = Math.abs(note.position - anchor.position) * length;
        if (distance <= nearest) { index = i; nearest = distance; }
      });
    }
    noteDraft = { key, index, anchor: notes[index] ?? anchor };
    fields.kind.value = edge.kind;
    fields.annotation.value = notes[index]?.text ?? '';
    actions.showPopover();
    positionPopup(actions, event);
  });
  workspace.addEventListener('click', event => {
    if (suppressClick || event.target.closest('.oc-text-box')) return;
    const card = event.target.closest('.node');
    if (event.target.matches('.builder-handle')) {
      startLink(card, event.shiftKey ? 'matrix' : 'direct');
    } else if (source && card) finishLink(card);
    else if (event.target.matches(lineTarget)) {
      selectLine(event.target.dataset.edge, event.ctrlKey || event.metaKey);
    } else if (nodeButton.ariaPressed === 'true' && !card) {
      const point = local(event.clientX, event.clientY);
      addCard(point.x, point.y);
    } else if (source) {
      resetSelection();
      announce('Connection cancelled.');
    }
  });
  // Intercept before the chart's clipboard listener, even with a previous node copy.
  workspace.addEventListener('keydown', event => {
    if (event.target !== workspace || !selectedLines().length) return;
    if (event.key === 'Escape') clearLines();
    if ((event.ctrlKey || event.metaKey) && ['c', 'x', 'v'].includes(event.key.toLowerCase())) event.preventDefault();
  }, true);
  workspace.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.repeat) return;
    if (nodeButton.ariaPressed === 'true' && event.target === workspace) {
      const { height } = routing.capture(chart.chart);
      addCard(10, height ? height + 20 : 10);
    } else if (source && event.target.matches('.node')) finishLink(event.target);
    else return;
    event.preventDefault();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Delete' && !event.defaultPrevented && !event.isComposing && !event.repeat &&
      !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && !source && !connection && !paletteDrag && !marquee &&
      !workspace.querySelector('.graph-dragging') && !event.target.closest('input, textarea, select, [contenteditable], [role="textbox"]')) {
      if (selectedLines().length && event.target === workspace && !actions.matches(':popover-open')) {
        event.preventDefault();
        deleteLines(selectedKeys());
      } else if ((event.target === workspace && boxedCards().length) || (event.target.matches(selectable) && chart.chart.contains(event.target))) {
        event.preventDefault();
        deleteNodes(event.target === workspace ? Array.from(boxedCards()) : [event.target]);
      }
    }
    if (event.key === 'Escape' && marquee) endMarquee(true);
    if (event.key === 'Escape' && (paletteDrag || connection || source || nodeButton.ariaPressed === 'true')) {
      clearPaletteDrag();
      resetSelection();
      announce('Editing gesture cancelled.');
    }
  });
})();
