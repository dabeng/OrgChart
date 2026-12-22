describe('Demo Interactions', () => {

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
        nodeId: 'key', nodeTitle: 'label', nodeContent: 'role', visibleLevel: 1,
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

  it('draws text templates natively and rejects an invalid edit before committing it', () => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(async win => {
      win.largeOrgChart.destroy();
      const chart = new win.OrgChart('#chart-container', {
        renderer: 'canvas',
        data: { id: 0, name: 'Root', children: [{ id: 1, name: 'Leaf' }] },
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
      open(chart.chart.querySelector('canvas'), chart.chart.clientWidth / 2, 75);
      expect(contexts[0].node).to.equal(null);
      win.document.querySelector(':popover-open button').click();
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
      chart.chart.addEventListener('nodedrop.orgchart', event => {
        drops.push(event.detail);
        if (drops.length === 1) event.preventDefault();
      });
      drag(-150, 200);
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
        expect(() => chart.selectNode('missing')).to.throw(win.RangeError);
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