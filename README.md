![OrgChart](./cover.png)

# OrgChart [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](./LICENSE) [![npm version](https://img.shields.io/npm/v/orgchart)](https://www.npmjs.com/package/orgchart)

**Other versions:** [Vanilla JavaScript (ES6)](https://github.com/dabeng/orgchartjs) · [Web Components](https://github.com/dabeng/webcomponents-orgchart) · [Vue.js](https://github.com/dabeng/vue-orgchart) · [Angular](https://github.com/dabeng/angular-orgchart) · [React](https://github.com/dabeng/react-orgchart)

## What it can do

- **Build charts from your data.** Use nested JSON, flat `parent_id` records, HTML lists, or grouped family-tree data. Load JSON locally or from a remote URL, and fetch more branches on demand through your application.
- **Show multiple reporting lines.** In 9.0 (in development), use `{ nodes, edges }` to show matrix and cross-level reporting in a top-down chart, with one card per person.
- **Lay out and explore large charts.** Choose from four tree directions and use vertical, compact, or hybrid tree layouts to save space. Expand or collapse branches with a mouse, touch, or keyboard, and pan and zoom to focus on an area.
- **Edit a tree in place.** Add or remove nodes, update card content, and drag nodes to change their parent or reorder siblings. Drag-and-drop editing is not available in multi-parent charts.
- **Customize cards and integrate with your app.** Use `nodeTemplate` or `createNode` to add content such as photos and badges. OrgChart runs without jQuery and ships with TypeScript declarations.
- **Save data or share a snapshot.** Export tree data as a hierarchy or flat records, or use `getGraph()` to save all graph nodes and edges, including collapsed relationships. Export the visible chart as PNG or PDF with `html2canvas` (PDF also requires `jsPDF`).

## [Docs](https://dabeng.github.io/OrgChart/docs/)

## [Demos](https://dabeng.github.io/OrgChart/)
