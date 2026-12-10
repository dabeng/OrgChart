import OrgChart = require('orgchart');

interface Employee { key: number; department: string }

const chart = new OrgChart<Employee>('#chart', {
  nodeId: 'key',
  data: [{ key: 0, parent_id: null, department: 'Engineering' }],
  createNode(node, employee) { node.dataset.department = employee.department.toLowerCase(); },
  compact: employee => employee.key === 0
});
const root = document.createElement('div');
chart.setOptions({ sortableSiblings: true, draggable: false });
chart.addSiblings(root, [{ key: 3, department: 'Design' }], 'after');
// @ts-expect-error Positions refer to data order, not a screen direction.
chart.addSiblings(root, [], 'left');
const parent: HTMLElement | null = chart.getRelatedNodes(root, 'parent');
const edited: HTMLElement | null = chart.updateNode(0, { name: 'Taylor', department: 'Engineering' });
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
// @ts-expect-error Unknown direction.
chart.setOptions('direction', 'horizontal');
// @ts-expect-error Marketing is not a numeric employee identifier.
chart.addChildren(root, [{ key: 'Marketing', department: 'Marketing' }]);
// @ts-expect-error Export supports only PNG and PDF.
chart.export('chart', 'svg');
