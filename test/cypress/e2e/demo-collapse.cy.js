const controls = '.edge, .toggleBtn, .backToCompactSymbol, .backToLooseSymbol';

function hover(node) {
  node.dispatchEvent(new node.ownerDocument.defaultView.MouseEvent('mouseenter'));
}

function leave(node) {
  node.dispatchEvent(new node.ownerDocument.defaultView.MouseEvent('mouseleave'));
}

function sampleClick(node, selector, expanded, key) {
  return cy.then(() => {
    hover(node);
    const button = node.querySelector(':scope > ' + selector);
    const chart = node.closest('.orgchart');
    const win = node.ownerDocument.defaultView;
    let sampled = false;
    let activeAnimations = [];
    button.addEventListener('click', () => {
      const moving = Array.from(chart.querySelectorAll('.node.sliding'));
      expect(moving.length, 'animated nodes').to.be.greaterThan(0);
      moving.forEach((element) => { win.getComputedStyle(element).opacity; });
      const animations = chart.getAnimations({ subtree: true }).filter((animation) =>
        ['opacity', 'transform'].includes(animation.transitionProperty));
      const opacity = animations.find((animation) => animation.effect.target === moving[0]
        && animation.transitionProperty === 'opacity');
      expect(opacity, 'real CSS opacity transition').to.exist;
      expect(animations.some((animation) => animation.effect.target === moving[0]
        && animation.transitionProperty === 'transform'), 'real CSS movement transition').to.equal(true);
      animations.forEach((animation) => animation.pause());
      activeAnimations = animations;
      try {
        const duration = opacity.effect.getComputedTiming().duration;
        const samples = [0.25, 0.75].map((progress) => {
          animations.forEach((animation) => { animation.currentTime = duration * progress; });
          const style = win.getComputedStyle(moving[0]);
          expect(Number(style.opacity), 'intermediate opacity').to.be.greaterThan(0).and.lessThan(1);
          expect(style.transform, 'intermediate movement').not.to.equal('none');
          return { opacity: Number(style.opacity), transform: style.transform };
        });
        expect(samples[0].opacity, 'opacity changes across frames').not.to.equal(samples[1].opacity);
        expect(samples[0].transform, 'position changes across frames').not.to.equal(samples[1].transform);
        if (expanded !== undefined) {
          expect(samples[1].opacity > samples[0].opacity, 'animation follows the requested direction').to.equal(expanded);
        }
        const before = moving.map((element) => element.className);
        button.click();
        expect(moving.map((element) => element.className), 'repeat click cannot reverse an active transition')
          .to.deep.equal(before);
        sampled = true;
      } catch (error) {
        animations.forEach((animation) => animation.finish());
        throw error;
      }
    }, { once: true });
    const control = cy.wrap(Cypress.$(button), { log: false }).should('be.visible');
    const activate = key ? control.focus().trigger('keydown', { key }) : control.click();
    return activate.then(() => {
      expect(sampled, 'animation was sampled on click').to.equal(true);
      leave(node);
      if (key) {
        expect(node.ownerDocument.activeElement, 'keyboard focus survives mouseleave').to.equal(button);
        button.blur();
      }
      expect(node.querySelector(':scope > .edge, :scope > .toggleBtn'), 'controls leave during animation').to.equal(null);
      hover(node);
      activeAnimations.forEach((animation) => animation.finish());
      cy.get('#chart-container .sliding', { log: false }).should('not.exist');
    });
  });
}

function visible(node) {
  return !!node && !node.closest('.hidden') && node.getBoundingClientRect().width > 0;
}

function childLayer(node) {
  if (node.nextElementSibling && node.nextElementSibling.matches('.nodes')) {
    return node.nextElementSibling;
  }
  return node.parentElement.querySelector(':scope > .nodes');
}

function relatedNodes(node, selector, directional) {
  const hierarchy = node.parentElement;
  if (selector === '.topEdge') {
    const layer = hierarchy.parentElement;
    const parent = layer.matches('.nodes') ? layer.previousElementSibling : null;
    return parent && parent.matches('.node') ? [parent] : [];
  }
  if (selector === '.bottomEdge' || selector === '.toggleBtn') {
    const layer = childLayer(node);
    return layer ? Array.from(layer.children).flatMap((element) =>
      Array.from(element.children).filter((child) => child.matches('.node'))) : [];
  }
  const hierarchies = Array.from(hierarchy.parentElement.children).filter((element) => element.matches('.hierarchy'));
  const index = hierarchies.indexOf(hierarchy);
  const siblings = directional ? hierarchies.filter((element, siblingIndex) =>
    selector === '.leftEdge' ? siblingIndex < index : siblingIndex > index)
    : hierarchies.filter((element) => element !== hierarchy);
  return siblings.flatMap((element) => Array.from(element.children).filter((child) => child.matches('.node')))
    .concat(directional ? [] : Array.from(hierarchy.children).filter((element) => element.matches('.node') && element !== node));
}

function iconNames(page) {
  const custom = ['custom-icons.html', 'options-horizontal-template.html'].includes(page);
  return custom
    ? { up: 'fa-angles-up', down: 'fa-angles-down', left: 'fa-angles-left', right: 'fa-angles-right', open: 'fa-circle-minus', closed: 'fa-circle-plus' }
    : { up: 'oci-chevron-up', down: 'oci-chevron-down', left: 'oci-chevron-left', right: 'oci-chevron-right', open: 'oci-minus-square', closed: 'oci-plus-square' };
}

function assertArrow(node, selector, expanded, page) {
  const icons = iconNames(page);
  const pair = selector === '.topEdge' ? [icons.down, icons.up]
    : selector === '.bottomEdge' ? [icons.up, icons.down]
    : selector === '.toggleBtn' ? [icons.open, icons.closed]
    : selector === '.leftEdge' ? [icons.right, icons.left] : [icons.left, icons.right];
  cy.wrap(Cypress.$(node), { log: false }).children(selector).should('have.class', pair[expanded ? 0 : 1])
    .and('not.have.class', pair[expanded ? 1 : 0]);
}

