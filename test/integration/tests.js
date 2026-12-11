const chai = require('chai');
const sinon = require('sinon');
const sinonChai = require('sinon-chai').default;
const should = chai.should();
chai.use(sinonChai);
require('jsdom-global')();
process.env.ORGCHART_TEST = '1';
const OrgChart = require('../../dist/js/orgchart');
const getState = OrgChart.__testing__.getState;
const setState = OrgChart.__testing__.setState;

function query(selector, root) {
  return (root || document).querySelector(selector);
}

function queryAll(selector, root) {
  return Array.from((root || document).querySelectorAll(selector));
}

function siblingElements(element, selector) {
  if (!element || !element.parentElement) {
    return [];
  }
  return Array.from(element.parentElement.children).filter(function (childEl) {
    return childEl !== element && (!selector || childEl.matches(selector));
  });
}

function cloneValue(value) {
  return JSON.parse(JSON.stringify(value));
}

function dispatchNativeEvent(element, type, options) {
  const eventOptions = Object.assign({ bubbles: true }, options);
  let event;

  if (/click|mouse/.test(type)) {
    event = new window.MouseEvent(type, eventOptions);
  } else {
    event = new window.Event(type, eventOptions);
  }
  element.dispatchEvent(event);
}

function dispatchEventWithProperties(element, type, properties, options) {
  const event = new window.Event(type, Object.assign({ bubbles: true }, options));

  Object.keys(properties || {}).forEach(function (key) {
    Object.defineProperty(event, key, {
      configurable: true,
      value: properties[key]
    });
  });
  element.dispatchEvent(event);
}

