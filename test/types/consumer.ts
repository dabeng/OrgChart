import OrgChart = require('orgchart');

interface Employee { key: number; department: string }

const chart = new OrgChart<Employee>('#chart', {
  nodeId: 'key',
  data: [{ key: 0, parent_id: null, department: 'Engineering' }],
  createNode(node, employee) { node.dataset.department = employee.department.toLowerCase(); },
  canvasAutoSize: true,
  nodeStyle: employee => employee.key === 0 ? { backgroundColor: '#fff', color: '#123', contentColor: '#456',
    avatarSize: 16, avatarRadius: 4, badge: 'Lead', badgeColor: '#123', badgeTextColor: '#fff',
    statusColor: '#456', textAlign: 'left' } : undefined,
  canDrop: ({ draggedData, parentData, targetData }) =>
    draggedData.department === targetData.department && parentData?.key !== targetData.key,
  contextMenu(context) {
    if (context.type === 'node') return [{ label: context.data.department, keepOpen: true, action(ctx, click) {
      if (ctx.type === 'node' && !click.shiftKey) ctx.node?.focus();
    } }];
    if (context.type === 'textBox') return context.editor.readOnly ? false : null;
    if (context.type === 'edge') return document.getElementById(String(context.edge.to));
    return null;
  },
  compact: employee => employee.key === 0
});
const root = document.createElement('div');
const note: HTMLDivElement = chart.addTextBox({ x: 10, y: 20, text: 'Notes' });
const notes: Required<OrgChart.TextBox>[] = chart.getTextBoxes();
if (chart.copySelection([note]) && chart.canPaste()) chart.pasteSelection({ x: 50, y: 80 });
chart.cutSelection();
chart.removeTextBox(note);
chart.addTextBox(notes[0]);
chart.setOptions({ sortableSiblings: true, draggable: false });
chart.addSiblings(root, [{ key: 3, department: 'Design' }], 'after');
// @ts-expect-error Positions refer to data order, not a screen direction.
chart.addSiblings(root, [], 'left');
const parent: HTMLElement | null = chart.getRelatedNodes(root, 'parent');
const parentData: OrgChart.NodeSnapshot<Employee> | null = chart.getParent(2);
chart.getChildren('0').forEach(child => child.department.toLowerCase());
chart.resetView();
chart.resetView(true);
chart.selectNode(0);
chart.centerNode(0) satisfies boolean;
const employeeRef: OrgChart.NodeRef<Employee> = chart.getNodeRef(0);
chart.batch(() => chart.updateNode(0, { department: 'QA' }));
chart.loadChildren(0, async (parent, signal) => {
  signal.throwIfAborted();
  return [{ key: 1, department: parent.data.department }];
}) satisfies Promise<void>;
chart.cancelLoad(0) satisfies boolean;
chart.setOptions('enhancedInteractions', true);
chart.selectNodes(chart.searchNodes('Engineering'));
chart.filterNodes(node => node.department === 'Design');
chart.clearFilter();
chart.getSelectedIds() satisfies OrgChart.Id[];
chart.centerNode(0, 200);
chart.setOptions({ history: 30, workerLayout: true, connectorStyle: { route: 'bezier', width: 3 },
  nodeStyle: () => ({ fontWeight: 600, borderRadius: 4, selectedColor: '#abc' }) });
if (chart.canUndo()) chart.undo();
if (chart.canRedo()) chart.redo();
chart.clearHistory();
chart.exportSVG() satisfies string;
chart.exportTiles({ onTile: tile => { tile.canvas.toDataURL(); } }) satisfies Promise<number>;
chart.exportPages({ margin: 12, orientation: 'landscape' }) satisfies Promise<number>;
employeeRef.data.department.toLowerCase();
employeeRef.parents().forEach(manager => manager.department.toLowerCase());
employeeRef.update({ department: 'Sales' });
employeeRef.element?.focus();
// @ts-expect-error Node references retain the employee field types.
employeeRef.update({ department: 42 });
chart.getSelectedNode()?.department.toLowerCase();
chart.clearSelection();
chart.getRelatedNodes(2, 'siblings').forEach(peer => peer.key.toFixed());
chart.addChildren(0, [{ key: 2, department: 'Sales' }]);
chart.addDescendants([{ key: 12, department: 'Design' }], 0);
chart.addSiblings(2, [{ key: 3, department: 'Support' }], 'before');
chart.hideSiblings(2);
chart.showParent(2);
const edited: HTMLElement | null = chart.updateNode(0, { name: 'Taylor', department: 'Engineering' });
chart.hideChildren(0);
chart.showChildren('0');
chart.removeNodes(3);
// @ts-expect-error Keep the application's field types when patching a node.
chart.updateNode(0, { department: 42 });
// @ts-expect-error Content updates cannot replace a branch.
chart.updateNode(0, { children: [] });
chart.getRelatedNodes(root, 'children').forEach(child => child.focus());
chart.setOptions('direction', 'l2r').setOptions({ zoom: true });
const result = chart.export('chart', 'pdf');
if (result) result.then(canvas => canvas.getContext('2d'));
const hierarchy = chart.getHierarchy(true);
if (typeof hierarchy !== 'string' && !Array.isArray(hierarchy)) hierarchy.department.toLowerCase();

new OrgChart({ chartContainer: root, data: { name: 'Root', children: [{ name: 'Child' }] } });
OrgChart({ container: root, data: [[{ name: 'Parent', children: [[{ name: 'Child' }]] }]] });
new OrgChart(root, { data: document.createElement('ul') }).addChildren(root, [{ name: 'Team' }]);
const options: OrgChart.Options<Employee> = {
  chartContainer: root, data: { key: 1, department: 'Engineering' }
};
new OrgChart(options);
const matrix: OrgChart.GraphData<Employee> = {
  nodes: [{ key: 0, department: 'Engineering' }, { key: 1, department: 'Product' }],
  edges: [{ from: 0, to: 1, kind: 'project' }]
};
const graphChart = new OrgChart<Employee>(root, { nodeId: 'key', data: matrix });
const review: OrgChart.GraphDiff = OrgChart.compareGraphs(matrix, matrix, { nodeId: 'key', nodeTitle: 'department' });
review.edges.changed.forEach(change => change.before.kind?.toLowerCase());
graphChart.init({ data: graphChart.getGraph() });
graphChart.getGraph().nodes[0].department.toLowerCase();
graphChart.getParents(root).forEach(node => node.focus());
graphChart.setOptions({ dataFormat: 'graph', edgeTypes: { project: { label: 'Delivery', lineStyle: 'dashed' } } });
graphChart.getEdges({ to: 0, kind: 'project' }).forEach(edge => edge.kind?.toUpperCase());
// @ts-expect-error Line styles describe a solid or a dashed connector.
graphChart.setOptions('edgeTypes', { project: { lineStyle: 'curve' } });
// @ts-expect-error Graph relationships belong in edges, not in employee records.
matrix.nodes.push({ key: 2, department: 'Design', parent_id: 0 });
// @ts-expect-error Unknown direction.
chart.setOptions('direction', 'horizontal');
// @ts-expect-error Marketing is not a numeric employee identifier.
chart.addChildren(root, [{ key: 'Marketing', department: 'Marketing' }]);
// @ts-expect-error Export supports only PNG and PDF.
chart.export('chart', 'svg');
