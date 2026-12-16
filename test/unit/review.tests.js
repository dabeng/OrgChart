const assert = require('node:assert/strict');
const OrgChart = require('../../dist/js/orgchart');

describe('OrgChart.compareGraphs', () => {
  const options = { nodeId: 'key', nodeTitle: 'label' };
  const before = { nodes: [{ key: 0, label: 'Root' }, { key: 'a' }, { key: 'b' }],
    edges: [{ from: 0, to: 'a', kind: 'backup' }, { from: 'a', to: 'b' }] };
  it('matches stable IDs and distinguishes duty changes, reversals and renames without mutating input', () => {
    const after = { nodes: [{ key: 'b' }, { key: '0', label: 'Group' }, { key: 'a' }],
      edges: [{ from: '0', to: 'a', kind: 'owner' }, { from: 'b', to: 'a' }] };
    const snapshot = JSON.stringify([before, after]);
    const diff = OrgChart.compareGraphs(before, after, options);
    assert.deepEqual(diff.nodes[0], { id: '0', before: 'Root', after: 'Group', status: 'renamed' });
    assert.deepEqual(diff.edges, { ended: [before.edges[1]], started: [after.edges[1]], continuing: [],
      changed: [{ before: before.edges[0], after: after.edges[0] }] });
    diff.edges.changed[0].before.kind = 'edited';
    assert.equal(JSON.stringify([before, after]), snapshot);
  });
  it('rejects invalid snapshots, including duplicate numeric/string IDs and dangling edges', () => {
    for (const [bad, error] of [
      [{ nodes: [{ key: 0 }, { key: '0' }], edges: [] }, /Duplicate.*ID/],
      [{ ...before, edges: [{ from: 0, to: 'missing' }] }, /Unknown.*endpoint/],
      [{ ...before, edges: [{ from: 0, to: 0 }] }, /cycle/]
    ]) assert.throws(() => OrgChart.compareGraphs(before, bad, options), error);
  });
});
