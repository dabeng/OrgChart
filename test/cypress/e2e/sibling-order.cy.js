function expectChildren(parent, ids) {
  cy.get(`#${parent} + .nodes > .hierarchy > .node`).should($nodes => {
    expect(Array.from($nodes, node => node.id)).to.deep.equal(ids);
  });
}

function expectFlatOrder(names) {
  cy.get('#order').click();
  cy.get('#result').should('have.text', names.join(' → '));
}

function dragTo(sourceId, targetId, fraction, marker) {
  cy.document().then(doc => {
    const win = doc.defaultView;
    const source = doc.getElementById(sourceId);
    const target = doc.getElementById(targetId);
    const rect = target.getBoundingClientRect();
    const options = { bubbles: true, cancelable: true, dataTransfer: new win.DataTransfer(),
      clientX: rect.left + rect.width * fraction, clientY: rect.top + rect.height / 2 };
    source.dispatchEvent(new win.DragEvent('dragstart', options));
    const over = new win.DragEvent('dragover', options);
    target.dispatchEvent(over);
    expect(over.defaultPrevented, 'drop accepted').to.equal(marker !== null);
    expect(target.getAttribute('data-oc-drop'), 'drop preview').to.equal(marker);
    target.dispatchEvent(new win.DragEvent('drop', options));
    source.dispatchEvent(new win.DragEvent('dragend', options));
  });
  cy.get('#chart-container [data-oc-drop], #chart-container .allowedDrop').should('not.exist');
}

describe('Sibling order in the editing demos', () => {
  it('inserts ordered batches before and immediately after the same anchor', () => {
    cy.visit('demo/insert-siblings.html');
    function checkBatch(ids, names) {
      expectChildren('director', ids);
      cy.get('#result').should('have.text', names.join(' → '));
    }
    cy.get('#before').click();
    checkBatch(['platform', 'team-1', 'team-2', 'design', 'ops'],
      ['Platform', 'Team 1', 'Team 2', 'Design', 'Operations']);
    cy.get('#after').click();
    cy.get('#after').click();
    checkBatch(['platform', 'team-1', 'team-2', 'design', 'team-5', 'team-6', 'team-3', 'team-4', 'ops'],
      ['Platform', 'Team 1', 'Team 2', 'Design', 'Team 5', 'Team 6', 'Team 3', 'Team 4', 'Operations']);
  });

  it('moves a collapsed team and its descendants after a sibling, without reopening it', () => {
    cy.visit('demo/sort-siblings.html');
    cy.get('#platform').focus().children('.bottomEdge').click();
    cy.get('#api').should('not.be.visible');
    dragTo('platform', 'ops', 0.9, 'right');
    expectChildren('director', ['design', 'ops', 'platform']);
    expectChildren('platform', ['api']);
    expectFlatOrder(['Director', 'Design', 'Operations', 'Platform', 'API']);
    cy.get('#api').should('not.be.visible');
  });

  it('rejects a parent change in sort-only mode and distinguishes edges from centers in mixed mode', () => {
    cy.visit('demo/sort-siblings.html');
    dragTo('api', 'design', 0.5, null);
    expectChildren('platform', ['api']);
    expectFlatOrder(['Director', 'Platform', 'API', 'Design', 'Operations']);

    cy.get('#reparent').check();
    dragTo('ops', 'platform', 0.1, 'left');
    expectChildren('director', ['ops', 'platform', 'design']);
    dragTo('api', 'design', 0.5, 'inside');
    expectChildren('design', ['api']);
    expectFlatOrder(['Director', 'Operations', 'Platform', 'Design', 'API']);
  });

  it('sorts via touch on a narrow viewport', () => {
    cy.viewport(390, 844);
    cy.visit('demo/sort-siblings.html');
    cy.get('#platform').scrollIntoView().then($target => {
      const target = $target[0];
      const doc = target.ownerDocument;
      const win = doc.defaultView;
      const source = doc.getElementById('design');
      function touch(type, element, fraction) {
        const rect = element.getBoundingClientRect();
        const point = new win.Touch({ identifier: 1, target: source,
          clientX: rect.left + rect.width * fraction, clientY: rect.top + rect.height / 2 });
        source.dispatchEvent(new win.TouchEvent(type, { bubbles: true, cancelable: true,
          touches: type === 'touchend' ? [] : [point], changedTouches: [point] }));
      }
      touch('touchstart', source, 0.5);
      touch('touchmove', target, 0.1);
      expect(target.dataset.ocDrop).to.equal('left');
      touch('touchend', target, 0.1);
    });
    expectChildren('director', ['design', 'platform', 'ops']);
    expectFlatOrder(['Director', 'Design', 'Platform', 'API', 'Operations']);
  });
});