describe('orgchart -- integration tests', function () {
  let $container;

  const ds = {
    'id': 'n1',
    'name': 'Lao Lao',
    'children': [
      { 'id': 'n2', 'name': 'Bo Miao' },
      { 'id': 'n3', 'name': 'Su Miao',
        'children': [
          { 'id': 'n5', 'name': 'Tie Hua',
            'children' : [
              { 'id': 'n8', 'name': 'Dan Dan' }
            ]
          },
          { 'id': 'n6', 'name': 'Hei Hei',
            'children': [
              { 'id': 'n9', 'name': 'Er Dan' }
            ]
          },
          { 'id': 'n7', 'name': 'Pang Pang',
            'children': [
              { 'id': 'n10', 'name': 'San Dan' }
            ]
          }
        ]
      },
      { 'id': 'n4', 'name': 'Hong Miao' },
    ]
  };

  let oc = {};

  const hierarchy = {
    id: 'n1',
    children: [
      { id: 'n2' },
      { id: 'n3',
        children: [
          { id: 'n5',
            children: [
              { id: 'n8' }
            ]
          },
          { id: 'n6',
            children: [
              { id: 'n9'}
            ]
          },
          { id: 'n7',
            children: [
              { id: 'n10' }
            ]
          }
        ]
      },
      { id: 'n4' }
    ]
  };

  let $laolao;
  let $bomiao;
  let $sumiao;
  let $hongmiao;
  let $chunmiao;
  let $tiehua;
  let $heihei;
  let $pangpang;
  let $dandan;
  let $erdan;

  beforeEach(function () {
    document.body.innerHTML = '<div id="chart-container"></div>';
    $container = document.getElementById('chart-container');
    oc = new OrgChart({
      chartContainer: '#chart-container',
      'data': cloneValue(ds)
    }),
    $laolao = document.getElementById('n1'),
    $bomiao = document.getElementById('n2'),
    $sumiao = document.getElementById('n3'),
    $hongmiao = document.getElementById('n4'),
    $tiehua = document.getElementById('n5'),
    $heihei = document.getElementById('n6'),
    $pangpang = document.getElementById('n7'),
    $dandan = document.getElementById('n8'),
    $erdan = document.getElementById('n9'),
    $sandan = document.getElementById('n10');
  });

  afterEach(function () {
    $laolao = $bomiao = $sumiao = $hongmiao = $chunmiao = $tiehua = $heihei = $pangpang = $dandan = $erdan = $sandan = null;
    $container.innerHTML = '';
  });

  it('round-trips an unordered graph with multiple roots, custom IDs and shared descendants', function () {
    const data = {
      nodes: [4, 3, 2, 1, 0].map(key => ({ key, name: String(key) })),
      edges: [{ from: 0, to: 2 }, { from: 2, to: 3 }, { from: 1, to: 3 }, { from: 0, to: 3 },
        { from: 3, to: 4 }, { from: 1, to: 4 }]
    };
    oc.init({ nodeId: 'key', data });
    const card = key => document.getElementById(String(key));
    oc.chart.querySelectorAll('.node').should.have.length(5);
    oc.getParents(card(3)).map(node => node.id).should.have.members(['2', '1', '0']);
    should.equal(oc.getParent(card(3)), null);
    oc.hideChildren(card(0));
    oc.getNodeState(card(2)).visible.should.equal(false);
    oc.getNodeState(card(3)).visible.should.equal(true);
    oc.hideChildren(card(1));
    oc.getNodeState(card(4)).visible.should.equal(false);
    oc.showChildren(card(0));
    oc.getNodeState(card(4)).visible.should.equal(true);
    oc.getGraph().should.deep.equal(data);
    const copy = oc.getGraph();
    copy.edges.pop();
    copy.nodes[0].name = 'Reloaded';
    oc.getGraph().should.deep.equal(data);
    oc.init({ data: copy });
    oc.getParents(card(4)).map(node => node.id).should.deep.equal(['3']);
    oc.getGraph().should.deep.equal(copy);
    oc.updateNode(4, { name: 'Updated' });
    copy.nodes[0].name.should.equal('Reloaded');
    oc.getGraph().nodes[0].name.should.equal('Updated');
    oc.getFlatDatasource().should.include('getGraph()');
    (() => oc.removeNodes(card(2))).should.throw(/tree operation/);
    oc.init({ data: ds, nodeId: 'id' });
    oc.getHierarchy().should.deep.equal(hierarchy);
  });

  it('queries typed edges in input order without losing hidden or unstyled relationships on reload', function () {
    const data = { nodes: [0, 1, 2, 3].map(key => ({ key })), edges: [
      { from: 1, to: 0, kind: 'project' }, { from: 2, to: 0, kind: 'mentor' }, { from: 1, to: 3 }
    ] };
    oc.init({ nodeId: 'key', data, edgeTypes: { project: { label: 'Delivery', lineStyle: 'dashed' } } });
    oc.hideChildren(document.getElementById('1'));
    oc.hideChildren(document.getElementById('2'));
    oc.getEdges({ to: '0' }).should.deep.equal(data.edges.slice(0, 2));
    const selected = oc.getEdges({ from: '1', to: 0, kind: 'project' });
    selected.should.deep.equal([data.edges[0]]);
    selected[0].kind = 'other';
    oc.getEdges({ from: 2, kind: 'project' }).should.deep.equal([]);
    oc.init({ data: oc.getGraph() });
    oc.getEdges().should.deep.equal(data.edges);
    oc.chart.querySelector('[data-kind="project"]').getAttribute('stroke-dasharray').should.equal('6 4');
    oc.chart.querySelector('[data-kind="mentor"]').hasAttribute('stroke-dasharray').should.equal(false);
    oc.chart.querySelector('.graph-legend').textContent.should.include('Delivery').and.include('mentor');
    const old = oc.chart;
    (() => oc.init({ data: { ...data, edges: [...data.edges, { from: 1, to: 0, kind: 'other' }] } })).should.throw(/Duplicate/);
    (() => oc.setOptions('edgeTypes', { project: { lineStyle: 'curve' } })).should.throw(/edgeTypes/);
    oc.chart.should.equal(old);
  });

  it('disambiguates legacy node fields without switching ordinary trees to SVG', function () {
    const data = { name: 'Legacy root', nodes: [], edges: [] };
    oc.init({ dataFormat: 'tree', data });
    oc.chart.querySelector('.title').textContent.should.equal('Legacy root');
    should.equal(oc.chart.querySelector('.graph-lines'), null);
    (() => oc.getEdges()).should.throw(/graph datasource/);
    const tree = oc.chart;
    (() => oc.init({ dataFormat: 'graph', data: ds })).should.throw(/arrays/);
    oc.chart.should.equal(tree);
    oc.init({ dataFormat: 'auto', data: { nodes: [{ id: 0 }], edges: [] } });
    oc.getGraph().nodes.should.have.length(1);
    should.equal(oc.chart.querySelector('.graph-legend'), null);
  });

  it('rejects invalid graph input without replacing a working chart', function () {
    const original = oc.chart;
    for (const [data, error] of [
      [{ nodes: null, edges: [] }, /arrays/],
      [{ nodes: [{ id: '' }], edges: [] }, /ID/],
      [{ nodes: [{ id: 1 }, { id: '1' }], edges: [] }, /Duplicate/],
      [{ nodes: [{ id: 1, children: [] }], edges: [] }, /children/],
      [{ nodes: [{ id: 1 }], edges: [{ from: 1, to: 0 }] }, /endpoint/],
      [{ nodes: [{ id: 1 }], edges: [{ from: NaN, to: 1 }] }, /IDs/],
      [{ nodes: [{ id: 1 }, { id: 2 }], edges: [{ from: 1, to: 2, kind: 7 }] }, /kind/],
      [{ nodes: [{ id: 1 }], edges: [{ from: 1, to: 1 }] }, /cycle/],
      [{ nodes: [{ id: 1 }, { id: 2 }], edges: [{ from: 1, to: 2 }, { from: 2, to: 1 }] }, /cycle/],
      [{ nodes: [{ id: 1 }, { id: 2 }], edges: [{ from: 1, to: 2 }, { from: '1', to: '2' }] }, /Duplicate/]
    ]) {
      (() => oc.init({ data })).should.throw(error);
      oc.chart.should.equal(original);
      oc.getHierarchy().should.deep.equal(hierarchy);
    }
  });

  it('addParent()', function () {
    const expectedHierarchy = {
      id: 'n0',
      children: [cloneValue(hierarchy)]
    };

    oc.addParent($laolao, { 'name': 'Lao Ye', 'id': 'n0' });

    siblingElements($laolao.closest('.nodes'), '.node').should.lengthOf(1);
    query('.node', oc.chart).should.equal(query('#n0'));
    oc.getHierarchy().should.deep.equal(expectedHierarchy);
  });

  it('inserts a parent between a non-root node and its existing parent', function () {
    const expectedHierarchy = cloneValue(hierarchy);

    expectedHierarchy.children[0] = {
      id: 'n0',
      children: [expectedHierarchy.children[0]]
    };
    oc.addParent($bomiao, { 'name': 'Lao Ye', 'id': 'n0' });

    query('#n0').closest('.hierarchy').parentElement.parentElement.querySelector(':scope > .node').should.equal(query('#n1'));
    query('#n2').closest('.hierarchy').parentElement.previousElementSibling.should.equal(query('#n0'));
    oc.getHierarchy().should.deep.equal(expectedHierarchy);
  });

  it('addAncestors()', function () {
    oc.addAncestors({ 'name': 'Lao Ye', 'id': 'n0' }, 'n0');

    should.exist(query('#n0'));
    query('#n0').closest('.hierarchy').should.not.equal(query('#n1').closest('.hierarchy'));
    oc.getHierarchy().should.deep.equal(hierarchy);
  });

  describe('addChildren()', function () {
    it('Add child nodes to the leaf node', function () {
      let siblingNodesElement;
      const expectedHierarchy = cloneValue(hierarchy);

      expectedHierarchy.children[0].children = [{ id: 'n11' }];

      oc.addChildren($bomiao, [{'name': 'Li Xin', 'id': 'n11' }]);
      siblingNodesElement = siblingElements($bomiao, '.nodes')[0];
      siblingElements($bomiao, '.nodes').should.lengthOf(1);
      queryAll('.hierarchy', siblingNodesElement).should.lengthOf(1);
      query('.node', siblingNodesElement).id.should.equal('n11');
      oc.getHierarchy().should.deep.equal(expectedHierarchy);
    });

    it('Add child nodes to the un-leaf node', function () {
      let siblingNodesElements;
      let hierarchyElements;
      const expectedHierarchy = cloneValue(hierarchy);

      expectedHierarchy.children[1].children.push({ id: 'n11' });

      oc.addChildren($sumiao, [{'name': 'Li Xin', 'id': 'n11' }]);
      siblingNodesElements = siblingElements($sumiao, '.nodes');
      hierarchyElements = siblingNodesElements.flatMap(function (nodesElement) {
        return Array.from(nodesElement.children).filter(function (childEl) {
          return childEl.classList && childEl.classList.contains('hierarchy');
        });
      });
      hierarchyElements.should.lengthOf(4);
      query('.node', hierarchyElements[hierarchyElements.length - 1]).id.should.equal('n11');
      oc.getHierarchy().should.deep.equal(expectedHierarchy);
    });
  });

  describe('addDescendants()', function () {
    it('Add descendant nodes from a native parent node', function () {
      let siblingNodesElement;
      const expectedHierarchy = cloneValue(hierarchy);

      expectedHierarchy.children[0].children = [{ id: 'n11' }];

      oc.addDescendants([{ 'name': 'Li Xin', 'id': 'n11' }], $bomiao);

      siblingNodesElement = siblingElements($bomiao, '.nodes')[0];
      siblingElements($bomiao, '.nodes').should.lengthOf(1);
      queryAll('.hierarchy', siblingNodesElement).should.lengthOf(1);
      query('.node', siblingNodesElement).id.should.equal('n11');
      oc.getHierarchy().should.deep.equal(expectedHierarchy);
    });

    it('Preserves descendant insertion order and nested descendant structure', function () {
      const expectedHierarchy = cloneValue(hierarchy);

      expectedHierarchy.children[0].children = [
        { id: 'n11', children: [{ id: 'n12' }] },
        { id: 'n13' }
      ];

      oc.addDescendants([
        {
          'name': 'Li Xin',
          'id': 'n11',
          'children': [
            { 'name': 'Xiao Xin', 'id': 'n12' }
          ]
        },
        { 'name': 'Li Na', 'id': 'n13' }
      ], $bomiao);

      Array.from($bomiao.nextElementSibling.children).filter(function (childEl) {
        return childEl.classList && childEl.classList.contains('hierarchy');
      }).should.lengthOf(2);
      queryAll('#n12', $bomiao.nextElementSibling).should.lengthOf(1);
      oc.getHierarchy().should.deep.equal(expectedHierarchy);
    });
  });

  describe('addSiblings()', function () {
    it('Just add sibling nodes', function () {
      const expectedHierarchy = cloneValue(hierarchy);
      const rootHierarchyElement = $laolao.closest('.hierarchy');
      const rootChildrenContainer = Array.from(rootHierarchyElement.children).find(function (childEl) {
        return childEl.classList && childEl.classList.contains('nodes');
      });

      expectedHierarchy.children.push({ id: 'n11' });

      oc.addSiblings($sumiao, [{'name': 'Li Xin', 'id': 'n11' }]);
      Array.from(rootChildrenContainer.children).filter(function (childEl) {
        return childEl.classList && childEl.classList.contains('hierarchy');
      }).should.lengthOf(4);
      should.exist(query('#n11', rootChildrenContainer));
      oc.getHierarchy().should.deep.equal(expectedHierarchy);
    });

    it('Add sibling nodes as well as parent node', function () {
      let hierarchySiblings;
      const expectedHierarchy = {
        id: 'n0',
        children: [{ id: 'n11' }, cloneValue(hierarchy)]
      };

      oc.addSiblings($laolao, { 'name': 'Lao Ye', 'id': 'n0', 'children': [{'name': 'Li Xin', 'id': 'n11' }] });
      siblingElements($laolao.closest('.nodes'), '.node').should.lengthOf(1);
      query('.node', oc.chart).should.equal(query('#n0'));
      hierarchySiblings = siblingElements($laolao.closest('.hierarchy'));
      hierarchySiblings.should.lengthOf(1);
      query('.node', hierarchySiblings[0]).id.should.equal('n11');
      oc.getHierarchy().should.deep.equal(expectedHierarchy);
    });
  });

  describe('removeNodes()', function () {
    it('Remove leaf node', function () {
      const expectedHierarchy = cloneValue(hierarchy);

      delete expectedHierarchy.children[1].children[0].children;

      oc.removeNodes($dandan);
      siblingElements($tiehua, '.nodes').should.lengthOf(0);
      should.not.exist(query('.bottomEdge', $tiehua));
      oc.getHierarchy().should.deep.equal(expectedHierarchy);
    });

    it('Remove parent node', function () {
      const siblingNodesElement = siblingElements($sumiao, '.nodes')[0];
      const expectedHierarchy = cloneValue(hierarchy);

      expectedHierarchy.children[1].children.splice(0, 1);

      oc.removeNodes($tiehua);
      Array.from(siblingNodesElement.children).filter(function (childEl) {
        return childEl.classList && childEl.classList.contains('hierarchy');
      }).should.lengthOf(2);
      should.not.exist(query('#n5'));
      should.not.exist(query('#n8'));
      oc.getHierarchy().should.deep.equal(expectedHierarchy);
    });

    it('Remove a root child node and preserve sibling order', function () {
      const expectedHierarchy = cloneValue(hierarchy);
      const rootHierarchyElement = $laolao.closest('.hierarchy');
      const rootChildrenContainer = Array.from(rootHierarchyElement.children).find(function (childEl) {
        return childEl.classList && childEl.classList.contains('nodes');
      });

      expectedHierarchy.children.splice(0, 1);

      oc.removeNodes($bomiao);

      should.not.exist(query('#n2'));
      oc.getHierarchy().should.deep.equal(expectedHierarchy);
      Array.from(query(':scope > .nodes', oc.chart).children).filter(function (childEl) {
        return childEl.classList && childEl.classList.contains('hierarchy');
      }).map(function (hierarchyEl) {
        return query('.node', hierarchyEl).id;
      }).should.deep.equal(['n1']);
      Array.from(rootChildrenContainer.children).filter(function (childEl) {
        return childEl.classList && childEl.classList.contains('hierarchy');
      }).map(function (hierarchyEl) {
        return query('.node', hierarchyEl).id;
      }).should.deep.equal(['n3', 'n4']);
    });

    it('Remove root node', function () {
      oc.removeNodes($laolao);
      $container.children.length.should.equal(0);
    });
  });

  describe('positioned sibling insertion', function () {
    for (const layout of [{}, { compact: true }, { verticalLevel: 2 }]) {
      it('keeps the anchor, batch order and subtree in ' + JSON.stringify(layout), function () {
        oc.init(layout);
        const anchor = document.getElementById('n3');
        const child = document.getElementById('n5');
        oc.addSiblings(anchor, [{ id: 'x' }, { id: 'y', children: [{ id: 'z' }] }], 'before');
        oc.addSiblings(anchor, [{ id: 'a' }, { id: 'b' }], 'after');
        oc.addSiblings(anchor, [{ id: 'c' }], 'after');
        document.getElementById('n5').should.equal(child);
        oc.getParent(document.getElementById('z')).id.should.equal('y');
        const expected = ['n2', 'x', 'y', 'n3', 'c', 'a', 'b', 'n4'];
        oc.getChildren(oc.getParent(anchor)).map(el => el.id).should.deep.equal(expected);
        oc.getFlatDatasource().filter(r => r.parent_id === 'n1').map(r => r.id).should.deep.equal(expected);
        oc.init();
        oc.getHierarchy(true).children.map(r => r.id).should.deep.equal(expected);
      });
    }

    it('inserts beside a whole family without separating spouses', function () {
      oc.init({ data: [[{ id: 'a' }, { id: 'b' }], [{ id: 'c' }]] });
      oc.addSiblings(document.getElementById('a'), [[{ id: 'x' }, { id: 'y' }]], 'after');
      queryAll('.node', oc.chart).map(n => n.id).should.deep.equal(['a', 'b', 'x', 'y', 'c']);
      oc.getHierarchy(true).map(group => group.map(r => r.id)).should.deep.equal([['a', 'b'], ['x', 'y'], ['c']]);
    });
  });

  describe('updateNode()', function () {
    it('edits mapped fields and exported metadata in place, even on a collapsed branch', function () {
      const rows = [
        { key: 0, parent_id: null, display: 'Lead', job: 'Engineer' },
        { key: 'a/b', parent_id: 0, display: 'Team' }
      ];
      oc.init({ data: rows, nodeId: 'key', nodeTitle: 'display', nodeContent: 'job', visibleLevel: 1 });
      const root = document.getElementById('0');
      const child = document.getElementById('a/b');
      const symbol = root.querySelector('.parentNodeSymbol');
      const badge = root.querySelector('.title').appendChild(document.createElement('span'));
      root.querySelector('.content').textContent = 'Unsaved DOM edit';
      oc.getHierarchy(true).job.should.equal('Engineer');
      root.focus();
      const control = root.querySelector('.bottomEdge');
      control.focus();
      const updates = { display: '<b>Taylor</b>', job: '', note: 'On call' };
      oc.updateNode(0, updates).should.equal(root);

      root.querySelector('.title').textContent.should.equal(updates.display);
      should.not.exist(root.querySelector('b'));
      root.querySelector('.content').textContent.should.equal('');
      root.querySelector('.parentNodeSymbol').should.equal(symbol);
      root.querySelector('.title span').should.equal(badge);
      document.activeElement.should.equal(control);
      document.getElementById('a/b').should.equal(child);
      should.exist(child.closest('.hidden'));
      oc.updateNode('a/b', { display: 'Platform' }).should.equal(child);
      oc.getHierarchy(true).should.include(updates);
      oc.getFlatDatasource().find(row => row.key === 0).should.include(updates);
      oc.getFlatDatasource().find(row => row.key === 'a/b').should.include({ display: 'Platform', parent_id: 0 });
      rows[0].display.should.equal('Lead');
      rows[1].display.should.equal('Team');
      oc.init();
      oc.getHierarchy(true).should.include(updates);
    });

    it('rerenders only the edited template, preserving compact descendants, custom DOM and listeners', function () {
      const template = sinon.spy(data => `<div class="label">${data.name}</div><small>${data.note || ''}</small>`);
      oc.init({ compact: true, nodeTemplate: template, createNode(node) {
        node.appendChild(document.createElement('button'));
      } });
      const root = query('#n1', oc.chart);
      const child = query('#n3', oc.chart);
      const sibling = query('#n2', oc.chart);
      oc.backToLooseHandler({ compactNode: root });
      const customButton = root.querySelector(':scope > button');
      const changed = sinon.spy();
      root.addEventListener('update.orgchart', changed);
      template.resetHistory();
      oc.updateNode('n1', { name: 'Taylor', note: 'New position' });
      template.should.have.been.calledOnce;
      root.querySelector(':scope > .label').textContent.should.equal('Taylor');
      root.querySelector(':scope > small').textContent.should.equal('New position');
      root.querySelector(':scope > button').should.equal(customButton);
      root.classList.contains('looseMode').should.equal(true);
      query('#n3', root).should.equal(child);
      query('#n2', root).should.equal(sibling);
      changed.should.have.been.calledOnce;
      changed.firstCall.args[0].detail.data.should.equal(getState(root, 'sourceData'));
      oc.getHierarchy(true).note.should.equal('New position');
    });

    it('scopes IDs to this chart and rejects a mixed structural patch without applying any fields', function () {
      const otherContainer = document.createElement('div');
      document.body.appendChild(otherContainer);
      const chart = new OrgChart(otherContainer, { nodeId: 'key', data: [[{ key: 'n1', name: 'One' }, { key: 'two', name: 'Two' }]] });
      const member = query('#n1', chart.chart);
      chart.updateNode('n1', { name: 'Edited' }).should.equal(member);
      chart.getHierarchy(true)[0][0].name.should.equal('Edited');
      chart.getFlatDatasource()[0].should.include({ key: 'n1', name: 'Edited', family_id: 'family-1' });
      oc.getHierarchy(true).name.should.equal('Lao Lao');
      for (const key of ['key', 'id', 'children', 'parent_id', 'compact', '__proto__']) {
        (() => chart.updateNode('n1', { name: 'Ignored', [key]: 'no' })).should.throw(TypeError);
      }
      chart.getHierarchy(true)[0][0].name.should.equal('Edited');
      should.equal(chart.updateNode('missing', { name: 'Ignored' }), null);
      (() => chart.updateNode('n1', null)).should.throw(TypeError);
      chart.destroy();
      should.equal(chart.updateNode('n1', { name: 'Ignored' }), null);
    });
  });

  describe('interaction flows', function () {
    it('routes content hover to its node without clearing controls on internal movement', function () {
      const node = query('#n3', oc.chart);
      const content = document.createElement('div');
      content.className = 'content';
      node.appendChild(content);
      content.dispatchEvent(new window.MouseEvent('mouseenter', { bubbles: true }));
      node.classList.contains('controls-active').should.equal(true);
      query('.bottomEdge', node).should.exist;
      content.dispatchEvent(new window.MouseEvent('mouseleave', { bubbles: true, relatedTarget: query('.title', node) }));
      node.classList.contains('controls-active').should.equal(true);
      content.dispatchEvent(new window.MouseEvent('mouseleave', { bubbles: true }));
      node.classList.contains('controls-active').should.equal(false);
    });

    ['topEdge', 'bottomEdge', 'leftEdge', 'rightEdge'].forEach(function (edgeClass) {
      it('removes controls on mouseleave after clicking ' + edgeClass, function () {
        [false, true].forEach(function (expanded) {
          dispatchNativeEvent($sumiao, 'mouseenter', { bubbles: false });
          const control = query('.' + edgeClass, $sumiao);
          control.focus();
          dispatchNativeEvent(control, 'click', { detail: 1 });

          document.activeElement.should.equal(control);
          $sumiao.classList.contains('focused').should.equal(true);
          dispatchNativeEvent($sumiao, 'mouseleave', { bubbles: false });

          $sumiao.classList.contains('controls-active').should.equal(false);
          queryAll('.edge', $sumiao).should.have.lengthOf(0);
          $sumiao.classList.contains('focused').should.equal(true);

          queryAll('.sliding', oc.chart).forEach(function (node) {
            dispatchNativeEvent(node, 'transitionend');
          });
          queryAll('.edge', $sumiao).should.have.lengthOf(0);
          const relation = edgeClass === 'topEdge' ? 'parent' : edgeClass === 'bottomEdge' ? 'children' : 'siblings';
          oc.getNodeState($sumiao, relation).visible.should.equal(expanded);
        });
      });
    });

    it('switches from pointer to keyboard without losing the focused control on mouseleave', function () {
      dispatchNativeEvent($sumiao, 'mouseenter', { bubbles: false });
      const control = query('.bottomEdge', $sumiao);
      control.focus();
      dispatchNativeEvent(control, 'click', { detail: 1 });
      control.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      dispatchNativeEvent($sumiao, 'mouseleave', { bubbles: false });
      document.activeElement.should.equal(control);

      $sumiao.focus();
      $sumiao.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      dispatchNativeEvent($sumiao, 'click');
      oc.refreshNodeControls($sumiao);
      dispatchNativeEvent($sumiao, 'mouseleave', { bubbles: false });
      queryAll('.edge', $sumiao).should.have.lengthOf(4);
      $sumiao.classList.contains('focused').should.equal(true);
      $sumiao.blur();
      queryAll('.edge', $sumiao).should.have.lengthOf(0);
    });

    it('keeps exported layout metadata synchronized after a deeper horizontal drop', async function () {
      const moved = query('#n5', oc.chart);
      const target = query('#n9', oc.chart);
      oc.filterAllowedDropNodes(moved);
      await oc.dropHandler({ dropZone: target });
      getState(moved, 'nodeData').level.should.equal(5);
      getState(query('#n8', oc.chart), 'nodeData').level.should.equal(6);
      getState(moved, 'nodeData').parentId.should.equal('n9');
      oc.getFlatDatasource().find(function (record) { return record.id === 'n5'; }).parent_id.should.equal('n9');
    });

    it('resolves all parents through an index without whole-chart queries', function () {
      const nodes = queryAll('.node', oc.chart);
      const querySpy = sinon.spy(oc.chart, 'querySelectorAll');
      try {
        nodes.slice(1).forEach(function (node) { should.exist(oc.getParent(node)); });
        querySpy.should.not.have.been.called;
      } finally {
        querySpy.restore();
      }
    });

    it('ignores bubbled and unrelated transitions and completes cancellation once', function () {
      const child = oc.getChildren($sumiao)[0];
      oc.hideChildren($sumiao);
      dispatchNativeEvent(query('.title', child), 'transitionend');
      dispatchEventWithProperties(child, 'transitionend', { propertyName: 'background-color' });
      child.classList.contains('sliding').should.be.true;
      child.closest('.nodes').classList.contains('hidden').should.be.false;
      dispatchEventWithProperties(child, 'transitioncancel', { propertyName: 'transform' });
      child.classList.contains('sliding').should.be.false;
      child.closest('.nodes').classList.contains('hidden').should.be.true;
      getState(oc.chart, 'pendingTransitions').size.should.equal(0);
    });

    it('finishes zero-duration transitions without browser events', async function () {
      const child = oc.getChildren($sumiao)[0];
      child.style.transitionDuration = '0s';
      oc.hideChildren($sumiao);
      await Promise.resolve();
      child.classList.contains('sliding').should.be.false;
      child.closest('.nodes').classList.contains('hidden').should.be.true;
      oc.showChildren($sumiao);
      await Promise.resolve();
      child.classList.contains('sliding').should.be.false;
      child.closest('.nodes').classList.contains('hidden').should.be.false;
    });

    it('cancels pending transition callbacks on destroy()', async function () {
      const child = oc.getChildren($sumiao)[0];
      child.style.transitionDuration = '0s';
      oc.hideChildren($sumiao);
      const finish = sinon.spy(oc, 'hideChildrenEnd');
      try {
        oc.destroy();
        await Promise.resolve();
        finish.should.not.have.been.called;
      } finally {
        finish.restore();
      }
    });

    it('dispatches hide/show children events through bottom-edge clicks', function () {
      dispatchNativeEvent($sumiao, 'mouseenter', { bubbles: false });
      const bottomEdge = query('.bottomEdge', $sumiao);
      const firstChildNode = siblingElements($sumiao, '.nodes')[0].querySelector('.node');
      const events = [];

      $sumiao.addEventListener('hide-children.orgchart', function (event) {
        events.push(event.type);
      });
      $sumiao.addEventListener('show-children.orgchart', function (event) {
        events.push(event.type);
      });

      dispatchNativeEvent(bottomEdge, 'click');
      dispatchNativeEvent(firstChildNode, 'transitionend');
      dispatchNativeEvent(bottomEdge, 'click');
      dispatchNativeEvent(firstChildNode, 'transitionend');

      events.should.deep.equal(['hide-children.orgchart', 'show-children.orgchart']);
    });

    it('dispatches hide/show siblings events through horizontal-edge clicks', function () {
      dispatchNativeEvent($sumiao, 'mouseenter', { bubbles: false });
      const leftEdge = query('.leftEdge', $sumiao);
      const firstSiblingNode = query('#n2');
      const events = [];

      $sumiao.addEventListener('hide-siblings.orgchart', function (event) {
        events.push(event.type);
      });
      $sumiao.addEventListener('show-siblings.orgchart', function (event) {
        events.push(event.type);
      });

      dispatchNativeEvent(leftEdge, 'click');
      dispatchNativeEvent(firstSiblingNode, 'transitionend');
      dispatchNativeEvent(leftEdge, 'click');
      dispatchNativeEvent(firstSiblingNode, 'transitionend');

      events.should.deep.equal(['hide-siblings.orgchart', 'show-siblings.orgchart']);
    });

    it('dispatches hide-parent and enters ancestor-collapsed state through top-edge click', function () {
      dispatchNativeEvent($heihei, 'mouseenter', { bubbles: false });
      const topEdge = query('.topEdge', $heihei);
      const hideSpy = sinon.spy();
      const currentHierarchy = $heihei.closest('.hierarchy');
      const leftSiblingHierarchy = currentHierarchy.previousElementSibling;
      const rightSiblingHierarchy = currentHierarchy.nextElementSibling;

      $heihei.addEventListener('hide-parent.orgchart', hideSpy);

      dispatchNativeEvent(topEdge, 'click');

      hideSpy.should.have.been.calledOnce;
      hideSpy.firstCall.args[0].type.should.equal('hide-parent.orgchart');
      currentHierarchy.classList.contains('isAncestorsCollapsed').should.be.true;
      currentHierarchy.classList.contains('isSiblingsCollapsed').should.be.true;
      leftSiblingHierarchy.classList.contains('isCollapsedSibling').should.be.true;
      rightSiblingHierarchy.classList.contains('isCollapsedSibling').should.be.true;
      $sumiao.classList.contains('sliding').should.be.true;
      $sumiao.classList.contains('slide-down').should.be.true;
      $laolao.classList.contains('sliding').should.be.true;
      $laolao.classList.contains('slide-down').should.be.true;

      dispatchNativeEvent($sumiao, 'transitionend');
      dispatchNativeEvent($laolao, 'transitionend');

      $sumiao.classList.contains('sliding').should.be.false;
      $laolao.classList.contains('sliding').should.be.false;
    });

    it('focuses the clicked node and clears focus when clicking chart background', function () {
      dispatchNativeEvent($sumiao, 'click');
      $sumiao.classList.contains('focused').should.be.true;

      dispatchNativeEvent($hongmiao, 'click');
      $sumiao.classList.contains('focused').should.be.false;
      $hongmiao.classList.contains('focused').should.be.true;

      dispatchNativeEvent(oc.chart, 'click');
      queryAll('.node.focused', oc.chart).should.have.lengthOf(0);
    });

    it('toggles children visibility through bottom-edge clicks and transition cleanup', function () {
      dispatchNativeEvent($sumiao, 'mouseenter', { bubbles: false });
      const childNodesContainer = siblingElements($sumiao, '.nodes')[0];
      const bottomEdge = query('.bottomEdge', $sumiao);
      const childHierarchies = Array.from(childNodesContainer.children).filter(function (childEl) {
        return childEl.classList && childEl.classList.contains('hierarchy');
      });
      const visibleChildNodes = childHierarchies.map(function (hierarchyEl) {
        return query('.node', hierarchyEl);
      });

      oc.getNodeState($sumiao, 'children').should.deep.equal({ exist: true, visible: true });

      dispatchNativeEvent(bottomEdge, 'click');
      childNodesContainer.classList.contains('hidden').should.be.false;
      childHierarchies.forEach(function (hierarchyEl) {
        hierarchyEl.classList.contains('isCollapsedDescendant').should.be.true;
      });
      visibleChildNodes.forEach(function (childNodeEl) {
        childNodeEl.classList.contains('sliding').should.be.true;
        childNodeEl.classList.contains('slide-up').should.be.true;
      });

      dispatchNativeEvent(visibleChildNodes[0], 'transitionend');
      childNodesContainer.classList.contains('hidden').should.be.true;
      oc.getNodeState($sumiao, 'children').should.deep.equal({ exist: true, visible: false });

      dispatchNativeEvent(bottomEdge, 'click');
      childNodesContainer.classList.contains('hidden').should.be.false;
      visibleChildNodes.forEach(function (childNodeEl) {
        childNodeEl.classList.contains('sliding').should.be.true;
        childNodeEl.classList.contains('slide-up').should.be.false;
      });

      dispatchNativeEvent(visibleChildNodes[0], 'transitionend');
      oc.getNodeState($sumiao, 'children').should.deep.equal({ exist: true, visible: true });
    });

    it('toggles sibling visibility through horizontal-edge clicks and transition cleanup', function () {
      dispatchNativeEvent($sumiao, 'mouseenter', { bubbles: false });
      const leftEdge = query('.leftEdge', $sumiao);
      const siblingHierarchies = Array.from($sumiao.closest('.hierarchy').parentElement.children).filter(function (childEl) {
        return childEl !== $sumiao.closest('.hierarchy') && childEl.classList.contains('hierarchy');
      });
      const siblingNodes = siblingHierarchies.map(function (hierarchyEl) {
        return query('.node', hierarchyEl);
      });

      oc.getNodeState($sumiao, 'siblings').should.deep.equal({ exist: true, visible: true });

      dispatchNativeEvent(leftEdge, 'click');
      siblingNodes.forEach(function (siblingNodeEl) {
        siblingNodeEl.classList.contains('sliding').should.be.true;
      });

      dispatchNativeEvent(siblingNodes[0], 'transitionend');
      siblingHierarchies.forEach(function (siblingHierarchyEl) {
        siblingHierarchyEl.classList.contains('hidden').should.be.true;
      });
      oc.getNodeState($sumiao, 'siblings').should.deep.equal({ exist: true, visible: false });

      dispatchNativeEvent(leftEdge, 'click');
      siblingHierarchies.forEach(function (siblingHierarchyEl) {
        siblingHierarchyEl.classList.contains('hidden').should.be.false;
      });
      siblingNodes.forEach(function (siblingNodeEl) {
        siblingNodeEl.classList.contains('sliding').should.be.true;
      });

      dispatchNativeEvent(siblingNodes[0], 'transitionend');
      oc.getNodeState($sumiao, 'siblings').should.deep.equal({ exist: true, visible: true });
    });

    it('restores all spouses in a sibling family after collapsing from Bo Miao', function () {
      const familyChart = new OrgChart({
        chartContainer: '#chart-container',
        data: [[
          { id: 'n11', name: 'Lao Ye' },
          {
            id: 'n12', name: 'Lao Lao', outsider: true,
            children: [
              [{ id: 'n13', name: 'Bo Miao' }],
              [
                {
                  id: 'n14', name: 'Su Miao',
                  children: [[{ id: 'n17', name: 'Child' }]]
                },
                { id: 'n15', name: 'Tie Hua', outsider: true }
              ],
              [{ id: 'n16', name: 'Hong Miao' }]
            ]
          }
        ]]
      });
      const nodeEl = query('#n13', familyChart.chart);
      const motherEl = query('#n14', familyChart.chart);
      const fatherEl = query('#n15', familyChart.chart);
      const childEl = query('#n17', familyChart.chart);
      dispatchNativeEvent(nodeEl, 'mouseenter', { bubbles: false });
      const edgeEl = query('.rightEdge', nodeEl);

      dispatchNativeEvent(edgeEl, 'click');
      dispatchNativeEvent(motherEl, 'transitionend');
      familyChart.getNodeState(motherEl).visible.should.be.false;
      familyChart.getNodeState(fatherEl).visible.should.be.false;

      dispatchNativeEvent(edgeEl, 'click');
      dispatchNativeEvent(motherEl, 'transitionend');
      [motherEl, fatherEl].forEach(function (spouseEl) {
        familyChart.getNodeState(spouseEl).visible.should.be.true;
        ['sliding', 'slide-up', 'slide-left', 'slide-right'].forEach(function (className) {
          spouseEl.classList.contains(className).should.be.false;
        });
      });
      familyChart.getNodeState(childEl).visible.should.be.false;

      dispatchNativeEvent(motherEl, 'mouseenter', { bubbles: false });
      dispatchNativeEvent(query('.bottomEdge', motherEl), 'click');
      dispatchNativeEvent(childEl, 'transitionend');
      familyChart.getNodeState(childEl).visible.should.be.true;
    });

    ['n11', 'n12'].forEach(function (ownerId) {
      it('shares the sole family child control without changing its owner ' + ownerId, function () {
        const familyChart = new OrgChart({
          chartContainer: '#chart-container',
          data: [[
            { id: 'n11', name: 'Lao Ye' },
            { id: 'n12', name: 'Lao Lao', outsider: true }
          ].map(function (member) {
            if (member.id === ownerId) {
              member.children = [[{ id: 'n13', name: 'Child' }]];
            }
            return member;
          })]
        });
        const ownerEl = query('#' + ownerId, familyChart.chart);
        const partnerEl = query(ownerId === 'n11' ? '#n12' : '#n11', familyChart.chart);
        const childEl = query('#n13', familyChart.chart);
        const hierarchy = cloneValue(familyChart.getHierarchy());
        const hideSpy = sinon.spy(familyChart, 'hideChildren');
        [ownerEl, partnerEl].forEach(function (nodeEl) {
          queryAll(':scope > .title .parentNodeSymbol', nodeEl).should.have.lengthOf(1);
        });
        queryAll('.parentNodeSymbol', childEl).should.have.lengthOf(0);
        dispatchNativeEvent(ownerEl, 'mouseenter', { bubbles: false });
        dispatchNativeEvent(partnerEl, 'mouseenter', { bubbles: false });
        const ownerButton = query('.bottomEdge', ownerEl);
        const partnerButton = query('.bottomEdge', partnerEl);
        should.exist(ownerButton);
        should.exist(partnerButton);

        dispatchNativeEvent(partnerButton, 'click');
        dispatchNativeEvent(ownerButton, 'click');
        hideSpy.should.have.been.calledOnce;
        dispatchNativeEvent(childEl, 'transitionend');
        familyChart.getNodeState(childEl).visible.should.be.false;
        [ownerButton, partnerButton].forEach(function (button) {
          button.classList.contains(familyChart.options.icons.collapseToDown).should.be.true;
          button.classList.contains(familyChart.options.icons.expandToUp).should.be.false;
        });
        [ownerEl, partnerEl].forEach(function (nodeEl) {
          queryAll(':scope > .title .parentNodeSymbol', nodeEl).should.have.lengthOf(1);
        });

        dispatchNativeEvent(ownerButton, 'click');
        dispatchNativeEvent(childEl, 'transitionend');
        familyChart.getNodeState(childEl).visible.should.be.true;
        [ownerButton, partnerButton].forEach(function (button) {
          button.classList.contains(familyChart.options.icons.expandToUp).should.be.true;
          button.classList.contains(familyChart.options.icons.collapseToDown).should.be.false;
        });
        familyChart.getChildren(partnerEl).should.have.lengthOf(0);
        familyChart.getParent(childEl).should.equal(ownerEl);
        familyChart.getHierarchy().should.deep.equal(hierarchy);
        familyChart.chart.querySelectorAll('#n13').length.should.equal(1);

        familyChart.refreshNodeControls(ownerEl);
        familyChart.refreshNodeControls(partnerEl);
        [ownerEl, partnerEl].forEach(function (nodeEl) {
          queryAll(':scope > .title .parentNodeSymbol', nodeEl).should.have.lengthOf(1);
        });
        familyChart.removeNodes(childEl);
        [query('#n11', familyChart.chart), query('#n12', familyChart.chart)].forEach(function (nodeEl) {
          queryAll(':scope > .title .parentNodeSymbol', nodeEl).should.have.lengthOf(0);
          should.not.exist(query(':scope > .bottomEdge', nodeEl));
        });
        familyChart.addChildren(query('#' + ownerId, familyChart.chart), [{ id: 'n14', name: 'New child' }]);
        [query('#n11', familyChart.chart), query('#n12', familyChart.chart)].forEach(function (nodeEl) {
          queryAll(':scope > .title .parentNodeSymbol', nodeEl).should.have.lengthOf(1);
        });
      });
    });

    ['n11', 'n12'].forEach(function (nodeId) {
      ['leftEdge', 'rightEdge'].forEach(function (edgeClass) {
        it('toggles family spouse visibility from ' + nodeId + ' through ' + edgeClass + ' clicks', function () {
          const familyChart = new OrgChart({
            chartContainer: '#chart-container',
            data: [[
              { id: 'n11', name: 'Lao Ye' },
              {
                id: 'n12', name: 'Lao Lao', outsider: true,
                children: [[{ id: 'n13', name: 'Child' }]]
              }
            ]]
          });
          const nodeEl = query('#' + nodeId, familyChart.chart);
          const spouseEl = query(nodeId === 'n11' ? '#n12' : '#n11', familyChart.chart);
          const childEl = query('#n13', familyChart.chart);
          dispatchNativeEvent(nodeEl, 'mouseenter', { bubbles: false });
          const edgeEl = query('.' + edgeClass, nodeEl);
          const hideSpy = sinon.spy(familyChart, 'hideSiblings');
          const showSpy = sinon.spy(familyChart, 'showSiblings');

          dispatchNativeEvent(edgeEl, 'click');
          spouseEl.classList.contains('sliding').should.be.true;
          dispatchNativeEvent(edgeEl, 'click');
          hideSpy.should.have.been.calledOnce;
          dispatchNativeEvent(spouseEl, 'transitionend');

          spouseEl.classList.contains('hidden').should.be.true;
          spouseEl.classList.contains('sliding').should.be.false;
          familyChart.getNodeState(nodeEl).visible.should.be.true;
          familyChart.getNodeState(childEl).visible.should.be.true;
          familyChart.getNodeState(nodeEl, 'siblings').visible.should.be.false;
          query('.leftEdge', nodeEl).classList.contains(familyChart.options.icons.collapseToLeft).should.be.true;
          query('.rightEdge', nodeEl).classList.contains(familyChart.options.icons.expandToRight).should.be.true;

          dispatchNativeEvent(edgeEl, 'click');
          spouseEl.classList.contains('hidden').should.be.false;
          spouseEl.classList.contains('sliding').should.be.true;
          dispatchNativeEvent(edgeEl, 'click');
          showSpy.should.have.been.calledOnce;
          dispatchNativeEvent(spouseEl, 'transitionend');

          spouseEl.classList.contains('sliding').should.be.false;
          familyChart.getNodeState(nodeEl, 'siblings').visible.should.be.true;
          query('.leftEdge', nodeEl).classList.contains(familyChart.options.icons.expandToRight).should.be.true;
          query('.rightEdge', nodeEl).classList.contains(familyChart.options.icons.collapseToLeft).should.be.true;
        });
      });
    });

    it('creates directional controls on hover and removes them on mouseleave', function () {
      queryAll('.edge', $sumiao).length.should.equal(0);
      dispatchNativeEvent($sumiao, 'mouseenter', { bubbles: false });
      const topEdge = query('.topEdge', $sumiao);
      const bottomEdge = query('.bottomEdge', $sumiao);
      const leftEdge = query('.leftEdge', $sumiao);
      const rightEdge = query('.rightEdge', $sumiao);

      topEdge.classList.contains(oc.options.icons.collapseToDown).should.be.true;
      bottomEdge.classList.contains(oc.options.icons.expandToUp).should.be.true;
      leftEdge.classList.contains(oc.options.icons.expandToRight).should.be.true;
      rightEdge.classList.contains(oc.options.icons.collapseToLeft).should.be.true;

      dispatchNativeEvent($sumiao, 'mouseleave', { bubbles: false });
      queryAll('.edge', $sumiao).length.should.equal(0);
      topEdge.isConnected.should.equal(false);
      bottomEdge.isConnected.should.equal(false);
      leftEdge.isConnected.should.equal(false);
      rightEdge.isConnected.should.equal(false);
    });
  });

  describe('query methods', function () {
    it('returns current parent, children, and siblings as native nodes', function () {
      oc.getParent($sumiao).should.equal($laolao);
      oc.getChildren($sumiao).map(function (nodeEl) { return nodeEl.id; }).should.deep.equal(['n5', 'n6', 'n7']);
      oc.getSiblings($sumiao).map(function (nodeEl) { return nodeEl.id; }).should.deep.equal(['n2', 'n4']);
    });

    it('updates relationship queries after tree mutations', function () {
      oc.addChildren($bomiao, [{ name: 'Li Xin', id: 'n11' }]);
      oc.addSiblings($sumiao, [{ name: 'Li Na', id: 'n12' }]);

      should.exist(query('#n11'));
      should.exist(query('#n12'));
      oc.getChildren($bomiao).map(function (nodeEl) { return nodeEl.id; }).should.deep.equal(['n11']);
      oc.getSiblings($sumiao).map(function (nodeEl) { return nodeEl.id; }).should.deep.equal(['n2', 'n4', 'n12']);
      oc.getParent(query('#n11')).should.equal($bomiao);
      oc.getParent(query('#n12')).should.equal($laolao);
    });
  });

  describe('runtime option flows', function () {
    it('rebuilds the rendered hierarchy through setOptions({ data })', function () {
      const replacementData = {
        id: 'r1',
        name: 'Replacement Root',
        children: [{ id: 'r2', name: 'Replacement Child' }]
      };
      const previousChart = oc.chart;

      oc.setOptions({ data: replacementData });

      oc.chart.should.not.equal(previousChart);
      should.not.exist(query('#n1', $container));
      query('#r1', oc.chart).querySelector('.title').textContent.should.equal('Replacement Root');
      oc.getChildren(query('#r1', oc.chart)).map(function (nodeEl) { return nodeEl.id; }).should.deep.equal(['r2']);
      oc.getHierarchy().should.deep.equal({ id: 'r1', children: [{ id: 'r2' }] });
    });

    it('moves the chart through the minimap viewport and cleans up when disabled', function () {
      const minimapChart = new OrgChart({
        chartContainer: '#chart-container',
        data: ds,
        minimap: true
      });
      const minimapElement = query('.orgchart-minimap', $container);
      const minimapStage = query('.orgchart-minimap-stage', minimapElement);
      const minimapViewport = query('.orgchart-minimap-viewport', minimapElement);
      const containerRectStub = sinon.stub(minimapChart.chartContainer, 'getBoundingClientRect').returns({
        left: 0, top: 0, right: 400, bottom: 240, width: 400, height: 240
      });
      const chartRectStub = sinon.stub(minimapChart.chart, 'getBoundingClientRect').returns({
        left: -100, top: -50, right: 900, bottom: 550, width: 1000, height: 600
      });
      const stageRectStub = sinon.stub(minimapStage, 'getBoundingClientRect').returns({
        left: 0, top: 0, right: 180, bottom: 104, width: 180, height: 104
      });
      const viewportRectStub = sinon.stub(minimapViewport, 'getBoundingClientRect').returns({
        left: 20, top: 10, right: 89, bottom: 52, width: 69, height: 42
      });

      Object.defineProperty(minimapStage, 'clientWidth', { configurable: true, value: 180 });
      Object.defineProperty(minimapStage, 'clientHeight', { configurable: true, value: 104 });
      minimapChart.updateMinimap(true);

      dispatchEventWithProperties(minimapViewport, 'mousedown', {
        clientX: 20,
        clientY: 10,
        preventDefault: function () {}
      });
      dispatchEventWithProperties(document, 'mousemove', { clientX: 40, clientY: 30 });
      dispatchNativeEvent(document, 'mouseup');

      minimapChart.chart.style.transform.should.not.equal('');
      should.equal(getState(minimapChart.chart, 'minimapDragState'), null);

      minimapChart.setOptions('minimap', false);

      should.not.exist(query('.orgchart-minimap', $container));
      $container.style.position.should.equal('');
      containerRectStub.restore();
      chartRectStub.restore();
      stageRectStub.restore();
      viewportRectStub.restore();
    });
  });

  describe('hybrid vertical flows', function () {
    it('expands and collapses vertical descendants through toggle button clicks', function () {
      let hybridChart;
      let hybridSumiao;
      let toggleBtn;
      let descendantsWrapper;
      let childNodes;

      $container.innerHTML = '';
      hybridChart = new OrgChart({
        chartContainer: '#chart-container',
        data: {
          id: 'n1',
          name: 'Lao Lao',
          children: [
            { id: 'n2', name: 'Bo Miao' },
            {
              id: 'n3',
              name: 'Su Miao',
              children: [
                { id: 'n5', name: 'Tie Hua' },
                { id: 'n6', name: 'Hei Hei' }
              ]
            }
          ]
        },
        verticalLevel: 2,
        visibleLevel: 2
      });
      hybridSumiao = query('#n3', hybridChart.chart);
      dispatchNativeEvent(hybridSumiao, 'mouseenter', { bubbles: false });
      toggleBtn = query('.toggleBtn', hybridSumiao);
      descendantsWrapper = siblingElements(hybridSumiao, '.nodes')[0];
      childNodes = Array.from(descendantsWrapper.children).filter(function (childEl) {
        return childEl.classList && childEl.classList.contains('hierarchy');
      }).map(function (hierarchyEl) {
        return query('.node', hierarchyEl);
      });

      should.exist(toggleBtn);
      descendantsWrapper.classList.contains('hidden').should.be.true;
      childNodes.forEach(function (childNodeEl) {
        childNodeEl.classList.contains('slide-up').should.be.true;
      });

      dispatchNativeEvent(toggleBtn, 'click');
      descendantsWrapper.classList.contains('hidden').should.be.false;
      childNodes.forEach(function (childNodeEl) {
        childNodeEl.classList.contains('sliding').should.be.true;
        childNodeEl.classList.contains('slide-up').should.be.false;
      });

      dispatchNativeEvent(childNodes[0], 'transitionend');
      childNodes.forEach(function (childNodeEl) {
        childNodeEl.classList.contains('sliding').should.be.false;
      });

      dispatchNativeEvent(toggleBtn, 'click');
      descendantsWrapper.classList.contains('hidden').should.be.false;
      childNodes.forEach(function (childNodeEl) {
        childNodeEl.classList.contains('sliding').should.be.true;
        childNodeEl.classList.contains('slide-up').should.be.true;
      });

      dispatchNativeEvent(childNodes[0], 'transitionend');
      descendantsWrapper.classList.contains('hidden').should.be.true;
      childNodes.forEach(function (childNodeEl) {
        childNodeEl.classList.contains('sliding').should.be.false;
      });
    });
  });

  describe('drag and drop flows', function () {
    it('filters allowed drop zones through the public dropCriteria option', function () {
      const draggableChart = new OrgChart({
        chartContainer: '#chart-container',
        data: ds,
        draggable: true,
        dropCriteria: function (draggedNode, draggedParentNode, dropNode) {
          return draggedNode.id === 'n2' && draggedParentNode.id === 'n1' && dropNode.id === 'n4';
        }
      });
      const draggableBomiao = query('#n2', draggableChart.chart);

      dispatchEventWithProperties(draggableBomiao, 'dragstart', {
        dataTransfer: {
          setData: function () {}
        }
      });

      queryAll('.allowedDrop', draggableChart.chart).map(function (nodeEl) {
        return nodeEl.id;
      }).should.deep.equal(['n4']);

      dispatchNativeEvent(draggableBomiao, 'dragend');
      queryAll('.allowedDrop', draggableChart.chart).should.have.lengthOf(0);
    });

    it('dispatches otherdropped for an external dragged item', async function () {
      const draggableChart = new OrgChart({
        chartContainer: '#chart-container',
        data: ds,
        draggable: true
      });
      const draggableBomiao = query('#n2', draggableChart.chart);
      const foreignItem = document.createElement('div');
      const dropSpy = sinon.spy();

      foreignItem.className = 'foreign-item';
      draggableChart.chart.addEventListener('otherdropped.orgchart', dropSpy);

      dispatchEventWithProperties(draggableBomiao, 'dragstart', {
        dataTransfer: {
          setData: function () {}
        }
      });
      setState(draggableChart.chart, 'dragged', foreignItem);

      await draggableChart.dropHandler({
        dropZone: draggableBomiao,
        originalEvent: {
          currentTarget: draggableBomiao
        }
      });

      dropSpy.should.have.been.calledOnce;
      dropSpy.firstCall.args[0].type.should.equal('otherdropped.orgchart');
      dropSpy.firstCall.args[0].detail.draggedItem.should.equal(foreignItem);
      dropSpy.firstCall.args[0].detail.dropZone.should.equal(draggableBomiao);
    });

    it('marks allowed drop zones on native dragstart and clears them on dragend', function () {
      const draggableChart = new OrgChart({
        chartContainer: '#chart-container',
        data: ds,
        draggable: true
      });
      const draggableBomiao = query('#n2', draggableChart.chart);
      const draggableHongmiao = query('#n4', draggableChart.chart);

      dispatchEventWithProperties(draggableBomiao, 'dragstart', {
        dataTransfer: {
          setData: function () {}
        }
      });

      draggableHongmiao.classList.contains('allowedDrop').should.be.true;
      queryAll('.allowedDrop', draggableChart.chart).length.should.be.above(0);

      dispatchNativeEvent(draggableBomiao, 'dragend');

      queryAll('.allowedDrop', draggableChart.chart).should.have.lengthOf(0);
    });

    it('dispatches nodedrop and moves the dragged node through native drag/drop events', async function () {
      const draggableChart = new OrgChart({
        chartContainer: '#chart-container',
        data: ds,
        draggable: true
      });
      const draggableBomiao = query('#n2', draggableChart.chart);
      const draggableHongmiao = query('#n4', draggableChart.chart);
      const rootChildrenContainer = siblingElements(query('#n1', draggableChart.chart), '.nodes')[0];
      const dropSpy = sinon.spy();

      draggableChart.chart.addEventListener('nodedrop.orgchart', dropSpy);

      dispatchEventWithProperties(draggableBomiao, 'dragstart', {
        dataTransfer: {
          setData: function () {}
        }
      });
      draggableHongmiao.classList.add('allowedDrop');

      await draggableChart.dropHandler({
        dropZone: draggableHongmiao,
        originalEvent: {
          currentTarget: draggableHongmiao
        }
      });

      dropSpy.should.have.been.calledOnce;
      dropSpy.firstCall.args[0].type.should.equal('nodedrop.orgchart');
      dropSpy.firstCall.args[0].detail.draggedNode.should.equal(draggableBomiao);
      dropSpy.firstCall.args[0].detail.dropZone.should.equal(draggableHongmiao);
      queryAll('#n2', siblingElements(draggableHongmiao, '.nodes')[0]).should.have.lengthOf(1);
      Array.from(rootChildrenContainer.children).filter(function (childEl) {
        return childEl.classList && childEl.classList.contains('hierarchy');
      }).map(function (hierarchyEl) {
        return query('.node', hierarchyEl).id;
      }).should.deep.equal(['n3', 'n4']);
    });

    it('adds a vertical toggle when hybrid drag and drop gives a leaf node children', async function () {
      const hybridData = {
        id: 'n1',
        name: 'Root',
        children: [
          {
            id: 'n2',
            name: 'Source Parent',
            children: [{ id: 'n3', name: 'Dragged Node' }]
          },
          { id: 'n4', name: 'Drop Node' }
        ]
      };
      const hybridChart = new OrgChart({
        chartContainer: '#chart-container',
        data: hybridData,
        draggable: true,
        verticalLevel: 2
      });
      const draggedNode = query('#n3', hybridChart.chart);
      const dropNode = query('#n4', hybridChart.chart);

      setState(hybridChart.chart, 'dragged', draggedNode);
      dropNode.classList.add('allowedDrop');
      await hybridChart.dropHandler({
        dropZone: dropNode,
        originalEvent: { currentTarget: dropNode }
      });

      const updatedDropNode = query('#n4', hybridChart.chart);
      should.not.exist(updatedDropNode.querySelector(':scope > .toggleBtn'));
      dispatchNativeEvent(updatedDropNode, 'mouseenter', { bubbles: false });
      should.exist(updatedDropNode.querySelector(':scope > .toggleBtn'));
      query('#n3', hybridChart.chart).closest('.hierarchy').parentElement.previousElementSibling.id.should.equal('n4');
    });

    it('moves a subtree to a hybrid leaf with a custom nodeId and preserves its data references', async function () {
      const movedData = { key: 'moved', name: 'Moved', children: [{ key: 'child', name: 'Child' }] };
      const sourceParent = { key: 'source', name: 'Source', children: [movedData] };
      const targetData = { key: 'target', name: 'Target', hybrid: true };
      const chart = new OrgChart({
        chartContainer: '#chart-container',
        nodeId: 'key',
        data: { key: 'root', name: 'Root', children: [sourceParent, targetData] },
        draggable: true
      });

      const internalMoved = getState(query('#moved', chart.chart), 'sourceData');
      const internalSource = getState(query('#source', chart.chart), 'sourceData');
      const internalTarget = getState(query('#target', chart.chart), 'sourceData');
      setState(chart.chart, 'dragged', query('#moved', chart.chart));
      const dropNode = query('#target', chart.chart);
      dropNode.classList.add('allowedDrop');
      await chart.dropHandler({ dropZone: dropNode });

      should.not.exist(internalSource.children);
      internalTarget.children.should.have.lengthOf(1);
      internalTarget.children[0].should.equal(internalMoved);
      getState(query('#moved', chart.chart), 'sourceData').should.equal(internalMoved);
      sourceParent.children[0].should.equal(movedData);
      should.not.exist(targetData.children);
      chart.getParent(query('#moved', chart.chart)).id.should.equal('target');
      chart.getParent(query('#child', chart.chart)).id.should.equal('moved');
      dispatchNativeEvent(query('#target', chart.chart), 'mouseenter', { bubbles: false });
      should.exist(query('#target > .bottomEdge', chart.chart));
      query('#moved', chart.chart).closest('.nodes').classList.contains('vertical').should.be.true;

      setState(chart.chart, 'dragged', query('#moved', chart.chart));
      const returnNode = query('#source', chart.chart);
      returnNode.classList.add('allowedDrop');
      await chart.dropHandler({ dropZone: returnNode });

      should.not.exist(internalTarget.children);
      internalSource.children[0].should.equal(internalMoved);
      chart.getParent(query('#moved', chart.chart)).id.should.equal('source');
      queryAll('#child', chart.chart).should.have.lengthOf(1);
    });
  });

  describe('compact mode flows', function () {
    it('toggles loose and compact modes through compact-node controls', function () {
      let compactChart;
      let compactNode;
      let backToLooseSymbol;
      let backToCompactSymbol;

      $container.innerHTML = '';
      compactChart = new OrgChart({
        chartContainer: '#chart-container',
        data: {
          id: 'n1',
          name: 'Lao Lao',
          children: [
            {
              id: 'n2',
              name: 'Bo Miao',
              compact: true,
              children: [
                { id: 'n3', name: 'Su Miao' },
                { id: 'n4', name: 'Hong Miao' }
              ]
            }
          ]
        }
      });
      compactNode = query('#n2', compactChart.chart);
      dispatchNativeEvent(compactNode, 'mouseenter', { bubbles: false });
      backToLooseSymbol = query('.backToLooseSymbol', compactNode);
      backToCompactSymbol = query('.backToCompactSymbol', compactNode);

      should.exist(backToLooseSymbol);
      should.exist(backToCompactSymbol);
      compactNode.classList.contains('looseMode').should.be.false;
      backToCompactSymbol.classList.contains('hidden').should.be.true;

      dispatchNativeEvent(backToLooseSymbol, 'click');

      compactNode.classList.contains('looseMode').should.be.true;
      backToLooseSymbol.classList.contains('hidden').should.be.true;
      backToCompactSymbol.classList.contains('hidden').should.be.false;

      dispatchNativeEvent(backToCompactSymbol, 'click');

      compactNode.classList.contains('looseMode').should.be.false;
      backToLooseSymbol.classList.contains('hidden').should.be.false;
      backToCompactSymbol.classList.contains('hidden').should.be.true;
    });
  });

  describe('export flows', function () {
    it('invokes export() through the rendered export button click', function () {
      let exportChart;
      let exportButton;
      let exportStub;

      $container.innerHTML = '';
      Array.from(document.querySelectorAll('.oc-export-btn')).forEach(function (buttonEl) {
        buttonEl.remove();
      });
      exportChart = new OrgChart({
        chartContainer: '#chart-container',
        data: ds,
        exportButton: true
      });
      exportButton = document.querySelector('.oc-export-btn');
      exportStub = sinon.stub(exportChart, 'export');

      should.exist(exportButton);

      dispatchNativeEvent(exportButton, 'click');

      exportStub.should.have.been.calledOnce;
      exportButton.remove();
      exportStub.restore();
    });
  });

  describe('pan and zoom binding flows', function () {
    it('pans through native mousedown, mousemove, and mouseup bindings', function () {
      let panChart;
      let moveEvent;

      $container.innerHTML = '';
      panChart = new OrgChart({
        chartContainer: '#chart-container',
        data: ds,
        pan: true
      });

      dispatchEventWithProperties(panChart.chart, 'mousedown', {
        target: panChart.chart,
        pageX: 10,
        pageY: 20
      });

      getState(panChart.chart, 'panning').should.equal(true);
      moveEvent = new window.Event('mousemove', { bubbles: true });
      Object.defineProperty(moveEvent, 'pageX', { configurable: true, value: 30 });
      Object.defineProperty(moveEvent, 'pageY', { configurable: true, value: 45 });
      panChart.chart.dispatchEvent(moveEvent);
      panChart.chart.style.transform.should.equal('matrix(1, 0, 0, 1, 20, 25)');

      dispatchNativeEvent(document, 'mouseup');

      getState(panChart.chart, 'panning').should.equal(false);
      panChart.chart.style.cursor.should.equal('default');
    });

    it('zooms through the bound wheel listener on the chart container', function () {
      let zoomChart;

      $container.innerHTML = '';
      zoomChart = new OrgChart({
        chartContainer: '#chart-container',
        data: ds,
        zoom: true
      });
      zoomChart.chart.getBoundingClientRect = function () {
        return { left: 0, top: 0 };
      };
      zoomChart.chartContainer.getBoundingClientRect = function () {
        return {
          left: 0,
          top: 0,
          right: 200,
          bottom: 100,
          width: 200,
          height: 100
        };
      };

      dispatchEventWithProperties(zoomChart.chartContainer, 'wheel', {
        deltaY: -1,
        clientX: 60,
        clientY: 45,
        preventDefault: function () {}
      });

      zoomChart.chart.style.transform.should.equal('matrix(1.2, 0, 0, 1.2, -12, -9)');
    });

    it('pinch-zooms through bound touchstart, touchmove, and touchend listeners', function () {
      let zoomChart;

      $container.innerHTML = '';
      zoomChart = new OrgChart({
        chartContainer: '#chart-container',
        data: ds,
        zoom: true
      });
      zoomChart.chart.getBoundingClientRect = function () {
        return { left: 0, top: 0 };
      };
      zoomChart.chartContainer.getBoundingClientRect = function () {
        return {
          left: 0,
          top: 0,
          right: 200,
          bottom: 100,
          width: 200,
          height: 100
        };
      };

      dispatchEventWithProperties(zoomChart.chartContainer, 'touchstart', {
        touches: [
          { clientX: 40, clientY: 40 },
          { clientX: 80, clientY: 40 }
        ]
      });
      dispatchEventWithProperties(document, 'touchmove', {
        touches: [
          { clientX: 30, clientY: 40 },
          { clientX: 90, clientY: 40 }
        ]
      });
      dispatchNativeEvent(document, 'touchend');

      zoomChart.chart.style.transform.should.equal('matrix(1.2, 0, 0, 1.2, -12, -8)');
    });

    it('toggles pan bindings through setOptions()', function () {
      let panChart;

      $container.innerHTML = '';
      panChart = new OrgChart({
        chartContainer: '#chart-container',
        data: ds
      });
      setState(panChart.chart, 'panning', false);

      dispatchEventWithProperties(panChart.chart, 'mousedown', {
        target: panChart.chart,
        pageX: 10,
        pageY: 20
      });
      getState(panChart.chart, 'panning').should.equal(false);

      panChart.setOptions({ pan: true });
      dispatchEventWithProperties(panChart.chart, 'mousedown', {
        target: panChart.chart,
        pageX: 10,
        pageY: 20
      });
      getState(panChart.chart, 'panning').should.equal(true);

      dispatchNativeEvent(document, 'mouseup');
      panChart.setOptions({ pan: false });
      setState(panChart.chart, 'panning', false);

      dispatchEventWithProperties(panChart.chart, 'mousedown', {
        target: panChart.chart,
        pageX: 30,
        pageY: 40
      });
      getState(panChart.chart, 'panning').should.equal(false);
    });

    it('toggles zoom bindings through setOptions()', function () {
      let zoomChart;

      $container.innerHTML = '';
      zoomChart = new OrgChart({
        chartContainer: '#chart-container',
        data: ds
      });
      zoomChart.chart.getBoundingClientRect = function () {
        return { left: 0, top: 0 };
      };
      zoomChart.chartContainer.getBoundingClientRect = function () {
        return {
          left: 0,
          top: 0,
          right: 200,
          bottom: 100,
          width: 200,
          height: 100
        };
      };

      dispatchEventWithProperties(zoomChart.chartContainer, 'wheel', {
        deltaY: -1,
        clientX: 60,
        clientY: 45,
        preventDefault: function () {}
      });
      zoomChart.chart.style.transform.should.equal('');

      zoomChart.setOptions({ zoom: true });
      dispatchEventWithProperties(zoomChart.chartContainer, 'wheel', {
        deltaY: -1,
        clientX: 60,
        clientY: 45,
        preventDefault: function () {}
      });
      zoomChart.chart.style.transform.should.equal('matrix(1.2, 0, 0, 1.2, -12, -9)');

      zoomChart.setOptions({ zoom: false });
      zoomChart.chart.style.transform = 'none';
      dispatchEventWithProperties(zoomChart.chartContainer, 'wheel', {
        deltaY: -1,
        clientX: 60,
        clientY: 45,
        preventDefault: function () {}
      });
      zoomChart.chart.style.transform.should.equal('none');
    });
  });
});
