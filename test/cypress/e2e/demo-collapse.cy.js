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
const directionalPages = ['toggle-sibs-resp.html', 'options-horizontal-template.html', 'options-hybrid-navigation.html'];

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
    cy.get('#as-of').select('2025-03-31');
    cy.get('#managers').should('have.text', 'Studio reports to Product.');
    cy.get('#as-of').select('2025-04-01');
    cy.get('#managers').should('have.text', 'Studio reports to Product and Design.');
    cy.get('#Product .graph-toggle').click();
    cy.get('#Studio').should('be.visible');
    cy.get('#Design .graph-toggle').click();
    cy.get('#Studio').should('not.be.visible');
    cy.get('#as-of').select('2025-07-01');
    cy.get('#managers').should('have.text', 'Studio reports to Design.');
    cy.get('path[data-from="Product"][data-to="Studio"]').should('not.exist');
    cy.get('path[data-from="Studio"][data-to="Research"][d]').should('exist');
    cy.get('#as-of').select('2025-03-31');
    cy.get('path[data-from="Product"][data-to="Studio"][d]').should('exist');
  },
  'service-coverage.html'() {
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
    cy.get('.graph-lines [data-kind="Backup"]').should('not.exist');
    cy.get('#service-Onboarding').should('be.visible');
    cy.get('#backups').check();
    cy.get('.graph-lines path[d]').should('have.length', 6);
  }
};

describe('Demo inventory', () => {
  it('covers exactly the chart pages linked by the demo index', () => {
    cy.visit('demo/index.html');
    cy.get('#demo-list a[href$=".html"]').should(($links) => {
      const linked = [...new Set(Array.from($links, (link) => link.getAttribute('href')))];
      expect(linked.sort()).to.deep.equal(allPages);
    });
  });

  it('shows the selected example and its raw source without resetting the preview', () => {
    cy.viewport(1280, 900);
    cy.visit('demo/index.html?demo=vertical-level');
    cy.get('#demo-list [aria-current="page"]').should('have.attr', 'href', 'vertical-level.html').and('be.visible');
    cy.get('#demo-panel iframe').its('0.contentDocument.body')
      .find('.demo-theme-picker select').select('blue');
    cy.get('#source-tab').click().should('have.attr', 'aria-selected', 'true');
    cy.get('#source-code').should('contain.text', "'verticalLevel': 3").and('contain.text', '<script');
    cy.get('#source-code script').should('not.exist');
    cy.get('#demo-tab').click();
    cy.get('#demo-panel iframe').its('0.contentDocument.body')
      .find('.demo-theme-picker select').should('have.value', 'blue');
  });

  it('closes the narrow-screen catalog after selecting an example', () => {
    cy.viewport(390, 844);
    cy.visit('demo/index.html');
    cy.get('#demo-list').should('not.be.visible');
    cy.get('#catalog-toggle').click();
    cy.get('#demo-list a[href="ajax-datasource.html"]').click();
    cy.location('search').should('eq', '?demo=ajax-datasource');
    cy.get('#demo-list').should('not.be.visible');
    cy.get('#demo-panel iframe').should('have.attr', 'src').and('match', /\/ajax-datasource\.html$/);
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