const picker = '.demo-theme-picker select';

describe('Demo theme picker', () => {
  it('switches the current demo between DOM and Canvas without resetting its theme', () => {
    cy.visit('demo/local-datasource.html');
    cy.get('[name="demo-renderer"][value="dom"]').should('be.checked');
    cy.get(picker).select('blue');
    cy.get('[name="demo-renderer"][value="canvas"]').check();
    cy.get('#chart-container canvas').should('be.visible');
    cy.get('[name="demo-renderer"][value="dom"]').check();
    cy.get('#chart-container canvas').should('not.exist');
    cy.contains('#chart-container .title', 'Lao Lao').should('be.visible');
    cy.get(picker).should('have.value', 'blue');
  });

  it('keeps the picker at the top right without covering the title or description', () => {
    cy.visit('demo/local-datasource.html');
    for (const width of [1100, 320]) {
      cy.viewport(width, 700);
      cy.get(picker).should(($select) => {
        const label = $select[0].parentElement.getBoundingClientRect();
        const header = $select[0].closest('.demo-notes');
        const title = header.querySelector('h1').getBoundingClientRect();
        const description = header.querySelector('p').getBoundingClientRect();
        expect(label.top).to.be.closeTo(title.top, 1);
        expect(label.right).to.be.closeTo(description.right, 1);
        expect(title.right).to.be.at.most(label.left);
        expect(label.bottom).to.be.at.most(description.top);
      });
    }
  });

  it('switches an existing tree and keeps the selected palette when the demo reloads its data', () => {
    cy.visit('demo/reload-data.html');
    cy.get(picker).should('have.value', 'green');
    cy.contains('.title', 'Lao Lao').then(($title) => {
      const original = $title.css('color');
      cy.get(picker).select('red');
      cy.contains('.title', 'Lao Lao').should(($updated) => {
        expect($updated[0]).to.equal($title[0]);
        expect($updated.css('color')).not.to.equal(original);
        expect($updated.css('background-color')).to.equal('rgb(255, 255, 255)');
      }).then(($red) => {
        const red = $red.css('color');
        cy.get('#btn-chart2').click();
        cy.contains('.title', 'Su Miao').should('have.css', 'color', red);
        cy.get(picker).select('blue');
        cy.contains('.title', 'Su Miao').should('not.have.css', 'color', red);
        cy.get(picker).select('green');
        cy.contains('.title', 'Su Miao').should('have.css', 'color', original);
      });
    });
  });

  it('recolors SVG paths for display and export without reopening collapsed branches', () => {
    cy.visit('demo/multi-parent.html');
    cy.get('#assistant .graph-toggle').click();
    cy.get('.graph-lines path[d]').first().then(($path) => {
      const oldStroke = $path.attr('stroke');
      const route = $path.attr('d');
      cy.get(picker).select('blue');
      cy.get('.graph-lines path[d]').first().should(($updated) => {
        expect($updated[0]).to.equal($path[0]);
        expect($updated.attr('d')).to.equal(route);
        expect($updated.attr('stroke')).not.to.equal(oldStroke);
        expect($updated.css('stroke')).to.equal($updated.attr('stroke'));
      });
    });
    cy.get('#assistant .graph-toggle').should('have.attr', 'aria-expanded', 'false');
  });

  it('updates minimap markers but preserves an explicitly colored department', () => {
    cy.visit('demo/minimap.html');
    cy.contains('.title', 'Lao Lao').click();
    cy.get(picker).select('blue');
    cy.get('.orgchart-minimap-node').first().then(($marker) => {
      const original = $marker.css('background-color');
      cy.get(picker).select('red');
      cy.get('.orgchart-minimap-node').first().should('not.have.css', 'background-color', original);
    });
    cy.visit('demo/color-coded.html');
    cy.get('.product-dept > .title').first().then(($title) => {
      const departmentColor = $title.css('background-color');
      cy.get(picker).select('blue');
      cy.get('.product-dept > .title').first().should('have.css', 'background-color', departmentColor);
    });
  });
});
