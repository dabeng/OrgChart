describe('Demo Interactions', () => {
  it('lays out a million nodes off thread, then falls back when workers are unavailable', () => {
    const events = [];
    cy.visit('demo/1000000-nodes-canvas.html?worker=1', {
      onBeforeLoad(win) {
        win.document.addEventListener('layout.orgchart', event => events.push(event.detail));
      }
    });
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      expect(events[0], events[0]?.error).to.include({ worker: true });
      const chart = win.largeOrgChart;
      expect(chart.centerNode('n1000000')).to.equal(true);
      win.Worker = undefined;
      chart.init({ data: { id: 0, children: [{ id: 1 }] }, initCompleted() {} });
      expect(events[1].worker).to.equal(false);
      expect(chart.centerNode(1)).to.equal(true);
    });
  });

  it('replays a batch across renderers and discards redo after a new edit', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      chart.init({ data: { id: 0, name: 'A', children: [{ id: 1 }] }, history: true, initCompleted() {} });
      chart.batch(() => {
        chart.updateNode(0, { name: 'B' });
        chart.addChildren(0, [{ id: 2 }]);
        chart.removeNodes(1);
      });
      chart.setOptions('renderer', 'dom');
      expect(chart.undo()).to.equal(true);
      expect(chart.getNodeRef(0).data.name).to.equal('A');
      expect(chart.getChildren(0).map(node => node.id)).to.deep.equal([1]);
      expect(chart.canUndo()).to.equal(false);
      chart.batch(() => chart.getChildren(0));
      expect(chart.canRedo()).to.equal(true);
      chart.setOptions('renderer', 'canvas');
      expect(chart.redo()).to.equal(true);
      expect(chart.getChildren(0).map(node => node.id)).to.deep.equal([2]);
      chart.undo();
      chart.updateNode(0, { name: 'C' });
      expect(chart.canRedo()).to.equal(false);
    });
  });

  it('replays parent wrapping and ID reuse with one render per mixed batch', () => {
    cy.visit('demo/renderer-switch.html');
    cy.window().then(win => {
      const host = win.document.body.appendChild(win.document.createElement('div'));
      for (const renderer of ['dom', 'canvas']) {
        const data = { key: 0, children: [{ key: 1, name: 'old' }, { key: 2, name: 'unchanged' }] };
        const chart = new win.OrgChart(host, { history: true, data, renderer, nodeId: 'key' });
        const flushed = cy.spy(chart.rendererView, 'applyChanges');
        const notifications = [];
        const observe = e => notifications.push(e.detail);
        host.addEventListener('changeset.orgchart', observe);
        expect(() => chart.batch(() => {
          chart.updateNode(1, { name: 'first' });
          chart.removeNodes(1);
          chart.batch(() => chart.addSiblings(2, [{ key: 1, name: 'new' }], 'after'));
          chart.updateNode(1, { name: 'last' });
          chart.addParent(0, { key: 3 });
          throw new Error('partial');
        })).to.throw('partial');
        expect(flushed).to.have.been.calledOnce;
        expect(flushed.firstCall.args[0]).to.equal(notifications[0]);
        expect(notifications[0].changes).to.have.length(5);
        expect(JSON.stringify(chart.edits.past)).not.to.include('unchanged');
        chart.setOptions('renderer', renderer === 'canvas' ? 'dom' : 'canvas');
        const init = cy.spy(chart, 'init');
        const root = chart.chart;
        chart.undo();
        expect(chart.chart).to.equal(root);
        expect(chart.getChildren(0).map(node => node.name)).to.deep.equal(['old', 'unchanged']);
        expect(chart.canUndo()).to.equal(false);
        chart.redo();
        expect(init).not.to.have.been.called;
        expect(chart.chart).to.equal(root);
        expect(chart.getChildren(3)[0].key).to.equal(0);
        expect(chart.getChildren(0).map(node => node.name)).to.deep.equal(['unchanged', 'last']);
        expect(notifications.map(event => event.source)).to.deep.equal(['edit', 'undo', 'redo']);
        host.removeEventListener('changeset.orgchart', observe);
        chart.destroy();
      }
      host.remove();
    });
  });

  it('exports editable paths, bounded tiles, cancellation and real PDF pages', () => {
    cy.visit('demo/renderer-switch.html');
    cy.window().then(async win => {
      const host = win.document.createElement('div');
      host.style.cssText = 'width:640px;height:330px';
      win.document.body.append(host);
      const chart = new win.OrgChart(host, { renderer: 'canvas', exportScale: 1,
        data: { id: 0, name: 'A & B', children: Array.from({ length: 5 }, (_, id) => ({ id: id + 1, name: `n${id}` })) },
        connectorStyle: { route: 'bezier', dashed: true, width: 3 }, nodeStyle: () => ({ borderRadius: 8, backgroundColor: '#ff0000' }) });
      const xml = new win.DOMParser().parseFromString(chart.exportSVG(), 'image/svg+xml');
      expect(xml.querySelectorAll('text')).to.have.length(6);
      expect(xml.querySelector('text').textContent).to.equal('A & B');
      expect(xml.querySelector('path').getAttribute('d')).to.include('C');
      expect(xml.querySelector('rect').getAttribute('rx')).to.equal('8');
      const tiles = [];
      const count = await chart.exportTiles({ width: 240, height: 320, onTile: tile => {
        expect(tile.canvas.width).to.be.at.most(240);
        tiles.push(tile);
      } });
      expect(count).to.be.greaterThan(2);
      expect(tiles[1].x).to.equal(240);
      let whole;
      await chart.exportTiles({ onTile: tile => { whole = tile.canvas; } });
      const stitched = win.document.createElement('canvas');
      stitched.width = whole.width;
      stitched.height = whole.height;
      for (const tile of tiles) stitched.getContext('2d').drawImage(tile.canvas, tile.x, tile.y);
      const pixels = canvas => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      const reference = pixels(whole);
      const diff = pixels(stitched).reduce((sum, v, i) => sum + (Math.abs(reference[i] - v) > 10 ? 1 : 0), 0);
      expect(diff / reference.length).to.be.lessThan(0.001);
      const stop = new win.AbortController();
      let aborted;
      try {
        await chart.exportTiles({ width: 240, signal: stop.signal, onTile: () => stop.abort() });
      } catch (e) { aborted = e.name; }
      expect(aborted).to.equal('AbortError');
      const PDF = win.jspdf.jsPDF;
      let pdf;
      win.jspdf.jsPDF = function (opts) {
        pdf = new PDF(opts);
        pdf.save = () => {};
        return pdf;
      };
      expect(await chart.exportPages({ width: 260, height: 340, margin: 10 })).to.equal(count);
      expect(pdf.getNumberOfPages()).to.equal(count);
      chart.setOptions('renderer', 'dom');
      expect(chart.exportSVG()).to.include('A &amp; B');
      expect(host.querySelector('.title').style.borderRadius).to.equal('8px');
      chart.destroy();
    });
  });

  for (const renderer of ['dom', 'canvas']) it(`filters, navigates and selects visible cards in ${renderer}`, () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      chart.init({ renderer, enhancedInteractions: true, verticalLevel: 0, data: { id: 0, name: 'Root',
        children: [{ id: 1, name: 'Team', children: [{ id: 3, name: 'Jules' }] }, { id: 2, name: 'Other' }] } });
      const before = chart.getHierarchy(true);
      expect(chart.searchNodes('jUlEs')).to.deep.equal([3]);
      expect(chart.filterNodes(n => n.id === 3)).to.deep.equal([3]);
      expect(chart.getNodeState(1).visible).to.equal(true);
      expect(chart.getNodeState(2).visible).to.equal(false);
      expect(chart.centerNode(2)).to.equal(false);
      expect(chart.getHierarchy(true)).to.deep.equal(before);
      chart.clearFilter();
      expect(chart.getNodeState(2).visible).to.equal(true);
      const root = chart.chart;
      const key = key => root.dispatchEvent(new win.KeyboardEvent('keydown', { key, bubbles: true }));
      key('Home');
      expect(chart.getSelectedNode().id).to.equal(0);
      key('ArrowDown');
      expect(chart.getSelectedNode().id).to.equal(1);
      expect(root.getAttribute('aria-activedescendant')).to.be.a('string');
      key('Escape');
      chart.resetView();
    });
    cy.get('.orgchart[role=tree]').then($el => {
      const root = $el[0], win = root.ownerDocument.defaultView;
      const r = root.getBoundingClientRect();
      for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
        root.dispatchEvent(new win.PointerEvent(type, { bubbles: true, cancelable: true,
          pointerId: 4, shiftKey: true, clientX: type === 'pointerdown' ? r.left : r.right,
          clientY: type === 'pointerdown' ? r.top : r.bottom }));
      }
      expect(win.largeOrgChart.getSelectedIds().sort()).to.deep.equal([0, 1, 2, 3]);
      win.largeOrgChart.setOptions('renderer', renderer === 'canvas' ? 'dom' : 'canvas');
      expect(win.largeOrgChart.getSelectedIds().sort()).to.deep.equal([0, 1, 2, 3]);
    });
  });

  it('long-presses a Canvas card on a narrow screen and pans while dragging near an edge', () => {
    cy.viewport(390, 844);
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      win.largeOrgChart.init({ draggable: true, enhancedInteractions: true, canvasTemplateMode: 'html',
        nodeTemplate: n => `<section>${n.id}</section>`, data: { id: 0, children: [{ id: 1 }, { id: 2 }] } });
    });
    const child = '.oc-canvas-card[id="1"]';
    cy.get(child).trigger('pointerdown', { eventConstructor: 'PointerEvent', pointerId: 12, pointerType: 'touch' });
    cy.window().should(win => expect(win.largeOrgChart.getSelectedIds()).to.deep.equal([1]));
    cy.get(child).trigger('pointerup', { eventConstructor: 'PointerEvent', pointerId: 12, pointerType: 'touch' });
    cy.get(child).then($card => {
      const win = $card[0].ownerDocument.defaultView;
      const chart = win.largeOrgChart;
      const rect = $card[0].getBoundingClientRect();
      const send = (type, x) => chart.chart.dispatchEvent(new win.PointerEvent(type, {
        bubbles: true, cancelable: true, pointerId: 1, clientX: x, clientY: rect.top + rect.height / 2
      }));
      send('pointerdown', rect.left + rect.width / 2);
      send('pointermove', chart.chart.getBoundingClientRect().right - 3);
      cy.get(child).should($current => expect($current[0].getBoundingClientRect().left).to.be.lessThan(rect.left - 5))
        .then(() => send('pointercancel', 0));
    });
  });
  for (const shape of ['wide', 'deep', 'skew']) it(`navigates a million ${shape} records`, () => {
    cy.visit(`demo/1000000-nodes-canvas.html?shape=${shape}`);
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      const start = win.performance.now();
      expect(chart.centerNode('n1000000')).to.equal(true);
      expect(chart.getParent('n1000000').id).to.equal(shape === 'wide' ? 'n1' : shape === 'deep' ? 'n128' : 'n999000');
      expect(() => chart.getNodeRef('n1000001')).to.throw('Node ID not found');
      cy.log(win.document.querySelector('#status').textContent, `navigation and lookup ${win.performance.now() - start} ms`);
    });
    cy.get('#chart-container canvas').first().click('center', { force: true });
    cy.window().should(win => expect(win.largeOrgChart.getSelectedNode()?.id).to.equal('n1000000'));
  });

  it('coalesces nested edits and flushes committed changes after exceptions', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      let layouts = 0;
      chart.init({ data: { id: 'root', children: [{ id: 'a' }] }, verticalLevel: 0,
        compact: node => { if (node.id === 'root') layouts++; return false; } });
      layouts = 0;
      expect(() => chart.batch(() => {
        chart.addChildren('root', [{ id: 'b' }]);
        chart.batch(() => chart.updateNode('b', { name: 'B' }));
        chart.removeNodes('a');
        throw new Error('stop');
      })).to.throw('stop');
      expect(layouts).to.equal(1);
      expect(chart.getChildren('root')).to.deep.equal([{ id: 'b', name: 'B' }]);
      expect(chart.centerNode('b')).to.equal(true);
      chart.setOptions('renderer', 'dom');
      chart.batch(() => {
        chart.updateNode('b', { name: 'C' });
        chart.addChildren('b', [{ id: 'c' }]);
      });
      expect(chart.getParent('c').name).to.equal('C');
    });
  });

  it('keeps unchanged branch measurements when another branch grows', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(async win => {
      let reads = 0;
      const untouched = { id: 'right', get collapsed() { reads++; return false; }, children: [{ id: 'r1' }] };
      const chart = win.largeOrgChart;
      await new Promise(resolve => chart.init({ initCompleted: () => resolve(), verticalLevel: 0, data: { id: 'root', children: [
        { id: 'left', children: [{ id: 'l1' }] }, untouched
      ] } }));
      expect(reads).to.be.greaterThan(0);
      reads = 0;
      chart.addChildren('left', [{ id: 'l2' }]);
      expect(reads).to.equal(0);
      expect(chart.centerNode('r1')).to.equal(true);
    });
    cy.get('#chart-container canvas').first().click('center', { force: true });
    cy.window().should(win => expect(win.largeOrgChart.getSelectedNode()?.id).to.equal('r1'));
  });

  it('repaints a native edit without evaluating unrelated visible card styles', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    const painted = new Set();
    cy.window().then(win => {
      win.largeOrgChart.init({ verticalLevel: 0, data: { id: 'r', children: Array.from({ length: 5 }, (_, id) => ({ id })) },
        nodeStyle: node => { painted.add(node.id); return { backgroundColor: node.color || '#fff' }; } });
    });
    cy.wrap(null).should(() => expect(painted.has(0)).to.equal(true));
    cy.window().then(win => {
      painted.clear();
      win.largeOrgChart.updateNode(2, { color: '#ff0000' });
    });
    cy.wrap(null).should(() => {
      expect(painted.has(2)).to.equal(true);
      expect(painted.has(0)).to.equal(false);
    });
  });

  it('shares pending loads, retries failures and rejects stale child responses', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(async win => {
      const chart = win.largeOrgChart;
      chart.init({ data: { id: 0, children: [{ id: 1 }] } });
      const errorOf = promise => promise.then(() => { throw new Error('Expected rejection'); }, e => e);
      const load = chart.loadChildren(0, async ref => [{ id: 2, name: String(ref.id) }]);
      expect(chart.loadChildren('0', () => [])).to.equal(load);
      await load;
      expect(chart.getChildren(0).map(n => n.id)).to.deep.equal([1, 2]);
      let finish, signal;
      const stale = chart.loadChildren(1, (_, s) => new Promise(resolve => { finish = resolve; signal = s; }));
      await Promise.resolve();
      chart.removeNodes(1);
      chart.addChildren(0, [{ id: 1 }]);
      finish([{ id: 'stale' }]);
      expect((await errorOf(stale)).name).to.equal('AbortError');
      expect(signal.aborted).to.equal(true);
      expect(chart.getChildren(1)).to.be.empty;
      chart.setOptions('renderer', 'dom');
      expect((await errorOf(chart.loadChildren(1, () => { throw new Error('offline'); }))).message).to.equal('offline');
      await chart.loadChildren(1, () => [{ id: 3 }]);
      expect(chart.getChildren(1)[0].id).to.equal(3);
      const pending = chart.loadChildren(1, () => []);
      expect(chart.cancelLoad(1)).to.equal(true);
      expect((await errorOf(pending)).name).to.equal('AbortError');
    });
  });

  it('loads the ajax datasource after showing its loading state', () => {
    cy.visit('demo/ajax-datasource.html');
    cy.get('#chart-container .spinner').should('exist');
    cy.get('#chart-container .node .title', { timeout: 6000 }).should('contain.text', 'Lao Lao');
    cy.get('#chart-container .spinner').should('not.exist');
  });

  it('centers the selected node', () => {
    cy.visit('demo/center-on-selected-node.html');
    cy.get('#chart-container .orgchart').invoke('css', 'transform').then((beforeTransform) => {
      cy.contains('#chart-container .node .title', 'Su Miao').closest('.node').click();
      cy.get('#chart-container .orgchart').should('not.have.css', 'transform', beforeTransform);
    });
  });

  it('starts configured branches collapsed and expands them', () => {
    cy.visit('demo/default-collapsed.html');
    cy.contains('#chart-container .node .title', 'Hei Hei').closest('.node').then(($node) => {
      expect($node[0].nextElementSibling).to.have.class('hidden');
    });

    cy.contains('#chart-container .node .title', 'Hei Hei').closest('.node').trigger('mouseenter').find('.bottomEdge').click();
    cy.contains('#chart-container .node .title', 'Dan Dan').should('be.visible');
  });

  it('adds a sibling in the editable hybrid chart', () => {
    cy.visit('demo/edit-hybrid-chart.html');
    cy.contains('#chart-container .node .title', 'Football').closest('.node').click();
    cy.get('#new-nodelist .new-node').type('Futsal');
    cy.get('#rd-sibling').click();
    cy.get('#btn-add-nodes').click();
    cy.contains('#chart-container .node .title', 'Futsal').should('exist');
  });

  [1200, 390].forEach((width) => {
    it(`restores depth-limited branch connectors after repeated collapse at width ${width}`, () => {
      const descendants = ['Tie Hua', 'Hei Hei', 'Pang Pang', 'Dan Zai'];
      const assertExpandedBranch = () => {
        descendants.forEach((name) => {
          cy.contains('#chart-container .node .title', name).closest('.node').should('be.visible').should(($node) => {
            const node = $node[0];
            const hierarchy = node.closest('.hierarchy');
            const win = node.ownerDocument.defaultView;
            expect(hierarchy).not.to.have.class('isCollapsedDescendant');
            expect(win.getComputedStyle(hierarchy, '::before').content).to.equal('""');
            expect(win.getComputedStyle(node, '::before').content).to.equal('""');
            if (name === 'Dan Zai' || name === 'Hei Hei') {
              expect(win.getComputedStyle(node, '::after').content).to.equal(name === 'Dan Zai' ? 'none' : '""');
            }
          });
        });
        ['Er Dan Zai', 'AAA', 'BBB'].forEach((name) => {
          cy.contains('#chart-container .node .title', name).should('not.be.visible');
        });
      };

      cy.viewport(width, 844);
      cy.visit('demo/expand-to-given-depth.html');
      cy.contains('#chart-container .node .title', 'Su Miao').closest('.node').as('selectedNode');
      cy.get('@selectedNode').trigger('mouseenter').find('.bottomEdge').click();
      cy.get('#chart-container .node.sliding').should('not.exist');
      assertExpandedBranch();

      [1, 2].forEach(() => {
        cy.contains('#chart-container .node .title', 'Dan Zai').closest('.node').trigger('mouseenter').find('.bottomEdge').click();
        cy.get('#chart-container .node.sliding').should('not.exist');
        ['Er Dan Zai', 'AAA', 'BBB'].forEach((name) => {
          cy.contains('#chart-container .node .title', name).should('be.visible');
        });
        cy.get('@selectedNode').trigger('mouseenter').find('.bottomEdge').click();
        cy.get('#chart-container .node.sliding').should('not.exist');
        descendants.concat(['Er Dan Zai', 'AAA', 'BBB']).forEach((name) => {
          cy.contains('#chart-container .node .title', name).should('not.be.visible');
        });
        cy.get('@selectedNode').trigger('mouseenter').find('.bottomEdge').click();
        cy.get('#chart-container .node.sliding').should('not.exist');
        assertExpandedBranch();
      });
    });
  });

  it('filters matching nodes and clears the filter result', () => {
    cy.visit('demo/filter-node.html');
    cy.get('#key-word').type('dan');
    cy.get('#btn-filter-node').click();
    cy.get('#chart-container .node.matched').should('have.length.at.least', 1);
    cy.get('#chart-container .orgchart').should('have.class', 'noncollapsable');
    cy.get('#btn-cancel').click();
    cy.get('#chart-container .node.matched').should('not.exist');
    cy.get('#chart-container .orgchart').should('not.have.class', 'noncollapsable');
  });

  it('exports the current unordered-list hierarchy as JSON', () => {
    cy.visit('demo/get-hierarchy.html');
    cy.get('#btn-export-hier').click();
    cy.get('pre').should('contain.text', 'n1').and('contain.text', 'n7');
  });

  it('exports current flat records and refreshes parent_id after a node move', () => {
    cy.visit('demo/get-flat-datasource.html');
    cy.get('#flat-datasource-output').then(($output) => {
      const records = JSON.parse($output.text());
      expect(records).to.have.length(7);
      expect(records[0]).to.deep.equal({ id: 'n1', name: 'Lao Lao', parent_id: null });
      expect(records.find((record) => record.id === 'n4').parent_id).to.equal('n3');
      expect(records.every((record) => !('children' in record) && !('level' in record) && !('parentId' in record))).to.equal(true);
    });
    cy.screenshot('get-flat-datasource-desktop');
    cy.window().then((win) => {
      const dataTransfer = new win.DataTransfer();
      cy.get('#n4').then(($node) => {
        $node[0].dispatchEvent(new win.DragEvent('dragstart', { bubbles: true, dataTransfer }));
      });
      cy.get('#n2').should('have.class', 'allowedDrop').then(($node) => {
        $node[0].dispatchEvent(new win.DragEvent('drop', { bubbles: true, dataTransfer }));
      });
    });
    cy.get('#n4').should('have.attr', 'data-parent', 'n2');
    cy.get('#btn-export-flat').click();
    cy.get('#flat-datasource-output').should(($output) => {
      const records = JSON.parse($output.text());
      expect(records).to.have.length(7);
      expect(records.find((record) => record.id === 'n4').parent_id).to.equal('n2');
    });
    cy.get('pre').should('have.length', 1);
  });

  it('shows the flat export below the chart on a narrow viewport', () => {
    cy.viewport(390, 844);
    cy.visit('demo/get-flat-datasource.html');
    cy.get('#btn-export-flat').click();
    cy.get('#flat-datasource-output').should('contain.text', 'parent_id').and('contain.text', 'n7');
    cy.get('.flat-output').then(($output) => {
      cy.get('#chart-container').then(($chart) => {
        expect($output[0].getBoundingClientRect().top).to.be.at.least($chart[0].getBoundingClientRect().bottom);
      });
    });
    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth).to.be.at.most(390);
    });
    cy.screenshot('get-flat-datasource-mobile');
  });

  it('highlights and clears related nodes on hover', () => {
    cy.visit('demo/get-related-nodes.html');
    cy.contains('#chart-container .node .title', 'Hei Hei').closest('.node').trigger('mouseenter');
    cy.get('#chart-container .highlight-parent').should('exist');
    cy.get('#chart-container .highlight-siblings').should('exist');
    cy.get('#chart-container .highlight-children').should('exist');
    cy.contains('#chart-container .node .title', 'Hei Hei').closest('.node').trigger('mouseleave');
    cy.get('#chart-container .highlight-parent, #chart-container .highlight-siblings, #chart-container .highlight-children').should('not.exist');
  });

  it('toggles the custom secondary menu created for each node', () => {
    cy.visit('demo/option-createNode.html');
    cy.contains('#chart-container .node .title', 'Lao Lao').closest('.node').find('.second-menu-icon').click({ force: true });
    cy.contains('#chart-container .node .title', 'Lao Lao').closest('.node').find('.second-menu').should('have.css', 'display', 'block');
  });

  it('switches to a hybrid layout on a narrow viewport', () => {
    cy.viewport(500, 720);
    cy.visit('demo/responsive-design.html');
    cy.window().trigger('resize');
    cy.get('#chart-container .nodes.vertical').should('exist');
  });

  it('renders all 10,000 generated nodes', () => {
    cy.visit('demo/10000-nodes.html');
    cy.get('#status', { timeout: 30000 }).should('contain.text', 'Initialization completed');
    cy.get('#chart-container .node').should('have.length', 10000);
  });

  it('matches DOM data exports and keeps the Canvas viewport on live option updates', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(async win => {
      const host = win.document.createElement('div');
      host.style.height = '300px';
      win.document.body.append(host);
      const options = {
        nodeId: 'key', nodeTitle: 'label', nodeContent: 'role', visibleLevel: 1, canvasTemplateMode: 'native',
        data: [{ key: 1, label: 'A', role: 'CEO' }, { key: 2, label: 'B', parent_id: 1 }]
      };
      const chart = new win.OrgChart(host, options);
      const read = () => [chart.getHierarchy(), chart.getHierarchy(true), chart.getFlatDatasource()];
      const expected = read();
      chart.init({ ...options, renderer: 'canvas', exportButton: true, exportButtonName: 'Save' });
      expect(read()).to.deep.equal(expected);
      expect(host.nextElementSibling.textContent).to.equal('Save');
      const view = chart.chart;
      chart.setOptions({ zoom: true, pan: true, zoominLimit: 1.5 });
      chart.setChartScale(view, 2);
      expect(chart.chart).to.equal(view);
      expect(view.style.transform).to.equal('');
      expect(() => chart.setOptions('nodeTemplate', () => '<b></b>')).to.throw('nodeTemplate');
      expect(chart.chart).to.equal(view);
      const save = chart.exportPNG = cy.stub();
      const image = await chart.export('tree', 'png');
      expect(save).to.have.been.calledWith(image, 'tree');
      expect(image.width).to.be.greaterThan(0);
      chart.destroy();
      host.remove();
    });
  });

  it('runs the same ID-based tree workflow with either renderer', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      win.largeOrgChart.destroy();
      const data = { key: 0, name: 'Root', children: [{ key: 'a', name: 'A' }, { key: 'b', name: 'B' }] };
      for (const renderer of ['dom', 'canvas']) {
        const chart = new win.OrgChart('#chart-container', { data, renderer, nodeId: 'key' });
        const parent = chart.getParent('a');
        expect(parent).to.deep.equal({ key: 0, name: 'Root' });
        parent.name = 'Changed snapshot';
        expect(chart.getParents('a')[0].name).to.equal('Root');
        chart.addChildren('a', [{ key: 3, name: 'C' }]);
        chart.addSiblings('b', [{ key: 4, name: 'D' }], 'before');
        expect(chart.getChildren(0).map(n => n.key)).to.deep.equal(['a', 4, 'b']);
        expect(chart.getSiblings('a').map(n => n.key)).to.deep.equal([4, 'b']);
        expect(chart.getRelatedNodes(3, 'parent')).to.deep.equal({ key: 'a', name: 'A' });
        chart.addParent(0, { key: 5, name: 'New root' });
        expect(chart.getParent(0).key).to.equal(5);
        chart.setOptions('renderer', renderer === 'dom' ? 'canvas' : 'dom');
        expect(chart.getParent(3).key).to.equal('a');
        expect(chart.getChildren(0).map(n => n.key)).to.deep.equal(['a', 4, 'b']);
        chart.destroy();
      }
      expect(data.children).to.have.length(2);
    });
  });

  it('keeps tree edits, order and update events consistent across a renderer switch', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      win.largeOrgChart.destroy();
      const data = { id: 'team', children: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] };
      for (const renderer of ['dom', 'canvas']) {
        const chart = new win.OrgChart('#chart-container', { renderer, data });
        const original = chart.chart.querySelector('#a');
        const updates = [];
        chart.chart.addEventListener('update.orgchart', e => updates.push(e.detail));
        chart.addChildren('a', [{ id: 'c' }]);
        chart.addSiblings('b', [{ id: 'd' }], 'before');
        chart.updateNode('a', { name: 'Edited' });
        chart.updateNode('a', {});
        expect(updates).to.have.length(1);
        expect(updates[0].node).to.equal(original);
        expect(updates[0].data.name).to.equal('Edited');
        chart.removeNodes('c');
        expect(chart.getNodeState('a', 'children').exist).to.equal(false);
        chart.addParent('team', { id: 'org' });
        chart.setOptions('renderer', renderer === 'dom' ? 'canvas' : 'dom');
        expect(chart.getChildren('team').map(node => node.id)).to.deep.equal(['a', 'd', 'b']);
        expect(chart.getChildren('team')[0].name).to.equal('Edited');
        expect(chart.getParent('team').id).to.equal('org');
        chart.removeNodes('a');
        expect(chart.getChildren('team').map(node => node.id)).to.deep.equal(['d', 'b']);
        chart.destroy();
      }
      expect(data.children).to.deep.equal([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
    });
  });

  it('shares node colors and data-only drop rules across renderers', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(async win => {
      win.largeOrgChart.destroy();
      const host = win.document.body.appendChild(win.document.createElement('div'));
      host.style.cssText = 'width:600px;height:400px;text-align:center';
      const chart = new win.OrgChart(host, {
        nodeId: 'key', draggable: true, exportScale: 1,
        data: { key: 0, children: [{ key: 'a', marked: true }, { key: 'b', locked: true }] },
        nodeStyle: data => data.marked ? { backgroundColor: '#123456', color: '#fedcba' } : undefined,
        canDrop: ({ draggedData, parentData, targetData }) =>
          draggedData.key === 'a' && parentData.key === 0 && !targetData.locked
      });
      const title = host.querySelector('#a .title');
      expect(win.getComputedStyle(title).backgroundColor).to.equal('rgb(18, 52, 86)');
      expect(win.getComputedStyle(title).color).to.equal('rgb(254, 220, 186)');
      chart.filterAllowedDropNodes(host.querySelector('#a'));
      expect(host.querySelector('#b').classList.contains('allowedDrop')).to.equal(false);
      chart.updateNode('a', { marked: false });
      expect(win.getComputedStyle(title).backgroundColor).not.to.equal('rgb(18, 52, 86)');
      chart.updateNode('a', { marked: true });
      chart.setOptions('renderer', 'canvas');
      chart.resetView();
      chart.exportPNG = cy.stub();
      const image = await chart.export('tree', 'png');
      expect(Array.from(image.getContext('2d').getImageData(100, 120, 1, 1).data)).to.deep.equal([18, 52, 86, 255]);
      const rect = chart.chart.getBoundingClientRect();
      const drag = () => ['pointerdown', 'pointermove', 'pointerup'].forEach((type, i) => {
        chart.chart.dispatchEvent(new win.PointerEvent(type, {
          clientX: rect.left + (i ? 375 : 225), clientY: rect.top + 125
        }));
      });
      drag();
      expect(chart.getParent('a').key).to.equal(0);
      chart.updateNode('b', { locked: false });
      drag();
      expect(chart.getParent('a').key).to.equal('b');
      chart.destroy();
      host.remove();
    });
  });

  it('exports custom HTML backgrounds alongside native Canvas cards', () => {
    cy.visit('demo/renderer-switch.html');
    cy.window().then(async win => {
      const host = win.document.body.appendChild(win.document.createElement('div'));
      host.style.cssText = 'width:600px;height:400px';
      const chart = new win.OrgChart(host, {
        data: { id: 0, children: [{ id: 1 }] }, renderer: 'canvas', exportScale: 1,
        nodeTemplate: n => n.id ? '<section style="background:#cf007a;width:130px;height:40px"><button>OK</button></section>'
          : '<div class="title">Native</div>'
      });
      chart.exportPNG = cy.stub();
      const image = await chart.export('hybrid', 'png');
      expect([...image.getContext('2d').getImageData(image.width / 2, 160, 1, 1).data]).to.deep.equal([207, 0, 122, 255]);
      expect(host.querySelectorAll('.oc-canvas-card').length).to.be.at.most(1);
      chart.destroy();
      host.remove();
    });
  });

  it('grows shared HTML slots after resize and keeps the selected card anchored', () => {
    cy.visit('demo/renderer-switch.html');
    cy.get('#interactive').check();
    const card = id => `.oc-canvas-card[id="${id}"]`;
    let anchor;
    cy.get(card(0)).should($root => {
      const root = $root[0].getBoundingClientRect();
      expect(root.width).to.be.at.least(192);
      expect(root.height).to.be.at.least(68);
      anchor = { x: root.left + root.width / 2, y: root.top + root.height / 2 };
    });
    cy.get(`${card(0)} button`).click();
    cy.get(`${card(1)} .profile`).then($p => $p.css({ width: '262px', height: '118px' }));
    cy.get(card(0)).should($root => {
      const rect = id => $root[0].ownerDocument.querySelector(card(id)).getBoundingClientRect();
      const r = rect(0);
      expect(r.left + r.width / 2).to.be.closeTo(anchor.x, 1);
      expect(r.top + r.height / 2).to.be.closeTo(anchor.y, 1);
      expect(rect(1).top).to.be.greaterThan(r.bottom);
      expect(rect(4).top).to.be.greaterThan(rect(1).bottom);
      expect(rect(5).left - rect(4).left).to.be.at.least(262);
    });
  });

  for (const canvasAutoSize of [false, true]) it(`pins a focused editor until blur (auto size: ${canvasAutoSize})`, () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    const mounted = new Set();
    cy.window().then(win => {
      const host = win.document.querySelector('#chart-container');
      host.addEventListener('cardmount.orgchart', e => mounted.add(e.detail.node));
      host.addEventListener('cardunmount.orgchart', e => {
        expect(e.detail.node.isConnected).to.equal(true);
        expect(mounted.delete(e.detail.node)).to.equal(true);
      });
      win.largeOrgChart.init({ canvasAutoSize, nodeTemplate: n => `<input aria-label="${n.name}">` });
      win.largeOrgChart.centerNode('n1000000');
    });
    const editor = '.oc-canvas-card[id=n1000000] input';
    cy.get(editor).type('draft');
    cy.window().then(win => win.largeOrgChart.centerNode('n1'));
    cy.get('.oc-canvas-card[id=n1]').should('exist');
    cy.get(editor).should('be.focused');
    cy.window().then(win => win.largeOrgChart.centerNode('n1000000'));
    cy.get(editor).should('be.visible').and('have.value', 'draft');
    cy.window().then(win => win.largeOrgChart.centerNode('n1'));
    cy.get('.oc-canvas-card[id=n1]').should('exist');
    cy.get(editor).should('be.focused').then($input => $input[0].blur());
    cy.get(editor).should('not.exist');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      expect(mounted.size).to.be.greaterThan(0);
      chart.destroy();
      expect(mounted.size).to.equal(0);
    });
  });

  it('releases measured cards and observers across repeated renderer changes', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then({ timeout: 30000 }, async win => {
      const chart = win.largeOrgChart;
      const host = win.document.querySelector('#chart-container');
      const live = new Set(), observers = new Set();
      const Original = win.ResizeObserver;
      win.ResizeObserver = class extends Original {
        observe(el, options) {
          if (el.matches('.oc-canvas-card')) observers.add(this);
          super.observe(el, options);
        }
        disconnect() { observers.delete(this); super.disconnect(); }
      };
      const frame = () => new Promise(resolve => win.requestAnimationFrame(resolve));
      host.addEventListener('cardmount.orgchart', e => live.add(e.detail.node));
      host.addEventListener('cardunmount.orgchart', e => live.delete(e.detail.node));
      try {
        chart.init({ data: { id: 'root', children: [{ id: 'leaf' }] }, canvasAutoSize: true,
          nodeTemplate: n => `<section>${n.id}</section>` });
        for (let i = 0; i < 25; i++) {
          for (let tick = 0; !live.size && tick < 20; tick++) await frame();
          expect(live.size).to.be.greaterThan(0);
          expect(observers.size).to.equal(1);
          const old = chart.chart;
          chart.setOptions('renderer', 'dom');
          expect(old.isConnected).to.equal(false);
          expect(live.size).to.equal(0);
          expect(observers.size).to.equal(0);
          chart.setOptions('renderer', 'canvas');
        }
        await frame();
        chart.destroy();
        await frame();
        expect(live.size).to.equal(0);
        expect(observers.size).to.equal(0);
        expect(host.querySelectorAll('.orgchart, canvas, .oc-canvas-card')).to.have.length(0);
      } finally {
        win.ResizeObserver = Original;
      }
    });
  });

  it('cancels a pending shared avatar without publishing a failure after destroy', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    let image, loads = 0, errors = 0;
    cy.window().then(win => {
      const doc = win.document;
      const create = doc.createElement.bind(doc);
      cy.stub(doc, 'createElement').callsFake((name, ...args) => {
        const el = create(name, ...args);
        if (name === 'img') Object.defineProperty(el, 'src', {
          set() { image = el; loads++; }
        });
        return el;
      });
      win.largeOrgChart.init({ data: { id: 'a', children: [{ id: 'b' }] },
        nodeTemplate: n => `<div class="title"><img class="avatar" src="pending.png">${n.id}</div>` });
      win.largeOrgChart.chart.addEventListener('avatarerror.orgchart', () => errors++);
    });
    cy.wrap(null).should(() => expect(loads).to.equal(1));
    cy.window().then(win => {
      expect(image.onload).to.be.a('function');
      win.largeOrgChart.destroy();
      expect(image.onload).to.equal(null);
      expect(image.onerror).to.equal(null);
      expect(errors).to.equal(0);
    });
  });

  it('resolves live references and event references after switches, deletion and ID reuse', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      const host = win.document.querySelector('#chart-container');
      chart.init({ nodeId: 'key', data: { key: 1, children: [{ key: 0, name: 'A' }] } });
      const selected = [], updated = [];
      host.addEventListener('selectionchange.orgchart', event => selected.push(event.ref));
      host.addEventListener('update.orgchart', event => updated.push(event.ref));
      const ref = chart.getNodeRef(0);
      const before = ref.data;
      expect(ref.element).to.equal(null);
      ref.select();
      ref.update({ name: 'B' });
      expect(before.name).to.equal('A');
      expect(selected[0].data.name).to.equal('B');
      expect(updated[0].id).to.equal(0);
      chart.setOptions('renderer', 'dom');
      expect(ref.element.id).to.equal('0');
      expect(ref.parents()[0].key).to.equal(1);
      ref.update({ name: 'C' });
      expect(updated[1].data.name).to.equal('C');
      chart.clearSelection();
      expect(selected[1]).to.equal(null);
      chart.removeNodes(0);
      const missing = action => expect(action).to.throw('Node ID not found: 0').with.property('name', 'RangeError');
      missing(() => ref.data);
      missing(() => ref.update({ name: 'missing' }));
      chart.addChildren(1, [{ key: 0, name: 'Replacement' }]);
      expect(ref.data.name).to.equal('Replacement');
      chart.setOptions('renderer', 'canvas');
      expect(updated[0].element).to.equal(null);
      expect(ref.center()).to.equal(true);
      chart.removeNodes(0);
      missing(() => ref.state());
      chart.addChildren(1, [{ key: 0, name: 'Again' }]);
      expect(selected[0].data.name).to.equal('Again');
    });
  });

  it('ignores clicks on retained Canvas cards after switching to DOM', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      win.largeOrgChart.init({ data: { id: 'root', children: [{ id: 'child' }] },
        nodeTemplate: node => `<section>${node.id}</section>` });
    });
    cy.get('.oc-canvas-card[id=root]').then($root => {
      const card = $root[0];
      const chart = card.ownerDocument.defaultView.largeOrgChart;
      expect(chart.getNodeRef('root').element).to.equal(card);
      expect(chart.getNodeState(card, 'children')).to.deep.equal(chart.getNodeState('root', 'children'));
      expect(chart.getNodeState(card).visible).to.equal(true);
      card.click();
      expect(chart.getSelectedNode().id).to.equal('root');
      chart.setOptions('renderer', 'dom');
      chart.selectNode('child');
      expect(card.isConnected).to.equal(false);
      card.click();
      expect(chart.getSelectedNode().id).to.equal('child');
    });
  });

  it('appends descendants by custom ID across both engines', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      chart.init({ data: { key: 0 }, nodeId: 'key' });
      chart.addDescendants([{ key: 1, children: [{ key: 2 }] }], 0);
      chart.setOptions('renderer', 'dom');
      expect(chart.getParent(2).key).to.equal(1);
      chart.addDescendants([{ key: 3 }], 2);
      chart.setOptions('renderer', 'canvas');
      expect(chart.getParent(3).key).to.equal(2);
    });
  });

  it('mounts trusted interactive cards on demand and reuses their DOM for drop permissions', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      chart.init({
        nodeTemplate: n => `<section style="display:grid"><strong>${n.name}</strong><input></section>`
      });
      chart.centerNode('n1000000');
    });
    cy.get('.oc-canvas-card[id=n1000000] input').type('Hi').should('have.value', 'Hi');
    cy.get('.oc-canvas-card').its('length').should('be.lessThan', 1000);
    cy.window().then(win => win.largeOrgChart.centerNode('n1'));
    cy.get('.oc-canvas-card[id=n1]').should('exist');
    cy.get('.oc-canvas-card[id=n1000000] input').should('be.focused').and('have.value', 'Hi')
      .then($input => $input[0].blur());
    cy.get('.oc-canvas-card[id=n1000000]').should('not.exist');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      const data = { id: 0, children: [{ id: 'a' }, { id: 'b' }] };
      chart.init({
        data, draggable: true, verticalLevel: 0,
        nodeTemplate: n => `<div class="title">${n.id}</div>`,
        createNode(node, n) {
          const button = node.appendChild(win.document.createElement('button'));
          button.textContent = n.id;
          button.onclick = () => { node.dataset.enabled = 'yes'; };
        },
        dropCriteria(source, parent, target) {
          expect([source, parent, target].every(el => el instanceof win.HTMLElement && el.isConnected)).to.equal(true);
          expect([source.id, parent.id, target.id]).to.deep.equal(['a', '0', 'b']);
          return target.dataset.enabled === 'yes';
        }
      });
      expect(data.children[0]).not.to.have.property('parentId');
    });
    const drag = () => cy.window().then(win => {
      const view = win.largeOrgChart.chart;
      for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
        const card = view.querySelector(type === 'pointerdown' ? '#a' : '#b');
        const r = card.getBoundingClientRect();
        card.dispatchEvent(new win.PointerEvent(type, {
          bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2
        }));
      }
    });
    cy.get('.oc-canvas-card#b button').should('exist');
    drag();
    cy.window().then(win => expect(win.largeOrgChart.getParent('a').id).to.equal(0));
    cy.get('.oc-canvas-card#b button').click();
    drag();
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      expect(chart.getParent('a').id).to.equal('b');
      chart.setOptions('renderer', 'dom');
      expect(chart.getParent('a').id).to.equal('b');
    });
    cy.get('#b button').click();
    cy.get('#b').should('have.attr', 'data-enabled', 'yes');
  });

  it('exports cropped round avatars and reports failed images without blocking export', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(async win => {
      win.largeOrgChart.destroy();
      const source = win.document.createElement('canvas');
      source.width = 60;
      source.height = 20;
      const ctx = source.getContext('2d');
      ctx.fillStyle = 'blue';
      ctx.fillRect(0, 0, 60, 20);
      ctx.fillStyle = '#ff0088';
      ctx.fillRect(20, 0, 20, 20);
      const src = source.toDataURL();
      const errors = [];
      const chart = new win.OrgChart('#chart-container', {
        renderer: 'canvas', exportScale: 2,
        data: { id: 0, name: 'Root', src, decorated: false }, canvasTemplateMode: 'native',
        nodeStyle: n => n.decorated ? {
          avatarSize: 16, avatarRadius: 0, statusColor: '#00ee77', badge: 'A',
          badgeColor: '#8800ff', badgeTextColor: '#fff', textAlign: 'left'
        } : undefined,
        nodeTemplate: n => `<div class="title"><img class="avatar" src="${n.src}" alt="">${n.name}</div><div class="content">Team</div>`
      });
      chart.chart.addEventListener('avatarerror.orgchart', e => errors.push(e.detail.src));
      chart.exportPNG = cy.stub();
      const image = await chart.export('avatars', 'png');
      const pixel = (canvas, dx, dy) => Array.from(canvas.getContext('2d')
        .getImageData(canvas.width / 2 - 108 + dx, 140 + dy, 1, 1).data);
      expect(pixel(image, 0, 0)).to.deep.equal([255, 0, 136, 255]);
      expect(pixel(image, 14, 0)).to.deep.equal(pixel(image, 0, 0));
      expect(pixel(image, 14, 14)).not.to.deep.equal(pixel(image, 0, 0));
      expect(chart.chart.querySelector('img')).to.equal(null);
      expect(() => chart.updateNode(0, { src: 'bad" style="color:red' })).to.throw('nodeTemplate');
      const broken = 'data:image/png;base64,AA==';
      chart.updateNode(0, { src: broken });
      const fallback = await chart.export('fallback', 'png');
      expect(pixel(fallback, 13, 0)).to.deep.equal([148, 163, 184, 255]);
      await chart.export('cached', 'png');
      expect(errors).to.deep.equal([broken]);
      chart.updateNode(0, { src, decorated: true });
      const styled = await chart.export('styled', 'png');
      expect(pixel(styled, 11, 13)).to.deep.equal([255, 0, 136, 255]);
      expect(pixel(styled, 234, 0)).to.deep.equal([136, 0, 255, 255]);
      const row = styled.getContext('2d').getImageData(styled.width / 2 + 50, 140, 80, 1).data;
      expect(row.some((v, i) => i % 4 === 0 && v === 0 && row[i + 1] === 238 && row[i + 2] === 119)).to.equal(true);
      chart.setOptions('renderer', 'dom');
      const avatar = chart.chart.querySelector('.title img.avatar');
      expect(avatar.src).to.equal(src);
      expect(win.getComputedStyle(avatar).width).to.equal('16px');
      expect(win.getComputedStyle(avatar).borderRadius).to.equal('0px');
      expect(win.getComputedStyle(avatar.parentElement).textAlign).to.equal('left');
      expect(chart.chart.querySelector('.oc-card-badge').textContent).to.equal('A');
      expect(chart.chart.querySelector('.oc-card-status')).not.to.equal(null);
      chart.updateNode(0, { decorated: false });
      expect(chart.chart.querySelector('.oc-card-badge, .oc-card-status')).to.equal(null);
      chart.setOptions('renderer', 'canvas');
      const restored = await chart.export('restored', 'png');
      expect(pixel(restored, 11, 13)).to.deep.equal(pixel(image, 11, 13));
      expect(pixel(restored, 234, 0)).to.deep.equal(pixel(image, 234, 0));
      chart.destroy();
    });
  });

  it('draws text templates natively and rejects an invalid edit before committing it', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(async win => {
      win.largeOrgChart.destroy();
      const chart = new win.OrgChart('#chart-container', {
        renderer: 'canvas',
        data: { id: 0, name: 'Root', children: [{ id: 1, name: 'Leaf' }] },
        canvasTemplateMode: 'native',
        nodeTemplate: n => `<span class="office">北京</span><div class="title">${n.name} &amp; ${n.level}</div>
          <div class="content">Role</div>`
      });
      chart.updateNode(1, { name: 'Edited' });
      expect(() => chart.updateNode(1, { name: '<img>' })).to.throw('nodeTemplate');
      expect(chart.getChildren(0)[0].name).to.equal('Edited');
      expect(chart.chart.querySelector('.office')).to.equal(null);
      const draw = cy.spy(win.CanvasRenderingContext2D.prototype, 'fillText');
      chart.exportPNG = cy.stub();
      await chart.export('tree', 'png');
      const labels = draw.getCalls().map(call => call.args[0]);
      expect(labels).to.include.members(['北京', 'Root & 1', 'Edited & 2', 'Role']);
      chart.setOptions('renderer', 'dom');
      expect(chart.chart.querySelectorAll('.title')[1].textContent).to.equal('Edited & 2');
      chart.destroy();
    });
  });

  it('keeps compact grids and hidden selections across renderer switches', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      win.largeOrgChart.destroy();
      const data = { id: 'root', name: 'Root', children: [
        { id: 'a', children: [{ id: 'x' }] }, { id: 'b' }, { id: 'c' }
      ] };
      for (const renderer of ['canvas', 'dom']) {
        const chart = new win.OrgChart('#chart-container', { renderer, data, compact: n => n.level === 1 });
        expect(chart.getNodeState('a').visible).to.equal(false);
        chart.showChildren('root');
        expect(chart.getNodeState('a').visible).to.equal(true);
        expect(chart.getNodeState('x').visible).to.equal(false);
        chart.showChildren('a');
        chart.selectNode('x');
        chart.setOptions('renderer', renderer === 'dom' ? 'canvas' : 'dom');
        expect(chart.getNodeState('x').visible).to.equal(true);
        chart.hideChildren('root');
        chart.setOptions('renderer', renderer);
        expect(chart.getSelectedNode().id).to.equal('x');
        chart.showChildren('root');
        expect(chart.getNodeState('a').visible).to.equal(true);
        expect(chart.getNodeState('x').visible).to.equal(false);
        chart.destroy();
      }
      expect(data.children[0]).not.to.have.property('compact');
    });
  });

  it('navigates to both ends of the million-node tree with one minimap bitmap', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      const view = chart.chart;
      chart.setOptions('minimap', true);
      expect(chart.chart).to.equal(view);
      const host = chart.chartContainer;
      const map = host.querySelector('.orgchart-minimap-content canvas');
      expect(map.width).to.be.at.most(host.querySelector('.orgchart-minimap-stage').clientWidth);
      const handle = host.querySelector('.orgchart-minimap-viewport');
      for (const dx of [-1000, 1000]) {
        handle.dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true }));
        win.document.dispatchEvent(new win.MouseEvent('mousemove', { clientX: dx }));
        win.document.dispatchEvent(new win.MouseEvent('mouseup'));
        chart.updateMinimap();
        const edge = dx < 0 ? 'left' : 'right';
        expect(handle.getBoundingClientRect()[edge]).to.be.closeTo(map.getBoundingClientRect()[edge], 1);
      }
      chart.setOptions('minimap', false);
      expect(host.querySelector('.orgchart-minimap')).to.equal(null);
    });
  });

  it('uses node data for menu actions and cleans up popovers across switches', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      win.largeOrgChart.destroy();
      const contexts = [];
      const chart = new win.OrgChart('#chart-container', {
        renderer: 'canvas', nodeId: 'key', data: { key: 0, name: 'Root', children: [{ key: 1 }] },
        contextMenu(ctx) {
          contexts.push(ctx);
          return ctx.type === 'node' ? [{ label: 'Select', action: () => chart.selectNode(ctx.data.key) }] : false;
        }
      });
      const bounds = chart.chart.getBoundingClientRect();
      const open = (target, x, y) => target.dispatchEvent(new win.MouseEvent('contextmenu', {
        bubbles: true, cancelable: true, clientX: bounds.left + x, clientY: bounds.top + y
      }));
      const refs = [];
      for (const name of ['contextmenu', 'contextmenuopen', 'contextmenuaction', 'contextmenuclose']) {
        chart.chart.addEventListener(`orgchart:${name}`, event => refs.push(event.ref?.id));
      }
      open(chart.chart.querySelector('canvas'), chart.chart.clientWidth / 2, 75);
      expect(contexts[0].node).to.equal(null);
      win.document.querySelector(':popover-open button').click();
      expect(refs).to.deep.equal([0, 0, 0, 0]);
      expect(chart.getSelectedNode().key).to.equal(0);
      open(chart.chart, 5, 5);
      expect(contexts[1].type).to.equal('canvas');
      chart.setOptions('renderer', 'dom');
      const node = chart.chart.querySelector('.node');
      open(node, 5, 5);
      expect(contexts[2].node).to.equal(node);
      chart.setOptions('renderer', 'canvas');
      expect(win.document.querySelector(':popover-open')).to.equal(null);
      chart.destroy();
    });
  });

  it('keeps direction, pointer targets and selected card position across renderer switches', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      win.largeOrgChart.destroy();
      const host = win.document.body.appendChild(win.document.createElement('div'));
      host.style.cssText = 'width:600px;height:400px;position:relative;text-align:center';
      const data = { id: 'root', children: [{ id: 'a' }, { id: 'b' }] };
      for (const [direction, x, y] of [['t2b', 225, 125], ['b2t', 375, 275], ['l2r', 290, 175], ['r2l', 310, 175]]) {
        const chart = new win.OrgChart(host, { renderer: 'canvas', data, direction, draggable: true });
        const bounds = host.getBoundingClientRect();
        const point = { clientX: bounds.left + x, clientY: bounds.top + y };
        for (const type of ['pointerdown', 'pointerup']) chart.chart.dispatchEvent(new win.PointerEvent(type, point));
        expect(chart.getSelectedNode().id, direction).to.equal('a');
        chart.setChartScale(chart.chart, 1.25, { x: point.clientX, y: point.clientY });
        chart.setOptions('renderer', 'dom');
        const card = chart.chart.querySelector('.node.focused').getBoundingClientRect();
        expect(card.left + card.width / 2).to.be.closeTo(point.clientX, 1);
        expect(card.top + card.height / 2).to.be.closeTo(point.clientY, 1);
        chart.setOptions('renderer', 'canvas');
        chart.chart.dispatchEvent(new win.PointerEvent('pointermove', point));
        const controls = chart.chart.querySelector('.controls-active').getBoundingClientRect();
        expect(controls.left + controls.width / 2).to.be.closeTo(point.clientX, 1);
        expect(controls.top + controls.height / 2).to.be.closeTo(point.clientY, 1);
        chart.destroy();
      }
      host.remove();
    });
  });

  it('toggles one Canvas side and handles successive sortable and reparenting drops', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      win.largeOrgChart.destroy();
      const host = win.document.getElementById('chart-container');
      const data = { id: 'r', children: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
      const chart = new win.OrgChart(host, {
        renderer: 'canvas', data, pan: true, draggable: true, sortableSiblings: true, toggleSiblingsResp: true
      });
      const bounds = chart.chart.getBoundingClientRect();
      const fire = (type, x, y = 125) => chart.chart.dispatchEvent(new win.PointerEvent(type, {
        bubbles: true, pointerId: 1, clientX: bounds.left + chart.chart.clientWidth / 2 + x, clientY: bounds.top + y
      }));
      const drag = (from, to, y) => {
        fire('pointerdown', from);
        fire('pointermove', to, y);
        fire('pointerup', to, y);
      };
      fire('pointermove', 0);
      chart.chart.querySelector('.leftEdge').click();
      expect(chart.getNodeState('a').visible).to.equal(false);
      expect(chart.getNodeState('c').visible).to.equal(true);
      chart.showSiblings('b');
      chart.resetView();
      const drops = [];
      const references = [];
      chart.chart.addEventListener('nodedrop.orgchart', event => {
        references.push([event.ref.id, event.parentRef.id, event.targetRef.id]);
        drops.push(event.detail);
        if (drops.length === 1) event.preventDefault();
      });
      drag(-150, 200);
      expect(references[0]).to.deep.equal(['a', 'r', 'c']);
      expect(chart.getChildren('r').map(n => n.id)).to.deep.equal(['a', 'b', 'c']);
      drag(-150, 200);
      expect(chart.getChildren('r').map(n => n.id)).to.deep.equal(['b', 'c', 'a']);
      expect(drops[1]).to.deep.equal({
        draggedData: { id: 'a' }, parentData: { id: 'r' }, targetData: { id: 'c' }, position: 'after'
      });
      drag(150, -150);
      expect(chart.getParent('a').id).to.equal('b');
      drag(-75, -75, 175);
      expect(drops).to.have.length(3);
      chart.setOptions('renderer', 'dom');
      expect(chart.getParent('a').id).to.equal('b');
      expect(data.children).to.deep.equal([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
      chart.destroy();
    });
  });

  it('restores isolated ancestors and directional siblings one level at a time', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      win.largeOrgChart.destroy();
      const data = { id: 'r', children: [
        { id: 'a' }, { id: 'b', children: [{ id: 'x' }, { id: 'y', children: [{ id: 'c' }] }, { id: 'z' }] }
      ] };
      for (const renderer of ['dom', 'canvas']) {
        const chart = new win.OrgChart('#chart-container', { renderer, data });
        const visible = () => ['r', 'a', 'b', 'x', 'y', 'c', 'z'].filter(id => chart.getNodeState(id).visible);
        chart.selectNode('y');
        chart.hideChildren('y');
        chart.hideParent('y');
        chart.setOptions('renderer', renderer === 'dom' ? 'canvas' : 'dom');
        expect(visible()).to.deep.equal(['y']);
        chart.showParent('y');
        expect(visible()).to.deep.equal(['b', 'y']);
        chart.showSiblings('y', 'left');
        chart.updateNode('y', { name: 'Edited' });
        chart.setOptions('renderer', renderer);
        expect(visible()).to.deep.equal(['b', 'x', 'y']);
        expect(chart.getSelectedNode().name).to.equal('Edited');
        chart.showParent('b');
        chart.showSiblings('b');
        chart.showSiblings('y', 'right');
        expect(visible()).to.deep.equal(['r', 'a', 'b', 'x', 'y', 'z']);
        chart.destroy();
      }
    });
  });

  it('shares selection events and snapshots across both renderers', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      win.largeOrgChart.destroy();
      const host = win.document.getElementById('chart-container');
      const data = { key: 0, name: 'Root', children: [{ key: 'a', name: 'A' }] };
      for (const renderer of ['dom', 'canvas']) {
        const chart = new win.OrgChart(host, { renderer, data, nodeId: 'key' });
        const events = [];
        const listen = e => events.push(e.detail);
        host.addEventListener('selectionchange.orgchart', listen);
        chart.selectNode(0);
        chart.selectNode(0);
        expect(chart.getSelectedNode()).to.deep.equal({ key: 0, name: 'Root' });
        chart.getSelectedNode().name = 'Snapshot';
        expect(() => chart.selectNode('missing')).to.throw('Node ID not found: missing').with.property('name', 'RangeError');
        chart.selectNode('a');
        chart.updateNode('a', { name: 'Edited' });
        chart.setOptions('renderer', renderer === 'dom' ? 'canvas' : 'dom');
        expect(chart.getSelectedNode()).to.deep.equal({ key: 'a', name: 'Edited' });
        chart.clearSelection();
        chart.clearSelection();
        expect(chart.getSelectedNode()).to.equal(null);
        expect(events).to.deep.equal([
          { previous: null, data: { key: 0, name: 'Root' } },
          { previous: { key: 0, name: 'Root' }, data: { key: 'a', name: 'A' } },
          { previous: { key: 'a', name: 'Edited' }, data: null }
        ]);
        host.removeEventListener('selectionchange.orgchart', listen);
        chart.destroy();
      }
    });
  });

  it('fits and resets a wide tree through the same viewport API in either renderer', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      win.largeOrgChart.destroy();
      const host = win.document.createElement('div');
      host.style.cssText = 'width:600px;height:400px;overflow:hidden;text-align:center';
      win.document.body.appendChild(host);
      const data = { id: 'root', name: 'Root', children: Array.from({ length: 12 }, (_, id) => ({ id, name: 'Leaf' })) };
      for (const renderer of ['dom', 'canvas']) {
        const chart = new win.OrgChart(host, { renderer, data, zoomoutLimit: 0.1, zoominLimit: 3 });
        const inspect = () => {
          if (renderer === 'canvas') chart.setOptions('renderer', 'dom');
          const rect = chart.chart.querySelector('#root').getBoundingClientRect();
          expect(rect.left + rect.width / 2 - host.getBoundingClientRect().left).to.be.closeTo(300, 1);
          const scale = new win.DOMMatrix(win.getComputedStyle(chart.chart).transform).a;
          if (renderer === 'canvas') chart.setOptions('renderer', 'canvas');
          return scale;
        };
        chart.resetView();
        chart.setChartScale(chart.chart, 2);
        chart.setOptions('zoominLimit', 1.4);
        expect(inspect()).to.be.closeTo(1.4, 0.001);
        chart.resetView(true);
        expect(inspect()).to.be.within(0.25, 0.35);
        chart.resetView();
        expect(inspect()).to.equal(1);
        chart.destroy();
        expect(host.childElementCount).to.equal(0);
      }
      host.remove();
    });
  });

  it('anchors the selected card across zoomed and translated renderer switches', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    let center;
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      chart.init({ renderer: 'dom', data: { id: 'root', children: [
        { id: 'left' }, { id: 'right', children: [{ id: 'leaf', name: 'Leaf' }] }
      ] } });
      const node = win.document.getElementById('leaf');
      node.click();
      chart.setChartScale(chart.chart, 1.5);
      const transform = new win.DOMMatrix(win.getComputedStyle(chart.chart).transform);
      transform.e += 37;
      transform.f += 49;
      chart.chart.style.transform = transform.toString();
      const rect = node.getBoundingClientRect();
      center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      chart.setOptions('renderer', 'canvas');
    });
    cy.get('#chart-container canvas').should($canvas => {
      const canvas = $canvas[0];
      const bounds = canvas.getBoundingClientRect();
      const ratio = canvas.width / bounds.width;
      const pixel = offset => Array.from(canvas.getContext('2d').getImageData(
        (center.x - bounds.left + offset) * ratio, (center.y - bounds.top) * ratio, 1, 1
      ).data);
      expect(pixel(-94)).to.deep.equal([191, 220, 205, 255]);
      expect(pixel(94)).to.deep.equal([191, 220, 205, 255]);
      expect(pixel(101)).not.to.deep.equal([191, 220, 205, 255]);
    });
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      chart.setChartScale(chart.chart, 0.8, center);
      chart.setOptions('renderer', 'dom');
      const node = chart.chart.querySelector('.focused');
      expect(node.id).to.equal('leaf');
      const rect = node.getBoundingClientRect();
      expect(rect.left + rect.width / 2).to.be.closeTo(center.x, 1);
      expect(rect.top + rect.height / 2).to.be.closeTo(center.y, 1);
      expect(rect.width / node.offsetWidth).to.be.closeTo(1.2, 0.01);
      chart.init({ renderer: 'canvas', data: { id: 'leaf' } });
      chart.setOptions('renderer', 'dom');
      expect(chart.chart.querySelector('.focused')).to.equal(null);
    });
  });

  it('preserves edits and explicit expansion across renderer changes, not replacement data', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      const data = { key: 0, name: 'Root', children: [
        { key: 'a', collapsed: true, children: [{ key: 1, name: 'Original' }] },
        { key: 'b', children: [{ key: 2 }] }
      ] };
      chart.init({ data, nodeId: 'key', renderer: 'dom', verticalLevel: 3 });
      chart.showChildren('a');
      chart.hideChildren('b');
      chart.setOptions('renderer', 'canvas');
      expect(chart.getNodeState(1).visible).to.equal(true);
      expect(chart.getNodeState(2).visible).to.equal(false);
      chart.updateNode(2, { name: 'Edited' });
      chart.hideChildren(0);
      chart.setOptions('renderer', 'dom');
      expect(chart.getNodeState('a').visible).to.equal(false);
      expect(chart.getChildren('b')[0].name).to.equal('Edited');
      chart.setOptions('renderer', 'canvas');
      chart.showChildren(0);
      expect(chart.getNodeState(1).visible).to.equal(true);
      expect(chart.getNodeState(2).visible).to.equal(false);
      chart.init({ data, renderer: 'dom' });
      expect(chart.getNodeState(1).visible).to.equal(false);
      expect(chart.getNodeState(2).visible).to.equal(true);
      expect(chart.getChildren('b')[0].name).to.equal(undefined);
      chart.init({ data, renderer: 'canvas', visibleLevel: 2 });
      chart.showChildren('b');
      chart.setOptions('renderer', 'dom');
      expect(chart.getNodeState(2).visible).to.equal(true);
      expect(win.document.getElementById('2').classList.contains('slide-up')).to.equal(false);
    });
  });

  it('centers the millionth card and keeps the view and selection on unsuccessful jumps', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.get('#jump').submit();
    cy.get('#jump-result').should('have.value', 'Centered n1000000');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      expect(chart.getSelectedNode().id).to.equal('n1000000');
      chart.clearSelection();
      expect(() => chart.centerNode('missing')).to.throw('Node ID not found');
    });
    cy.get('.orgchart-canvas canvas').click('center');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      expect(chart.getSelectedNode().id).to.equal('n1000000');
      chart.hideChildren('n2');
    });
    cy.get('#target-id').clear().type('3{enter}');
    cy.get('#jump-result').should('contain.text', 'hidden');
    cy.window().then(win => {
      expect(win.largeOrgChart.getNodeState('n3').visible).to.equal(false);
      expect(win.largeOrgChart.getSelectedNode().id).to.equal('n1000000');
    });
  });

  it('navigates the selected path from the last leaf to its parent and root', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.get('#jump').submit();
    cy.get('#node-path').should('have.text', 'Path:n1›n999000›n1000000');
    cy.get('#node-path button').last().click();
    cy.get('#target-id').should('have.value', 'n999000');
    cy.get('#node-path').should('have.text', 'Path:n1›n999000');
    cy.window().then(win => win.largeOrgChart.clearSelection());
    cy.get('.orgchart-canvas canvas').click('center');
    cy.get('#node-path [aria-current]').should('have.text', 'n999000');
    cy.get('#node-path button').click();
    cy.get('#node-path').should('have.text', 'Path:n1');
    cy.get('#reset-view').click();
    cy.get('#node-path [aria-current]').should('not.exist');
  });

  it('centers visible custom IDs without selecting or resetting zoom across renderers', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      chart.init({ data: { key: 'root', children: [{ key: 0 }, { key: 1 }] }, nodeId: 'key' });
      chart.selectNode(1);
      chart.setChartScale(chart.chart, 1.5);
      expect(chart.centerNode(0)).to.equal(true);
      chart.selectNode(0);
      chart.setOptions('renderer', 'dom');
      const host = win.document.getElementById('chart-container').getBoundingClientRect();
      function check(id) {
        const node = chart.chart.querySelector(`[id="${id}"]`);
        const rect = node.getBoundingClientRect();
        expect(rect.width / node.offsetWidth).to.be.closeTo(1.5, 0.02);
        expect(rect.left + rect.width / 2).to.be.closeTo(host.left + host.width / 2, 1);
        expect(rect.top + rect.height / 2).to.be.closeTo(host.top + host.height / 2, 1);
      }
      check(0);
      expect(chart.centerNode(1)).to.equal(true);
      check(1);
      expect(chart.getSelectedNode().key).to.equal(0);
    });
  });

  it('skips unrelated leaf blocks on new lookups and invalidates edited blocks', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      let reads = 0;
      const children = Array.from({ length: 4096 }, (_, i) => ({
        get key() { reads++; return 10000 + (i ^ 31); }
      }));
      children.push({ key: 'nested', children: [{ key: 0 }] });
      chart.init({ data: { key: 'root', children }, nodeId: 'key' });
      expect(chart.getParent(0).key).to.equal('nested');
      reads = 0;
      expect(chart.getParent('13999').key).to.equal('root');
      expect(reads).to.be.lessThan(512);
      chart.addSiblings(10000, [{ key: 'outside' }]);
      expect(chart.getParent('outside').key).to.equal('root');
      chart.removeNodes('outside');
      expect(() => chart.getParent('outside')).to.throw('Node ID not found');
      chart.init({ data: { key: 'r', children: [{ key: 0 }] } });
      chart.setOptions('renderer', 'dom');
      expect(chart.getParent(0).key).to.equal('r');
    });
  });

  it('queries Canvas branch visibility by ID independently of the viewport', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      const chart = win.largeOrgChart;
      chart.hideSiblings('n499501', 'left');
      expect(chart.getNodeState('n2').visible).to.equal(false);
      expect(chart.getNodeState('n1000000').visible).to.equal(true);
      chart.showSiblings('n499501');
      chart.hideParent('n2');
      expect(chart.getNodeState('n2', 'parent')).to.deep.equal({ exist: true, visible: false });
      chart.showParent('n2');
      chart.hideChildren('n2');
      expect(chart.getNodeState('n3').visible).to.equal(false);
      expect(chart.getParent('n3').id).to.equal('n2');
      chart.showChildren('n2');
      expect(chart.getNodeState('n3').visible).to.equal(true);
    });
  });

  it('edits hidden and offscreen nodes by ID without changing the input tree', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(async win => {
      const chart = win.largeOrgChart;
      expect(chart.updateNode('n1000000', { name: 'Last' })).to.equal(null);
      chart.removeNodes('n1000000');
      expect(() => chart.updateNode('n1000000', { name: 'Missing' })).to.throw('not found');
      const data = { key: 0, children: [{ key: 'dept:a', children: [{ key: 2, name: 'Old' }] }] };
      chart.init({ data, nodeId: 'key' });
      chart.hideChildren('dept:a');
      chart.exportPNG = cy.stub();
      const collapsed = (await chart.export()).height;
      expect(chart.updateNode(2, { name: 'New' })).to.equal(null);
      expect(chart.getFlatDatasource()[2].name).to.equal('New');
      expect((await chart.export()).height).to.equal(collapsed);
      expect(() => chart.updateNode(2, { key: 3 })).to.throw('cannot change');
      chart.showChildren('dept:a');
      expect((await chart.export()).height).to.be.greaterThan(collapsed);
      chart.removeNodes('dept:a');
      expect(chart.getHierarchy()).to.deep.equal({ id: '0' });
      expect(data.children[0].children[0].name).to.equal('Old');
      chart.removeNodes(0);
      expect(chart.chart).to.equal(null);
      const dom = new win.OrgChart('#chart-container', { data, nodeId: 'key' });
      dom.hideChildren('dept:a');
      expect(win.document.getElementById('dept:a').closest('.hierarchy').classList.contains('isChildrenCollapsed')).to.equal(true);
      dom.removeNodes('dept:a');
      expect(dom.getHierarchy()).to.deep.equal({ id: '0' });
      dom.destroy();
    });
  });

  it('retains a collapsed Canvas branch when the root is closed and reopened', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => {
      expect(win.largeOrgChart).to.be.instanceOf(win.OrgChart);
      const events = [];
      for (const action of ['hide', 'show']) {
        win.largeOrgChart.chart.addEventListener(action + '-children.orgchart', event => {
          events.push([action, event.detail.node.id]);
        });
      }
      const canvas = win.document.querySelector('#chart-container canvas');
      const x = canvas.clientWidth / 2;
      const click = y => {
        cy.wrap(canvas).trigger('pointermove', x, y, { eventConstructor: 'PointerEvent' });
        cy.get('.orgchart .bottomEdge').should('be.visible').click();
      };
      const leafVisible = expected => cy.wrap(canvas).should(() => {
        const ratio = canvas.width / canvas.clientWidth;
        const alpha = canvas.getContext('2d').getImageData(x * ratio, 175 * ratio, 1, 1).data[3];
        expect(alpha > 0).to.equal(expected);
      });
      leafVisible(true);
      cy.wrap(canvas).click(x, 125);
      leafVisible(true);
      click(125);
      leafVisible(false);
      cy.then(() => win.largeOrgChart.setOptions({ zoom: false, pan: false }));
      click(75);
      cy.wrap(events).should('have.length', 2);
      click(75);
      cy.wrap(events).should('have.length', 3);
      leafVisible(false);
      click(125);
      leafVisible(true);
      cy.wrap(events).should('deep.equal', [
        ['hide', 'n499501'], ['hide', 'n1'], ['show', 'n1'], ['show', 'n499501']
      ]);
    });
  });

});

