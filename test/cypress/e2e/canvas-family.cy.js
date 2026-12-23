describe('Canvas family groups', () => {
  beforeEach(() => {
    cy.visit('demo/1000000-nodes-canvas.html');
    cy.get('#status').should('contain.text', 'Initialization completed');
    cy.window().then(win => { win.largeOrgChart.destroy(); });
  });

  it('connects the couple midpoint to the insider and preserves grouped exports', () => {
    cy.window().then(async win => {
      const data = [[{ id: 'a' }, { id: 'b', outsider: true, children: [
        [{ id: 'x', outsider: true }, { id: 'y' }]
      ] }]];
      const chart = new win.OrgChart('#chart-container', { data, renderer: 'canvas', exportScale: 1 });
      chart.exportPNG = cy.stub();
      const canvas = await chart.export('family', 'png');
      const ctx = canvas.getContext('2d');
      const pixel = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
      const line = pixel(210, 70);
      expect(line).not.to.deep.equal(pixel(5, 5));
      expect(pixel(210, 80)).to.deep.equal(line);
      expect(pixel(285, 105)).to.deep.equal(line);
      expect(pixel(135, 105)).not.to.deep.equal(line);
      expect(chart.getParent('y').id).to.equal('b');
      chart.hideChildren('b');
      expect(chart.getNodeState('y').visible).to.equal(false);
      chart.showChildren('b');
      expect(chart.getNodeState('y').visible).to.equal(true);
      chart.updateNode('y', { name: 'Updated' });
      const grouped = chart.getHierarchy(true);
      const flat = chart.getFlatDatasource();
      expect(grouped[0][1].children[0][1].name).to.equal('Updated');
      expect(data[0][1].children[0][1]).to.deep.equal({ id: 'y' });
      chart.setOptions('renderer', 'dom');
      expect(chart.getHierarchy(true)).to.deep.equal(grouped);
      expect(chart.getFlatDatasource()).to.deep.equal(flat);
      chart.setOptions('renderer', 'canvas');
      expect(chart.getHierarchy(true)).to.deep.equal(grouped);
      chart.destroy();
    });
  });

  it('refreshes moved HTML cards without replacing unrelated family editors', () => {
    cy.window().then(win => {
      win.largeOrgChart = new win.OrgChart('#chart-container', {
        renderer: 'canvas', draggable: true, canvasAutoSize: true,
        data: [[{ id: 'root', children: [[{ id: 'a' }], [{ id: 'b' }], [{ id: 'c' }]] }]],
        nodeTemplate: n => `<input style="width:90px" value="${n.parentId}:${n.children?.length || 0}">`
      });
    });
    cy.get('#c input').clear().type('draft');
    cy.window().then(win => {
      const view = win.largeOrgChart.chart;
      for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
        const card = view.querySelector(type === 'pointerdown' ? '#a' : '#b');
        const r = card.getBoundingClientRect();
        card.dispatchEvent(new win.PointerEvent(type, {
          bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2
        }));
      }
    });
    cy.get('#a input').should('have.value', 'b:0');
    cy.get('#b input').should('have.value', 'root:1');
    cy.get('#c input').should('have.value', 'draft');
  });

  it('keeps member focus, zoom, translation and independent branches on round trips', () => {
    cy.window().then(win => {
      const data = [[
        { key: 0, outsider: true, children: [[{ key: 3 }]] },
        { key: 1 },
        { key: 2, outsider: true, children: [[{ key: 4 }]] }
      ]];
      const chart = new win.OrgChart('#chart-container', { data, nodeId: 'key', zoom: true, pan: true });
      chart.selectNode(4);
      chart.setChartScale(chart.chart, 1.5);
      const matrix = new win.DOMMatrix(win.getComputedStyle(chart.chart).transform);
      matrix.e += 32;
      matrix.f -= 17;
      chart.chart.style.transform = matrix.toString();
      const before = chart.chart.querySelector('.focused').getBoundingClientRect();
      chart.hideChildren(0);
      chart.setOptions('renderer', 'canvas');
      expect(chart.getSelectedNode().key).to.equal(4);
      expect(chart.getNodeState(3).visible).to.equal(false);
      expect(chart.getNodeState(4).visible).to.equal(true);
      chart.setOptions('renderer', 'dom');
      const after = chart.chart.querySelector('.focused').getBoundingClientRect();
      expect(after.width).to.be.closeTo(before.width, 1);
      expect(after.left).to.be.closeTo(before.left, 1);
      expect(after.top).to.be.closeTo(before.top, 1);
      expect(chart.getNodeState(3).visible).to.equal(false);
      chart.setOptions('renderer', 'canvas');
      chart.showChildren(0);
      chart.hideChildren(2);
      chart.setOptions('renderer', 'dom');
      expect(chart.getNodeState(3).visible).to.equal(true);
      expect(chart.getNodeState(4).visible).to.equal(false);
      expect(chart.getSelectedNode().key).to.equal(4);
      chart.init({ data, renderer: 'canvas' });
      expect(chart.getSelectedNode()).to.equal(null);
      expect(chart.getNodeState(4).visible).to.equal(true);
      chart.destroy();
    });
  });

  it('isolates whole groups and reveals one generation at a time across engines', () => {
    cy.window().then(win => {
      const data = [[{ key: 0 }, { key: 1, children: [
        [{ key: 2 }], [{ key: 3 }, { key: 4, children: [
          [{ key: 6 }], [{ key: 7 }, { key: 8 }], [{ key: 9 }]
        ] }, { key: 5, children: [[{ key: 10 }]] }]
      ] }], [{ key: 11 }]];
      const chart = new win.OrgChart('#chart-container', { data, nodeId: 'key', renderer: 'canvas' });
      const visible = () => Array.from({ length: 12 }, (_, i) => i).filter(i => chart.getNodeState(i).visible);
      chart.hideSiblings(4);
      expect(visible()).to.deep.equal([0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
      chart.setOptions('renderer', 'dom');
      expect(visible()).to.deep.equal([0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
      chart.showSiblings(5);
      expect(chart.getNodeState(2).visible).to.equal(true);
      chart.hideParent(8);
      expect(visible()).to.deep.equal([7, 8]);
      chart.setOptions('renderer', 'canvas');
      expect(visible()).to.deep.equal([7, 8]);
      chart.showParent(7);
      expect(visible()).to.deep.equal([3, 4, 5, 7, 8, 10]);
      chart.setOptions('renderer', 'dom');
      expect(visible()).to.deep.equal([3, 4, 5, 7, 8, 10]);
      chart.showParent(5);
      chart.showSiblings(7);
      chart.showSiblings(3);
      expect(visible()).to.have.length(12);
      chart.hideSiblings(11);
      chart.setOptions('renderer', 'canvas');
      expect(visible()).to.deep.equal([11]);
      chart.showSiblings(11);
      expect(visible()).to.have.length(12);
      chart.destroy();
    });
  });

  it('toggles each side of a multi-partner group independently across renderers', () => {
    cy.window().then(win => {
      const data = [[{ key: 0, children: [
        [{ key: 1 }, { key: 2, children: [[{ key: 8 }]] }],
        [{ key: 3 }, { key: 4 }, { key: 5 }],
        [{ key: 6 }, { key: 7 }]
      ] }]];
      const chart = new win.OrgChart('#chart-container', {
        data, nodeId: 'key', renderer: 'canvas', toggleSiblingsResp: true
      });
      const visible = () => [1, 2, 3, 4, 5, 6, 7, 8].filter(id => chart.getNodeState(id).visible);
      const hoverCanvas = () => {
        const view = chart.chart;
        const r = view.getBoundingClientRect();
        view.dispatchEvent(new win.PointerEvent('pointermove', {
          clientX: r.left + view.clientWidth / 2, clientY: r.top + 125
        }));
        return view.querySelector('.controls-active');
      };
      hoverCanvas().querySelector('.leftEdge').click();
      expect(visible()).to.deep.equal([3, 4, 5, 6, 7]);
      chart.setOptions('renderer', 'dom');
      const member = chart.chart.querySelector('[id="5"]');
      member.dispatchEvent(new win.MouseEvent('mouseenter'));
      expect(member.querySelector('.leftEdge').getAttribute('aria-expanded')).to.equal('false');
      expect(member.querySelector('.rightEdge').getAttribute('aria-expanded')).to.equal('true');
      member.querySelector('.rightEdge').click();
      expect(visible()).to.deep.equal([3, 4, 5]);
      member.querySelector('.leftEdge').click();
      expect(visible()).to.deep.equal([1, 2, 3, 4, 5, 8]);
      chart.selectNode(4);
      chart.setOptions('renderer', 'canvas');
      expect(visible()).to.deep.equal([1, 2, 3, 4, 5, 8]);
      chart.showSiblings(3, 'right');
      expect(visible()).to.have.length(8);
      chart.destroy();
    });
  });

  for (const [mode, options] of [
    ['vertical', { verticalLevel: 2 }],
    ['compact', { compact: true }],
    ['mixed', { compact: true, verticalLevel: 3 }]
  ]) {
    it(`keeps partners together in ${mode} layouts through renderer switches`, () => {
      cy.window().then(async win => {
        const data = [[{ id: 0, children: [
          [{ id: 1 }, { id: 2 }, { id: 3 }],
          [{ id: 4 }, { id: 5, children: [[{ id: 7 }], [{ id: 8 }]] }],
          [{ id: 6 }]
        ] }]];
        const chart = new win.OrgChart('#chart-container', {
          data, ...options, renderer: 'canvas', exportScale: 1,
          nodeStyle: node => ({ backgroundColor: `rgb(${100 + node.id}, 32, 64)` })
        });
        expect(chart.getNodeState(1).visible).to.equal(!options.compact);
        chart.showChildren(0);
        expect(chart.getNodeState(7).visible).to.equal(mode !== 'compact');
        chart.showChildren(5);
        chart.exportPNG = cy.stub();
        const image = await chart.export('families', 'png');
        const pixels = image.getContext('2d').getImageData(0, 0, image.width, image.height).data;
        const cards = new Map();
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i + 1] !== 32 || pixels[i + 2] !== 64) continue;
          const id = pixels[i] - 100;
          if (!cards.has(id)) cards.set(id, { left: i / 4 % image.width, top: Math.floor(i / 4 / image.width) });
        }
        function verify(rect) {
          expect(rect(1).top).to.equal(rect(3).top);
          expect(rect(3).left).to.be.greaterThan(rect(1).left);
          expect(rect(4).top).to.equal(rect(5).top);
          expect(rect(6).top).to.be.greaterThan(rect(4).top);
          if (mode === 'vertical') expect(rect(4).top).to.be.greaterThan(rect(1).top);
          else expect(rect(4).top).to.equal(rect(1).top);
          if (mode === 'compact') expect(rect(8).top).to.equal(rect(7).top);
          else expect(rect(8).top).to.be.greaterThan(rect(7).top);
        }
        verify(id => cards.get(id));
        chart.setOptions('renderer', 'dom');
        verify(id => chart.chart.querySelector(`[id="${id}"]`).getBoundingClientRect());
        chart.hideChildren(5);
        chart.setOptions('renderer', 'canvas');
        expect(chart.getNodeState(7).visible).to.equal(false);
        expect(chart.getNodeState(4).visible).to.equal(true);
        chart.destroy();
      });
    });
  }

  it('toggles whole groups with Canvas hover controls', () => {
    cy.window().then(win => {
      const data = [[{ id: 0, children: [[{ id: 1 }, { id: 2 }], [{ id: 3 }]] }]];
      const chart = new win.OrgChart('#chart-container', { data, renderer: 'canvas' });
      const view = chart.chart;
      const rect = view.getBoundingClientRect();
      view.dispatchEvent(new win.PointerEvent('pointermove', {
        clientX: rect.left + view.clientWidth / 2, clientY: rect.top + 125
      }));
      const controls = view.querySelector('.controls-active');
      expect(controls.querySelector('.topEdge')).not.to.equal(null);
      controls.querySelector('.rightEdge').click();
      expect(chart.getNodeState(1).visible).to.equal(true);
      expect(chart.getNodeState(2).visible).to.equal(true);
      expect(chart.getNodeState(3).visible).to.equal(false);
      chart.removeNodes(1);
      chart.removeNodes(2);
      expect(chart.getNodeState(3).visible).to.equal(true);
      chart.destroy();
    });
  });

  for (const renderer of ['canvas', 'dom']) {
    it(`moves whole families with member permissions and cancellation in ${renderer}`, () => {
      cy.window().then(win => {
        const data = [[{ key: 0, children: [
          [{ key: 1, children: [[{ key: 5 }]] }, { key: 2 }, { key: 3, children: [[{ key: 6 }]] }],
          [{ key: 4 }]
        ] }]];
        const original = JSON.stringify(data);
        let locked = true, cancel = false;
        const chart = new win.OrgChart('#chart-container', {
          data, renderer, nodeId: 'key', draggable: true, sortableSiblings: true, history: true,
          canDrop: ({ draggedData }) => !locked || draggedData.key !== 3
        });
        const drops = [];
        chart.chart.addEventListener('nodedrop.orgchart', event => {
          const { draggedData, parentData, targetData, position } = event.detail;
          drops.push([draggedData.key, parentData.key, targetData.key, position]);
          if (cancel) event.preventDefault();
        });
        function drag(x, target, to, offset = 0, y = 125) {
          const view = chart.chart;
          if (renderer === 'canvas') {
            const bounds = view.getBoundingClientRect();
            ['pointerdown', 'pointermove', 'pointerup'].forEach((type, i) => {
              view.dispatchEvent(new win.PointerEvent(type, {
                clientX: bounds.left + view.clientWidth / 2 + (i ? to + offset : x),
                clientY: bounds.top + (i ? y : 125)
              }));
            });
          } else {
            const source = view.querySelector('[id="2"]');
            const zone = view.querySelector(`[id="${target}"]`);
            const r = zone.getBoundingClientRect();
            const init = { bubbles: true, cancelable: true, dataTransfer: new win.DataTransfer(),
              clientX: r.left + r.width / 2 + offset, clientY: r.top + r.height / 2 };
            source.dispatchEvent(new win.DragEvent('dragstart', init));
            zone.dispatchEvent(new win.DragEvent('dragover', init));
            zone.dispatchEvent(new win.DragEvent('drop', init));
            source.dispatchEvent(new win.DragEvent('dragend', init));
          }
        }
        const rows = () => chart.getHierarchy(true)[0][0].children;
        chart.selectNode(6);
        drag(-75, 4, 225);
        locked = false;
        drag(-75, 6, 75, 0, 175);
        expect(drops).to.deep.equal([]);
        cancel = true;
        drag(-75, 4, 225);
        expect(rows()[0].map(member => member.key)).to.deep.equal([1, 2, 3]);
        expect(chart.canUndo()).to.equal(false);
        cancel = false;
        drag(-75, 4, 225, 55);
        expect(rows()[1].map(member => member.key)).to.deep.equal([1, 2, 3]);
        drag(75, 4, -225);
        expect(drops).to.deep.equal([[2, 0, 4, undefined], [2, 0, 4, 'after'], [2, 0, 4, undefined]]);
        for (let i = 0; i < 2; i++) {
          expect(rows()).to.have.length(1);
          const moved = rows()[0][0].children[0];
          expect(moved.map(member => member.key)).to.deep.equal([1, 2, 3]);
          expect(moved[0].children[0][0].key).to.equal(5);
          expect(moved[2].children[0][0].key).to.equal(6);
          expect(chart.getSelectedNode().key).to.equal(6);
          if (!i) chart.setOptions('renderer', renderer === 'dom' ? 'canvas' : 'dom');
        }
        chart.undo();
        expect(rows()[1].map(member => member.key)).to.deep.equal([1, 2, 3]);
        chart.undo();
        expect(rows()[0].map(member => member.key)).to.deep.equal([1, 2, 3]);
        chart.redo();
        chart.redo();
        expect(rows()[0][0].children[0][2].children[0][0].key).to.equal(6);
        expect(JSON.stringify(data)).to.equal(original);
        chart.destroy();
      });
    });
  }

  it('keeps separate descendant branches for multiple partners with a custom ID field', () => {
    cy.window().then(win => {
      const data = [[
        { key: 0, outsider: true, children: [[{ key: 3 }]] },
        { key: 1 },
        { key: 2, outsider: true, children: [[{ key: 4 }]] }
      ]];
      const chart = new win.OrgChart('#chart-container', { data, nodeId: 'key', renderer: 'canvas' });
      chart.hideChildren(0);
      expect(chart.getNodeState(3).visible).to.equal(false);
      expect(chart.getNodeState(4).visible).to.equal(true);
      expect(chart.getParent(4).key).to.equal(2);
      expect(chart.getFlatDatasource().find(row => row.key === 3).parent_id).to.equal(0);
      chart.selectNode(4);
      chart.removeNodes(2);
      expect(chart.getSelectedNode()).to.equal(null);
      expect(() => chart.selectNode(4)).to.throw('Node ID not found');
      expect(chart.getNodeState(3).visible).to.equal(false);
      chart.addChildren(0, [{ key: 4 }]);
      expect(chart.getParent(4).key).to.equal(0);
      expect(chart.getNodeState(4).visible).to.equal(false);
      expect(() => chart.addChildren(0, [[]])).to.throw('nonempty family group');
      expect(chart.getChildren(0).map(child => child.key)).to.deep.equal([3, 4]);
      chart.destroy();
    });
  });

  it('edits whole sibling groups and removes only the specified member in both renderers', () => {
    cy.window().then(win => {
      const data = [[{ id: 0 }, { id: 1, outsider: true }]];
      const children = [[{ id: 2 }, { id: 3, outsider: true, children: [[{ id: 4 }]] }]];
      const original = JSON.stringify([data, children]);
      for (const renderer of ['dom', 'canvas']) {
        const chart = new win.OrgChart('#chart-container', { data, renderer, history: true });
        chart.addChildren(1, children);
        chart.addSiblings(3, [{ id: 5 }], 'before');
        chart.addSiblings(2, [[{ id: 6 }, { id: 7 }]], 'after');
        const groups = () => chart.getHierarchy(true)[0][1].children.map(row => row.map(item => item.id));
        expect(groups()).to.deep.equal([['5'], ['2', '3'], ['6', '7']]);
        chart.removeNodes(3);
        chart.removeNodes(5);
        expect(groups()).to.deep.equal([['2'], ['6', '7']]);
        chart.addSiblings(0, [{ id: 8 }]);
        chart.removeNodes(0);
        chart.setOptions('renderer', renderer === 'dom' ? 'canvas' : 'dom');
        const result = chart.getHierarchy(true);
        expect(result.map(row => row.map(item => item.id))).to.deep.equal([['1'], ['8']]);
        expect(result[0][0].children.map(row => row.map(item => item.id))).to.deep.equal([['2'], ['6', '7']]);
        const switchedView = chart.chart;
        for (let i = 0; i < 4; i++) expect(chart.undo()).to.equal(true);
        expect(groups()).to.deep.equal([['5'], ['2', '3'], ['6', '7']]);
        expect(chart.getNodeRef(4).data.id).to.equal(4);
        for (let i = 0; i < 4; i++) expect(chart.redo()).to.equal(true);
        expect(chart.getHierarchy(true)).to.deep.equal(result);
        expect(chart.chart).to.equal(switchedView);
        expect(JSON.stringify([data, children])).to.equal(original);
        chart.destroy();
      }
    });
  });
});
