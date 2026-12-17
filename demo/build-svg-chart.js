(() => {
  const workspace = document.getElementById('workspace');
  const tools = document.getElementById('builder-tools');
  const status = document.getElementById('builder-status');
  const tidy = document.getElementById('tidy-layout');
  const move = document.getElementById('move-cards');
  const routing = window.relationshipRouting;
  const chart = new OrgChart(workspace, {
    data: { nodes: [], edges: [] },
    graphDraggable: true,
    edgeTypes: {
      direct: { label: 'Reports to', lineStyle: 'solid' },
      matrix: { label: 'Matrix reports to', lineStyle: 'dashed' }
    },
    createNode: (card, data) => { card.dataset.role = data.role; }
  });
  const svg = () => chart.chart.querySelector('.graph-lines');
  const local = (x, y) => new DOMPoint(x, y).matrixTransform(svg().getScreenCTM().inverse());
  const cardAt = (x, y) => document.elementFromPoint(x, y)?.closest('#workspace .node');
  const distance = (start, event) => Math.hypot(event.clientX - start.x, event.clientY - start.y);
  let tool = move, nextId = 1, paletteDrag, connection, source;
  let suppressClick = false;

  function announce(message) { status.textContent = message; }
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
  function select(button) {
    clearConnection();
    source = undefined;
    tool.setAttribute('aria-pressed', 'false');
    tool = button;
    tool.setAttribute('aria-pressed', 'true');
    workspace.toggleAttribute('data-no-graph-drag', tool !== move);
  }
  function arrows() {
    const layer = svg();
    layer.querySelector('.builder-arrows')?.remove();
    const group = routing.svgNode('g', { class: 'builder-arrows', 'aria-hidden': 'true' });
    const geometry = routing.capture(chart.chart);
    for (const path of layer.querySelectorAll('path[data-from][d]')) {
      group.append(...routing.directionSymbol(geometry.routes.get(routing.edgeKey(path.dataset)), getComputedStyle(path).stroke));
    }
    layer.append(group);
  }
  const observer = new MutationObserver(arrows);
  function refresh() {
    observer.disconnect();
    arrows();
    for (const path of svg().querySelectorAll('path[data-from]')) {
      observer.observe(path, { attributes: true, attributeFilter: ['d'] });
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
      announce(error.message);
      return false;
    }
    if (preservePositions && chart.chart.classList.contains('graph-placement-blocked')) {
      chart.init({ data: before });
      refresh();
      announce('There is not enough room for that placement or route. Try another position or tidy the layout.');
      return false;
    }
    refresh();
    return true;
  }
  function addCard(type, x, y) {
    const graph = placedGraph();
    const node = { id: `builder-${nextId}`, name: `${type} ${nextId}`, role: type,
      graphPosition: { x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) } };
    graph.nodes.push(node);
    if (!apply(graph, true)) return;
    nextId++;
    select(move);
    announce(`Added ${node.name}.`);
  }
  function endpoint(from, card, kind, preview) {
    if (!card || from === card.id) return { error: 'Choose a different destination card.' };
    const graph = chart.getGraph();
    const edge = { from, to: card.id, kind };
    try {
      OrgChart.compareGraphs(graph, { ...graph, edges: [...graph.edges, edge] });
    } catch (error) {
      return { error: error.message };
    }
    if (!preview) return { edge };
    const route = routing.connectionPreview(routing.capture(chart.chart), graph, edge);
    return route ? { edge, route } : { error: 'No clear preview route. Move a card or tidy the layout.' };
  }
  function link(result) {
    if (!result.edge) { announce(result.error); return; }
    const graph = placedGraph();
    graph.edges.push(result.edge);
    if (apply(graph, true)) {
      source = undefined;
      announce('Reporting line added. Choose another source card or move the cards.');
    }
  }
  tools.addEventListener('click', event => {
    if (suppressClick) return;
    const button = event.target.closest('button');
    if (!button) return;
    if (button === tidy) {
      const graph = chart.getGraph();
      if (apply({ ...graph, nodes: graph.nodes.map(({ graphPosition, ...node }) => node) }, false)) {
        select(move);
        announce('Layout tidied. Reporting relationships are unchanged.');
      }
    } else {
      select(button);
      announce(button.dataset.node ? `Click the grid or drag ${button.dataset.node} onto it.` :
        button.dataset.edge ? 'Drag from the manager to the report, or select the two cards in order.' : 'Move cards without changing relationships.');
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
      announce('Drop a node type inside the grid.');
      return;
    }
    const point = local(event.clientX, event.clientY);
    addCard(drag.button.dataset.node, point.x, point.y);
  });

  workspace.addEventListener('pointerdown', event => {
    const card = event.target.closest('.node');
    if (connection || !tool.dataset.edge || !card || event.button !== 0 || !event.isPrimary) return;
    connection = { id: event.pointerId, from: card.id, x: event.clientX, y: event.clientY, capture: event.target };
    event.target.setPointerCapture(event.pointerId);
  });
  workspace.addEventListener('pointermove', event => {
    const drag = connection;
    if (drag?.id !== event.pointerId || (!drag.guide && distance(drag, event) < 5)) return;
    const target = cardAt(event.clientX, event.clientY);
    if (!drag.result || drag.target !== target) {
      drag.target?.classList.remove('builder-target');
      drag.target = target;
      drag.result = endpoint(drag.from, target, tool.dataset.edge, true);
      if (drag.result.route) target.classList.add('builder-target');
    }
    if (!drag.guide) {
      drag.guide = routing.svgNode('path', { class: 'builder-guide', fill: 'none', stroke: '#1460a2',
        'stroke-dasharray': '4 3', 'stroke-width': 2 });
      svg().append(drag.guide);
    }
    const a = local(drag.x, drag.y), b = local(event.clientX, event.clientY);
    drag.guide.setAttribute('d', drag.result.route ? routing.pathData(drag.result.route) : `M ${a.x} ${a.y} L ${b.x} ${b.y}`);
  });
  workspace.addEventListener('pointerup', event => {
    const drag = connection;
    if (drag?.id !== event.pointerId) return;
    const dragged = drag.guide || distance(drag, event) >= 5;
    clearConnection();
    if (!dragged) return;
    skipClick();
    link(endpoint(drag.from, cardAt(event.clientX, event.clientY), tool.dataset.edge, true));
  });
  workspace.addEventListener('lostpointercapture', event => {
    if (connection?.id === event.pointerId) clearConnection();
  });
  function pick(card) {
    if (!source) {
      source = card.id;
      announce(`Source: ${card.querySelector('.title').textContent}. Select the report.`);
    } else link(endpoint(source, card, tool.dataset.edge, false));
  }
  workspace.addEventListener('click', event => {
    if (suppressClick) return;
    const card = event.target.closest('.node');
    if (tool.dataset.edge && card) pick(card);
    else if (tool.dataset.node && !card) {
      const point = local(event.clientX, event.clientY);
      addCard(tool.dataset.node, point.x, point.y);
    }
  });
  workspace.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.repeat) return;
    if (tool.dataset.node && event.target === workspace) {
      const { height } = routing.capture(chart.chart);
      addCard(tool.dataset.node, 10, height ? height + 20 : 10);
    } else if (tool.dataset.edge && event.target.matches('.node')) pick(event.target);
    else return;
    event.preventDefault();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && (paletteDrag || tool !== move)) {
      clearPaletteDrag();
      select(move);
      announce('Editing gesture cancelled.');
    }
  });
})();
