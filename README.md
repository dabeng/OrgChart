![OrgChart](./cover.png)

# OrgChart [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](./LICENSE) [![npm version](https://img.shields.io/npm/v/orgchart)](https://www.npmjs.com/package/orgchart)

**Other versions:** [Vanilla JavaScript (ES6)](https://github.com/dabeng/orgchartjs) · [Web Components](https://github.com/dabeng/webcomponents-orgchart) · [Vue.js](https://github.com/dabeng/vue-orgchart) · [Angular](https://github.com/dabeng/angular-orgchart) · [React](https://github.com/dabeng/react-orgchart)

## [Docs](https://dabeng.github.io/OrgChart/docs/)

## [Demos](https://dabeng.github.io/OrgChart/)

## Local validation

Both renderers use the same tree and family models, implement the same node operations and project selection from the chart's interaction state. Browser-specific controls and legacy element calls stay in the adapters. Card surfaces and Graph crossing gaps are described once for DOM, Canvas and structural SVG. Graph export uses the routed strokes, not the live SVG attributes. The tests cover custom ID `0`, stale CSS marks, selection across renderer switches and crossing versus junction geometry.

The Canvas family Cypress suite checks that left and right sibling controls remain independent across renderer switches. Canvas resolves these controls against the hovered member, not the temporary overlay.

SVG and Canvas connectors default to 1px, including previews and selected lines. The SVG builder uses a transparent 12px hit area for easier pointing. Hover and selection change the line color, not its width.

- `npm run test:package` builds and unpacks an actual npm tarball without publishing. It checks CommonJS, Node ESM, legacy paths, consumer types, CSS and browser bundles, including lazy dependencies.
- `npm run benchmark` compares 1,000-node DOM and Canvas initialization and synchronous 100-edit batches, then checks million-node Canvas lookup, centering, Worker execution and native card virtualization across four shapes. Each case warms up once and reports the median of three Chromium runs in `.build/benchmark.json`.
- Save that JSON separately and run `npm run benchmark -- baseline.json` on comparable hardware. Initialization, batch or lookup time exceeding its baseline by more than both 30% and 5 ms fails the check. Data generation is reported separately.

## What it can do

OrgChart is a browser component for building, exploring and maintaining organization charts, family trees and other hierarchical relationships. It covers the full workflow from loading records to editing a tree, tracing a relationship and sharing the result.

### Model the structure

- **Show a classic hierarchy.** Turn a [nested tree](https://dabeng.github.io/OrgChart/local-datasource.html), [flat records with parent IDs](https://dabeng.github.io/OrgChart/flat-datasource.html) or an [existing HTML list](https://dabeng.github.io/OrgChart/ul-datasource.html) into a chart of departments, positions or other parent–child records.
- **Draw a multigenerational family tree.** [Group partners side by side](https://dabeng.github.io/OrgChart/family-tree.html) and connect their descendants below them. The demos show how to [build the grouped data from flat family records](https://dabeng.github.io/OrgChart/family-tree-with-flat-datasource.html) and [add your own kinship labels, adoption markers and former-partner markers](https://dabeng.github.io/OrgChart/familytree-custom-properties.html).
- **Show matrix reporting without duplicating people.** The layered graph introduced in v9.0.0 can show [multiple managers at different levels](https://dabeng.github.io/OrgChart/layered-layout.html) and [regional and functional reporting](https://dabeng.github.io/OrgChart/global-reporting.html). Solid and dashed lines with a legend distinguish roles such as [service owner and backup](https://dabeng.github.io/OrgChart/service-coverage.html). A shared report remains visible if another expanded path still reaches it. Multiple roots are allowed; reporting cycles are not.

### Load and lay out the chart

- **Connect local or remote data.** Build from existing records or [load JSON from a server](https://dabeng.github.io/OrgChart/ajax-datasource.html). An application can [reload data and layout options](https://dabeng.github.io/OrgChart/reload-data.html), or [fetch and attach branches on demand](https://dabeng.github.io/OrgChart/ondemand-loading-data.html) rather than loading the whole directory up front.
- **Control orientation, density and alignment.** Tree charts can grow in any of four directions. Use [vertical stacking below a chosen level](https://dabeng.github.io/OrgChart/vertical-level.html), [horizontal and vertical branches in the same chart](https://dabeng.github.io/OrgChart/data-prop-hybrid.html), [compact groups](https://dabeng.github.io/OrgChart/data-prop-compact.html), [level offsets](https://dabeng.github.io/OrgChart/level-offset.html) and [cards of different widths](https://dabeng.github.io/OrgChart/nodes-of-different-widths.html). The multi-parent graph uses a top-down layout.
- **Adapt the view to the space and the size of the structure.** Preview the chart in a [narrow container](https://dabeng.github.io/OrgChart/responsive-design.html). For a large hierarchy, use compact branches, limit the initial depth or load branches when needed. The [10,000-node example](https://dabeng.github.io/OrgChart/10000-nodes.html) measures initialization on your device; it is not a performance guarantee.

### Explore and trace relationships

- **Explore one branch at a time.** [Choose the initial depth](https://dabeng.github.io/OrgChart/expand-to-given-depth.html), then show or hide managers, reports and peers with a mouse, touch or [keyboard](https://dabeng.github.io/OrgChart/keyboard-navigation.html).
- **Trace reporting relationships.** [Filter records](https://dabeng.github.io/OrgChart/filter-node.html), [highlight related people](https://dabeng.github.io/OrgChart/get-related-nodes.html) or [follow a reporting path](https://dabeng.github.io/OrgChart/report-path.html) to the root.
- **Navigate large charts.** [Pan and zoom](https://dabeng.github.io/OrgChart/pan-zoom.html), use the [minimap](https://dabeng.github.io/OrgChart/minimap.html) or [switch between DOM and Canvas](https://dabeng.github.io/OrgChart/renderer-switch.html). Try finding a node by ID in the [million-node Canvas demo](https://dabeng.github.io/OrgChart/1000000-nodes-canvas.html).

### Edit, customize and integrate

- **Edit a tree.** [Add or remove nodes](https://dabeng.github.io/OrgChart/edit-chart.html), [drag a branch to a new parent](https://dabeng.github.io/OrgChart/drag-drop.html) or [reorder siblings](https://dabeng.github.io/OrgChart/sort-siblings.html).
- **Customize cards.** Add photos, badges and actions with [custom templates](https://dabeng.github.io/OrgChart/custom-template.html), or [color-code departments](https://dabeng.github.io/OrgChart/color-coded.html).
- **Connect your app.** Use chart events to update other views, such as [showing the selected location on a map](https://dabeng.github.io/OrgChart/integrate-map.html).
- **Build SVG charts.** [Arrange cards and connect reports](https://dabeng.github.io/OrgChart/build-svg-chart.html) from scratch. Use the experimental [relationship editor](https://dabeng.github.io/OrgChart/review/relationship-editor.html) to annotate lines, compare layouts and undo edits.

### Analyze and review

- **Answer business questions by following the relationships.** The [bill of materials example](https://dabeng.github.io/OrgChart/bicycle-parts.html) rolls up quantities of the same part across assemblies; the [ownership example](https://dabeng.github.io/OrgChart/joint-ventures.html) follows multiple investment paths to calculate an indirect stake. OrgChart provides the structure; the application supplies the calculations.
- **Separate changes in structure from changes in responsibility.** The unreleased, post-v9.0.0 [comparison API](https://dabeng.github.io/OrgChart/review/compare-api.html) identifies added, removed and renamed nodes, started and ended relationships, and changed duties on continuing relationships. The [local snapshot review](https://dabeng.github.io/OrgChart/review/snapshots.html#sample) compares two dates for one team or the whole organization, without uploading the input files.

### Share, save and print

- **Share the current view.** Export a [PNG with card photos](https://dabeng.github.io/OrgChart/export-chart-with-pictures.html) or a [PDF](https://dabeng.github.io/OrgChart/export-chart-pdf.html). Expand any branches you want to include before exporting.
- **Save the full structure.** Retrieve a [nested hierarchy](https://dabeng.github.io/OrgChart/get-hierarchy.html), [flat records](https://dabeng.github.io/OrgChart/get-flat-datasource.html) or a multi-parent graph with `getGraph()`. The data includes collapsed branches, so your application can save and reload the entire organization.
- **Print an A4 review.** For a visual overview, preview a single-page vector map in the [SVG editor](https://dabeng.github.io/OrgChart/review/relationship-editor.html). To trace individual relationships across pages, use the unreleased [A4 booklet example](https://dabeng.github.io/OrgChart/review/relationship-booklet.html). It prints tables with cross-references, not a chart split across sheets.