describe('Family Tree with Flat Datasource', () => {
  beforeEach(() => {
    cy.visit('demo/family-tree-with-flat-datasource.html');
  });

  it('preserves all members, spouse groups and local portraits', () => {
    cy.get('#chart-container .node').should('have.length', 10);
    [['8', '1'], ['3', '9'], ['12', '5']].forEach((members) => {
      cy.get('[id="' + members[0] + '"]').parent().children('.node').then(($nodes) => {
        expect(Array.from($nodes, (node) => node.id)).to.deep.equal(members);
      });
    });
    cy.get('[id="5"] .content').should('have.text', 'Me');
    cy.get('[id="7"] .title').should('have.text', 'Dan Dan');
    cy.get('.avatar').should('have.length', 10).each(($image) => {
      cy.wrap($image).should(($portrait) => {
        const portrait = $portrait[0];
        expect(portrait.getAttribute('src')).to.equal('img/avatar/' + portrait.closest('.node').id + '.jpg');
        expect(portrait.complete).to.equal(true);
        expect(portrait.naturalWidth).to.be.greaterThan(0);
      });
    });
    cy.screenshot('family-tree-with-flat-datasource-desktop');
  });

  it('collapses and expands descendants without hiding the root spouse group', () => {
    cy.get('[id="1"]').trigger('mouseenter').find('.bottomEdge').click();
    cy.get('[id="2"]').should('not.be.visible');
    cy.get('[id="3"]').should('not.be.visible');
    cy.get('[id="9"]').should('not.be.visible');
    cy.get('[id="8"]').should('be.visible');
    cy.get('[id="1"]').should('be.visible');

    cy.get('[id="1"]').trigger('mouseenter').find('.bottomEdge').click();
    cy.get('[id="2"]').should('be.visible');
    cy.get('[id="3"]').should('be.visible');
    cy.get('[id="9"]').should('be.visible');
  });

  it('supports keyboard control of the correct spouse descendants on mobile', () => {
    cy.viewport(390, 844);
    cy.get('[id="12"]').focus().children('.bottomEdge').should('be.visible');
    cy.get('[id="12"] > .bottomEdge').focus().trigger('keydown', { key: 'Enter' });
    cy.get('[id="7"]').should('not.be.visible');
    cy.get('[id="6"]').should('not.be.visible');
    cy.get('[id="5"]').should('be.visible');

    cy.get('[id="12"] > .bottomEdge').focus().trigger('keydown', { key: 'Enter' });
    cy.get('[id="7"]').should('be.visible');
    cy.get('[id="6"]').should('be.visible');
    cy.screenshot('family-tree-with-flat-datasource-mobile');
  });
});