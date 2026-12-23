![OrgChart](./cover.png)

# OrgChart [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](./LICENSE) [![npm version](https://img.shields.io/npm/v/orgchart)](https://www.npmjs.com/package/orgchart)

**Other versions:** [Vanilla JavaScript (ES6)](https://github.com/dabeng/orgchartjs) · [Web Components](https://github.com/dabeng/webcomponents-orgchart) · [Vue.js](https://github.com/dabeng/vue-orgchart) · [Angular](https://github.com/dabeng/angular-orgchart) · [React](https://github.com/dabeng/react-orgchart)

## [Docs](https://dabeng.github.io/OrgChart/docs/)

## [Demos](https://dabeng.github.io/OrgChart/)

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

Try [switching between DOM and Canvas](https://dabeng.github.io/OrgChart/renderer-switch.html) for organization trees, families and multi-parent graphs. Load Leafer UI and its viewport plugin and use IDs instead of DOM elements for [cross-renderer APIs](docs/README.md#canvas-compatibility). For large trees, try the [million-node Canvas example](https://dabeng.github.io/OrgChart/1000000-nodes-canvas.html).

In the million-node example, enter an ID or click a card to see the full path from the root. Click an ancestor in the path to center and select it without changing the zoom.

The browser bundle includes [Canvas view and HTML card management](src/renderers/CanvasView.ts) and [native card painting and avatar caching](src/renderers/CanvasPaint.ts). Screen rendering and image export share the same native painter. Avatar caches belong to individual charts and release pending loads on teardown.

[Canvas layout](src/renderers/CanvasLayout.ts) supplies one scene to [connector drawing](src/renderers/CanvasConnections.ts) and [hit testing](src/renderers/CanvasHitTest.ts). Uniform leaf runs use arithmetic positions rather than a layout object per record. Both renderers use the same [graph ranking and routing algorithms](src/renderers/GraphGeometry.ts).

The [Canvas renderer](src/renderers/CanvasRenderer.ts) manages the Leafer instance and releases [input handlers](src/renderers/CanvasInteraction.ts) when switching engines. HTML cards release their chart click handlers when unmounted. [Canvas export](src/renderers/CanvasExport.ts) composites native cards, HTML templates and text boxes into one image.

Both renderers expose an internal adapter for minimap navigation, context targets, text layers and graph selection. Graph multi-selection transfers by node ID rather than by element reference. For portable clipboard operations, use the current selection instead of passing DOM elements.

DOM and Canvas share node edit commands. Structural undo and redo keep the chart root and renderer mounted, but may replace individual cards or layers. Pass node IDs for portable calls: a mounted HTML card is temporary and a native Canvas card has no element. Flat Canvas tree export walks the data directly without building a second hierarchy.

On large Canvas trees, ID queries lazily record the ID range of each fully scanned block of leaves. Later queries can skip unrelated blocks without building a per-node index. This helps most when nearby records have similar IDs. Use chart editing methods or `init({ data })` rather than mutating the input arrays directly.

Use `chart.batch(() => { ... })` for synchronous edits. Nested batches share a deferred Canvas layout pass; DOM edits and per-node events remain synchronous. Completed edits survive exceptions. Read geometry after the outer callback returns.

`await chart.loadChildren(id, (parent, signal) => fetch(url, { signal }).then(r => r.json()))` appends children to a tree or family. Concurrent calls for the same ID share a promise. `chart.cancelLoad(id)` cancels a pending request. Parent removal, renderer replacement and destruction also abort requests. Handle `AbortError` separately from load errors; retry by calling again.

Try `enhancedInteractions: true` in the [renderer comparison](demo/renderer-switch.html): navigate with the arrow keys, Ctrl/Command-click or long-press a tree card, Shift-drag a marquee, or drag near a viewport edge with pan enabled. `searchNodes(text)` highlights matches, `filterNodes(text)` keeps matching paths, and `clearFilter()` restores the view. Animate a jump with `centerNode(id, 250)`; omit the duration for an immediate jump.

The comparison also demonstrates opt-in edit history, connector styling, editable structural SVG and paginated PDF. For background initial layout, open the [million-node Worker demo](demo/1000000-nodes-canvas.html?worker=1). See [advanced options and tiled export](docs/README.md#how-charts-are-rendered) for scope and fallback behavior.

The [million-node demo](demo/1000000-nodes-canvas.html) supports regular, wide, deep-spine and uneven trees. Its timings cover data generation and readiness, not paint completion. Canvas reuses unchanged ordinary subtrees and limits eligible native field edits to a dirty rectangle. Family and graph cards use a lazy spatial grid for localized queries; large views scan the full member list.

Use `chart.resetView()` to return to the root or `chart.resetView(true)` to fit the visible tree in either renderer. Both respect the configured zoom limits.

Select a node by ID with `chart.selectNode(id)`, read its data with `chart.getSelectedNode()` and clear it with `chart.clearSelection()`. Listen for `selectionchange.orgchart` on the container so the listener survives renderer changes.

`const ref = chart.getNodeRef(id)` binds to the chart and ID, not a record or element. `ref.data` reads a fresh shallow snapshot and `ref.element` returns the current mounted card or `null`. The same reference works after renderer switches. A missing ID throws `RangeError`; reinserting that ID makes the reference usable again. `selectionchange.orgchart`, `update.orgchart`, `cardmount.orgchart` and `cardunmount.orgchart` expose `event.ref` without changing `event.detail` (`null` reference when deselected or no ID is available).

Switching renderers on the same tree preserves hidden ancestors and siblings. Use `showParent(id)` to reveal one level at a time and `showSiblings(id, 'left')` or `showSiblings(id, 'right')` to restore one side.

- **Reveal just the branches you need.** Start with a [collapsed chart](https://dabeng.github.io/OrgChart/default-collapsed.html) or [open it to a chosen depth](https://dabeng.github.io/OrgChart/expand-to-given-depth.html). In tree mode, reveal or hide managers, reports or [peers on one side](https://dabeng.github.io/OrgChart/toggle-sibs-resp.html) with animated transitions. Use mouse or touch controls, or [operate branch controls with the keyboard](https://dabeng.github.io/OrgChart/keyboard-navigation.html).
- **Navigate a large chart without losing context.** Use [pan and zoom](https://dabeng.github.io/OrgChart/pan-zoom.html) with a mouse or touch gestures and move around with a [minimap](https://dabeng.github.io/OrgChart/minimap.html). Apps can [center on the selected card](https://dabeng.github.io/OrgChart/center-on-selected-node.html), [filter records](https://dabeng.github.io/OrgChart/filter-node.html), [highlight related people](https://dabeng.github.io/OrgChart/get-related-nodes.html) or [trace the reporting path](https://dabeng.github.io/OrgChart/report-path.html). In graph mode they can look up all direct managers and filter labeled relationships.

### Edit, customize and integrate

- **Maintain the tree directly.** [Add a parent, descendants or peers, and remove branches](https://dabeng.github.io/OrgChart/edit-chart.html). [Update a card in place](https://dabeng.github.io/OrgChart/update-node.html) without reopening its collapsed branch. [Drag a subtree to change its parent](https://dabeng.github.io/OrgChart/drag-drop.html), [reorder siblings](https://dabeng.github.io/OrgChart/sort-siblings.html), or [insert them before or after a chosen card](https://dabeng.github.io/OrgChart/insert-siblings.html). Set [rules for valid drop targets](https://dabeng.github.io/OrgChart/options-compact-drag.html). Drag reparenting and sibling ordering are tree features, not multi-parent graph editing.
- **Design cards for your data.** Choose which fields identify and describe each card. Use [custom templates](https://dabeng.github.io/OrgChart/custom-template.html) to show photos, badges and actions, [styles to distinguish departments](https://dabeng.github.io/OrgChart/color-coded.html), and [replace control icons](https://dabeng.github.io/OrgChart/custom-icons.html). Use [card creation hooks](https://dabeng.github.io/OrgChart/option-createNode.html) to add your own behavior.
- **Embed the chart in an application.** Use native browser rendering without jQuery, install from npm or use the standalone build, and use the bundled TypeScript declarations. Mount separate charts on a page, update their data or options, and destroy them when no longer needed. Use initialization, visibility, update and drop events to connect your workflow—for example, [show the selected location on a map](https://dabeng.github.io/OrgChart/integrate-map.html).
- **Build and arrange SVG charts.** Start with the [blank-canvas builder](./demo/build-svg-chart.html) to add cards, connect reports and tidy the layout. Right-click a selected card or text box to cut, copy or delete the group. Right-click another item to replace the selection, or Ctrl/⌘-right-click to extend it. Right-clicking the grid clears the selection and disables Cut, Copy and Delete. Only the grid offers Paste, and only for valid chart content. Paste places the group at the click, shifting it just enough to fit the full canvas. Menus stay within view and close on scroll, pan, zoom, resize or chart switch without changing the selection. With `graphClipboard: true`, Ctrl/⌘-click nodes and text boxes to select a group. With `graphDraggable: true`, drag any selected item to move the group without changing its spacing. Ctrl/⌘ + C, X and V copy, cut and paste the group, preserving relative positions. Lines, their styles and notes are included only when both endpoints are selected. Right-click a line to select either endpoint or delete the line and its notes. Right-clicking an unselected line selects only that line. Ctrl/⌘-click several lines, then right-click any selected line to delete the group. Cut and Copy are disabled, and Paste is hidden. Box selection excludes lines. In the [live routing demo](https://dabeng.github.io/OrgChart/live-svg-routing.html), `graphDraggable: true` lets you move cards without changing who reports to whom. Lines reroute as you drag. This option is unreleased.
- **Edit reporting lines.** The experimental [relationship editor and routing lab](https://dabeng.github.io/OrgChart/review/relationship-editor.html) lets you annotate lines, style several at once, compare layouts and undo edits. Applications can [customize the line menu](https://dabeng.github.io/OrgChart/docs/#custom-line-menu).

### Analyze and review

- **Answer business questions by following the relationships.** The [bill of materials example](https://dabeng.github.io/OrgChart/bicycle-parts.html) rolls up quantities of the same part across assemblies; the [ownership example](https://dabeng.github.io/OrgChart/joint-ventures.html) follows multiple investment paths to calculate an indirect stake. OrgChart provides the structure; the application supplies the calculations.
- **Separate changes in structure from changes in responsibility.** The unreleased, post-v9.0.0 [comparison API](https://dabeng.github.io/OrgChart/review/compare-api.html) identifies added, removed and renamed nodes, started and ended relationships, and changed duties on continuing relationships. The [local snapshot review](https://dabeng.github.io/OrgChart/review/snapshots.html#sample) compares two dates for one team or the whole organization, without uploading the input files.

### Share, save and print

- **Share the current view.** Export a [PNG with card photos](https://dabeng.github.io/OrgChart/export-chart-with-pictures.html) or a [PDF](https://dabeng.github.io/OrgChart/export-chart-pdf.html). Expand any branches you want to include before exporting.
- **Save the full structure.** Retrieve a [nested hierarchy](https://dabeng.github.io/OrgChart/get-hierarchy.html), [flat records](https://dabeng.github.io/OrgChart/get-flat-datasource.html) or a multi-parent graph with `getGraph()`. The data includes collapsed branches, so your application can save and reload the entire organization.
- **Print an A4 review.** For a visual overview, preview a single-page vector map in the [SVG editor](https://dabeng.github.io/OrgChart/review/relationship-editor.html). To trace individual relationships across pages, use the unreleased [A4 booklet example](https://dabeng.github.io/OrgChart/review/relationship-booklet.html). It prints tables with cross-references, not a chart split across sheets.
