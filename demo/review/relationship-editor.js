(() => {
  const $ = id => document.getElementById(id);
  const ids = ['A', 'B', 'C', 'X', 'Y', 'Z'];
  const nodes = ids.map(id => ({ id, name: id }));
  const options = { edgeTypes: { Owner: { label: 'Owner' }, Backup: { label: 'Backup', lineStyle: 'dashed' } } };
  const initial = {
    nodes,
    edges: ['AX', 'BX', 'BY', 'CY', 'XZ', 'YZ', 'AZ'].map(([from, to]) => ({ from, to, kind: 'Owner' }))
  };
  const key = ({ from, to }) => `${from}:${to}`;
  const label = ({ from, to }) => `${from} \u2192 ${to}`;
  const shapes = ['orthogonal', 'rounded', 'curve'];
  const patterns = ['solid', 'dashed', 'dotted'];
  const markers = ['arrow', 'triangle', 'circle', 'diamond'];
  function readAppearance(value) {
    if (value === undefined) return undefined;
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Line appearance must be an object.');
    const { shape, pattern, color, width, annotation, annotations, startMarker, endMarker } = value;
    const validText = text => typeof text === 'string' && text.length <= 60 && !/[\r\n]/.test(text);
    if ((shape !== undefined && !shapes.includes(shape)) || (pattern !== undefined && !patterns.includes(pattern)) ||
      (color !== undefined && (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color))) ||
      [startMarker, endMarker].some(marker => marker !== undefined && !markers.includes(marker)) ||
      (width !== undefined && (!Number.isFinite(width) || width < 1 || width > 8 || width * 2 % 1 !== 0)) ||
      (annotation !== undefined && !validText(annotation)) ||
      (annotations !== undefined && (!Array.isArray(annotations) || !annotations.every(note =>
        validText(note?.text) && note.text.trim() && Number.isFinite(note.position) &&
        note.position >= 0 && note.position <= 1 && (note.side === -1 || note.side === 1))))) {
      throw new Error('Invalid line appearance. Check styles and annotation text (up to 60 characters), position (0–1) and side (-1 or 1).');
    }
    const notes = annotations ?? (annotation?.trim() ? [{ text: annotation, position: 0.5, side: 1 }] : []);
    const result = Object.fromEntries(Object.entries({ shape, pattern, color: color?.toLowerCase(), width, startMarker, endMarker,
      annotations: notes.length ? notes.map(({ text, position, side }) => ({ text: text.trim(), position, side })) : undefined
    }).filter(([, property]) => property !== undefined));
    return Object.keys(result).length ? result : undefined;
  }
  const working = $('working');
  const previewId = id => `before-${id}`;
  const previewData = ({ nodes, edges }) => ({
    nodes: nodes.map(node => ({ ...node, id: previewId(node.id) })),
    edges: edges.map(edge => ({ ...edge, from: previewId(edge.from), to: previewId(edge.to) }))
  });
  const chart = new OrgChart(working, { ...options, data: initial });
  const previous = new OrgChart($('previous'), { ...options, data: previewData(initial) });
  const routing = window.relationshipRouting;
  const baseline = routing.capture(chart.chart);
  const past = [], future = [];
  let graph = initial, selected = new Set(), selectedCards = new Set(), connecting = false, start = '', observation;
  let prior = initial, currentGeometry, drag, suppressClick = false;
  let hits = new Map();
  let newAnnotationAnchor, annotationFields = [];
  const propertyControls = {
    shape: 'line-shape', pattern: 'line-pattern', startMarker: 'line-start-marker',
    endMarker: 'line-end-marker', color: 'line-default-color', width: 'line-width'
  };
  const propertyChecks = [...$('property-changes').querySelectorAll('input')];
  const manualPlacement = () => $('placement').value === 'manual';
  const dragOption = () => manualPlacement() ? true : $('placement').value === 'auto' ? 'horizontal' : false;
  const layoutData = data => manualPlacement() ? data : { ...data, nodes: data.nodes.map(({ graphPosition, layeredX, ...node }) =>
    layeredX === undefined ? node : { ...node, graphPosition: { x: layeredX, y: 0 } }) };
  const singleEdge = () => selected.size === 1 ? graph.edges.find(edge => selected.has(key(edge))) : undefined;
  const lineMenu = $('line-menu');
  const propertiesForm = $('properties-form');
  let customizeMenu;
  window.relationshipEditor = Object.freeze({
    setLineMenu(render = null) {
      if (render !== null && typeof render !== 'function') throw new TypeError('Expected a line menu renderer or null.');
      customizeMenu = render;
      closeLineMenu();
    }
  });
  function announce(message, error = false) {
    $('status').textContent = message;
    $('status').toggleAttribute('data-error', error);
  }

  function clearCandidates() {
    closeLineMenu();
    $('candidates').replaceChildren();
    $('candidates').hidden = true;
  }

  function syncSelection() {
    const edge = singleEdge();
    const selection = graph.edges.filter(edge => selected.has(key(edge)));
    const ends = new Set(connecting ? [start] : selection.flatMap(edge => [edge.from, edge.to]));
    for (const card of working.querySelectorAll('.node')) {
      card.classList.toggle('lab-endpoint', ends.has(card.id));
      card.classList.toggle('lab-card-selected', !connecting && selectedCards.has(card.id));
    }
    for (const [id, { path }] of hits) path.classList.toggle('lab-selected', !connecting && selected.has(id));
    for (const path of working.querySelectorAll('[data-decoration-for]')) {
      path.classList.toggle('lab-selected', !connecting && selected.has(path.dataset.decorationFor));
    }
    $('relationship').value = edge ? key(edge) : '';
    $('line-selection').textContent = selection.length ?
      `${selection.length} selected: ${selection.map(label).join(', ')}` : 'No lines selected.';
    $('card-selection').textContent = selectedCards.size && !connecting ?
      `Selected cards: ${[...selectedCards].join(', ')}` : 'No cards selected.';
    $('duty').disabled = $('apply').disabled = !edge || connecting;
    $('remove').disabled = !selection.length || connecting;
    $('remove').textContent = selection.length > 1 ? `Delete ${selection.length} relationships` : 'Delete relationship';
    $('open-properties').disabled = !selection.length || connecting;
    $('open-line-menu').disabled = !selection.length || connecting;
    if (edge) $('duty').value = edge.kind;
  }

  function connectMode(enabled) {
    connecting = enabled;
    start = '';
    clearDrag();
    working.toggleAttribute('data-connecting', enabled);
    working.toggleAttribute('data-no-graph-drag', enabled);
    $('connect').setAttribute('aria-pressed', String(enabled));
    clearCandidates();
    syncSelection();
  }

  function select(id, message, extend = false) {
    if (connecting) connectMode(false);
    selectedCards = new Set();
    const next = new Set(extend ? selected : []);
    if (extend && next.has(id)) next.delete(id);
    else if (id) next.add(id);
    selected = next;
    clearCandidates();
    syncSelection();
    if (message) announce(message);
  }

  function selectCard(id, extend) {
    const next = new Set(extend ? selectedCards : []);
    if (extend && next.has(id)) next.delete(id);
    else next.add(id);
    selectedCards = next;
    selected = new Set();
    clearCandidates();
    syncSelection();
  }

  function setupHits() {
    observation?.disconnect();
    hits = new Map();
    const svg = working.querySelector('.graph-lines');
    const sync = (path, hit) => {
      const decoration = svg.querySelector(`[data-decoration-for="${key(path.dataset)}"]`);
      const d = (decoration ?? path).getAttribute('d');
      if (d) hit.setAttribute('d', d);
      else hit.removeAttribute('d');
    };
    const hitGroup = document.createElementNS(svg.namespaceURI, 'g');
    hitGroup.setAttribute('aria-hidden', 'true');
    observation = new MutationObserver(records => {
      for (const { target } of records) sync(target, hits.get(key(target.dataset)).hit);
    });
    for (const path of svg.querySelectorAll('path[data-from]')) {
      const hit = document.createElementNS(svg.namespaceURI, 'path');
      hit.setAttribute('class', 'graph-hit');
      hit.setAttribute('fill', 'none');
      hit.setAttribute('stroke', 'transparent');
      hit.setAttribute('stroke-width', '12');
      hitGroup.append(hit);
      hits.set(key(path.dataset), { path, hit });
      sync(path, hit);
      observation.observe(path, { attributes: true, attributeFilter: ['d'] });
    }
    svg.append(hitGroup);
  }

  function measure(host, canonicalId = id => id) {
    return {
      cards: new Map(Array.from(host.querySelectorAll('.node'), card => [canonicalId(card.id), [card.offsetLeft, card.offsetTop]])),
      routes: new Map(Array.from(host.querySelectorAll('path[data-from]'), path => [
        key({ from: canonicalId(path.dataset.from), to: canonicalId(path.dataset.to) }), path.getAttribute('d')
      ]))
    };
  }

  function showImpact(before, after) {
    const from = measure(previous.chart, id => id.slice('before-'.length)), to = measure(chart.chart);
    const moved = [...from.cards].flatMap(([id, [x, y]]) => {
      if (!to.cards.has(id)) return [];
      const [nextX, nextY] = to.cards.get(id);
      const distance = Math.hypot(nextX - x, nextY - y);
      return distance ? [`${id} (${distance.toFixed(1)} px)`] : [];
    });
    const rerouted = before.edges.filter(edge => to.routes.has(key(edge)) && from.routes.get(key(edge)) !== to.routes.get(key(edge)));
    const added = after.edges.filter(edge => !from.routes.has(key(edge)));
    const removed = before.edges.filter(edge => !to.routes.has(key(edge)));
    $('impact').textContent = `Moved cards: ${moved.length}${moved.length ? ` (${moved.join(', ')})` : ''}. ` +
      `Changed existing paths: ${rerouted.length}${rerouted.length ? ` (${rerouted.map(label).join(', ')})` : ''}. ` +
      `Added: ${added.length}. Removed: ${removed.length}.`;
  }

  function applyGeometry(instance, data, prefix = '') {
    const automatic = routing.capture(instance.chart);
    const live = !!dragOption();
    const wantsStable = $('placement').value === 'stable';
    const stable = wantsStable ? routing.stable(baseline, data) : null;
    const geometry = stable || automatic;
    const defaultShape = $('shape').value;
    const stage = instance.chart.querySelector('.graph-stage');
    const fixed = !live && (stable || defaultShape !== 'orthogonal' || data.edges.some(edge => edge.appearance?.shape));
    if (fixed) {
      stage.classList.add('lab-fixed');
      stage.style.setProperty('--lab-width', `${geometry.width}px`);
      stage.style.setProperty('--lab-height', `${geometry.height}px`);
      for (const card of geometry.cards) {
        const el = stage.querySelector(`#${prefix}${card.id}`);
        el.style.setProperty('--lab-left', `${card.x}px`);
        el.style.setProperty('--lab-top', `${card.y}px`);
      }
    }
    const edges = new Map(data.edges.map(edge => [key(edge), edge]));
    const svg = stage.querySelector('.graph-lines');
    svg.querySelector('.lab-decoration')?.remove();
    const decoration = routing.svgNode('g', { class: 'lab-decoration' });
    const endpoints = routing.svgNode('g');
    const annotations = routing.svgNode('g');
    for (const original of svg.querySelectorAll('path[data-from]')) {
      const id = key({ from: routing.canonical(original.dataset.from), to: routing.canonical(original.dataset.to) });
      const edge = edges.get(id), appearance = edge.appearance, route = geometry.routes.get(id);
      const shape = appearance?.shape ?? defaultShape;
      const replacePath = stable || shape !== 'orthogonal';
      const visual = replacePath ? original.cloneNode() : original;
      if (replacePath) {
        visual.setAttribute('d', routing.pathData(route, shape === 'curve' ? 6 : shape === 'rounded' ? 4 : 0, shape === 'curve'));
        if (live) {
          original.style.visibility = 'hidden';
          visual.style.visibility = '';
          visual.removeAttribute('data-from');
          visual.removeAttribute('data-to');
          visual.setAttribute('data-decoration-for', id);
          visual.classList.toggle('lab-selected', !connecting && selected.has(id) && !prefix);
          decoration.append(visual);
        } else original.replaceWith(visual);
      }
      if (appearance?.color) visual.style.stroke = appearance.color;
      if (appearance?.width) visual.style.strokeWidth = `${appearance.width}px`;
      if (appearance?.pattern) visual.setAttribute('stroke-dasharray', routing.strokePattern(edge));
      if (appearance?.startMarker || appearance?.endMarker) {
        endpoints.append(...routing.endpointSymbols(route, appearance, getComputedStyle(visual).stroke));
      }
      const direction = routing.directionSymbol(route, getComputedStyle(visual).stroke);
      for (const arrow of direction) arrow.setAttribute('data-direction-for', id);
      endpoints.append(...direction);
      annotations.append(...routing.annotationSymbols(route, appearance?.annotations, geometry.width, 0, geometry.height));
    }
    if (endpoints.childElementCount) decoration.append(endpoints);
    if (annotations.childElementCount) decoration.append(annotations);
    svg.append(decoration);
    return { geometry, stable: !!stable };
  }

  function syncCards() {
    for (const [field, fallback] of [['from', 'A'], ['to', 'Y']]) {
      const select = $(field), old = select.value || fallback;
      select.replaceChildren(...graph.nodes.map(({ id }) => new Option(id, id)));
      if (graph.nodes.some(node => node.id === old)) select.value = old;
    }
    $('connect').disabled = $('create').querySelector('button').disabled = graph.nodes.length < 2;
  }

  function checkboxes(container, choices) {
    $(container).replaceChildren(...choices.map(([value, name]) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = value;
      label.append(input, name);
      return label;
    }));
  }

  function cardDeletionPlan(ids) {
    const nodes = graph.nodes.filter(node => !ids.has(node.id));
    const edges = graph.edges.filter(edge => !ids.has(edge.from) && !ids.has(edge.to));
    return { next: { nodes, edges }, count: nodes.length ? graph.nodes.length - nodes.length : 0,
      removedEdges: graph.edges.length - edges.length };
  }

  function batchPlan() {
    const selectedValues = id => new Set(Array.from($(id).querySelectorAll('input:checked'), input => input.value));
    const action = $('batch-action').value, chosenNodes = selectedValues('batch-nodes'), chosenEdges = selectedValues('batch-edges');
    let edges = graph.edges, count = 0;
    if (action === 'delete-nodes') {
      const plan = cardDeletionPlan(chosenNodes);
      return { ...plan, message: !plan.next.nodes.length ? 'Keep at least one card.' :
        `Delete ${plan.count} card(s) and ${plan.removedEdges} incident relationship(s).` };
    }
    if (action === 'delete-edges') {
      edges = edges.filter(edge => !chosenEdges.has(key(edge)));
      count = graph.edges.length - edges.length;
    } else {
      edges = edges.map(edge => {
        if (!chosenEdges.has(key(edge)) || edge.kind === action) return edge;
        count++;
        return { ...edge, kind: action };
      });
    }
    return { next: { nodes: graph.nodes, edges }, count,
      message: action === 'delete-edges' ? `Delete ${count} relationship(s); keep all cards.` :
        `Change ${count} relationship(s) to ${action}.` };
  }

  function syncBatch() {
    const plan = batchPlan();
    $('batch-preview').textContent = plan.message;
    $('batch-apply').disabled = !plan.count;
  }

  function clearPrint() {
    $('print-sheets').replaceChildren();
    $('print-map').disabled = true;
  }

  function render(before, next, selection, cardSelection = new Set()) {
    const activeCard = document.activeElement?.closest('#working .node')?.id;
    observation?.disconnect();
    prior = before;
    graph = next;
    const mode = dragOption();
    previous.init({ data: previewData(layoutData(before)), graphDraggable: mode });
    chart.init({ data: layoutData(next), graphDraggable: mode, pan: manualPlacement() });
    const legend = manualPlacement() ? 'Free layout: position does not indicate rank.' : 'Layered layout: managers above their reports.';
    $('view-legend').textContent = `${legend} Arrows point from manager to report. Crossing gaps are not connections.`;
    applyGeometry(previous, before, 'before-');
    const { geometry, stable } = applyGeometry(chart, next);
    currentGeometry = geometry;
    $('routing-status').textContent = chart.chart.classList.contains('graph-placement-blocked') ?
      'Saved card positions conflict with the current layout. Showing automatic placement until the positions fit.' :
      manualPlacement() ? 'Drag a card to move it, or drag empty space to pan. Connect mode still creates relationships.' :
      stable ? 'Sample card positions retained. New lines use reserved lanes when needed.' :
      $('placement').value === 'stable' ? 'Cannot retain the sample layout for this graph; recalculated without changing the relationships.' :
        'Using the original automatic layout. Drag cards horizontally within their layer.';
    setupHits();
    const requested = typeof selection === 'string' ? new Set([selection]) : selection;
    selected = new Set(next.edges.map(key).filter(id => requested.has(id)));
    selectedCards = new Set(next.nodes.map(node => node.id).filter(id => cardSelection.has(id)));
    $('relationship').replaceChildren(new Option('Select a relationship', ''),
      ...next.edges.map(edge => new Option(`${label(edge)} \u2014 ${edge.kind}`, key(edge))));
    $('undo').disabled = past.length === 0;
    $('redo').disabled = future.length === 0;
    syncCards();
    checkboxes('batch-nodes', graph.nodes.map(({ id }) => [id, id]));
    checkboxes('batch-edges', graph.edges.map(edge => [key(edge), label(edge)]));
    syncBatch();
    clearPrint();
    connectMode(false);
    if (activeCard) (working.querySelector(`#${activeCard}`) ?? $('connect')).focus({ preventScroll: true });
    showImpact(before, next);
  }

  working.addEventListener('orgchart:graphdrag', () => {
    currentGeometry = applyGeometry(chart, graph).geometry;
    clearPrint();
  });
  working.addEventListener('orgchart:graphmove', ({ detail: { id, x, y, blocked } }) => {
    const before = graph;
    past.push({ graph, selected, selectedCards });
    future.length = 0;
    prior = before;
    const position = manualPlacement() ? { graphPosition: { x, y } } : { layeredX: x };
    graph = { ...graph, nodes: graph.nodes.map(node => node.id === id ? { ...node, ...position } : node) };
    previous.init({ data: previewData(layoutData(before)), graphDraggable: dragOption() });
    applyGeometry(previous, before, 'before-');
    $('undo').disabled = false;
    $('redo').disabled = true;
    showImpact(before, graph);
    announce(blocked ? `Kept ${id} at its last clear position.` : `Moved ${id}. Reporting relationships are unchanged.`);
  });

  function commit(next, selection, message) {
    try {
      OrgChart.compareGraphs(next, next);
    } catch (error) {
      announce(error.message, true);
      return;
    }
    const before = graph;
    past.push({ graph, selected, selectedCards });
    future.length = 0;
    render(before, next, selection);
    announce(message);
  }

  function travel(from, to, message) {
    if (!from.length) return;
    const target = from.pop();
    to.push({ graph, selected, selectedCards });
    render(graph, target.graph, target.selected, target.selectedCards);
    announce(message);
  }

  function add(from, to) {
    const edge = { from, to, kind: 'Owner' };
    const nodes = manualPlacement() ? graph.nodes.map(node => {
      const card = currentGeometry.cards.find(card => card.id === node.id);
      return card ? { ...node, graphPosition: { x: card.x, y: card.y } } : node;
    }) : graph.nodes;
    commit({ nodes, edges: [...graph.edges, edge] }, key(edge), `Added ${label(edge)}.`);
  }

  function pickCard(card) {
    if (!start) {
      start = card.id;
      syncSelection();
      announce(`From ${start}: choose a destination. Press Escape to cancel.`);
    } else {
      add(start, card.id);
    }
  }

  function syncPropertyControls() {
    const batch = selected.size > 1;
    for (const check of propertyChecks) $(propertyControls[check.value]).disabled = batch && !check.checked;
    $('line-color').disabled = $('line-default-color').disabled || $('line-default-color').checked;
    $('apply-properties').disabled = batch && !propertyChecks.some(check => check.checked);
  }

  function prepareProperties(id, anchor) {
    if (id && !selected.has(id)) select(id);
    clearCandidates();
    if (!selected.size) return false;
    const edge = singleEdge(), batch = !edge;
    const appearance = edge?.appearance ?? {};
    $('properties-title').textContent = `Line properties: ${edge ? label(edge) : `${selected.size} selected lines`}`;
    $('properties-help').textContent = batch ? 'Unchecked properties, duties, and individual annotations stay unchanged.' :
      'These settings affect only this line, not its duty. Defaults follow the chart and duty.';
    $('property-changes').hidden = !batch;
    $('annotation-properties').hidden = batch;
    for (const check of propertyChecks) check.checked = false;
    $('line-shape').value = appearance.shape ?? '';
    $('line-pattern').value = appearance.pattern ?? '';
    $('line-start-marker').value = appearance.startMarker ?? '';
    $('line-end-marker').value = appearance.endMarker ?? '';
    $('line-color').value = appearance.color ?? '#ac4444';
    $('line-default-color').checked = !appearance.color;
    $('line-width').value = appearance.width ?? '';
    newAnnotationAnchor = anchor;
    $('annotation-position').textContent = `New annotation at ${Math.round(anchor.position * 100)}% along the line`;
    $('line-annotation').value = '';
    annotationFields = [];
    $('line-annotations').replaceChildren();
    for (const note of appearance.annotations ?? []) {
      const row = document.createElement('div'), label = document.createElement('label');
      const input = document.createElement('input'), remove = document.createElement('button');
      input.maxLength = 60;
      input.value = note.text;
      input.required = true;
      label.append(`Annotation at ${Math.round(note.position * 100)}%`, input);
      remove.type = 'button';
      remove.textContent = 'Remove annotation';
      remove.addEventListener('click', () => { row.remove(); $('line-annotation').focus(); });
      row.append(label, remove);
      $('line-annotations').append(row);
      annotationFields.push({ note, input });
    }
    syncPropertyControls();
    return true;
  }

  function openProperties() {
    if (!prepareProperties(undefined, { position: 0.5, side: 1 })) return;
    const dialog = $('line-properties');
    dialog.append($('properties-form'));
    dialog.showModal();
  }

  function closeProperties() {
    if ($('line-properties').open) $('line-properties').close();
    else dismissLineMenu();
  }

  function closeLineMenu() {
    if (lineMenu.matches(':popover-open')) lineMenu.hidePopover();
  }

  function dismissLineMenu() {
    closeLineMenu();
    $('open-line-menu').focus({ preventScroll: true });
  }

  function showLineMenu(edge, point, x, y) {
    const id = key(edge);
    if (!selected.has(id)) select(id);
    clearCandidates();
    const anchor = point ? routing.annotationAnchor(currentGeometry.routes.get(id), point) : { position: 0.5, side: 1 };
    const context = structuredClone({
      edge, selectedEdges: graph.edges.filter(item => selected.has(key(item))),
      point: point ? { x: point.x, y: point.y } : null, anchor
    });
    const showProperties = () => {
      if (!prepareProperties(id, anchor)) return;
      lineMenu.replaceChildren(propertiesForm);
      presentLineMenu(x, y);
    };
    if (!customizeMenu) {
      showProperties();
      return;
    }
    $('line-properties').append(propertiesForm);
    lineMenu.replaceChildren();
    try {
      customizeMenu(lineMenu, context, { close: dismissLineMenu, openProperties: showProperties });
    } catch (error) {
      $('line-properties').append(propertiesForm);
      closeLineMenu();
      lineMenu.replaceChildren();
      announce(`Cannot open line menu: ${error.message}`, true);
      return;
    }
    if (!lineMenu.childElementCount && !lineMenu.textContent.trim()) return;
    presentLineMenu(x, y);
  }

  function presentLineMenu(x, y) {
    lineMenu.style.left = '0px';
    lineMenu.style.top = '0px';
    if (!lineMenu.matches(':popover-open')) lineMenu.showPopover();
    lineMenu.scrollTop = 0;
    lineMenu.style.left = `${Math.max(0, Math.min(x, document.documentElement.clientWidth - lineMenu.offsetWidth))}px`;
    lineMenu.style.top = `${Math.max(0, Math.min(y, document.documentElement.clientHeight - lineMenu.offsetHeight))}px`;
    (lineMenu.querySelector('[autofocus]') ?? lineMenu.querySelector('button:not(:disabled)') ?? lineMenu)
      .focus({ preventScroll: true });
  }

  function pickLine(event, edit = false) {
    const extend = !edit && (event.ctrlKey || event.metaKey);
    const { clientX, clientY } = event;
    const point = new DOMPoint(clientX, clientY).matrixTransform(event.target.getScreenCTM().inverse());
    const matching = graph.edges.filter(edge => hits.get(key(edge)).hit.isPointInStroke(point));
    const choose = edge => {
      if (edit) showLineMenu(edge, point, clientX, clientY);
      else select(key(edge), extend ? 'Line selection updated.' : `Selected ${label(edge)}.`, extend);
    };
    if (matching.length === 1) choose(matching[0]);
    else if (matching.length > 1) {
      clearCandidates();
      $('candidates').hidden = false;
      for (const edge of matching) {
        const button = document.createElement('button');
        button.textContent = `${label(edge)} \u2014 ${edge.kind}`;
        button.addEventListener('click', () => {
          choose(edge);
          if (!edit) $('relationship').focus();
        });
        $('candidates').append(button);
      }
      announce(edit ? 'Several relationships are here. Choose one to edit.' : 'Several relationships are here. Choose one.');
      $('candidates').firstElementChild.focus();
    }
  }

  working.addEventListener('click', event => {
    if (suppressClick) { suppressClick = false; event.stopPropagation(); return; }
    const card = event.target.closest('.node');
    if (connecting && card) {
      event.stopPropagation();
      pickCard(card);
    } else if (event.target.classList.contains('graph-hit')) {
      event.stopPropagation();
      pickLine(event);
    }
  }, true);
  working.addEventListener('click', event => {
    const card = event.target.closest('.node');
    if (!connecting && card && !event.target.closest('button, input, select, textarea, a, [contenteditable]')) {
      selectCard(card.id, event.ctrlKey || event.metaKey);
    }
  });
  working.addEventListener('contextmenu', event => {
    if (connecting || !event.target.matches('.graph-hit')) return;
    event.preventDefault();
    pickLine(event, true);
  });

  working.addEventListener('pointerdown', event => {
    const card = event.target.closest('.node');
    if (!connecting || !card || event.button !== 0 || !event.isPrimary) return;
    drag = { id: event.pointerId, card, x: event.clientX, y: event.clientY };
    working.setPointerCapture(event.pointerId);
  });
  function clearDrag() {
    const active = drag;
    drag = undefined;
    active?.guide?.remove();
    active?.target?.classList.remove('lab-connect-target');
    active?.card.classList.remove('lab-connect-source');
    if (active && working.hasPointerCapture(active.id)) working.releasePointerCapture(active.id);
  }

  function connectionTarget(active, event) {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('#working .node');
    if (active.candidate && active.candidate.target === target) return active.candidate;
    const result = { target };
    active.candidate = result;
    if (!target || target === active.card) return result;
    const from = active.card.id, to = target.id;
    const edge = { from, to, kind: 'Owner' };
    const next = { nodes: graph.nodes, edges: [...graph.edges, edge] };
    try {
      OrgChart.compareGraphs(next, next);
    } catch (error) {
      result.error = error.message;
      return result;
    }
    result.route = routing.connectionPreview(currentGeometry, graph, edge);
    if (!result.route) result.error = 'No clear orthogonal route. Move a card to make room.';
    return result;
  }

  working.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.guide && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 8) return;
    const svg = working.querySelector('.graph-lines');
    const inverse = svg.getScreenCTM().inverse();
    const a = new DOMPoint(drag.x, drag.y).matrixTransform(inverse);
    const b = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse);
    const { target, route } = connectionTarget(drag, event);
    drag.target?.classList.remove('lab-connect-target');
    drag.target = route ? target : undefined;
    drag.target?.classList.add('lab-connect-target');
    if (!drag.guide) {
      drag.card.classList.add('lab-connect-source');
      drag.guide = routing.svgNode('path', { class: 'lab-connect-preview', stroke: '#1460a2',
        'stroke-width': 2, 'stroke-dasharray': '4 3', fill: 'none', 'pointer-events': 'none' });
      svg.append(drag.guide);
    }
    drag.guide.setAttribute('d', route ? routing.pathData(route) : `M ${a.x} ${a.y} L ${b.x} ${b.y}`);
  });
  working.addEventListener('pointercancel', clearDrag);
  working.addEventListener('lostpointercapture', clearDrag);
  working.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const from = drag;
    const destination = connectionTarget(from, event);
    clearDrag();
    if (!from.guide && Math.hypot(event.clientX - from.x, event.clientY - from.y) < 8) {
      // Capture retargets the ensuing click to the host instead of the card.
      pickCard(from.card);
    } else if (destination.route) {
      add(from.card.id, destination.target.id);
    } else {
      announce(destination.error ?? 'No destination card. Drag to another card.', true);
    }
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Delete' && !event.defaultPrevented && !event.repeat && !event.isComposing &&
      !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey &&
      !event.target.closest('input, textarea, select, [contenteditable], [role="textbox"]') &&
      !lineMenu.matches(':popover-open') && !$('line-properties').open && $('candidates').hidden &&
      (selected.size || selectedCards.size) && !connecting && !working.querySelector('.graph-dragging')) {
      event.preventDefault();
      if (selectedCards.size) deleteSelectedCards();
      else deleteSelectedLines();
    } else if (event.key === 'Escape' && lineMenu.matches(':popover-open')) {
      event.preventDefault();
      dismissLineMenu();
    } else if (event.key === 'Escape' && (connecting || !$('candidates').hidden)) {
      const returnFocus = $('candidates').contains(document.activeElement);
      connectMode(false);
      if (returnFocus) $('relationship').focus();
      announce('Selection cancelled.');
    } else if (!event.defaultPrevented && !event.repeat && ['Enter', ' '].includes(event.key)) {
      const card = event.target.closest('#working .node');
      if (card && event.target === card) {
        event.preventDefault();
        if (connecting) pickCard(card);
        else selectCard(card.id, event.ctrlKey || event.metaKey);
      }
    }
  });
  $('create').addEventListener('submit', event => {
    event.preventDefault();
    add($('from').value, $('to').value);
  });
  $('connect').addEventListener('click', () => {
    connectMode(!connecting);
    announce(connecting ? 'Choose the source card. Press Escape to cancel.' : 'Connection cancelled.');
  });
  $('relationship').addEventListener('change', event => select(event.target.value, ''));
  $('open-properties').addEventListener('click', () => openProperties());
  $('open-line-menu').addEventListener('click', event => {
    event.preventDefault();
    if (lineMenu.matches(':popover-open')) { closeLineMenu(); return; }
    const edge = graph.edges.find(item => selected.has(key(item)));
    if (!edge) return;
    const { left, bottom } = event.currentTarget.getBoundingClientRect();
    showLineMenu(edge, null, left, bottom);
  });
  $('line-default-color').addEventListener('change', syncPropertyControls);
  $('property-changes').addEventListener('change', syncPropertyControls);
  $('properties-cancel').addEventListener('click', closeProperties);
  $('line-properties').addEventListener('close', () => $('open-properties').focus());
  $('properties-form').addEventListener('submit', event => {
    event.preventDefault();
    const batch = selected.size > 1;
    if (!selected.size || (!$('line-properties').open && !lineMenu.matches(':popover-open'))) return;
    const annotations = annotationFields.filter(({ input }) => input.isConnected && input.value.trim())
      .map(({ note, input }) => ({ ...note, text: input.value }));
    const text = $('line-annotation').value.trim();
    if (text) annotations.push({ ...newAnnotationAnchor, text });
    const values = {
      shape: $('line-shape').value || undefined,
      pattern: $('line-pattern').value || undefined,
      startMarker: $('line-start-marker').value || undefined,
      endMarker: $('line-end-marker').value || undefined,
      color: $('line-default-color').checked ? undefined : $('line-color').value,
      width: $('line-width').value ? $('line-width').valueAsNumber : undefined,
      annotations
    };
    const fields = propertyChecks.filter(check => check.checked).map(check => check.value);
    if (batch && !fields.length) return;
    let changes = 0;
    const edges = graph.edges.map(edge => {
      if (!selected.has(key(edge))) return edge;
      const appearance = readAppearance(batch ? { ...edge.appearance,
        ...Object.fromEntries(fields.map(field => [field, values[field]])) } : values);
      if (JSON.stringify(appearance) === JSON.stringify(edge.appearance)) return edge;
      changes++;
      const { from, to, kind } = edge;
      return { from, to, kind, ...(appearance ? { appearance } : {}) };
    });
    closeProperties();
    if (!changes) return;
    commit({ nodes: graph.nodes, edges }, selected, `Updated properties on ${changes} ${changes === 1 ? 'line' : 'lines'}.`);
  });
  $('edit').addEventListener('submit', event => {
    event.preventDefault();
    const kind = $('duty').value;
    const edge = singleEdge();
    if (!edge || connecting) return;
    if (edge.kind === kind) { announce('Duty is unchanged.'); return; }
    commit({ nodes: graph.nodes, edges: graph.edges.map(item => item === edge ? { ...item, kind } : item) },
      selected, `Updated ${label(edge)} to ${kind}.`);
  });
  function deleteSelectedLines() {
    if (!selected.size || connecting) return;
    const edge = singleEdge();
    const message = edge ? `Deleted ${label(edge)}.` : `Deleted ${selected.size} relationships.`;
    commit({ nodes: graph.nodes, edges: graph.edges.filter(edge => !selected.has(key(edge))) }, '', message);
    $('relationship').focus();
  }
  function deleteSelectedCards() {
    const { next, count, removedEdges } = cardDeletionPlan(selectedCards);
    if (!count) {
      announce('Keep at least one card.', true);
      return;
    }
    commit(next, '', `Deleted ${count} card(s) and ${removedEdges} incident relationship(s).`);
  }
  $('remove').addEventListener('click', deleteSelectedLines);
  $('undo').addEventListener('click', () => {
    travel(past, future, 'Undid the last change.');
    if ($('undo').disabled) $('redo').focus();
  });
  $('redo').addEventListener('click', () => {
    travel(future, past, 'Redid the change.');
    if ($('redo').disabled) $('undo').focus();
  });
  const serialize = () => JSON.stringify(graph, null, 2);
  $('save').addEventListener('click', () => {
    $('json').value = serialize();
    $('json').focus();
    announce('Current graph written to the JSON field.');
  });
  $('download').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([serialize()], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'orgchart-relationships.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce('JSON download requested.');
  });
  $('load').addEventListener('click', () => {
    let data;
    try {
      data = JSON.parse($('json').value);
      if (!Array.isArray(data?.nodes) || !data.nodes.length ||
        new Set(data.nodes.map(node => node?.id)).size !== data.nodes.length ||
        !data.nodes.every(node => ids.includes(node?.id))) throw new Error('Use one or more distinct sample card IDs: A, B, C, X, Y, Z.');
      if (!Array.isArray(data.edges) || !data.edges.every(edge =>
        ids.includes(edge?.from) && ids.includes(edge?.to) && ['Owner', 'Backup'].includes(edge?.kind))) {
        throw new Error('Every relationship must have sample card endpoints and a duty of Owner or Backup.');
      }
      data.edges = data.edges.map(({ from, to, kind, appearance }) => {
        const normalized = readAppearance(appearance);
        return { from, to, kind, ...(normalized ? { appearance: normalized } : {}) };
      });
      data.nodes = data.nodes.map(({ id, graphPosition, layeredX }) => {
        if (layeredX !== undefined && (!Number.isFinite(layeredX) || layeredX < 0)) throw new Error('Layered positions must be nonnegative.');
        const node = { ...nodes.find(item => item.id === id), ...(layeredX === undefined ? {} : { layeredX: Math.round(layeredX) }) };
        if (graphPosition === undefined) return node;
        const { x, y } = graphPosition ?? {};
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0) throw new Error('Card positions must be nonnegative coordinates.');
        return { ...node, graphPosition: { x: Math.round(x), y: Math.round(y) } };
      });
    } catch (error) {
      announce(`Cannot load JSON: ${error.message}`, true);
      return;
    }
    if (data.nodes.some(node => node.graphPosition)) $('placement').value = 'manual';
    commit(data, '', 'Loaded JSON.');
  });
  $('batch-form').addEventListener('change', syncBatch);
  $('batch-form').addEventListener('submit', event => {
    event.preventDefault();
    const plan = batchPlan();
    if (plan.count) {
      commit(plan.next, selected, `Batch applied. ${plan.message}`);
      $('batch-action').focus();
    }
  });
  for (const field of ['placement', 'shape']) $(field).addEventListener('change', () => render(prior, graph, selected, selectedCards));
  $('preview-print').addEventListener('click', () => {
    try {
      const sheets = window.relationshipMapSheets(graph, currentGeometry, manualPlacement());
      $('print-sheets').replaceChildren(...sheets);
      $('print-map').disabled = false;
      announce(`A4 preview ready: ${sheets.length} sheet(s).`);
    } catch (error) {
      clearPrint();
      announce(`Cannot prepare the map: ${error.message}`, true);
    }
  });
  $('print-map').addEventListener('click', () => {
    document.body.classList.add('print-routing-lab');
    try { window.print(); } finally { document.body.classList.remove('print-routing-lab'); }
  });
  render(initial, initial, '');
})();
