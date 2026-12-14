![OrgChart](../cover.png)

# OrgChart [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](../LICENSE) [![npm version](https://img.shields.io/npm/v/orgchart)](https://www.npmjs.com/package/orgchart)

[Online documentation](https://dabeng.github.io/OrgChart/docs/) | [简体中文](./README.zh-cn.md) | [繁體中文](./README.zh-tw.md)

OrgChart uses HTML cards in every chart. Traditional trees draw their connectors with CSS; multi-parent graphs add an inline SVG layer for reporting lines.

**Other versions:** [Vanilla JavaScript (ES6)](https://github.com/dabeng/orgchartjs) · [Web Components](https://github.com/dabeng/webcomponents-orgchart) · [Vue.js](https://github.com/dabeng/vue-orgchart) · [Angular](https://github.com/dabeng/angular-orgchart) · [React](https://github.com/dabeng/react-orgchart)

## Version Milestones

- Since version 3.0, we use nested ul to construct tree-like chart instead of nested table.
- Since version 4.0, users build up the ajax datasoure by themselves.
- Since version 5.0, users are allowed to build up the family tree.
- Since version 6.0, The orgchart component has been reverted to native implementation and no longer relies on jQuery.
- Version 7.0 removed the `relationship` field. Expand/collapse controls reflect the nodes already loaded; the application decides when to fetch more.
- Version 8.0 added support for flat records linked by `parent_id`. Use `getFlatDatasource()` to export the edited tree in the same format.
- Version 8.1 introduced a TypeScript implementation and bundled type declarations.
- Version 8.2 added keyboard controls for expanding and collapsing branches, in-place node updates, and drag-and-drop reordering of siblings.
- Version 9.0 (in development) adds multi-parent charts using `{ nodes, edges }`. An employee can report to managers at different levels and still appear on a single card.

## How charts are rendered

“Native DOM” does not mean “HTML and CSS only”: inline SVG elements are also part of the browser DOM. Multi-parent support changes **how reporting lines are drawn**, not how employee cards are rendered. The datasource selects the renderer; there is no SVG switch.

| Datasource | Cards and connectors |
| --- | --- |
| Nested tree, flat `parent_id` rows, HTML `<ul>`, or grouped family data | The existing HTML tree renderer draws branches with CSS borders and pseudo-elements. It does not add an SVG layer for reporting lines. |
| Graph object `{ nodes, edges }` | Each employee has one HTML card. A separate inline `<svg>` behind the cards contains one `<path>` per reporting relationship, including links between adjacent levels. |

An HTML element can have only one DOM parent. Nesting a shared employee under two managers would duplicate the card; nesting it under only one would leave the other relationship unrepresented. The graph layout instead places the card below its deepest manager, computes horizontal and vertical routes, and uses SVG to draw them. SVG does not decide the layout or the reporting structure. See the [Managers at different levels demo (Data: nodes and reporting lines; SVG connectors)](../demo/multi-parent.html).

**Compatibility and customization.** Existing tree and family charts need no migration. In graph mode, `nodeTemplate` and `createNode` still customize HTML cards, but CSS targeting tree connector pseudo-elements does not style SVG paths. Use `--oc-line-color` on `.orgchart` to set the connector color in either renderer. Pan and zoom move the cards and lines together. Graph mode currently uses a top-down layout; tree-specific dragging and sibling sorting do not apply.

**Dependencies and export.** The graph uses the browser's built-in SVG support, not an external drawing library or a canvas for live rendering. An inline SVG layer is **not** an SVG-file export: PNG/PDF capture the visible chart with `html2canvas` (PDF also needs `jsPDF`). Use `getGraph()` for the complete node and edge data, including collapsed relationships.

## Features
- Supports both local data and remote data (JSON).
- Smooth expand/collapse effects based on CSS3 transitions.
- Lay out tree charts in four orientations.
- Change a tree's structure by dragging and dropping nodes.
- Allows user to edit orgchart dynamically and save the final hierarchy as a JSON object.
- Supports exporting chart as a picture or pdf document.
- Supports pan and zoom.
- Allows user to customize the internal structure for every node.
- Users can adopt multiple solutions to build up a huge organization chart(please refer hybrid layout sections).
- touch-enabled plugin for mobile device.

## CDN
Users could find the related CDN support for OrgChart's CSS and JavaScript.

[![cdnjs](https://img.shields.io/cdnjs/v/orgchart)](https://cdnjs.com/libraries/orgchart) https://cdnjs.com/libraries/orgchart

## Installation
Of course, you can directly use the standalone build by including dist/js/orgchart.js and dist/css/orgchart.css in your webapps.
Rendering, editing and node drag/drop are built in; no additional tree-processing library is required. Load `html2canvas` only for image/PDF export, and load `jsPDF` additionally for PDF export.

### Install with Bower
```
# From version 1.0.2 on, users can install orgchart and add it to bower.json dependencies
$ bower install orgchart
```

### Install with npm
```
# From version 1.0.4 on, users can install orgchart with npm
$ npm install orgchart
```
In CommonJS environments, `require('orgchart')` exports the `OrgChart` constructor directly.

### TypeScript

Starting with 8.1.0, `orgchart` includes its own type declarations; no `@types` package is needed. Use a default import with ES module interop, or `import OrgChart = require('orgchart')` in CommonJS:

```ts
import OrgChart from 'orgchart';

interface Employee { id: number; name: string; department: string }
const chart = new OrgChart<Employee>('#chart-container', {
  data: { id: 1, name: 'Taylor', department: 'Engineering' },
  createNode(node, employee) { node.title = employee.department; }
});
```

The browser script still exposes `window.OrgChart`. Contributors should edit `src/orgchart.ts` and run `npm run build` to regenerate the distribution; `npm run test:types` checks the package's public types.

The core and the public TypeScript consumer tests both use `strict` mode with no exceptions. The core also checks return paths with `noImplicitReturns`.

FYI, [How to use jQuery Orchart in React](https://stackblitz.com/edit/vitejs-vite-hqv4nbdt)

## [Demos](https://dabeng.github.io/OrgChart/)

- [I want to render 10,000 nodes within 500 milliseconds](https://dabeng.github.io/OrgChart/10000-nodes.html)

![10000-nodes](https://dabeng.github.io/OrgChart/img/10000-nodes.png)

- [using ul datasource (nested HTML list)](https://dabeng.github.io/OrgChart/ul-datasource.html)(this feature comes from [Tobyee's good idea :blush:](https://github.com/dabeng/OrgChart/issues/1))

- [using local datasource](https://dabeng.github.io/OrgChart/local-datasource.html)
- [Expand and collapse branches using only the keyboard](https://dabeng.github.io/OrgChart/keyboard-navigation.html)

- [using flat rows with parent_id (flat parent_id rows)](https://dabeng.github.io/OrgChart/flat-datasource.html)
- [Switch between regional and dual reporting (Data: flat roster; SVG connectors in dual view)](../demo/global-reporting.html): switch the same roster from a regional tree to a graph with functional managers, without duplicating a lab team.
- [Bicycle parts tree (SKU + quantity tree)](../demo/bicycle-parts.html): multiply quantities down assembly branches and combine repeated part numbers into a picking list. Change the batch size without reopening collapsed branches.

- [Managers at different levels (Data: nodes and reporting lines; SVG connectors)](../demo/multi-parent.html)
- [Matrix reporting: who manages which responsibility? (Data: functional and project reporting lines; SVG connectors)](../demo/matrix-reporting.html)
- [Layered layout: trace, pan and zoom shared reporting paths (Data: nodes and reporting lines; SVG connectors)](../demo/layered-layout.html)

**From business data to a graph.** These examples adapt their own sources to `{ nodes, edges }`; they are not new built-in input formats. Each rendered snapshot must still be acyclic.

| Demo | What you can explore |
| --- | --- |
| [Trace direct and indirect ownership (Data: shareholdings table; SVG connectors)](../demo/joint-ventures.html) | Trace an investor's economic interest in a joint venture. Multiply stakes along each ownership path, then add the contributions. |
| [Replay a management handover (Data: assignments with start and end dates; SVG connectors)](../demo/reorg-timeline.html) | Compare the day before a handover, the first day of joint management and the first day under the new manager alone. |
| [Find service owners and backups (Data: service × team matrix; SVG connectors)](../demo/service-coverage.html) | Turn each nonempty cell into an owner or backup assignment. Reverse the view or hide backups without editing the source table. |

- [I wanna pan&zoom the orgchart](https://dabeng.github.io/OrgChart/pan-zoom.html)

- I wanna align orgchart with different orientation**(this feature comes from [the good idea of fvlima and badulesia :blush:](https://github.com/dabeng/OrgChart/issues/5))

  Top to Bottom -- default direction, as you can see all other examples on this page.

  [Bottom to Top](https://dabeng.github.io/OrgChart/bottom2top.html)

  [Left to Right](https://dabeng.github.io/OrgChart/left2right.html)

  [Right to Left](https://dabeng.github.io/OrgChart/right2left.html)

- [I wanna show/hide left/right sibling nodes respectively by clicking left/right arrow](https://dabeng.github.io/OrgChart/toggle-sibs-resp.html)

- [I wanna load datasource through ajax](https://dabeng.github.io/OrgChart/ajax-datasource.html)

- [I wanna load data on-demand](https://dabeng.github.io/OrgChart/ondemand-loading-data.html)

![ondemand-loading-data](http://dabeng.github.io/OrgChart/img/ondemand-loading-data.gif)

**Note:** the library manages expand/collapse controls only for loaded nodes. The demo creates separate request buttons and handles loading through application code; no relationship metadata or loading callback option is required.

- [I wanna customize the structure of node](https://dabeng.github.io/OrgChart/option-createNode.html)

- [I wanna export the organization chart as a picture](https://dabeng.github.io/OrgChart/export-chart.html)

Here, we need the help from [html2canvas](https://github.com/niklasvh/html2canvas).

**Note:**

(1) if you wanna export something in IE or Edge, please introduce [es6-promise.auto.js](https://github.com/stefanpenner/es6-promise) firstly.

(2) if your OS is windows, please check your display scaling settings. For the perfact exported picture, you'd better adjust "Change the size of text, apps, and other items" to 100%.(thanks for [sayamkrai](https://github.com/sayamkrai)'s [exploration](https://github.com/dabeng/OrgChart/issues/152))

(3) Besides, if you wanna export a pdf format or your orgchart includes picture, you have to introduce [jspdf](https://github.com/MrRio/jsPDF) and set "exportFileextension" option to "pdf".

- [I wanna export the orgchart with nodes containing pictures](https://dabeng.github.io/OrgChart/export-chart-with-pictures.html)

You need to set crossorigin to anonymous for your img tags.

![export-chart-with-pictures](http://dabeng.github.io/OrgChart/img/export-chart-with-pictures.png)

- [I wanna itegrate organization chart with geographic information](https://dabeng.github.io/OrgChart/integrate-map.html)

Here, we fall back on [OpenLayers](https://github.com/openlayers/ol3). It's the most aewsome open-source js library for Web GIS you sholdn't miss.

- [I wanna edit orgchart](https://dabeng.github.io/OrgChart/edit-chart.html)

With the help of exposed core methods(addParent(), addSiblings(), addChildren(), removeNodes()) of orgchart plugin, we can finish this task easily.

- [Edit a node's name and job title, then download the updated JSON](https://dabeng.github.io/OrgChart/update-node.html)

- [I wanna drag & drop the nodes of orgchart](https://dabeng.github.io/OrgChart/drag-drop.html)

Users are allowed to drag & drop the nodes of orgchart when option "draggable" is assigned to true(**Note**: this feature doesn't work on IE due to its poor support for HTML5 drag & drop API).

Furthermore, users can make use of option dropCriteria to inject their custom limitations on drag & drop. As shown below, we don't want an manager employee to be under a engineer under no circumstance.

- [I want a method that can describe the hierarchy of orgchart (nested HTML list)](https://dabeng.github.io/OrgChart/get-hierarchy.html)

That's where getHierarchy() comes in.

- [I want a color-coded chart](https://dabeng.github.io/OrgChart/color-coded.html)

It's a so easy task, we just need to append id or className property to node data.

- [I want a hybrid(horizontal + vertical) chart](https://dabeng.github.io/OrgChart/vertical-level.html)

This feature is inspired by the issues([Aligning Children Vertical](https://github.com/dabeng/OrgChart/issues/46), [Hybrid(horizontal + vertical) OrgChart](https://github.com/dabeng/OrgChart/issues/61)). Thank [mfahadi](https://github.com/mfahadi) and [Destructrix](https://github.com/Destructrix) for their constructive suggestions:blush: Special thanks to [tedliang](https://github.com/tedliang) for his wonderful hybrid mode solution.

From now on, users never have to worry about how to align a huge of nodes in one screen of browser. The option "verticalLevel" allows users to align child nodes vertically from the given level.

When combined with `compact`, `verticalLevel` determines the layout from its configured level onward. Direction, depth limits and drag/drop continue to use the actual node hierarchy.

- [I want to collapse some nodes by default](https://dabeng.github.io/OrgChart/default-collapsed.html)

No problem. You just need to adjust a little detail of datasource with the help of option "collapse" and className "slide-up".

- [I want to refresh orgchart base on new options or datasource](https://dabeng.github.io/OrgChart/reload-data.html)

It's not a big deal. You just turn to the method init().

- [I want to use complex template to customize the internal structure of every node](https://dabeng.github.io/OrgChart/custom-template.html)

No problem. With the help of ES6 Template literals, we can customize the any complex node structure rather than the common title and content sections.

- [I want to position node in specific level. How can i do that ?](https://dabeng.github.io/OrgChart/level-offset.html)

![level-offset](http://dabeng.github.io/OrgChart/img/level-offset.png)

You need the solution based on new datasource structure with **levelOffset data prop** + callback createNode() + CSS custom properties(variables)

- [I want a orgchart with nodes of different widths](https://dabeng.github.io/OrgChart/nodes-of-different-widths.html)

![nodes-of-different-widths](http://dabeng.github.io/OrgChart/img/nodes-of-different-widths.png)

- [I want to drag&drop in the hybrid chart](https://dabeng.github.io/OrgChart/drag-drop-hybrid-chart.html)

- [ I only want specific children of a certain branch of the chart to be displayed as vertical. Is it possible to set VerticalLevel by data?](https://dabeng.github.io/OrgChart/data-prop-hybrid.html)

![data-prop-hybrid](http://dabeng.github.io/OrgChart/img/data-prop-hybrid.png)

**hybrid data property** is designed for your use case. Once node data includes a "hybrid" prop with truthy value, its descendant nodes will be arranged vertically.

- [I want to replace built-in icons with Font Awesome icons](https://dabeng.github.io/OrgChart/custom-icons.html)

- [ I want to alternate layout if children is too many](https://dabeng.github.io/OrgChart/data-prop-compact.html)

![data-prop-compact](http://dabeng.github.io/OrgChart/img/data-prop-compact.png)

**compact data property** is designed for your use case. Once node data includes a "compact" prop with truthy value, itself and its descendant nodes will be arranged with compact mode.

Compact layouts support `draggable`, `visibleLevel`, direction, pan, zoom and minimap together. Use `compact: true` to compact every branch, or a callback to select dense branches. `drag` is an alias for `draggable`; when both are supplied, `draggable` takes precedence. Compact drag/drop and node editing may rebuild the chart, so reacquire rendered node elements afterward.

Grouped family sources use the configured `nodeId` for every member and the same one-based depth as JSON and UL sources. Compact family children are arranged as household grids. Drag/drop and editing modify the selected member and its descendants, not its surrounding household; family mutations may rebuild rendered nodes. `getHierarchy()` preserves grouped family arrays, and related-node queries include all members with the same chart parent.

- [ I want to visualize genealogy/pedigree/family tree information (grouped family arrays)](https://dabeng.github.io/OrgChart/family-tree.html)

![family-tree](http://dabeng.github.io/OrgChart/img/family-tree.png)

We use the following two-dimensional array datasource to build up the Family Tree. Here, prop "gender" is optional.
```
var datascource = [
  [
    { 'id': '8', 'name': 'Lao Ye', 'title': 'Grandfather' },
    { 
      'id': '1', 'name': 'Lao Lao', 'title': 'Grandmother',  'outsider': true,
      'children': [
        [
          { 'id': '2', 'name': 'Bo miao', 'title': 'Aunt' }
        ],
        [
          { 'id': '3', 'name': 'Su Miao', 'title': 'Mother',
            'children': [
              [
              
                { 'id': '12', 'name': 'Pang Pang', 'title': 'Wife', 'outsider': true,
                  'children': [
                    [{ 'id': '7', 'name': 'Dan Dan', 'title': 'Daughter' }],
                    [{ 'id': '6', 'name': 'Er Dan', 'title': 'Daughter' }],
                  ]
                },
                { 'id': '5', 'name': 'Hei Hei', 'title': 'Me' },
              ]
            ]
          },
          { 'id': '9', 'name': 'Tie Hua', 'title': 'Father', 'outsider': true }
        ],
        [
          { 'id': '10', 'name': 'Hong miao', 'title': 'Aunt' }
        ]
      ]
    }
  ]
];
```

- [Build the same family tree from flat records (parent_id + family_id)](https://dabeng.github.io/OrgChart/family-tree-with-flat-datasource.html)

This demo adds `family_id` to each flat record to identify a spouse group, while `parent_id` points to the parent record that owns that group's descendants. Members of a group share the same `parent_id`; root groups use `null`. The page converts these rows into the existing grouped family-tree datasource before creating OrgChart. This conversion is demo-local: `family_id` is not a built-in data property or option, and `parent_id` alone does not encode spouse relationships.

- [I want to add property tags to family tree (grouped family arrays)](https://dabeng.github.io/OrgChart/familytree-custom-properties.html)

![familytree-custom-properties](http://dabeng.github.io/OrgChart/img/familytree-custom-properties.png)

- [I want to navigate the orgchart with a minimap](https://dabeng.github.io/OrgChart/minimap.html)

![minimap](http://dabeng.github.io/OrgChart/img/minimap.png)

Enable the `minimap` option to display an overview navigator. Drag its viewport to move the chart, or use the mouse wheel over the minimap to zoom.

### how to start up demos locally

- you have to install node.js v6+ because our unit tests are based on jsdom v11
- you have to install modern browsers because many behaviors of orgchart plugin are based on HTML5 and CSS3
- run ```npm install``` to install necessary dependencies
- Edit `src/scss/orgchart.scss` for the chart or `src/scss/style.scss` for the demos. Run `npm run build:css` to compile, lint and minify the styles. Applications can keep loading `dist/css/orgchart.min.css` without installing Sass.
- To update the [live demos](https://dabeng.github.io/OrgChart/), run `npm run deploy:demo` from your development branch. It runs the unit and integration tests, builds the demo assets, then publishes the contents of `demo/` to the root of `origin/gh-pages`. Existing Pages-only files are preserved. You need push access to `origin`, and GitHub Pages must serve the `gh-pages` branch from `/ (root)`. This does not publish an npm release.
- run ```npm test``` to run all tests including unit tests, integration tests and e2e tests
- run ```npm run build``` to generate production js&css files of plugin
- run ```npm start``` to start up local web server to host all the demos

### expand/collapse regression tests

Run `npm run e2e-tests:collapse` to run the unit/integration gates, synchronize demo assets, and verify all chart demos at 1200px and 390px. Chrome must be installed; set `CYPRESS_BROWSER` to select another installed Cypress browser. No separate server is needed. These cases also run through `npm test` and `npm run e2e-tests`. Browser startup errors and failed assertions fail the command.

The matrix discovers HTML pages from the demo directory and checks them against the index links, so new demos cannot silently escape coverage. It selects available parent, child, left/right sibling, vertical and compact controls for each layout and initial expansion state. Two toggle cycles cover pointer, Enter and Space activation, rapid repeat clicks, leave/re-enter during animation, final visibility, hidden descendants, arrow classes and control visibility. Real CSS transitions are sampled at 25% and 75% to verify intermediate opacity, movement and direction, then completed to check cleanup. Existing family-tree and depth-limit suites additionally check connector geometry and nested branch recovery.

External avatars use repository images, the obsolete Promise polyfill is omitted in modern test browsers, and the map provider API is replaced with a test double. OrgChart rendering and interaction code is not mocked; these checks do not verify third-party map tiles or map animations. Failure screenshots are saved under `test/cypress/screenshots/demo-collapse.cy.js`.

### family tree regression tests

Run `npm run e2e-tests:family-tree` to run the unit and integration gates, synchronize demo assets, and execute the dedicated Cypress suite for `demo/family-tree.html`. No separate development server is needed. The command exits with a failure if any family tree test fails. The suite is also included in the existing `npm test` and `npm run e2e-tests` commands.

The 70 end-to-end cases cover desktop (1200px) and narrow (390px) viewports: initial members, portraits and parent symbols; shared child controls from either spouse; both horizontal edges; ancestor chains; single-spouse descendant connectors; complete spouse restoration after hiding sibling families; nested branch recovery; keyboard and focus behavior; rapid and repeated operations; and spouse connector opacity and movement at intermediate animation frames. Avatar requests are served from repository images, and tests wait for actual state changes rather than fixed delays. Screenshots are saved under `test/cypress/screenshots/family-tree.cy.js`.

## Usage

### Instantiation Statement
```js
var oc = new OrgChart({
  chartContainer: '#chartContainerId',
  data: datasource
});
```

### Structure of Datasource
```js
{
  'id': 'rootNode', // It's a optional property which will be used as id attribute of node
  // and data-parent attribute, which contains the id of the parent node
  'collapsed': true, // By default, the children nodes of current node is hidden.
  'className': 'top-level', // It's a optional property
  // which will be used as className attribute of node.
  'nodeTitle': 'name', // This property is used to retrieve â€œtitleâ€ value in datasource
  'nodeContent': 'title',// This property is used to retrieve "content" value in datasource
  'children': [ // The property stands for nested nodes.
    { 'name': 'Bo Miao', 'title': 'department manager' },
    { 'name': 'Su Miao', 'title': 'department manager',
      'children': [
        { 'name': 'Tie Hua', 'title': 'senior engineer' },
        { 'name': 'Hei Hei', 'title': 'senior engineer' }
      ]
    },
    { 'name': 'Yu Jie', 'title': 'department manager' }
  ],
  'otherPro': anyValue // feel free to append any useful properties
};
```

#### Multiple managers on different levels

Pass `{ nodes, edges }` when an employee can report to several managers. List each person once. Each `{ from, to }` points **from a manager to a direct report**; none of those managers is primary. Reporting lines use horizontal and vertical segments, including when they span several levels.

```js
const oc = new OrgChart('#chart-container', { data: {
  nodes: [{ id: 'vp', name: 'VP' }, { id: 'lead', name: 'Team lead' }, { id: 'analyst', name: 'Analyst' }],
  edges: [{ from: 'vp', to: 'lead' }, { from: 'vp', to: 'analyst' }, { from: 'lead', to: 'analyst' }]
} });
```

The analyst appears once, below the team lead, with a second line from the VP. Collapsing the lead keeps the analyst visible through the VP. A card disappears only when no expanded path from a root reaches it. Multiple roots and isolated employees are allowed; duplicate IDs or edges, unknown endpoints and reporting cycles are rejected. IDs follow `nodeId` (default `id`); do not mix `children` or `parent_id` into graph records.

Graph mode uses the top-down layout, without compact/vertical tree layouts, drag or sibling sorting. For relationship changes, edit the result of `oc.getGraph()` and reload it with `oc.init({ data: graph })`. PNG and PDF show the current view; JSON includes even the hidden nodes and edges. [Try three managers at different levels and a shared report who also manages staff (Data: nodes and reporting lines; SVG connectors)](../demo/multi-parent.html).

Cross-level lines pass through spaces reserved between cards. A break at a crossing is not a reporting junction. Click or tab to a card to highlight its direct managers and reports; press Escape to clear. Collapsing a branch leaves the other cards in place.

#### Matrix reporting: give a relationship a meaning

The multi-parent graph is the **data model**; the layered layout is how it is drawn. Matrix reporting is one **use case**: Lin reports to Engineering for professional development and to the Project lead for delivery. Store that distinction on the edge, not the employee:

```js
const oc = new OrgChart('#chart', {
  data: { nodes: [{ id: 'eng', name: 'Engineering' }, { id: 'pm', name: 'Project lead' }, { id: 'lin', name: 'Lin' }],
    edges: [{ from: 'eng', to: 'lin', kind: 'functional' }, { from: 'pm', to: 'lin', kind: 'project' }] },
  edgeTypes: { functional: { label: 'Professional development', lineStyle: 'solid' },
    project: { label: 'Project delivery', lineStyle: 'dashed' } }
});
oc.getEdges({ to: 'lin' }); // Both managers and their responsibilities, even when collapsed.
```

`kind` is optional and application-defined. An unknown kind keeps its name and a solid line; a graph without kinds keeps its original appearance with no legend. The legend and line styles are included in PNG/PDF; `getGraph()` preserves `kind` in the data. A dashed line is not a secondary manager: styles never affect ranking or collapse. Two edges with the same `from` and `to` are still rejected, even with different kinds.

#### Flat Arrays with parent_id

Pass database rows directly as a one-dimensional array; no external converter is required:

```js
const oc = new OrgChart({
  chartContainer: '#chart-container',
  data: [
    { id: 1, name: 'ELECTRONICS', parent_id: null },
    { id: 2, name: 'TELEVISIONS', parent_id: 1 },
    { id: 3, name: 'LCD', parent_id: 2 }
  ]
});
```

Each nonempty array must have exactly one root, identified by `parent_id: null` or an omitted `parent_id`. IDs use the `nodeId` option (default `id`); numeric and string forms of the same ID match, and zero is valid. Rows may appear in any order; siblings retain their input order. Duplicate IDs, missing parents, missing/invalid IDs and cycles throw an error. An empty array renders no nodes.

OrgChart copies each row and derives `children` from `parent_id`, retaining other fields for `nodeTitle`, `nodeContent` and `createNode`. The original rows are not modified. Internally the datasource becomes a nested tree; editing, option changes and `getHierarchy()` use that tree, not a synchronized flat-table export. Existing two-dimensional family-tree arrays remain supported. See the [complete demo (flat parent_id rows)](../demo/flat-datasource.html).

**Keyboard navigation:** Press **Tab** to focus a node and reveal its available controls. Tab to a control, then press **Enter** or **Space** to expand or collapse that branch. **Shift+Tab** moves back. The focus ring shows where you are, and moving the mouse away does not remove a keyboard-focused control. Mouse hover and touch selection still work. [Try the keyboard-only demo](https://dabeng.github.io/OrgChart/keyboard-navigation.html).

The `createNode` callback runs without prebuilt interaction controls; customize icons through `icons` rather than querying initial arrow elements. For on-demand loading, create application-owned request buttons through `createNode` and handle requests with event delegation. Keep their behavior selectors separate from built-in controls, then insert loaded nodes with `addAncestors()`, `addChildren()`, or `addDescendants()`. `getNodeState()` describes loaded relations, not data that may exist on a server. The former relationship field and relation-preprocessing method are no longer supported.

### Data Props
<table>
  <thead>
    <tr>
      <th>Name</th>
      <th>Type</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>parent_id</td>
      <td>string / number / null</td>
      <td>Only for flat array datasources. Identifies the parent record using the field configured by nodeId (default: id). Set it to null or omit it for the root node. See <a href="#flat-arrays-with-parent_id">Flat Arrays with parent_id</a>.</td>
    </tr>
    <tr>
      <td>hybrid</td>
      <td>truthy value</td>
      <td>nodes will be arranged vertically if this property is set to true</td>
    </tr>
    <tr>
      <td>compact</td>
      <td>truthy value</td>
      <td>node will be rendered with compact mode if this property is set to true</td>
    </tr>
  </tbody>
</table>

### Options
<table>
  <thead>
    <tr>
      <th>Name</th>
      <th>Type</th>
      <th>Required</th>
      <th>Default</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>data</td>
      <td>object / array / HTMLUListElement</td>
      <td>yes</td>
      <td></td>
      <td>Datasource: a JSON tree object, flat parent_id rows, grouped family-tree arrays, a multi-parent <code>{ nodes, edges }</code> graph, or an HTML ul element. Flat rows and UL data are normalized internally so later option changes retain edits.</td>
    </tr>
    <tr>
      <td>dataFormat</td><td>'auto' / 'tree' / 'graph'</td><td>no</td><td>'auto'</td>
      <td>Normally the data shape selects the renderer. Use 'tree' for a legacy employee with custom nodes and edges fields, or 'graph' to require graph input. This setting persists across init calls; use 'auto' to restore detection.</td>
    </tr>
    <tr>
      <td>edgeTypes</td><td>object</td><td>no</td><td></td>
      <td>Graph only. Map kind names to an optional label and lineStyle ('solid' or 'dashed'); shown in the legend for kinds present in the data.</td>
    </tr>
    <tr>
      <td>pan</td>
      <td>boolean</td>
      <td>no</td>
      <td>false</td>
      <td>Users could pan the orgchart by mouse drag&drop if they enable this option.</td>
    </tr>
    <tr>
      <td>zoom</td>
      <td>boolean</td>
      <td>no</td>
      <td>false</td>
      <td>Users could zoomin/zoomout the orgchart by mouse wheel if they enable this option.</td>
    </tr>
    <tr>
      <td>minimap</td>
      <td>boolean</td>
      <td>no</td>
      <td>false</td>
      <td>Displays an overview navigator. Drag its viewport to move the chart, or use the wheel over the minimap to zoom. Minimap wheel zoom remains available when zoom is false.</td>
    </tr>
    <tr>
      <td>zoominLimit</td>
      <td>number</td>
      <td>no</td>
      <td>7</td>
      <td>Inclusive maximum scale. Zoom steps are clamped to this bound. Limits must be finite, positive, and ordered.</td>
    </tr>
    <tr>
      <td>zoomoutLimit</td>
      <td>number</td>
      <td>no</td>
      <td>0.5</td>
      <td>Inclusive minimum scale. It must not exceed zoominLimit. Invalid limits throw a RangeError before the chart is replaced.</td>
    </tr>
    <tr>
      <td>direction</td>
      <td>string</td>
      <td>no</td>
      <td>"t2b"</td>
      <td>The available values are t2b(implies "top to bottom", it's default value), b2t(implies "bottom to top"), l2r(implies "left to right"), r2l(implies "right to left").</td>
    </tr>
    <tr>
      <td>verticalLevel</td>
      <td>integer(>=2)</td>
      <td>no</td>
      <td></td>
      <td>Users can make use of this option to align the nodes vertically from the specified level.</td>
    </tr>
    <tr>
      <td>toggleSiblingsResp</td>
      <td>boolean</td>
      <td>no</td>
      <td>false</td>
      <td>Once enable this option, users can show/hide left/right sibling nodes respectively by clicking left/right arrow.</td>
    </tr>
    <tr>
      <td>visibleLevel</td>
      <td>nonnegative integer or boolean</td>
      <td>no</td>
      <td>999</td>
      <td>It indicates the initially expanded depth. true uses the default depth (999); false shows the first level; 0 hides all initial nodes. Deeper branches can be expanded later.</td>
    </tr>
    <tr>
      <td>nodeTitle</td>
      <td>string</td>
      <td>no</td>
      <td>"name"</td>
      <td>It sets one property of datasource as text content of title section of orgchart node. In fact, users can create a simple orghcart with only nodeTitle option.</td>
    </tr>
    <tr>
      <td>nodeContent</td>
      <td>string</td>
      <td>no</td>
      <td></td>
      <td>It sets one property of datasource as text content of content section of orgchart node.</td>
    </tr>
    <tr>
      <td>nodeId</td>
      <td>string</td>
      <td>no</td>
      <td>"id"</td>
      <td>It sets one property of datasource as unique identifier of every orgchart node.</td>
    </tr>
    <tr>
      <td>nodeTemplate</td>
      <td>function</td>
      <td>no</td>
      <td></td>
      <td>It's a template generation function used to customize any complex internal structure of node. It receives only one parameter: "data" stands for json datasoure which will be used to render one node.</td>
    </tr>
    <tr>
      <td>createNode</td>
      <td>function</td>
      <td>no</td>
      <td></td>
      <td>It's a callback function used to customize every orgchart node. It receives two parameters: "node" stands for the single node element; "data" stands for datasource of single node.</td>
    </tr>
    <tr>
      <td>exportButton</td>
      <td>boolean</td>
      <td>no</td>
      <td>false</td>
      <td>It enable the export button for orgchart.</td>
    </tr>
    <tr>
      <td>exportButtonName</td>
      <td>string</td>
      <td>no</td>
      <td>"Export"</td>
      <td>It's export button name.</td>
    </tr>
    <tr>
      <td>exportFilename</td>
      <td>string</td>
      <td>no</td>
      <td>"OrgChart"</td>
      <td>It's filename when you export current orgchart as a picture.</td>
    </tr>
    <tr>
      <td>exportFileextension</td>
      <td>string</td>
      <td>no</td>
      <td>"png"</td>
      <td>Available values are png and pdf.</td>
    </tr>
    <tr>
      <td>exportScale</td>
      <td>number</td>
      <td>no</td>
      <td>2</td>
      <td>Requested canvas resolution multiplier for PNG and PDF. Nonpositive or nonfinite values fall back to 1. Large charts may use a lower multiplier.</td>
    </tr>
    <tr>
      <td>chartClass</td>
      <td>string</td>
      <td>no</td>
      <td>""</td>
      <td>when you wanna instantiate multiple orgcharts on one page, you should add diffent classname to them in order to distinguish them.</td>
    </tr>
    <tr>
      <td>sortableSiblings</td><td>boolean</td><td>no</td><td>false</td>
      <td>Drag to reorder siblings without changing parents or separating spouses. <code>dropCriteria</code> still applies, and both hierarchy and flat exports follow the new order. <a href="../demo/sort-siblings.html">Sort siblings demo</a>.</td>
    </tr>
    <tr>
      <td>draggable</td>
      <td>boolean</td>
      <td>no</td>
      <td>false</td>
      <td>Users can drag & drop the nodes of orgchart if they enable this option. **Note**: this feature doesn't work on IE due to its poor support for HTML5 drag & drop API.</td>
    </tr>
    <tr>
      <td>dropCriteria</td>
      <td>function</td>
      <td>no</td>
      <td></td>
      <td>Users can construct their own criteria to limit the relationships between dragged node and drop zone. Furtherly, this function accept three arguments(draggedNode, dragZone, dropZone) and just only return boolen values.</td>
    </tr>
    <tr>
      <td>initCompleted</td>
      <td>function</td>
      <td>no</td>
      <td></td>
      <td>It can often be useful to know when your table has fully been initialised, data loaded and rendered. It receives one parameter: "chart" stands for the initialized chart element.</td>
    </tr>
    <tr>
      <td>icons</td>
      <td>json</td>
      <td>no</td>
      <td></td>
      <td>Users can use this option to plug Font Awesome icons back in. Partial icon objects are merged with the defaults by field. Set icons.parentNode to customize the parent-node symbol.
        <pre>
          <code>
'icons': {
  'theme': 'fa-solid fa-sm',
  'parentNode': 'fa-user-tie',
  'expandToUp': 'fa-angles-up',
  'collapseToDown': 'fa-angles-down',
  'collapseToLeft': 'fa-angles-left',
  'expandToRight': 'fa-angles-right',
  'collapsed': 'fa-circle-plus',
  'expanded': 'fa-circle-minus'
}
          </code>
        </pre>
      </td>
    </tr>
    <tr>
      <td>compact</td>
      <td>boolean or function</td>
      <td>no</td>
      <td></td>
      <td>true compacts every branch; a callback receiving node data selects additional compact branches. Explicit compact data properties are preserved. Vertical/hybrid layout takes precedence at nodes where it applies.</td>
    </tr>
  </tbody>
</table>

### Methods
Create an instance with `new OrgChart(options)`. Its `chartContainer` and `chart` properties expose the native container and rendered chart elements.

```js
const oc = new OrgChart({ chartContainer: '#chartContainerId', data: datasource });
```

The [API reference](#api-reference) lists the available methods. Node and chart arguments are native `HTMLElement` instances; `updateNode` looks up a node by ID, and `getEdges` filters relationships by endpoint IDs or kind.

#### Data and lifecycle contracts
Initialization and editing copy node records and child arrays before adding internal layout metadata. Original datasource records are not modified; `createNode` receives the instance-owned record. Obtain current edits through `getHierarchy(true)` or `getFlatDatasource()`, rather than inspecting the original input. Default title/content fields render as text; HTML belongs in an explicitly trusted or sanitized `nodeTemplate`.

Since v8, an `<a>` string in a title field is displayed literally. To keep the default node layout and controls, store the label as plain text and build the link in `createNode`:

```js
new OrgChart({
  chartContainer: '#chart-container',
  data: { id: 'root', name: 'some text' },
  createNode: function (node, data) {
    if (data.id !== 'root') return;
    const title = node.querySelector(':scope > .title');
    const link = node.ownerDocument.createElement('a');
    link.href = 'something.html';
    link.textContent = data.name;
    title.replaceChild(link, title.lastChild);
  }
});
```

The link navigates normally without a custom click handler. If the URL comes from untrusted data, validate it before assigning `href`.

Compact and family edits update affected branches where possible, preserving selection, keyboard focus, expansion and viewport position. Nodes within a rebuilt branch can be replaced, so reacquire those elements afterward; unrelated branches remain intact during subtree updates. Root replacement and configuration changes still rebuild the chart. Call `destroy()` before removing a chart container to release global listeners, observers, pending transitions, drag previews and generated controls. Removing a tree root invokes the same cleanup.

Roots, branches and leaves all have the same white background at rest. Set `--oc-node-background` on `.orgchart` to change it for all cards, or opt into different root and branch colors with `--oc-root-background` and `--oc-branch-background`. `--oc-line-color` styles tree and graph connectors, `--oc-node-shadow` and `--oc-node-active-shadow` control elevation, and `--oc-control-color` and `--oc-control-hover-color` style the controls.

Every demo opens in **green**. Use **Theme** in the upper-right corner of the demo header to switch to **red** or **blue** without resetting the chart. The four directional arrows and expand/collapse buttons use a light theme color at rest; only the control under the pointer takes on the darker shade. The palettes change colors, not layout, and preserve explicit department colors and custom templates.

Hover and keyboard focus use a light theme tint (`--oc-hover-color`). Pressing or selecting a card uses a stronger tint (`--oc-selected-color`); selection persists when the pointer leaves. Text stays dark, with no added border. Keyboard focus retains a visible outline.

OrgChart reserves **three grid cells (60 CSS pixels) on every side** by default, measured from the cards to the edge of the paper, not the surrounding container. This applies to every tree direction and to graph charts. Browsers supporting `calc-size()` and `round()` round the paper up to whole cells. The [local datasource demo](../demo/local-datasource.html) additionally locks the expanded paper size so that folding branches or resizing the window does not shrink it.

Node cards have square corners by default. The title and content each measure 130 × 20 CSS pixels. The shadow follows this visible card, not the transparent space reserved for controls and connectors. `--oc-node-divider-color` controls the thin line between the rows; set it to `transparent` to hide it.

`--oc-node-width` and `--oc-row-height` control card geometry. `--oc-duration` controls branch transitions; reduced-motion preferences disable them without blocking state cleanup. Navigation and observer-driven minimap refreshes are coalesced per frame; public `updateMinimap()` remains synchronous.

The standalone script groups implementation methods by lifecycle, minimap, viewport, datasource queries, visibility, drag/drop, rendering/editing and export responsibilities. These internal groups are not additional public APIs; loading and publishing still use one script and one stylesheet.

#### API reference
| Call | Parameters | Return value and behavior |
| --- | --- | --- |
| `oc.init(options)` | Partial options object; use `data` to replace the data source. | Rebuilds the chart and returns `oc`. |
| `oc.destroy()` | None. | Releases chart resources and generated controls, restores managed host styles, sets `chart` to `null`, and returns `oc`; safe to call repeatedly. |
| `oc.setOptions(options)`<br>`oc.setOptions(name, value)` | Partial options object, or an option name and value. | Applies navigation/export settings in place; rebuilds for data, layout or node-rendering settings; returns `oc`. |
| `oc.attachMinimap()`<br>`oc.detachMinimap()`<br>`oc.updateMinimap(forceRefresh)` | `forceRefresh` is optional; `true` redraws preview nodes. | Creates, removes, or refreshes the minimap. Prefer `setOptions('minimap', value)` for normal enablement. |
| `oc.addAncestors(data, parentId)` | Ancestor data and the id of the ancestor node that receives the existing root. | Inserts ancestor hierarchy; no return value. |
| `oc.addDescendants(data, parent)` | Array of descendant data and a rendered parent `.node`. | Appends descendant hierarchy; no return value. |
| `oc.addParent(currentRoot, data)` | Rendered root `.node` and its new parent data. | Wraps the current root with a parent; no return value. |
| `oc.setOptions('sortableSiblings', enabled)` | Boolean, default `false`; independent of `draggable`. | Drag a subtree to an insertion line to reorder it under the same parent. With `draggable: true`, dropping on a highlighted center changes its parent instead. [Drag sorting demo](https://dabeng.github.io/OrgChart/sort-siblings.html) |
| `oc.addSiblings(node, data, position?)` | Rendered anchor, sibling data, optional `'before'` or `'after'`. | Inserts the batch in input order without enabling drag sorting. Omit `position` for the original behavior. No return value. [Positioned insertion demo](https://dabeng.github.io/OrgChart/insert-siblings.html) |
| `oc.addChildren(node, data)` | Rendered parent and an array of child data. | Adds child nodes; no return value. |
| `oc.removeNodes(node)` | Rendered `.node` to remove. | Removes the node and its descendants; no return value. |
| `oc.updateNode(id, patch)` | Node ID (string or number) and fields to change. | Updates content in place; returns the existing node, or `null` if not found. |
| `oc.getHierarchy(includeNodeData)` | Optional boolean, default `false`. | Returns a hierarchy object for tree sources or grouped arrays for family sources; returns an error string when the chart or required node ids are unavailable. |
| `oc.getFlatDatasource()` | None. | Returns node data as flat records with current parent_id references, null for roots, and generated family_id values for grouped family sources. Validation errors match getHierarchy(). |
| `oc.getGraph()` | Graph datasource only. | Returns `{ nodes, edges }` in input order, including hidden reports. Graph mode returns an error string from `getHierarchy()` and `getFlatDatasource()` rather than discarding relationships. |
| `oc.getEdges(filter?)` | Graph only. Optional `{ from?, to?, kind? }`; IDs use the same matching rules as graph endpoints. | Returns copies of all matching edge records in input order, including hidden relationships. Filters combine with AND; no filter returns all edges. Throws for tree data. |
| `oc.getParents(node)` | Rendered card. | Returns all direct managers, even when hidden. `getParent(node)` returns `null` when the node has no manager or more than one. |
| `oc.getNodeState(node, relation)` | Rendered `.node`; `relation` is `parent`, `children`, or `siblings`. | Returns `{ exist, visible }`. |
| `oc.getParent(node)` | Rendered `.node`. | Returns its parent `.node`, or `null`. |
| `oc.getChildren(node)`<br>`oc.getSiblings(node)` | Rendered `.node`. | Returns an array of direct child or sibling `.node` elements. |
| `oc.getRelatedNodes(node, relation)` | Rendered `.node`; `relation` is `parent`, `children`, or `siblings`. | Equivalent generalized query; parent returns a node or `null`, other relations return arrays. |
| `oc.hideParent(node)` / `oc.showParent(node)`<br>`oc.hideChildren(node)` / `oc.showChildren(node)` | Rendered `.node`. | Hides or reveals the related branch with the chart transition; no return value. |
| `oc.hideSiblings(node, direction)`<br>`oc.showSiblings(node, direction)` | Rendered `.node`; optional `direction` is `left` or `right`. | Hides or reveals siblings on one side, or all siblings when omitted; no return value. |
| `oc.setChartScale(chart, multiplier, zoomAnchor)` | Usually pass `oc.chart`; positive relative scale multiplier; optional viewport point `{ x, y }`. | Scales within configured zoom limits and keeps `zoomAnchor` fixed when supplied. |
| `oc.export(filename, extension)` | Optional filename and `png` or `pdf` extension. | Returns a Promise resolving to the rendered canvas after download, or `false` when unavailable/busy. Errors reject the Promise and dispatch `export-error.orgchart` with `detail.error`; success and failure both clear the mask. Requires html2canvas, and jsPDF for PDF. |
| `oc.exportPNG(canvas, filename)`<br>`oc.exportPDF(canvas, filename, exportScale)` | Prepared canvas; filename; PDF scale defaults to `1`. | Downloads the supplied canvas directly as PNG or PDF; normally call `export()` instead. |

#### init(newOptions)
It's the useful way when users want to re-initialize or refresh orgchart based on new options or reload new data.

#### setOptions(options) / setOptions(name, value)
Updates `pan`, `zoom`, `minimap`, zoom limits and export scale/filename/extension without rebuilding the chart. Other options rebuild the chart. Pass a partial options object, or an option name and value. Changes are retained by later `init()` calls; icon defaults are merged field by field. Reacquire node elements after a rebuild.

#### attachMinimap() / detachMinimap()
Creates or removes the minimap overlay for the current chart. Usually use `setOptions('minimap', true|false)` so the option state and overlay stay synchronized.

#### updateMinimap(forceRefresh)
Recalculates the minimap viewport after changing the chart transform or layout. Pass `true` to redraw the minimap node preview.

#### addAncestors(data, parentId)
Adds the ancestors for current orgchart.
<table>
  <thead>
    <tr>
      <th>Name</th>
      <th>Type</th>
      <th>Required</th>
      <th>Default</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>data</td>
      <td>json</td>
      <td>yes</td>
      <td></td>
      <td>datasource for building ancestors</td>
    </tr>
    <tr>
      <td>parentId</td>
      <td>string</td>
      <td>yes</td>
      <td></td>
      <td>append current orgchart to the parent node with parentId</td>
    </tr>
  </tbody>
</table>

#### addDescendants(data, parent)
Adds the descendants for specified parent node.
<table>
  <thead>
    <tr>
      <th>Name</th>
      <th>Type</th>
      <th>Required</th>
      <th>Default</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>data</td>
      <td>array</td>
      <td>yes</td>
      <td></td>
      <td>datasource for building descendants</td>
    </tr>
    <tr>
      <td>parent</td>
      <td>HTMLElement</td>
      <td>yes</td>
      <td></td>
      <td>append descendants to the parent node</td>
    </tr>
  </tbody>
</table>

#### addParent(currentRoot, data)
Adds parent node(actullay it's always root node) for current orgchart.
<table>
  <thead>
    <tr>
      <th>Name</th>
      <th>Type</th>
      <th>Required</th>
      <th>Default</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>currentRoot</td>
      <td>HTMLElement</td>
      <td>yes</td>
      <td></td>
      <td>current root node that the new parent node will wrap</td>
    </tr>
    <tr>
      <td>data</td>
      <td>json object</td>
      <td>yes</td>
      <td></td>
      <td>datasource for building root node</td>
    </tr>
  </tbody>
</table>

#### addSiblings(node, data, position?)

`oc.addSiblings(anchor, [x, y], 'after')` inserts `anchor, x, y`; `'before'` inserts `x, y, anchor`. Omit the position to keep the original behavior. Explicit placement needs an existing sibling list (not a single root). In a family chart, insertion is relative to the whole family group.

Both `getHierarchy(true)` and `getFlatDatasource()` reflect the new order. [Try inserting a batch before and after the same node](../demo/insert-siblings.html).
<table>
  <thead>
    <tr>
      <th>Name</th>
      <th>Type</th>
      <th>Required</th>
      <th>Default</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>node</td>
      <td>HTMLElement</td>
      <td>yes</td>
      <td></td>
      <td>we'll add sibling nodes based on this node</td>
    </tr>
    <tr>
      <td>data</td>
      <td>array</td>
      <td>yes</td>
      <td></td>
      <td>datasource for building sibling nodes</td>
    </tr>
    <tr>
      <td>position</td><td><code>'before'</code> or <code>'after'</code></td><td>no</td><td>omitted</td>
      <td>Insert immediately before or after the anchor in data order, regardless of chart orientation.</td>
    </tr>
  </tbody>
</table>

#### addChildren(node, data)
Adds child nodes for designed node.
<table>
  <thead>
    <tr>
      <th>Name</th>
      <th>Type</th>
      <th>Required</th>
      <th>Default</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>node</td>
      <td>HTMLElement</td>
      <td>yes</td>
      <td></td>
      <td>we'll add child nodes based on this node</td>
    </tr>
    <tr>
      <td>data</td>
      <td>array</td>
      <td>yes</td>
      <td></td>
      <td>datasource for building child nodes</td>
    </tr>
  </tbody>
</table>

#### removeNodes(node)
Removes the designated node and its descedant nodes.
<table>
  <thead>
    <tr>
      <th>Name</th>
      <th>Type</th>
      <th>Required</th>
      <th>Default</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>node</td>
      <td>HTMLElement</td>
      <td>yes</td>
      <td></td>
      <td>node to be removed</td>
    </tr>
  </tbody>
</table>

#### updateNode(id, patch)

Pass only the fields you want to change. The patch is shallow: omitted fields stay unchanged. Editing a node keeps it in place, leaves other branches alone, and preserves which branches are expanded.

```js
// With nodeContent: 'title', name and title are visible; note is data only.
oc.updateNode('lead', { name: 'Taylor', title: 'Staff engineer', note: 'Mentor' });
const json = JSON.stringify(oc.getHierarchy(true)); // Save the updated tree
const rows = oc.getFlatDatasource();                // Or save flat records
```

Use the rendered node's ID (normally the configured `nodeId` value). The method returns the same node element, or `null` if the chart has no such node. An invalid ID or patch, or an attempt to change identity, structure or layout (such as `children`, `parent_id` or `collapsed`), throws `TypeError` without applying the patch.

Default fields render as text. With `nodeTemplate`, only the edited node's template markup is regenerated. `createNode` is not called again; to refresh custom UI, listen for the bubbling `update.orgchart` event (`event.detail.node` and `event.detail.data`). For a `contenteditable` field, pass its value to `updateNode` when saving: the chart does not read arbitrary HTML back into the data. [Try the demo](../demo/update-node.html).

#### getHierarchy()
This method is designed to get the hierarchy relationships of orgchart for further processing. For example, after editing the orgchart, you could send the returned value of this method to server-side and save the new state of orghcart.
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>includeNodeData</td>
    <td>Boolean</td>
    <td>No</td>
    <td>false</td>
    <td>This optional parameter determines whether include the nodeData items in the generated JSON object in addition to the id and children</td>
  </tr>
</table>

#### getFlatDatasource()
Returns a fresh flat-array snapshot of all loaded nodes, including collapsed or hidden descendants, in depth-first order. It includes the node fields from `getHierarchy(true)`, recalculates `parent_id` using the configured `nodeId`, and omits `children`, `level` and the internal `parentId`. Root records have `parent_id: null`; exporting does not change the chart data. Missing charts, nodes or required IDs return the same error strings as `getHierarchy()`.

```js
const records = oc.getFlatDatasource();
```

For ordinary trees, pass the returned array as `data` to render the structure again. Grouped family sources additionally receive shared `family_id` values such as `family-1`; these describe the current export's groups, replace any previous `family_id` values, and are not persistent household identifiers. Reconstruct a family chart with the converter in the [flat family-tree demo (parent_id + family_id)](../demo/family-tree-with-flat-datasource.html), rather than passing those rows directly as a single-root flat datasource. See the [getFlatDatasource demo (nested HTML list)](../demo/get-flat-datasource.html) for repeated exports after node moves.

#### hideParent(node)
This method allows you to hide programatically the parent node of any specific node(.node element), if it has.
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td></td>
    <td>It is the node element whose parent node should be hidden. Its sibling nodes will be hidden at the same time.</td>
  </tr>
</table>

#### showParent(node)
This method allows you to show programatically the parent node of any specific node(.node element), if it has.
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td></td>
    <td>It is the node element whose parent node should be shown</td>
  </tr>
</table>

#### hideChildren(node)
This method allows you to hide programatically the children of any specific node(.node element), if it has.
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td></td>
    <td>It is the node element whose child nodes should be hidden</td>
  </tr>
</table>

#### showChildren(node)
This method allows you to show programatically the children of any specific node(.node element), if it has.
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td></td>
    <td>It is the node element whose child nodes should be shown</td>
  </tr>
</table>

#### hideSiblings(node, direction)
This method allows you to hide programatically the siblings of any specific node(.node element), if it has.
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td></td>
    <td>It is the node element whose sibling nodes should be hidden</td>
  </tr>
  <tr>
    <td>direction</td>
    <td>string</td>
    <td>No</td>
    <td></td>
    <td>Possible values:"left","rigth". Specifies if hide the siblings at left or rigth. If not defined hide both of them.</td>
  </tr>
</table>

#### showSiblings(node, direction)
This method allows you to show programatically the siblings of any specific node(.node element), if it has.
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td></td>
    <td>It is the node element whose sibling nodes should be shown</td>
  </tr>
  <tr>
    <td>direction</td>
    <td>string</td>
    <td>No</td>
    <td></td>
    <td>Possible values:"left","rigth". Specifies if show the siblings at left or rigth. If not defined show both of them.</td>
  </tr>
</table>

#### getNodeState(node, relation)
This method returns you the display state of related node of the specified node.
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td></td>
    <td>It is the node element whose related nodes' display state you want to inspect.</td>
  </tr>
  <tr>
    <td>relation</td>
    <td>String</td>
    <td>Yes</td>
    <td></td>
    <td>Possible values: "parent", "children" and "siblings". Specifies the desired relation to return.</td>
  </tr>
</table>

The returning object will have the following structure:
```js
{
  "exist": true|false, // Indicates if has parent|children|siblings
  "visible":true|false, // Indicates if the relationship nodes are visible
}
```

#### getRelatedNodes(node, relation)
This method returns you the nodes related to the specified node.
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td></td>
    <td>It is the node element whose related nodes you want to inspect</td>
  </tr>
  <tr>
    <td>relation</td>
    <td>String</td>
    <td>Yes</td>
    <td></td>
    <td>Possible values: "parent", "children" and "siblings". Specifies the desired relation to return.</td>
  </tr>
</table>

#### getParent(node)
This method returns you the parent node of the specified node.
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td></td>
    <td>It is the node element whose parent node you want to inspect</td>
  </tr>
</table>

#### getSiblings(node)
This method returns you the sibling nodes of the specified node.
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td></td>
    <td>It is the node element whose sibling nodes you want to inspect</td>
  </tr>
</table>

#### getChildren(node)
This method returns you the child nodes of the specified node.
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td></td>
    <td>It is the node element whose child nodes you want to inspect</td>
  </tr>
</table>

#### setChartScale(chart, newScale, zoomAnchor)
This method helps you set the specified chart with new scale.

`zoomAnchor` is optional and has the form `{ x, y }` in viewport coordinates. When provided, that point remains fixed while the chart is scaled.
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>chart</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td></td>
    <td>It is the chart element in your chart-container</td>
  </tr>
  <tr>
    <td>newScale</td>
    <td>Float</td>
    <td>Yes</td>
    <td></td>
    <td>Positive float value which is used to zoom in/out the chart</td>
  </tr>
</table>

#### export(exportFilename, exportFileextension)
Exports the current chart as one PNG or a single-page PDF. Before rendering, OrgChart reduces the scale if either canvas edge would exceed 16,384 pixels or the image would exceed 16,777,216 pixels. This keeps the whole chart in one image, at the cost of fine detail on very large charts. PDF pages keep the chart's logical size unless it exceeds jsPDF's page limit; then both the page and the image shrink proportionally.

If the browser cannot encode the canvas, no download starts. The export promise rejects and the chart emits `export-error.orgchart` with `event.detail.error`. Try the wide and narrow examples in the [export demo](../demo/export-chart.html).
<table>
  <tr>
    <th>Name</th>
    <th>Type</th>
    <th>Required</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td>exportFilename</td>
    <td>String</td>
    <td>No</td>
    <td>'OrgChart'</td>
    <td>It's the name of exported file</td>
  </tr>
  <tr>
    <td>exportFileextension</td>
    <td>String</td>
    <td>No</td>
    <td>'png'</td>
    <td>It's the extension name of exported file</td>
  </tr>
</table>

#### exportPNG(canvas, exportFilename)
Exports a prepared canvas as a PNG download. This helper is useful when application code supplies its own canvas; most users should call `export()` instead.

#### exportPDF(canvas, exportFilename, exportScale)
Exports a prepared canvas as a PDF download. `exportScale` is the canvas render scale and is used to preserve the PDF's logical dimensions; most users should call `export()` instead.

### Events
OrgChart dispatches bubbling native `CustomEvent` objects. Subscribe with `addEventListener`; event payloads are available on `event.detail`.

```js
oc.chart.addEventListener('nodedrop.orgchart', function (event) {
  const { draggedNode, dragZone, dropZone } = event.detail;
});
```

<table>
  <thead>
    <tr>
    <th>Event Type</th>
    <th>Additional Parameters</th>
    <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>nodedrop.orgchart</td>
      <td><code>event.detail</code>: draggedNode, dragZone, dropZone; <code>position</code> is <code>'before'</code> or <code>'after'</code> only when sorting siblings.</td>
      <td>Fires on the chart before a node is moved. Call <code>event.preventDefault()</code> to cancel the drop.</td>
    </tr>
    <tr>
      <td>otherdropped.orgchart</td>
      <td><code>event.detail</code>: draggedItem, dropZone</td>
      <td>Fires on the chart when a non-OrgChart draggable item is dropped onto a node.</td>
    </tr>
    <tr>
      <td>init.orgchart</td>
      <td>None; <code>event.target</code> is the chart element</td>
      <td>Fires after the chart has been rendered.</td>
    </tr>
    <tr>
      <td>show-[relation].orgchart</td>
      <td></td>
      <td>Fires on the node when related nodes become visible. <code>relation</code> is parent, children, or siblings.</td>
    </tr>
    <tr>
      <td>hide-[relation].orgchart</td>
      <td></td>
      <td>Fires on the node when related nodes are hidden. <code>relation</code> is parent, children, or siblings.</td>
    </tr>
  </tbody>
</table>

### Tips
#### How can I deactivate expand/collapse feature of orgchart?
This use case is inspired by the [issue](https://github.com/dabeng/OrgChart/issues/25). Thanks [der-robert](https://github.com/der-robert) and [ActiveScottShaw](https://github.com/ActiveScottShaw) for their constructive discussions:blush:

Users can enable/disable exapand/collapse feature with className "noncollapsable" as shown below.
```js
oc.chart.classList.add('noncollapsable'); // deactivate

oc.chart.classList.remove('noncollapsable'); // activate
```

#### Why is the root node gone?
When I have a huge orgchart with enabled "pan" option, if I hide all the children of one of the topmost parents then the chart disappear from screen. It seems that we need to add a reset button to keep the chart visible.
For details, please refer to the [issue](https://github.com/dabeng/OrgChart/issues/85) opened by [manuel-84](https://github.com/manuel-84) :blush:

Users can embed any clear up logics into the click handler of the reset buttton as shown below.
```js
oc.chart.style.transform = ''; // remove transform settings
```

## Browser Compatibility
- Chrome 19+
- Firefox 4+
- Safari 6+
- Opera 15+
- IE 10+
