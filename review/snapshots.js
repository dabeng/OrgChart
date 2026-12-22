(() => {
  const $ = id => document.getElementById(id);
  const form = $('files'), report = $('report'), message = $('message');
  const charts = [];
  let generation = 0, review;

  function closeBook() {
    report.classList.remove('book-mode');
    $('book-review').hidden = true;
    $('sheets').replaceChildren();
    $('book-info').textContent = '';
    $('print').textContent = 'Print this review / Save PDF';
    $('book-open').setAttribute('aria-expanded', 'false');
    $('book-open').textContent = 'Preview A4 booklet for all nodes';
  }

  function clearReport() {
    generation++;
    report.hidden = true;
    for (const chart of charts.splice(0)) chart.destroy();
    review = undefined;
    closeBook();
    $('scope').replaceChildren(new Option('Entire organization', ''));
    $('team-review').hidden = true;
    $('org-review').hidden = false;
    $('report-title').textContent = 'Organization change review';
    for (const id of ['baseline-chart', 'comparison-chart', 'roster', 'lines', 'sources', 'summary', 'message',
      'team-managers', 'team-lines', 'team-root', 'team-history']) {
      $(id).replaceChildren();
    }
  }

  function stableId(value) {
    if ((typeof value === 'string' && value.trim()) || Number.isFinite(value)) return String(value);
    throw new Error('Each node and edge endpoint needs a stable string or numeric ID.');
  }

  function normalize(data) {
    if (!Array.isArray(data?.nodes) || !Array.isArray(data.edges)) {
      throw new Error('Expected a graph object with nodes and edges arrays.');
    }
    // Whitelist the review fields: templates, image URLs and other node attributes are not imported.
    const nodes = data.nodes.map(n => {
      const id = stableId(n?.id);
      if ('children' in n || 'parent_id' in n) throw new Error('Use edges, not tree-style parent or children fields.');
      if (n.name !== undefined && typeof n.name !== 'string') throw new Error(`Name for ${id} must be a string.`);
      return { id, name: n.name ?? id };
    });
    const edges = data.edges.map(e => {
      const from = stableId(e?.from), to = stableId(e?.to);
      if (e.kind !== undefined && typeof e.kind !== 'string') throw new Error('Responsibility kind must be a string.');
      return { from, to, ...(e.kind === undefined ? {} : { kind: e.kind }) };
    });
    return { nodes, edges };
  }

  function row(body, cells) {
    const tr = body.insertRow();
    for (const value of cells) tr.insertCell().textContent = value;
  }

  const duty = edge => !edge ? '—' : edge.kind === undefined ? '(unspecified)' : edge.kind || '(empty)';

  function renderLedger(before, after) {
    const names = graph => new Map(graph.nodes.map(n => [n.id, n.name]));
    const oldNames = names(before), newNames = names(after);
    const diff = OrgChart.compareGraphs(before, after);
    markChanges(diff);
    const { ended, started, changed, continuing } = diff.edges;
    const incoming = new Map();
    const addLine = (status, oldLine, newLine) => {
      const edge = newLine ?? oldLine, labels = newLine ? newNames : oldNames;
      const kind = status === 'Duty changed' ? `${duty(oldLine)} → ${duty(newLine)}` : duty(edge);
      const label = id => `${labels.get(id)} [${id}]`;
      row($('lines'), [status, label(edge.from), label(edge.to), kind]);
      if (!incoming.has(edge.to)) incoming.set(edge.to, []);
      incoming.get(edge.to).push({ manager: edge.from, status, oldLine, newLine });
    };
    for (const e of ended) addLine('Ended', e, null);
    for (const e of started) addLine('Started', null, e);
    for (const e of changed) addLine('Duty changed', e.before, e.after);
    for (const e of continuing) addLine('Continuing', e, e);
    let rosterChanges = 0;
    const unchanged = [];
    for (const change of diff.nodes) {
      const id = change.id, status = change.status[0].toUpperCase() + change.status.slice(1);
      const cells = [status, id, change.before ?? '—', change.after ?? '—'];
      $('scope').add(new Option(`${newNames.get(id) ?? oldNames.get(id)} [${id}]`, id));
      if (status === 'Unchanged') unchanged.push(cells);
      else { rosterChanges++; row($('roster'), cells); }
    }
    for (const cells of unchanged) row($('roster'), cells);
    $('summary').textContent = `${rosterChanges} roster change${rosterChanges === 1 ? '' : 's'}. Reporting lines: ${ended.length} ended, ` +
      `${started.length} started, ${changed.length} changed duty, ${continuing.length} continuing.`;
    review = { oldNames, newNames, incoming, diff };
    $('book-open').disabled = !diff.nodes.length;
  }

  function showScope() {
    closeBook();
    const id = $('scope').value;
    for (const card of report.querySelectorAll('.node[data-selected]')) card.removeAttribute('data-selected');
    for (const side of ['baseline', 'comparison']) {
      $(`${side}-unit-${id}`)?.setAttribute('data-selected', '');
    }
    $('team-review').hidden = !id;
    $('org-review').hidden = !!id;
    $('report-title').textContent = id ? 'Team reporting review' : 'Organization change review';
    if (!id) return;
    const { oldNames, newNames, incoming } = review;
    const name = key => `${newNames.get(key) ?? oldNames.get(key)} [${key}]`;
    const oldName = oldNames.get(id), newName = newNames.get(id);
    $('team-root').textContent = name(id);
    $('team-history').textContent = oldName === undefined ? 'Team added in the comparison snapshot.'
      : newName === undefined ? 'Team removed from the comparison snapshot.'
      : oldName !== newName ? `Team renamed: ${oldName} → ${newName}.` : 'Team present in both snapshots.';
    const lines = [...(incoming.get(id) ?? [])].sort((a, b) => a.manager < b.manager ? -1 : a.manager > b.manager ? 1 : 0);
    $('team-empty').hidden = lines.length !== 0;
    $('team-table').hidden = !lines.length;
    $('team-managers').replaceChildren();
    $('team-lines').replaceChildren();
    for (const { manager, status, oldLine, newLine } of lines) {
      const was = oldNames.get(manager), now = newNames.get(manager);
      const label = oldLine && newLine && was !== now ? `${was} → ${now} [${manager}]`
        : `${newLine ? now : was} [${manager}]`;
      const card = document.createElement('li');
      card.dataset.status = status;
      card.textContent = `${label} · ${status}`;
      $('team-managers').append(card);
      row($('team-lines'), [label, status, duty(oldLine), duty(newLine)]);
    }
  }

  $('scope').addEventListener('change', showScope);
  $('book-open').addEventListener('click', () => {
    if (!review) return;
    if (!$('book-review').hidden) { showScope(); return; }
    $('org-review').hidden = $('team-review').hidden = true;
    $('book-review').hidden = false;
    report.classList.add('book-mode');
    $('report-title').textContent = 'Relationship review booklet';
    $('book-open').setAttribute('aria-expanded', 'true');
    $('book-open').textContent = 'Back to selected review';
    $('print').textContent = 'Print booklet for all nodes / Save PDF';
    try {
      const count = renderReviewBook($('sheets'), review.diff, $('sources').textContent);
      $('book-info').textContent = `${count} A4 sheets covering all supplied nodes and relationships. Print at 100%, A4 portrait.`;
    } catch (error) {
      showScope();
      message.textContent = error.message;
    }
  });
  async function compare(baseline, comparison, focus = '', booklet = false) {
    clearReport();
    const request = generation;
    const read = async source => normalize(source.file ? JSON.parse(await source.file.text()) : source.graph);
    let side = 'Baseline';
    try {
      message.textContent = 'Reading snapshots…';
      const before = await read(baseline);
      side = 'Comparison';
      const after = await read(comparison);
      if (generation !== request) return;
      // Cards must be measurable for the initial layout. Failed renders are cleared before painting.
      report.hidden = false;
      side = 'Baseline';
      charts.push(drawSnapshot('baseline', before));
      side = 'Comparison';
      charts.push(drawSnapshot('comparison', after));
      renderLedger(before, after);
      $('sources').textContent = `Baseline: ${baseline.label} · Comparison: ${comparison.label}`;
      message.textContent = focus
        ? 'Studio becomes Design Studio. Design replaces Product as line manager; Programs still handles delivery.'
        : 'Comparison ready.';
      if (focus) { $('scope').value = focus; showScope(); }
      if (booklet) $('book-open').click();
    } catch (error) {
      if (generation !== request) return;
      clearReport();
      message.textContent = `${side}: ${error.message}`;
    }
  }
  form.addEventListener('change', clearReport);
  form.addEventListener('reset', clearReport);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const source = id => { const file = $(id).files[0]; return { file, label: file.name }; };
    compare(source('before'), source('after')).then(() => message.scrollIntoView());
  });
  function trySample() {
    form.reset();
    const nodes = [['p', 'Product'], ['d', 'Design'], ['ops', 'Programs'], ['s', 'Studio']].map(([id, name]) => ({ id, name }));
    const project = { from: 'ops', to: 's', kind: 'Project delivery' };
    const graph = (roster, manager) => ({ nodes: roster, edges: [{ from: manager, to: 's', kind: 'Line management' }, project] });
    compare({ label: 'Studio example (before)', graph: graph(nodes, 'p') }, { label: 'Studio example (after)',
      graph: graph(nodes.map(n => n.id === 's' ? { ...n, name: 'Design Studio' } : n), 'd') }, 's');
  }
  $('try-sample').addEventListener('click', trySample);
  if (!location.hash || location.hash === '#sample') trySample();
  if (location.hash === '#service-transfer') {
    if (window.opener) {
      const opener = window.opener;
      function receive(event) {
        const expectedOrigin = location.protocol === 'file:' ? 'null' : location.origin;
        if (event.source !== opener || event.origin !== expectedOrigin || event.data?.type !== 'orgchart:coverage-proposal') return;
        window.removeEventListener('message', receive);
        window.opener = null;
        compare({ label: 'Service coverage baseline', graph: event.data.before },
          { label: 'Proposed service coverage', graph: event.data.after }, '', true);
      }
      window.addEventListener('message', receive);
      opener.postMessage('orgchart:review-ready', location.protocol === 'file:' ? '*' : location.origin);
    } else {
      message.textContent = 'No service proposal attached. Select the two downloaded snapshots or try the Studio example.';
    }
  }
  $('print').addEventListener('click', () => window.print());
})();
