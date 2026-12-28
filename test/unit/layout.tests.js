const assert = require('node:assert/strict');
const vm = require('node:vm');
const { buildSync } = require('esbuild');

describe('headless layout', function () {
  it('breaks graph strokes at crossings in either direction but preserves junctions', function () {
    const bundle = buildSync({
      entryPoints: ['./src/renderers/Drawing.ts'], bundle: true, platform: 'node',
      format: 'iife', globalName: 'drawing', write: false
    });
    const { drawRoute, graphRoutePath, verticalSegments } = vm.runInNewContext(bundle.outputFiles[0].text + '\ndrawing');
    const verticals = verticalSegments([[[20, 0], [20, 20]], [[30, 10], [30, 20]]]);
    const points = [[40, 10], [0, 10]];
    const lines = [];
    drawRoute({ moveTo: (x, y) => lines.push(['M', x, y]), lineTo: (x, y) => lines.push(['L', x, y]) },
      { kind: 'route', points, verticals });
    assert.deepEqual(lines, [['M', 40, 10], ['L', 23, 10], ['M', 17, 10], ['L', 0, 10]]);
    assert.equal(graphRoutePath(points.reverse(), verticals), 'M 0 10 H 17 M 23 10 H 40');
  });

  it('reserves measured decorations and omits only the title when a card runs out of space', function () {
    const bundle = buildSync({
      entryPoints: ['./src/renderers/Drawing.ts'], bundle: true, platform: 'node',
      format: 'iife', globalName: 'drawing', write: false
    });
    const { drawParts } = vm.runInNewContext(bundle.outputFiles[0].text + '\ndrawing');
    function parts(width) {
      const output = [];
      drawParts({ title: 'A', avatar: 'photo', content: 'B', office: 'legacy' },
        { badge: 'new', statusColor: 'green', textAlign: 'right' }, width, 40, 20, true,
        text => text.length * 8, part => output.push(part));
      return output;
    }
    const wide = parts(160);
    const title = wide.find(part => part.role === 'title');
    const dot = wide.find(part => part.kind === 'status');
    const badge = wide.find(part => part.kind === 'badge');
    assert.ok(title.x <= dot.x - dot.radius && dot.x + dot.radius <= badge.x);
    assert.equal(badge.value, 'new');
    assert.deepEqual(parts(48).filter(part => part.kind === 'text').map(part => part.value), ['B']);
  });

  it('keeps uniform leaves arithmetic and recalculates filtered geometry without browser globals', function () {
    const bundle = buildSync({
      stdin: { resolveDir: process.cwd(), contents: `
        export * from './src/layout/LayoutEngine';
        export * from './src/models/LayoutRules';
        export * from './src/models/TreeData';` },
      platform: 'node', bundle: true, format: 'iife', globalName: 'layout', write: false
    });
    const engine = vm.runInNewContext(bundle.outputFiles[0].text + '\nlayout');
    const scene = new engine.LayoutScene('tree', {
      width: 100, height: 40, column: 120, row: 50, indent: 5, gutter: 5, grid: 20, levelGap: 70
    });
    const root = { children: [{ id: 0 }, { id: 1 }, { id: 2 }] };
    const input = {
      root, options: { visibleLevel: Infinity }, visibility: engine.treeVisibility(),
      compactAt: engine.compactRule({ nodeId: 'id' }), isClosed: () => false,
      childrenOfNode: engine.childrenOfNode, isFamilySource: engine.isFamilySource,
      compactColumns: engine.compactColumns, familyColumns: engine.familyColumns
    };
    const all = engine.computeLayout(scene, input);
    assert.equal(all.width, 360);
    assert.equal(all.leaves, root.children);
    assert.equal(all.children.length, 0);
    const filtered = engine.computeLayout(scene, { ...input, include: node => node.id === 0 });
    assert.equal(filtered.width, 120);
    assert.equal(filtered.leaves[0], root.children[0]);
    assert.equal(root.children.length, 3);
  });
});
