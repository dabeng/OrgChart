describe('Canvas reporting graphs', () => {
  beforeEach(() => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => win.largeOrgChart.destroy());
  });

  it('hits a distant card through the spatial index after panning', () => {
    cy.window().then(win => {
      const chart = new win.OrgChart('#chart-container', {
        renderer: 'canvas', data: { nodes: Array.from({ length: 1024 }, (_, id) => ({ id })), edges: [] }
      });
      expect(chart.centerNode(1023)).to.equal(true);
      const rect = chart.chart.getBoundingClientRect();
      const hits = [];
      chart.setOptions('contextMenu', ctx => { hits.push(ctx.data?.id); return false; });
      chart.centerNode(1023);
      chart.chart.querySelector('canvas').dispatchEvent(new win.MouseEvent('contextmenu', {
        bubbles: true, cancelable: true, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2
      }));
      expect(hits).to.deep.equal([1023]);
    });
  });

  it('paints one shared card and two incoming connectors and keeps alternate paths visible', () => {
    cy.window().then(async win => {
      const data = {
        nodes: [0, 1, 2, 3].map(key => ({ key, name: String(key) })),
        edges: [{ from: 0, to: 2 }, { from: 1, to: 2 }, { from: 2, to: 3 }]
      };
      const chart = new win.OrgChart('#chart-container', {
        data, renderer: 'canvas', nodeId: 'key', exportScale: 1, pan: true, zoom: true,
        nodeStyle: member => member.key === 2 ? { backgroundColor: '#123456' } : {}
      });
      expect(chart.chart.querySelector('.graph-stage, svg, .node:not(.controls-active)')).to.equal(null);
      expect(chart.getGraph()).to.deep.equal(data);
      expect(chart.getParents(2).map(v => v.key)).to.deep.equal([0, 1]);
      expect(chart.getParent(2)).to.equal(null);
      expect(chart.getEdges({ to: 2 })).to.have.length(2);
      chart.exportPNG = cy.stub();
      const image = await chart.export('shared', 'png');
      const ctx = image.getContext('2d');
      const pixels = y => Array.from({ length: image.width }, (_, x) => Array.from(ctx.getImageData(x, y, 1, 1).data));
      const pixelsBackground = pixels(88)[0].join();
      const ink = pixels(88).map(pixel => pixel.join() !== pixelsBackground);
      function runs(row) {
        return row.filter((on, i) => on && !row[i - 1]).length;
      }
      expect(runs(ink)).to.equal(2);
      // Sample above the text and parent symbol.
      const card = pixels(120).map(pixel => pixel.join() === '18,52,86,255');
      expect(runs(card)).to.equal(1);
      expect(card.filter(Boolean)).to.have.length(130);
      chart.hideChildren(0);
      expect(chart.getNodeState(3).visible).to.equal(true);
      chart.hideChildren(1);
      expect(chart.getNodeState(2).visible).to.equal(false);
      chart.updateNode(2, { name: 'Updated' });
      chart.setOptions('renderer', 'dom');
      expect(chart.getNodeState(2).visible).to.equal(false);
      chart.showChildren(0);
      expect(chart.getNodeState(3).visible).to.equal(true);
      chart.setOptions('renderer', 'canvas');
      chart.hideChildren(0);
      expect(chart.getNodeState(3).visible).to.equal(false);
      expect(chart.getGraph().nodes[2].name).to.equal('Updated');
      expect(data.nodes[2].name).to.equal('2');
      chart.destroy();
    });
  });

  it('anchors a shared report through zoom, pan and renderer switches without reselecting it', () => {
    cy.window().then(win => {
      const data = {
        nodes: [1, 2, 0].map(key => ({ key, name: String(key) })),
        edges: [{ from: 1, to: 0 }, { from: 2, to: 0 }]
      };
      const host = win.document.querySelector('#chart-container');
      const chart = new win.OrgChart(host, { data, nodeId: 'key', pan: true, zoom: true });
      const changes = [];
      host.addEventListener('selectionchange.orgchart', e => changes.push(e.detail.data?.key));
      chart.chart.querySelector('[id="0"]').click();
      chart.setChartScale(chart.chart, 1.5);
      const matrix = new win.DOMMatrix(win.getComputedStyle(chart.chart).transform);
      matrix.e += 42;
      matrix.f -= 19;
      chart.chart.style.transform = matrix.toString();
      const before = chart.chart.querySelector('.graph-selected').getBoundingClientRect();
      const x = before.left + before.width / 2, y = before.top + before.height / 2;
      chart.setOptions('renderer', 'canvas');
      expect(chart.getSelectedNode().key).to.equal(0);
      chart.chart.dispatchEvent(new win.PointerEvent('pointermove', { clientX: x, clientY: y }));
      const hover = chart.chart.querySelector('.controls-active').getBoundingClientRect();
      expect(hover.left + hover.width / 2).to.be.closeTo(x, 1);
      expect(hover.top + hover.height / 2).to.be.closeTo(y, 1);
      chart.setOptions('renderer', 'dom');
      const after = chart.chart.querySelector('.graph-selected').getBoundingClientRect();
      expect(after.left).to.be.closeTo(before.left, 1);
      expect(after.top).to.be.closeTo(before.top, 1);
      expect(after.width).to.be.closeTo(before.width, 1);
      expect(changes).to.deep.equal([0]);
      chart.hideChildren(1);
      chart.hideChildren(2);
      const first = chart.chart.querySelector('[id="1"]').getBoundingClientRect();
      chart.setOptions('renderer', 'canvas');
      chart.setOptions('renderer', 'dom');
      expect(chart.getSelectedNode().key).to.equal(0);
      expect(chart.chart.querySelector('.graph-selected')).to.equal(null);
      expect(chart.chart.querySelector('[id="1"]').getBoundingClientRect().left).to.be.closeTo(first.left, 1);
      chart.showChildren(2);
      expect(chart.chart.querySelector('.graph-selected').id).to.equal('0');
      chart.clearSelection();
      expect(changes).to.deep.equal([0, undefined]);
      chart.destroy();
    });
  });

  it('exports dashed and solid routes with the same legend as DOM', () => {
    cy.window().then(async win => {
      const data = {
        nodes: [0, 1, 2].map(id => ({ id })),
        edges: [{ from: 0, to: 2, kind: 'mentor' }, { from: 1, to: 2, kind: 'delivery' }]
      };
      const chart = new win.OrgChart('#chart-container', {
        data, exportScale: 1, edgeTypes: { mentor: { label: 'Coach', lineStyle: 'dashed' } }
      });
      const labels = Array.from(chart.chart.querySelectorAll('.graph-legend li'), item => item.textContent);
      expect(labels).to.deep.equal(['Coach', 'delivery']);
      chart.setOptions('renderer', 'canvas');
      const text = cy.spy(win.CanvasRenderingContext2D.prototype, 'fillText');
      chart.exportPNG = cy.stub();
      const image = await chart.export('styles', 'png');
      const ctx = image.getContext('2d');
      const pixel = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data).join();
      const paper = pixel(0, 0);
      const line = pixel(279, 87);
      expect(line).not.to.equal(paper);
      // The card shadow also darkens the start of both connectors.
      expect(pixel(125, 83)).to.equal(pixel(279, 83));
      expect(pixel(125, 83)).not.to.equal(pixel(130, 83));
      expect([87, 93].map(y => pixel(125, y))).to.deep.equal([paper, line]);
      expect(pixel(279, 93)).to.equal(line);
      const legend = text.getCalls().filter(call => call.thisValue === ctx && labels.includes(call.args[0]));
      expect(legend.map(call => call.args[0])).to.deep.equal(labels);
      for (const call of legend) {
        const [, x, y] = call.args;
        expect(y + 60).to.be.lessThan(image.height);
        expect(pixel(Math.round(x + 33), y + 60)).to.equal(line);
        expect(pixel(Math.round(x + 38), y + 60)).to.equal(call.args[0] === 'Coach' ? paper : line);
      }
      chart.setOptions('renderer', 'dom');
      expect(chart.chart.querySelector('[data-kind="mentor"]').getAttribute('stroke-dasharray')).to.equal('6 4');
      chart.destroy();
    });
  });

  it('reroutes a dragged card, rejects overlap and restores graph coordinates across engines', () => {
    cy.window().then(async win => {
      const data = { nodes: [{ key: 1 }, { key: 0 }], edges: [{ from: 1, to: 0 }] };
      const chart = new win.OrgChart('#chart-container', {
        renderer: 'canvas', data, nodeId: 'key', pan: true, history: true, graphDraggable: true, exportScale: 1
      });
      const view = chart.chart;
      const bounds = view.getBoundingClientRect();
      const moves = [];
      const movedIds = [];
      view.addEventListener('orgchart:graphmove', event => {
        moves.push(event.detail);
        movedIds.push(event.ref.id);
      });
      const fire = (type, x, y) => view.dispatchEvent(new win.PointerEvent(type, {
        pointerId: 1, isPrimary: true, clientX: bounds.left + view.clientWidth / 2 + x, clientY: bounds.top + y
      }));
      fire('pointerdown', 0, 133);
      fire('pointermove', 0, 75);
      fire('pointerup', 0, 75);
      expect(moves).to.be.empty;
      fire('pointerdown', 0, 133);
      fire('pointermove', 170, 205);
      await new Promise(resolve => win.requestAnimationFrame(resolve));
      expect(chart.getGraph().nodes[1].graphPosition).to.equal(undefined);
      fire('pointerup', 0, 75);
      expect(moves).to.deep.equal([{ id: 0, x: 170, y: 130, blocked: true }]);
      expect(movedIds).to.deep.equal([0]);
      expect(chart.getGraph().edges).to.deep.equal(data.edges);
      expect(data.nodes[1].graphPosition).to.equal(undefined);
      chart.exportPNG = cy.stub();
      const image = await chart.export('moved', 'png');
      const ctx = image.getContext('2d');
      const pixel = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
      expect(pixel(295, 184)).not.to.deep.equal(pixel(0, 0));
      expect(pixel(125, 184)).to.deep.equal(pixel(0, 0));
      chart.setOptions('renderer', 'dom');
      const card = chart.chart.querySelector('[id="0"]');
      expect([card.offsetLeft, card.offsetTop]).to.deep.equal([170, 130]);
      chart.setOptions('renderer', 'canvas');
      expect(chart.getGraph().nodes[1].graphPosition).to.deep.equal({ x: 170, y: 130 });
      expect(chart.undo()).to.equal(true);
      expect(chart.getGraph().nodes[1].graphPosition).to.equal(undefined);
      expect(chart.redo()).to.equal(true);
      expect(chart.getGraph().nodes[1].graphPosition).to.deep.equal({ x: 170, y: 130 });
      chart.destroy();
    });
  });

  it('constrains horizontal dragging and rolls back a canceled preview', () => {
    cy.window().then(async win => {
      const chart = new win.OrgChart('#chart-container', {
        data: { nodes: [{ id: 'a' }], edges: [] }, renderer: 'canvas', graphDraggable: 'horizontal'
      });
      const view = chart.chart;
      const rect = view.getBoundingClientRect();
      const fire = (type, x, y) => view.dispatchEvent(new win.PointerEvent(type, {
        isPrimary: true, clientX: rect.left + view.clientWidth / 2 + x, clientY: rect.top + y
      }));
      fire('pointerdown', 0, 75);
      fire('pointermove', 160, 175);
      await new Promise(resolve => win.requestAnimationFrame(resolve));
      fire('pointercancel', 160, 175);
      expect(chart.getGraph().nodes[0].graphPosition).to.equal(undefined);
      fire('pointerdown', 0, 75);
      fire('pointermove', 90, 175);
      fire('pointerup', 90, 175);
      expect(chart.getGraph().nodes[0].graphPosition).to.deep.equal({ x: 90, y: 0 });
      chart.destroy();
    });
  });

  it('moves a multi-selection, transfers it and copies only internal edges', () => {
    cy.window().then(win => {
      const data = { nodes: [0, 1, 2].map(key => ({ key })),
        edges: [{ from: 0, to: 1, kind: 'direct' }, { from: 1, to: 2 }] };
      const chart = new win.OrgChart('#chart-container', { data, nodeId: 'key', renderer: 'canvas', graphDraggable: true });
      const view = chart.chart;
      const bounds = view.getBoundingClientRect();
      function fire(type, x, y, mods = {}) {
        view.dispatchEvent(new win.PointerEvent(type, { pointerId: 1, isPrimary: true,
          clientX: bounds.left + view.clientWidth / 2 + x, clientY: bounds.top + y, ...mods }));
      }
      fire('pointerdown', 0, 75, { ctrlKey: true });
      fire('pointerup', 0, 75, { ctrlKey: true });
      fire('pointerdown', 0, 133, { metaKey: true });
      fire('pointerup', 0, 133, { metaKey: true });
      fire('pointerdown', 0, 75);
      fire('pointermove', 180, 100);
      fire('pointerup', 180, 100);
      expect(chart.getGraph().nodes.map(n => n.graphPosition)).to.deep.equal([
        { x: 180, y: 25 }, { x: 180, y: 83 }, undefined
      ]);
      view.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true }));
      expect(chart.canPaste()).to.equal(true);
      chart.setOptions('renderer', 'dom');
      expect(Array.from(chart.chart.querySelectorAll('.selected'), el => el.id)).to.deep.equal(['0', '1']);
      chart.setOptions('renderer', 'canvas');
      expect(chart.pasteSelection()).to.equal(true);
      const pasted = chart.getGraph();
      expect(pasted.edges).to.deep.equal([...data.edges, { from: '0-copy-1', to: '1-copy-1', kind: 'direct' }]);
      const [a, b] = pasted.nodes.slice(-2).map(n => n.graphPosition);
      expect([b.x - a.x, b.y - a.y]).to.deep.equal([0, 58]);
      expect(chart.cutSelection()).to.equal(true);
      expect(chart.getGraph().nodes.map(n => n.key)).to.deep.equal([0, 1, 2]);
      expect(chart.pasteSelection()).to.equal(true);
      expect(chart.getGraph()).to.deep.equal(pasted);
      expect(chart.canPaste()).to.equal(false);
      chart.destroy();
    });
  });

  for (const renderer of ['canvas', 'dom']) {
    it(`deletes only selected cards and incident edges without replacing the clipboard in ${renderer}`, () => {
      cy.window().then(win => {
        const data = { nodes: [0, 1, 2, 3].map(id => ({ id })),
          edges: [{ from: 0, to: 2 }, { from: 1, to: 2 }, { from: 0, to: 3 }] };
        const chart = new win.OrgChart('#chart-container', { data, renderer, graphClipboard: true, history: true });
        const initial = chart.getGraph();
        const originalView = chart.chart;
        chart.selectNode(1);
        expect(chart.copySelection()).to.equal(true);
        chart.selectNode(0);
        chart.chart.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
        expect(chart.getGraph().nodes.map(n => n.id)).to.deep.equal([1, 2, 3]);
        expect(chart.getEdges()).to.deep.equal([{ from: 1, to: 2 }]);
        expect(chart.pasteSelection()).to.equal(true);
        expect(chart.getGraph().nodes.map(n => n.id)).to.deep.equal([1, 2, 3, '1-copy-1']);
        chart.clearSelection();
        expect(chart.deleteSelection()).to.equal(false);
        expect(chart.pasteSelection()).to.equal(true);
        chart.selectNode(2);
        expect(chart.deleteSelection()).to.equal(true);
        expect(chart.getGraph().nodes.map(n => n.id)).to.deep.equal([1, 3, '1-copy-1', '1-copy-2']);
        const final = chart.getGraph();
        expect(chart.chart).to.equal(originalView);
        chart.setOptions('renderer', renderer === 'canvas' ? 'dom' : 'canvas');
        const switchedView = chart.chart;
        for (let i = 0; i < 4; i++) expect(chart.undo()).to.equal(true);
        expect(chart.getGraph()).to.deep.equal(initial);
        for (let i = 0; i < 4; i++) expect(chart.redo()).to.equal(true);
        expect(chart.getGraph()).to.deep.equal(final);
        expect(chart.chart).to.equal(switchedView);
        expect(data.nodes).to.have.length(4);
        chart.destroy();
      });
    });
  }

  it('resolves zoomed edge and text targets and keeps editable notes through engine switches', () => {
    cy.window().then(async win => {
      const hits = [];
      const chart = new win.OrgChart('#chart-container', {
        renderer: 'canvas', zoom: true, graphClipboard: true,
        data: { nodes: [{ id: 0 }, { id: 1 }], edges: [{ from: 0, to: 1, kind: 'direct' }] },
        contextMenu(ctx) { hits.push(ctx); return false; }
      });
      const box = chart.addTextBox({ x: 200, y: 100, width: 150, height: 50, text: 'Draft' });
      const editor = box.querySelector('textarea');
      const view = chart.chart;
      const r = view.getBoundingClientRect();
      const anchor = { x: r.left + view.clientWidth / 2, y: r.top + 104 };
      chart.setChartScale(view, 1.5, anchor);
      await new Promise(resolve => win.requestAnimationFrame(() => win.requestAnimationFrame(resolve)));
      expect(box.getBoundingClientRect().width).to.be.closeTo(box.offsetWidth * 1.5, 1);
      const menu = (el, x, y) => el.dispatchEvent(new win.MouseEvent('contextmenu', {
        bubbles: true, cancelable: true, clientX: x, clientY: y
      }));
      const layer = box.parentElement.getBoundingClientRect();
      menu(view, layer.left + 65 * 1.5, layer.top + 39 * 1.5);
      menu(view, layer.left + 85 * 1.5, layer.top + 39 * 1.5);
      menu(box, layer.left + 310, layer.top + 160);
      expect(hits.map(hit => hit.type)).to.deep.equal(['edge', 'canvas', 'textBox']);
      expect(hits[0].edge).to.deep.equal({ from: 0, to: 1, kind: 'direct' });
      hits[0].edge.kind = 'edited';
      expect(chart.getEdges()[0].kind).to.equal('direct');
      expect(hits[2].editor).to.equal(editor);
      editor.value = 'Revised';
      chart.setOptions('renderer', 'dom');
      expect(chart.chart.querySelector('textarea')).to.equal(editor);
      chart.setOptions('renderer', 'canvas');
      expect(chart.chart.querySelector('textarea')).to.equal(editor);
      expect(chart.getTextBoxes()[0].text).to.equal('Revised');
      box.focus();
      expect(chart.copySelection()).to.equal(true);
      expect(chart.pasteSelection()).to.equal(true);
      expect(chart.getTextBoxes().map(item => item.text)).to.deep.equal(['Revised', 'Revised']);
      chart.destroy();
    });
  });

  it('moves a card and note together and includes the note in the exported bitmap', () => {
    cy.window().then(async win => {
      const chart = new win.OrgChart('#chart-container', {
        renderer: 'canvas', graphDraggable: true, exportScale: 1, data: { nodes: [{ id: 0 }], edges: [] }
      });
      const note = chart.addTextBox({ x: 150, y: 50, width: 100, height: 50, text: 'Plan' });
      const view = chart.chart;
      const rect = view.getBoundingClientRect();
      const fire = (el, type, dx, dy, ctrlKey = false) => el.dispatchEvent(new win.PointerEvent(type, {
        pointerId: 1, bubbles: true, cancelable: true, ctrlKey,
        clientX: rect.left + view.clientWidth / 2 + dx, clientY: rect.top + 75 + dy
      }));
      fire(view, 'pointerdown', 0, 0, true);
      fire(note, 'pointerdown', 135, 65, true);
      fire(view, 'pointerdown', 0, 0);
      fire(view, 'pointermove', 40, 20);
      fire(view, 'pointerup', 40, 20);
      expect(chart.getGraph().nodes[0].graphPosition).to.deep.equal({ x: 40, y: 20 });
      expect(chart.getTextBoxes()[0]).to.include({ x: 190, y: 70, text: 'Plan' });
      chart.exportPNG = cy.stub();
      const image = await chart.export('notes', 'png');
      const pixels = image.getContext('2d').getImageData(257, 137, 60, 22).data;
      expect(Array.from(pixels).some((value, i) => i % 4 === 0 && value < 100)).to.equal(true);
      chart.destroy();
    });
  });

  it('handles multi-rank edges, siblings, isolated nodes and rejected cycles', () => {
    cy.window().then(win => {
      const data = {
        nodes: ['a', 'b', 'c', 'd'].map(id => ({ id })),
        edges: [{ from: 'a', to: 'c' }, { from: 'a', to: 'b' }, { from: 'b', to: 'c' }]
      };
      const chart = new win.OrgChart('#chart-container', { data, renderer: 'canvas' });
      expect(chart.getSiblings('b').map(peer => peer.id)).to.deep.equal(['c']);
      chart.hideChildren('b');
      expect(chart.getNodeState('c').visible).to.equal(true);
      chart.hideChildren('a');
      expect(chart.getNodeState('c').visible).to.equal(false);
      expect(chart.getNodeState('d').visible).to.equal(true);
      expect(() => chart.init({ data: { ...data, edges: [...data.edges, { from: 'c', to: 'a' }] } })).to.throw('cycle');
      expect(chart.getGraph()).to.deep.equal(data);
      chart.destroy();
    });
  });
});

it('switches all three datasets on the comparison page and edits a Graph note', () => {
  cy.visit('demo/renderer-switch.html');
  for (const source of ['tree', 'family', 'graph']) {
    cy.get('#source').select(source);
    cy.get('[data-renderer="dom"]').click();
    cy.get('#chart-container .node[id="0"]').click();
    cy.get('#status').should('contain.text', 'Selected:');
    cy.get('[data-renderer="canvas"]').click();
    cy.get('.orgchart-canvas canvas').should('exist');
    cy.get('#status').should('contain.text', 'Selected:');
  }
  cy.get('#note').click();
  cy.get('.oc-text-box textarea').type('Team note');
  cy.get('[data-renderer="dom"]').click();
  cy.get('.oc-text-box textarea').should('have.value', 'Team note');
});