function assertSettled(node, targets, expanded) {
  cy.wrap(Cypress.$(node), { log: false }).should(($node) => {
    expect(visible($node[0]), 'controlling node remains visible').to.equal(true);
    const failures = [];
    targets.forEach((target) => {
      const label = target.id || target.querySelector(':scope > .title')?.textContent;
      if (visible(target) !== expanded) { failures.push(label + ': visibility'); }
      if (target.classList.contains('sliding')) { failures.push(label + ': transition cleanup'); }
      if (expanded) {
        const style = target.ownerDocument.defaultView.getComputedStyle(target);
        if (style.opacity !== '1') { failures.push(label + ': opacity ' + style.opacity); }
        if (style.transform !== 'none') { failures.push(label + ': transform ' + style.transform); }
        if (target.matches('.slide-up, .slide-down, .slide-left, .slide-right')) { failures.push(label + ': stale slide class'); }
      }
    });
    expect(failures, 'all ' + targets.length + ' related nodes have the correct settled state').to.deep.equal([]);
  });
}

const allPages = Cypress.expose('chartDemoPages');
const pagePattern = Cypress.expose('collapsePagePattern');
const pages = allPages.filter((page) => !pagePattern || new RegExp(pagePattern).test(page));

function checkReviewLabels() {
  const luminance = rgb => {
    const [r, g, b] = rgb.match(/\d+/g).map(channel => {
      const value = Number(channel) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  cy.get('.chart-scroll .node .title, .chart-scroll .node .content').each($field => {
    const text = $field.find('a').length ? $field.find('a') : $field;
    const foreground = luminance(text.css('color'));
    const background = luminance($field.css('background-color'));
    const ratio = (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
    expect(ratio, $field.text() + ' contrast').to.be.at.least(4.5);
    expect($field[0].scrollWidth, $field.text() + ' width').to.be.at.most($field[0].clientWidth);
  });
}
const directionalPages = ['toggle-sibs-resp.html', 'options-horizontal-template.html', 'options-hybrid-navigation.html'];

if (pages.includes('reorg-timeline.html')) describe('Local snapshot review', () => {
  const file = (id, graph) => cy.get('#' + id).selectFile({
    contents: Cypress.Buffer.from(JSON.stringify(graph)), fileName: id + '.json', mimeType: 'application/json'
  });
  const compare = () => cy.contains('button', 'Compare snapshots').click();
  beforeEach(() => cy.visit('demo/review/snapshots.html'));

  it('scopes the map and duty table to one team across both snapshots', () => {
    cy.viewport(390, 844);
    const shared = [{ id: 'ops', name: 'Programs' }, { id: 'a', name: 'Product' }, { id: 'b', name: 'Design' }];
    file('before', { nodes: [...shared, { id: 't', name: 'Studio' }, { id: 'old', name: 'Archive' }],
      edges: [{ from: 'a', to: 't', kind: 'Line' }, { from: 'ops', to: 't', kind: 'Backup' }, { from: 'a', to: 'old' }] });
    file('after', { nodes: [...shared, { id: 't', name: 'Design Studio' }, { id: 'new', name: 'Lab' }],
      edges: [{ from: 'b', to: 't', kind: 'Line' }, { from: 'ops', to: 't', kind: 'Owner' }] });
    compare();
    cy.get('#scope').select('t');
    cy.get('#team-history').should('contain.text', 'Studio → Design Studio');
    cy.get('#team-managers li').should('have.length', 3);
    cy.contains('#team-lines tr', 'Programs').should('contain.text', 'Duty changed').and('contain.text', 'Backup').and('contain.text', 'Owner');
    cy.contains('#team-managers li', 'Product').should('contain.text', 'Ended');
    cy.contains('#team-managers li', 'Design').should('contain.text', 'Started');
    cy.get('#org-review').should('not.be.visible');
    cy.get('#scope').select('old');
    cy.get('#team-history').should('contain.text', 'removed');
    cy.get('#team-lines tr').should('have.length', 1).and('contain.text', 'Ended');
    cy.get('#scope').select('new');
    cy.get('#team-history').should('contain.text', 'added');
    cy.get('#team-empty').should('be.visible');
    cy.get('#team-managers li, #team-lines tr').should('not.exist');
    cy.get('#scope').select('Entire organization');
    cy.get('#team-review').should('not.be.visible');
    cy.get('#roster').should('be.visible').and('contain.text', 'Archive');
  });

  it('distinguishes renamed units, changed duties, reversed lines and unchanged lines by ID', () => {
    const nodes = [1, 2, 3, 4].map(id => ({ id, name: 'Team ' + id }));
    file('before', { nodes, edges: [{ from: 1, to: 2 }, { from: 1, to: 3, kind: 'backup' }, { from: 2, to: 3 }] });
    file('after', {
      nodes: [{ id: '1', name: 'One' }, nodes[1], nodes[2], { id: 'new', name: 'Team 4' }],
      edges: [{ from: 2, to: '1' }, { from: '1', to: 3, kind: 'owner' }, { from: 2, to: 3 }]
    });
    compare();
    cy.get('#summary').should('have.text', '3 roster changes. Reporting lines: 1 ended, 1 started, 1 changed duty, 1 continuing.');
    cy.contains('#lines tr', 'Duty changed').should('contain.text', 'backup → owner');
    cy.contains('#roster tr', 'Renamed').should('contain.text', 'Team 1').and('contain.text', 'One');
    cy.contains('#roster tr', 'Removed').should('contain.text', 'Team 4');
    cy.contains('#roster tr', 'Added').should('contain.text', 'Team 4');
    cy.get('#baseline-chart path[data-from="baseline-unit-1"][data-to="baseline-unit-2"][d]').should('be.visible');
    cy.get('#comparison-chart path[data-from="comparison-unit-2"][data-to="comparison-unit-1"][d]').should('be.visible');
    cy.contains('button', 'Clear files and report').click();
    cy.get('#report').should('not.be.visible');
    cy.get('#roster tr, .graph-chart').should('not.exist');
  });

  it('rejects invalid snapshots without leaving a stale or partially rendered review', () => {
    cy.get('#before').selectFile('demo/review/baseline.json');
    cy.get('#after').selectFile('demo/review/comparison.json');
    compare();
    cy.get('#report').should('be.visible');
    const nodes = [{ id: 'a' }, { id: 'b' }];
    file('after', { nodes, edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }] });
    cy.get('#report').should('not.be.visible');
    compare();
    cy.get('#message').should('contain.text', 'Comparison:').and('contain.text', 'cycle');
    cy.get('#report .node, #lines tr').should('not.exist');
    file('before', { nodes: [{ name: 'No ID' }], edges: [] });
    compare();
    cy.get('#message').should('contain.text', 'Baseline:').and('contain.text', 'stable');
  });
});

function discoverCases(chart, page) {
  const cases = new Map();
  const completeModes = new Set();
  Array.from(chart.querySelectorAll('.node')).forEach((node, index) => {
    if (!visible(node)) { return; }
    const mode = node.matches('.compact') ? 'compact'
      : node.closest('.nodes.vertical') ? 'vertical'
      : node.parentElement.matches('.couple') ? 'couple'
      : childLayer(node)?.matches('.vertical') ? 'hybrid' : 'horizontal';
    const state = childLayer(node)?.matches('.hidden') ? 'closed' : 'open';
    const bucket = mode + ':' + state;
    if (completeModes.has(bucket)) { return; }
    hover(node);
    ['.topEdge', '.bottomEdge', '.leftEdge', '.rightEdge', '.toggleBtn', '.backToLooseSymbol'].forEach((selector) => {
      const button = node.querySelector(':scope > ' + selector);
      if (!button || !visible(button)) { return; }
      if (selector !== '.backToLooseSymbol' && !relatedNodes(node, selector, directionalPages.includes(page)).length) { return; }
      const key = bucket + selector;
      if (!cases.has(key)) {
        expect(button.getAttribute('role'), 'button semantics').to.equal('button');
        expect(button.getAttribute('aria-label'), 'accessible control label').to.be.a('string').and.not.equal('');
        cases.set(key, { index, selector, mode });
      }
    });
    leave(node);
    const expected = mode === 'compact' ? ['.backToLooseSymbol']
      : mode === 'vertical' ? ['.toggleBtn'] : mode === 'hybrid' ? ['.bottomEdge']
      : ['.topEdge', '.bottomEdge', '.leftEdge', '.rightEdge'];
    if (expected.every((selector) => cases.has(bucket + selector))) { completeModes.add(bucket); }
  });
  expect(cases.size, page + ' has interactive chart controls').to.be.greaterThan(0);
  return Array.from(cases.values());
}

function exerciseCase(page, testCase) {
  cy.visit('demo/' + page);
  cy.get('#chart-container .orgchart .node', { timeout: 30000 }).eq(testCase.index).then(($node) => {
    const node = $node[0];
    const selector = testCase.selector;
    cy.log(testCase.mode + ' ' + selector + ' ' + node.textContent.trim().slice(0, 60));
    hover(node);
    if (selector === '.backToLooseSymbol') {
      [true, false, true, false].forEach((loose, iteration) => {
        cy.then(() => hover(node));
        const control = cy.wrap(Cypress.$(node), { log: false }).children(loose ? '.backToLooseSymbol' : '.backToCompactSymbol');
        if (iteration % 2) {
          control.focus().trigger('keydown', { key: iteration === 1 ? 'Enter' : ' ' });
        } else {
          control.click();
        }
        cy.wrap(Cypress.$(node), { log: false }).should(loose ? 'have.class' : 'not.have.class', 'looseMode');
        cy.wrap(Cypress.$(node), { log: false }).children(loose ? '.backToCompactSymbol' : '.backToLooseSymbol').should('be.visible');
        cy.wrap(Cypress.$(node), { log: false }).children(loose ? '.backToLooseSymbol' : '.backToCompactSymbol').should('not.be.visible');
        cy.then(() => {
          leave(node);
          if (iteration % 2) node.ownerDocument.activeElement.blur();
        });
        cy.wrap(Cypress.$(node), { log: false }).children(controls).should('not.exist');
      });
      return;
    }
    const targets = relatedNodes(node, selector, directionalPages.includes(page));
    const descendants = selector === '.bottomEdge' || selector === '.toggleBtn'
      ? Array.from(childLayer(node).querySelectorAll('.node'))
      : selector === '.topEdge' ? targets
      : [...new Set(targets.flatMap((target) => target.parentElement === node.parentElement
        ? [target] : Array.from(target.parentElement.querySelectorAll('.node'))))];
    const initiallyExpanded = targets.some(visible);
    assertArrow(node, selector, initiallyExpanded, page);
    [!initiallyExpanded, initiallyExpanded, !initiallyExpanded, initiallyExpanded].forEach((expanded, iteration) => {
      sampleClick(node, selector, expanded, iteration % 2 ? (iteration === 1 ? 'Enter' : ' ') : undefined);
      assertSettled(node, expanded ? targets : descendants, expanded);
      assertArrow(node, selector, expanded, page);
      cy.then(() => leave(node));
      cy.wrap(Cypress.$(node), { log: false }).should('have.class', 'focused').children(controls).should('not.exist');
      cy.then(() => hover(node));
      assertArrow(node, selector, expanded, page);
    });
  });
}

const businessGraphCases = {
  'build-svg-chart.html'() {
    cy.get('#workspace .node').should('not.exist');
    cy.get('#tidy-layout').should('be.disabled');
    cy.get('#builder-tools button').should('have.length', 2);
    cy.get('[data-node="Node"]').click();
    cy.get('#workspace').click(10, 100);
    cy.get('[data-node="Node"]').click();
    cy.get('#workspace').click(160, 10);
    cy.get('#workspace .node').should('have.length', 2);
    cy.get('#builder-2 .builder-handle').focus().click({ shiftKey: true });
    cy.get('#builder-1 .title').click();
    const edge = '#workspace [data-from="builder-2"][data-to="builder-1"]';
    cy.get(edge).should('have.attr', 'stroke-dasharray', '6 4');
    cy.get('#tidy-layout').click();
    cy.get(edge).should('have.attr', 'd');
    cy.get('#workspace .node').should(($cards) => {
      const [manager, report] = [2, 1].map(id => $cards.toArray().find(card => card.id === `builder-${id}`));
      expect(manager.offsetLeft).to.equal(report.offsetLeft);
      expect(manager.offsetTop).to.be.lessThan(report.offsetTop);
    });
  },
  'review/relationship-editor.html'() {
    const edge = '#working path[data-from="A"][data-to="Y"]';
    cy.get('#connect').click();
    cy.get('#working .node[id="A"]').click();
    cy.get('#working .node[id="Y"]').click();
    cy.get(edge).should('have.attr', 'd');
    cy.get('#impact').should('contain.text', 'Moved cards: 3')
      .and('contain.text', 'Changed existing paths: 7').and('contain.text', 'Added: 1');
    cy.get('#relationship').should('have.value', 'A:Y');
    cy.get('#duty').select('Backup');
    cy.get('#apply').click();
    cy.get(edge).should('have.attr', 'stroke-dasharray', '6 4');
    cy.get('#impact').should('contain.text', 'Moved cards: 0').and('contain.text', 'Changed existing paths: 0.');
    cy.get('#save').click();
    cy.get('#json').invoke('val').then(text => {
      expect(JSON.parse(text).edges).to.deep.include({ from: 'A', to: 'Y', kind: 'Backup' });
    });
    cy.get('#remove').click();
    cy.get(edge).should('not.exist');
    cy.get('#working .node').should('have.length', 6);
    cy.get('#undo').click();
    cy.get(edge).should('have.attr', 'stroke-dasharray', '6 4');
    cy.get('#redo').click();
    cy.get(edge).should('not.exist');
    cy.get('#load').click();
    cy.get(edge).should('have.attr', 'stroke-dasharray', '6 4');
    cy.get('#to').select('A');
    cy.get('#from').select('Z');
    cy.contains('button', 'Add relationship').click();
    cy.get('#status').should('contain.text', 'reporting cycle');
    cy.get('#from').select('A');
    cy.get('#to').select('Y');
    cy.contains('button', 'Add relationship').click();
    cy.get('#status').should('contain.text', 'Duplicate graph edge');
    cy.get('#json').clear().type('{', { parseSpecialCharSequences: false });
    cy.get('#load').click();
    cy.get('#status').should('contain.text', 'Cannot load JSON');
    cy.get(edge).should('have.attr', 'stroke-dasharray', '6 4');
    cy.get('#placement').select('stable');
    cy.get('#undo').click();
    cy.get('#redo').click();
    cy.get('#impact').should('contain.text', 'Moved cards: 0').and('contain.text', 'Changed existing paths: 0.');
    cy.get('#shape').select('curve');
    cy.get(edge).invoke('attr', 'd').should('include', ' C ');
    cy.get('#batch summary').click();
    cy.get('#batch-edges input[value="B:X"]').check();
    cy.get('#batch-edges input[value="B:Y"]').check();
    cy.get('#batch-preview').should('have.text', 'Change 2 relationship(s) to Backup.');
    cy.get('#batch-apply').click();
    cy.get('#working path[data-from="B"][data-kind="Backup"]').should('have.length', 2);
    cy.get('#undo').click();
    cy.get('#working path[data-from="B"][data-kind="Backup"]').should('not.exist');
    cy.get('#batch-action').select('delete-nodes');
    cy.get('#batch-nodes input').check();
    cy.get('#batch-preview').should('have.text', 'Keep at least one card.');
    cy.get('#batch-apply').should('be.disabled');
    cy.get('#working .node').should('have.length', 6);
    cy.get('#batch-nodes input').uncheck();
    cy.get('#batch-nodes input[value="B"]').check();
    cy.get('#batch-nodes input[value="C"]').check();
    cy.get('#batch-preview').should('have.text', 'Delete 2 card(s) and 3 incident relationship(s).');
    cy.get('#batch-apply').click();
    cy.get('#working .node').should('have.length', 4);
    cy.get('#working path[data-from="B"], #working path[data-from="C"]').should('not.exist');
    cy.get('#undo').click();
    cy.get('#working .node').should('have.length', 6);
    cy.get('#working path[data-from="B"], #working path[data-from="C"]').should('have.length', 3);
    cy.get('#preview-print').click();
    cy.get('#print-sheets .lab-sheet').should('have.length', 3);
    cy.get('#map-page-1 a[href="#map-page-2"]').first().invoke('attr', 'data-ref').then(ref => {
      cy.get(`#map-page-2 a[data-ref="${ref}"][href="#map-page-1"]`).should('exist');
    });
    cy.get('#from').select('B');
    cy.get('#to').select('A');
    cy.contains('button', 'Add relationship').click();
    cy.get('#routing-status').should('contain.text', 'Cannot retain the sample layout');
    cy.get('#working path[data-from="B"][data-to="A"]').should('have.attr', 'd');
    cy.get('#print-map').should('be.disabled');
    cy.get('#undo').click();
    cy.get('#routing-status').should('contain.text', 'Sample card positions retained');
    cy.get('#placement').select('manual');
    cy.get('#working #Z').then(($card) => {
      const { offsetLeft: x, offsetTop: y } = $card[0];
      cy.get('#save').click();
      cy.get('#json').invoke('val').then((text) => {
        const saved = JSON.parse(text);
        saved.nodes.find(node => node.id === 'Z').graphPosition = { x: x + 54, y };
        cy.get('#json').invoke('val', JSON.stringify(saved));
      });
      cy.get('#load').click();
      cy.get('#working #Z').should(($moved) => expect($moved[0].offsetLeft).to.equal(x + 54));
      cy.get('#undo').click();
      cy.get('#working #Z').should(($restored) => expect($restored[0].offsetLeft).to.equal(x));
      cy.get('#redo').click();
      cy.get('#working #Z').should(($moved) => expect($moved[0].offsetLeft).to.equal(x + 54));
    });
    cy.get('#preview-print').click();
    cy.get('#print-sheets .lab-sheet').should('have.length', 1);
  },
  'live-svg-routing.html'() {
    cy.get('#park').scrollIntoView().then(($card) => {
      const card = $card[0];
      const stage = card.closest('.graph-stage');
      const target = stage.querySelector('.routing-target');
      const line = stage.querySelector('[data-from="a"]');
      const point = line.getPointAtLength(line.getTotalLength() / 2);
      expect(target.offsetLeft, 'guide x').to.be.closeTo(point.x, 0.5);
      expect(target.offsetTop, 'guide y').to.be.closeTo(point.y, 0.5);
    });
    cy.get('#reset').click();
    cy.get('#chart-container .routing-target').should('have.length', 1);
  },
  'review/compare-api.html'() {
    checkReviewLabels();
    cy.get('#comparison-chart path[data-change="Duty changed"]').should($path => {
      expect($path[0].getTotalLength()).to.be.greaterThan(0);
      expect($path.css('stroke')).not.to.equal('none');
    });
    cy.get('#result').invoke('text').then(text => {
      const { nodes, edges } = JSON.parse(text);
      expect(nodes.find(n => n.id === 'studio')).to.include({ status: 'renamed', after: 'Design Studio' });
      expect(edges.started[0].from).to.equal('design');
      expect(edges.ended[0].from).to.equal('product');
      expect(edges.changed[0].after).to.include({ from: 'programs', kind: 'Owner' });
      expect(edges.continuing[0].from).to.equal('finance');
    });
    cy.get('#after').then(input => input.val(input.val().replace('Owner', 'Backup')));
    cy.contains('button', 'Compare JSON').click();
    cy.get('#comparison-chart path[data-change="Duty changed"]').should('not.exist');
    cy.get('#comparison-chart path[data-from]').should('have.length', 3);
    cy.get('#after').clear().type('{', { parseSpecialCharSequences: false });
    cy.contains('button', 'Compare JSON').click();
    cy.get('#status').should('contain.text', 'Comparison failed');
    cy.get('#result').should('be.empty');
    cy.get('#preview').should('not.be.visible');
  },
  'review/relationship-booklet.html'() {
    checkReviewLabels();
    cy.contains('#service-chart a', 'Jobs').click();
    cy.get('.book-sheet:target h3').should('contain.text', 'Jobs [Jobs]');
    cy.get('#sheets .book-sheet').should('have.length.greaterThan', 10);
    cy.get('#print').should('be.enabled');
    cy.contains('#sheets h3', 'Jobs [Jobs]').closest('.book-sheet')
      .find('tbody td:last-child').then($cell => {
        const ref = $cell.find('span').text(), href = $cell.find('a').attr('href');
        const id = $cell.closest('.book-sheet').attr('id');
        cy.wrap($cell.find('a')).click();
        cy.location('hash').should('eq', href);
        cy.contains(href + ' tbody td:last-child span', ref).parent()
          .find('a').should('have.attr', 'href', '#' + id);
      });
  },
  'review/snapshots.html'() {
    checkReviewLabels();
    cy.get('#baseline-chart path[data-change="Ended"]').should('be.visible');
    cy.get('#comparison-chart path[data-change="Started"]').should('be.visible');
    cy.get('#try-sample').click();
    cy.get('#team-root').should('have.text', 'Design Studio [s]');
    cy.get('#team-lines tr').should('have.length', 3);
    cy.contains('button', 'Clear files and report').click();
    cy.get('#report').should('not.be.visible');
  },
  'joint-ventures.html'() {
    cy.get('#interest').should('have.text', 'Atlas owns 52.5% of Delta across 3 paths.');
    cy.get('#routes').should('contain.text', 'Atlas → Harbor → Foundry → Delta: 60% × 50% × 75% = 22.5%');
    cy.get('#investor').select('Beacon');
    cy.get('#interest').should('have.text', 'Beacon owns 47.5% of Delta across 3 paths.');
    cy.get('#Foundry > button.graph-toggle').should(($button) => {
      const el = $button[0], style = getComputedStyle(el);
      expect([style.width, style.height, style.borderRadius]).to.deep.equal(['16px', '16px', '0px']);
      expect(getComputedStyle(el, '::before').display).to.equal('block');
      expect(getComputedStyle(el, '::after').display).to.equal('none');
    }).click().should(($button) => {
      expect($button.attr('aria-expanded')).to.equal('false');
      expect(getComputedStyle($button[0], '::after').display).to.equal('block');
    });
    cy.get('#Delta').should('be.visible');
    cy.get('#Harbor .graph-toggle').click();
    cy.get('#Delta').should('not.be.visible');
    cy.get('#interest').should('contain.text', '47.5%');
    cy.get('#Harbor .graph-toggle').click();
    cy.get('#Delta').should('be.visible');
  },
  'reorg-timeline.html'() {
    cy.get('#studio-duties').should('have.text', 'Line management: Product → Design. Project delivery: Programs (unchanged).');
    cy.contains('#ledger tr', 'Ended').should('contain.text', 'Product').and('contain.text', 'Studio');
    cy.contains('#ledger tr', 'Started').should('contain.text', 'Design').and('contain.text', 'Studio');
    cy.contains('#ledger tr', 'Project delivery').should('contain.text', 'Programs').and('contain.text', 'Continuing');
    cy.get('#review-diagram .node').then($nodes => {
      const positions = () => [...$nodes].map(node => [node.offsetLeft, node.offsetTop]);
      const initial = positions();
      cy.get('#baseline').select('2025-04-01');
      cy.get('#review-summary').should('have.text', '1 ended, 0 started, 6 continuing.');
      cy.get('#baseline').select('2025-03-31');
      cy.get('#as-of').select('2025-03-31');
      cy.get('#review-summary').should('have.text', 'No reporting changes. 6 continuing.');
      cy.get('#review-diagram path[data-from="review-Design"][data-to="review-Studio"]').should('not.be.visible');
      cy.then(() => expect(positions()).to.deep.equal(initial));
    });
    cy.get('#explorer summary').click();
    cy.get('#managers').should('contain.text', 'Product (Line management)').and('not.contain.text', 'Design');
    cy.get('#as-of').select('2025-04-01');
    cy.get('#managers').should('contain.text', 'Product (Line management)').and('contain.text', 'Design (Line management)');
    cy.get('#Product .graph-toggle').click();
    cy.get('#Studio').should('be.visible');
    cy.get('#Design .graph-toggle').click();
    cy.get('#Studio').should('be.visible');
    cy.get('#Programs .graph-toggle').click();
    cy.get('#Studio').should('not.be.visible');
    cy.get('#review-Studio').should('be.visible');
    cy.get('#ledger tr').should('have.length', 7);
    cy.get('#as-of').select('2025-07-01');
    cy.get('#managers').should('contain.text', 'Design (Line management)').and('not.contain.text', 'Product');
    cy.get('path[data-from="Product"][data-to="Studio"]').should('not.exist');
    cy.get('path[data-from="Studio"][data-to="Research"][d]').should('exist');
    cy.get('#as-of').select('2025-03-31');
    cy.get('path[data-from="Product"][data-to="Studio"][d]').should('exist');
  },
  'service-coverage.html'() {
    cy.get('#transfer-service').select('service-Access');
    cy.get('#transfer-result').should('contain.text', 'People: Backup → Owner').and('contain.text', 'IT: Owner → Backup')
      .and('contain.text', '4 other assignments unchanged');
    cy.get('.graph-lines path[d]').should('have.length', 6);
    cy.get('path[data-from="service-Onboarding"][data-to="team-IT"]').should('have.attr', 'data-kind', 'Backup');
    cy.get('#lens').select('team');
    cy.get('path[data-from="team-IT"][data-to="service-Onboarding"]').should('have.attr', 'data-kind', 'Backup');
    cy.get('#team-People .graph-toggle').click();
    cy.get('#service-Onboarding').should('be.visible');
    cy.get('#team-IT .graph-toggle').click();
    cy.get('#service-Onboarding').should('not.be.visible');
    cy.get('#backups').uncheck();
    cy.get('.graph-lines path[d]').should('have.length', 3);
    cy.get('#transfer-after').invoke('attr', 'href').then(url => {
      const { edges } = JSON.parse(decodeURIComponent(url.slice(url.indexOf(',') + 1)));
      expect(edges).to.have.length(6);
      expect(edges).to.deep.include({ from: 'team-People', to: 'service-Access', kind: 'Owner' });
    });
    cy.get('.graph-lines [data-kind="Backup"]').should('not.exist');
    cy.get('#service-Onboarding').should('be.visible');
    cy.get('#backups').check();
    cy.get('.graph-lines path[d]').should('have.length', 6);
  }
};

describe('Demo inventory', () => {
  it('covers exactly the chart pages linked by the demo index', () => {
    cy.visit('demo/index.html');
    cy.get('#demo-list li > a').should(($links) => {
      const linked = [...new Set(Array.from($links, (link) => link.getAttribute('href').split('#')[0]))];
      expect(linked.sort()).to.deep.equal(allPages);
    });
  });

  it('opens a populated team review from the gallery without selecting files', () => {
    cy.viewport(1280, 900);
    cy.visit('demo/index.html');
    cy.contains('#demo-list summary', 'Change review and A4 delivery').click();
    cy.get('#demo-list a[href="review/snapshots.html#sample"]').click();
    cy.get('#demo-preview').its('0.contentDocument.body').find('#team-review').should('be.visible')
      .and('contain.text', 'Design Studio').and('contain.text', 'Continuing');
    cy.get('#open-demo').should('have.attr', 'href').and('contain', 'review/snapshots.html#sample');
  });

  it('puts the notes and full-width chart directly below the title and fits the preview to the content', () => {
    cy.viewport(1280, 900);
    cy.visit('demo/index.html?demo=local-datasource');
    cy.get('.viewer-heading + iframe#demo-preview').should($frame => {
      expect($frame.next().is('#demo-files')).to.equal(true);
      const frame = $frame[0], doc = frame.contentDocument;
      const notes = doc.querySelector('.demo-notes');
      const chart = doc.querySelector('#chart-container');
      expect(notes).not.to.equal(null);
      expect(notes.querySelector('p').textContent).to.include('local JSON datasource');
      const themePicker = notes.querySelector('.demo-theme-picker').getBoundingClientRect();
      const firstLine = doc.createRange();
      firstLine.selectNodeContents(notes.querySelector('p'));
      const text = firstLine.getClientRects()[0];
      expect(text.top).to.be.lessThan(themePicker.bottom);
      expect(text.bottom).to.be.greaterThan(themePicker.top);
      expect(text.right).to.be.lessThan(themePicker.left);
      expect(chart.previousElementSibling).to.equal(notes);
      expect(frame.clientHeight - chart.getBoundingClientRect().bottom).to.be.within(0, 16);
      expect(frame.clientWidth).to.be.closeTo(chart.clientWidth, 24);
    });
  });

  it('shows named file tabs below the live SVG builder', () => {
    cy.viewport(1280, 900);
    cy.visit('demo/index.html?demo=build-svg-chart');
    cy.get('#source-tabs [role="tab"]').should($tabs => {
      expect([...$tabs].map(tab => tab.textContent)).to.deep.equal([
        'build-svg-chart.html', 'relationship-routing.js', 'builder-layout.js', 'build-svg-chart.js'
      ]);
    });
    cy.get('#source-panels [role="tabpanel"]:visible code').should('contain.text', '<script')
      .find('script').should('not.exist');
    cy.get('#source-panels code:visible .token.tag').should('contain.text', 'script');
    cy.get('#demo-preview').then($frame => {
      const frame = $frame[0], doc = frame.contentDocument;
      expect(frame.clientWidth).to.be.closeTo($frame.parent().width(), 2);
      expect(doc.querySelector('.builder').clientWidth).to.be.closeTo(frame.clientWidth, 24);
      cy.wrap(doc.body).find('.demo-notes ol').should('contain.text', 'onto the grid');
      cy.wrap(doc.body).find('.demo-notes h1').should('not.be.visible');
      cy.wrap(doc.body).find('.demo-theme-picker select').select('blue');
    });
    cy.contains('#source-tabs [role="tab"]', 'build-svg-chart.js').click()
      .should('have.attr', 'aria-selected', 'true');
    cy.get('#source-panels [role="tabpanel"]:visible code').should('contain.text', 'function addCard')
      .find('.token.function').should('contain.text', 'addCard');
    cy.get('#demo-preview').should('be.visible').its('0.contentDocument.body')
      .find('.demo-theme-picker select').should('have.value', 'blue');
  });

  it('resolves sibling scripts and styles for examples in nested directories', () => {
    cy.visit('demo/index.html?demo=review/snapshots');
    cy.get('#demo-preview').its('0.contentDocument.body').find('.demo-notes a[download]').first()
      .should('have.prop', 'href').and('match', /\/review\/baseline\.json$/);
    cy.contains('#source-tabs [role="tab"]', 'booklet.css').click();
    cy.get('#source-panels [role="tabpanel"]:visible code').should('contain.text', '.book-')
      .find('.token.selector').should('contain.text', '.book-');
    cy.contains('#source-tabs [role="tab"]', 'snapshots.js').click();
    cy.get('#source-panels [role="tabpanel"]:visible code').should('contain.text', 'function trySample');
  });

  it('gives the viewer the full width when the desktop catalog is collapsed', () => {
    cy.viewport(1200, 800);
    cy.visit('demo/index.html?demo=vertical-level');
    cy.get('#viewer').invoke('width').then(width => {
      cy.get('.site-header #catalog-toggle').click();
      cy.get('#demo-list').should('not.be.visible');
      cy.get('#viewer').invoke('width').should('be.greaterThan', width);
      cy.get('#catalog-toggle').click();
      cy.get('#viewer').invoke('width').should('eq', width);
      cy.get('#demo-list a[href="vertical-level.html"][aria-current]').should('be.visible');
    });
  });

  it('closes the narrow-screen catalog after selecting an example', () => {
    cy.viewport(390, 844);
    cy.visit('demo/index.html');
    cy.get('#demo-list').should('not.be.visible');
    cy.get('#catalog-toggle').click();
    cy.get('#demo-list a[href="ajax-datasource.html"]').click();
    cy.location('search').should('eq', '?demo=ajax-datasource');
    cy.get('#demo-list').should('not.be.visible');
    cy.get('#demo-preview').should('have.attr', 'src').and('match', /\/ajax-datasource\.html$/);
  });
});

[1200, 390].forEach((width) => {
  describe('Demo collapse contracts at ' + width + 'px', () => {
    if (pages.includes('global-reporting.html')) {
      it('keeps the regional roster intact when adding and removing global reporting lines', () => {
        cy.viewport(width, 844);
        cy.visit('demo/global-reporting.html');
        cy.get('#shanghai-parents').should('have.text', 'Shanghai R&D reports to: China GM.');
        cy.get('#chart-container .node').should('have.length', 9);
        cy.get('#reporting-view').select('both');
        cy.get('#chart-container .node').should('have.length', 9);
        cy.get('#shanghai-parents').should('have.text', 'Shanghai R&D reports to: China GM and Global R&D VP.');
        cy.get('path[data-from="research"][data-kind="functional"][d]').should('have.length', 2);
        cy.get('#china .graph-toggle').click();
        cy.get('#lab').should('be.visible');
        cy.get('#research .graph-toggle').click();
        cy.get('#lab').should('not.be.visible');
        cy.get('#prototype').should('be.visible');
        cy.get('#reporting-view').select('region');
        cy.get('.graph-lines').should('not.exist');
        cy.get('#lab').should('be.visible');
        cy.get('#shanghai-parents').should('have.text', 'Shanghai R&D reports to: China GM.');
      });
    }
    if (pages.includes('bicycle-parts.html')) {
      it('scales and combines parts from distinct positions even inside a collapsed assembly', () => {
        cy.viewport(width, 844);
        cy.visit('demo/bicycle-parts.html');
        cy.get('#picking-list li').should('have.length', 3);
        cy.get('#picking-list').should('contain.text', 'M5 — M5 bolt: 6');
        cy.get('#caliper').then($card => hover($card[0]));
        cy.get('#caliper > .bottomEdge').click();
        cy.get('#brake-bolt').should('not.be.visible');
        cy.get('#batch').select('5');
        cy.get('#brake-bolt').should('not.be.visible');
        cy.get('#picking-list').should('contain.text', 'M5 — M5 bolt: 30').and('contain.text', 'PAD — Brake pad pair: 10');
        cy.get('#cage-bolt .content').should('be.visible').and('contain.text', '10 total');
        cy.get('#caliper').then($card => hover($card[0]));
        cy.get('#caliper > .bottomEdge').click();
        cy.get('#brake-bolt .content').should('be.visible').and('contain.text', '20 total');
      });
    }
    pages.forEach((page) => {
      if (businessGraphCases[page]) {
        it('validates the business projection and shared paths in ' + page, () => {
          cy.viewport(width, 844);
          cy.visit('demo/' + page);
          businessGraphCases[page]();
        });
        return;
      }
      if (page === 'matrix-reporting.html') {
        it('distinguishes responsibilities without making either manager primary in ' + page, () => {
          cy.viewport(width, 844);
          cy.visit('demo/' + page);
          cy.get('.graph-legend').should('contain.text', 'Professional development').and('contain.text', 'Project delivery');
          cy.get('#sam').click();
          cy.get('#responsibilities').should('contain.text', 'Sam').and('not.contain.text', 'Project delivery');
          cy.get('#lin').focus();
          cy.get('#responsibilities').should('contain.text', 'Engineering manager: Professional development')
            .and('contain.text', 'Project lead: Project delivery');
          cy.get('[data-to="lin"][data-kind="project"]').should('have.attr', 'stroke-dasharray');
          cy.get('#eng .graph-toggle').click().should('have.attr', 'aria-expanded', 'false');
          cy.get('#lin').should('be.visible');
          cy.get('#project .graph-toggle').click().should('have.attr', 'aria-expanded', 'false');
          cy.get('#lin').should('not.be.visible');
          cy.get('#eng .graph-toggle').click();
          cy.get('#lin').should('be.visible');
        });
        return;
      }
      if (page === 'layered-layout.html') {
        it('traces multiple shared reports and navigates the layered diagram in ' + page, () => {
          cy.viewport(width, 844);
          cy.visit('demo/' + page);
          cy.get('#Z').focus();
          cy.get('.graph-lines path[opacity="1"]').should('have.length', 3);
          cy.get('#Z').type('{esc}');
          cy.get('#B .graph-toggle').click();
          cy.get('#X,#Y,#Z').should('be.visible');
          cy.get('path[data-from="B"][d]').should('not.exist');
          cy.get('#B .graph-toggle').click();
          cy.get('path[data-from="B"][d]').should('have.length', 2);
          cy.get('.graph-chart').then($chart => {
            const chart = $chart[0], host = chart.parentElement, win = host.ownerDocument.defaultView;
            const bounds = host.getBoundingClientRect();
            const point = { bubbles: true, clientX: bounds.left + 15, clientY: bounds.top + 10 };
            const before = chart.getBoundingClientRect();
            chart.dispatchEvent(new win.MouseEvent('mousedown', point));
            chart.dispatchEvent(new win.MouseEvent('mousemove', { ...point, clientX: point.clientX + 30 }));
            chart.dispatchEvent(new win.MouseEvent('mouseup', point));
            expect(chart.getBoundingClientRect().left - before.left).to.be.closeTo(30, 1);
            host.dispatchEvent(new win.WheelEvent('wheel', { ...point, cancelable: true, deltaY: -120 }));
            expect(chart.getBoundingClientRect().width / before.width).to.be.closeTo(1.2, 0.01);
          });
        });
        return;
      }
      if (page === 'multi-parent.html') {
        it('keeps shared reports until every open path closes in ' + page, () => {
          cy.viewport(width, 844);
          cy.visit('demo/' + page);
          cy.get('.graph-chart .node').should('have.length', 9);
          cy.get('.graph-lines path[d]').should('have.length', 11).each($path => {
            expect($path.attr('d'), 'horizontal and vertical reporting lines').to.match(/^(?:M[\d .-]+(?:[HV][\d .-]+)+)+$/);
          });
          cy.document().then(doc => {
            const top = id => doc.getElementById(id).getBoundingClientRect().top;
            expect(top('sponsor')).to.be.lessThan(top('finance'));
            expect(top('finance')).to.be.lessThan(top('ops'));
            expect(top('ops')).to.be.lessThan(top('assistant'));
            expect(top('assistant')).to.be.lessThan(top('specialist'));
          });
          cy.get('#assistant').focus();
          cy.get('.graph-lines path[opacity="1"]').should('have.length', 4);
          cy.get('#finance').should('not.have.class', 'graph-muted');
          cy.get('#ceo').should('have.class', 'graph-muted');
          cy.get('#assistant').type('{esc}');
          cy.get('.graph-muted').should('not.exist');
          cy.get('#assistant .graph-toggle').click();
          cy.get('#specialist').should('be.visible'); // Still reports to Finance.
          for (const id of ['sponsor', 'finance', 'ops']) {
            cy.get('#assistant').should('be.visible');
            cy.get('#' + id + ' .graph-toggle').click().should('have.attr', 'aria-expanded', 'false');
            cy.get(`path[data-from="${id}"][data-to="assistant"]`).should('not.have.attr', 'd');
          }
          cy.get('#assistant').should('not.be.visible');
          cy.get('#specialist').should('not.be.visible');
          cy.get('#sponsor .graph-toggle').click();
          cy.get('#assistant').should('be.visible');
          cy.get('#specialist').should('not.be.visible'); // The assistant's own collapse is preserved.
          cy.get('#assistant .graph-toggle').click();
          cy.get('#specialist').should('be.visible');
          cy.get('details summary').click();
          cy.get('#graph-data').then($editor => {
            const graph = JSON.parse($editor.val());
            expect(graph.edges).to.have.length(11);
            graph.edges = graph.edges.filter(edge => edge.from !== 'sponsor');
            $editor.val(JSON.stringify(graph));
          });
          cy.get('#reload').click();
          cy.get('.graph-lines path[d]').should('have.length', 10);
          cy.get('#sponsor .graph-toggle').should('not.exist');
        });
        return;
      }
      it('validates controls, animation and repeated toggles in ' + page, () => {
        cy.viewport(width, 844);
        cy.visit('demo/' + page);
        cy.get('#chart-container .orgchart .node', { timeout: 30000 }).should('have.length.at.least', 2);
        cy.get('#chart-container .orgchart').then(($chart) => {
          const cases = discoverCases($chart[0], page);
          cases.forEach((testCase) => exerciseCase(page, testCase));
        });
      });
    });

    it('ignores repeated parent clicks during collapse and expansion', () => {
      cy.viewport(width, 844);
      cy.visit('demo/local-datasource.html');
      cy.contains('.node > .title', 'Su Miao').parent().then(($node) => {
        const node = $node[0];
        sampleClick(node, '.topEdge');
        cy.contains('.node > .title', 'Lao Lao').should('not.be.visible');
        cy.wrap(node).children('.topEdge').should('have.class', 'oci-chevron-up');
        sampleClick(node, '.topEdge');
        cy.contains('.node > .title', 'Lao Lao').should('be.visible');
        cy.wrap(node).children('.topEdge').should('have.class', 'oci-chevron-down');
        cy.then(() => leave(node));
        cy.wrap(node).children(controls).should('not.exist');
      });
    });
  });
});