![OrgChart](../cover.png)

# OrgChart [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](../LICENSE) [![npm version](https://img.shields.io/npm/v/orgchart)](https://www.npmjs.com/package/orgchart)

[Online documentation](https://dabeng.github.io/OrgChart/docs/) | [简体中文](./README.zh-cn.md) | [繁體中文](./README.zh-tw.md)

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
- Version 9.0.0 adds multi-parent charts using `{ nodes, edges }`. An employee can report to managers at different levels and still appear on a single card.

## How charts are rendered

Set `history: true` (30 steps) or a positive limit to enable `undo()`, `redo()`, `canUndo()`, `canRedo()` and `clearHistory()`. Switching renderers retains history; replacing the dataset or destroying the chart clears it. Structural history stores paths, removed branches, or graph node, edge and position differences instead of whole datasets. Removing a large branch still requires retaining that branch.

DOM and Canvas share the same edit commands. Structural undo and redo keep the chart root and renderer mounted. Layout may still be recomputed and cards or graph layers replaced, so use IDs or NodeRef rather than retained elements.

Listen on the container for `changeset.orgchart`: `detail.source` is `edit`, `undo` or `redo`, and `detail.changes` lists operations. The outermost synchronous batch groups completed edits into one history step and passes one combined change set to the renderer before notifying listeners, even when the callback throws. DOM edits remain synchronous; a batch does not defer every DOM write.

`workerLayout: true` offloads fixed-size Canvas initialization, report expansion/collapse, filtering and structural tree edits. For graphs, a worker positions ordered ranks; edge routing, placement checks and clipboard commits stay synchronous. Wait for `initCompleted` on startup. Later `layout.orgchart` events include `detail.reason` (`visibility`, `filter` or `edit`) and `detail.worker`. A newer request supersedes pending work. Reading geometry immediately (for example, centering or exporting) finishes pending work synchronously (`detail.synchronous`). Auto-sizing, isolated branches, viewport migration and unavailable workers use the main thread.

`exportSVG(filename?)` returns editable structural SVG and optionally downloads it; HTML, images and controls are not reproduced. `await chart.exportTiles({ width: 2048, height: 2048, onTile: async ({canvas, x, y, scale}) => saveTile(canvas, x, y, scale) })` streams logical tiles to your handler. `await chart.exportPages({width: 794, height: 1123, margin: 32, orientation: 'portrait'})` downloads a jsPDF document. Page boundaries can split cards. Both accept `signal` and `onProgress(done, total)` and return the count. DOM/HTML capture requires html2canvas.

`nodeStyle` supports border, radius, shadow, font and hover/selection/match colors. `connectorStyle` controls color, width and dashes; ordinary horizontal Canvas tree rows also support `route: 'orthogonal' | 'straight' | 'bezier'` and `radius`.

Enable `enhancedInteractions: true` for arrow-key navigation, Home/End, edge panning during drag with `pan`, and title-only native cards at 0.5–0.75×. In trees and families, Ctrl/Command-click or hold for 500 ms to toggle, Shift-drag to select card centers (Canvas ≥0.5×), or use `selectNodes(ids)` and `getSelectedIds()`. Listen for `multiselectionchange.orgchart` (`detail.ids`). `searchNodes(query)` highlights matches; `filterNodes(query)` retains matches and their ancestors without changing collapse state. Both return matching IDs and accept text (ID/title/content) or a snapshot predicate. Reapply after edits; `clearFilter()` clears results. `centerNode(id, 250)` and `ref.center(250)` accept optional milliseconds, defaulting to immediate positioning.

“Native DOM” does not mean “HTML and CSS only”: inline SVG elements are also part of the browser DOM. Multi-parent support changes **how reporting lines are drawn**, not how employee cards are rendered. The datasource selects the renderer; there is no SVG switch.

| Datasource | Cards and connectors |
| --- | --- |
| Nested tree, flat `parent_id` rows, HTML `<ul>`, or grouped family data | The existing HTML tree renderer draws branches with CSS borders and pseudo-elements. It does not add an SVG layer for reporting lines. |
| Graph object `{ nodes, edges }` | Each employee has one HTML card. A separate inline `<svg>` behind the cards contains one `<path>` per reporting relationship, including links between adjacent levels. |

An HTML element can have only one DOM parent. Nesting a shared employee under two managers would duplicate the card; nesting it under only one would leave the other relationship unrepresented. The graph layout instead places the card below its deepest manager, computes horizontal and vertical routes, and uses SVG to draw them. SVG does not decide the layout or the reporting structure. See the [Managers at different levels demo (Data: nodes and reporting lines; SVG connectors)](../demo/multi-parent.html).

**Compatibility and customization.** Existing tree and family charts need no migration. In graph mode, `nodeTemplate` and `createNode` still customize HTML cards, but CSS targeting tree connector pseudo-elements does not style SVG paths. Use `--oc-line-color` on `.orgchart` to set the connector color in either renderer. Pan and zoom move the cards and lines together. Graph mode currently uses a top-down layout; tree-specific dragging and sibling sorting do not apply.

**Rendering and export.** With the same `{ nodes, edges }` data, `renderer: 'canvas'` draws cards and connectors with Leafer instead of DOM cards and SVG paths. Both renderers use `edgeTypes` for solid or dashed lines and legend labels. Unconfigured kinds use solid lines and their kind as the label. A shared report stays visible while reachable through any expanded parent. PNG/PDF capture visible content using the native canvas or `html2canvas` for DOM (PDF also needs `jsPDF`). Inline SVG is not an SVG-file export. Use `getGraph()` for the complete node and edge data, including collapsed relationships.

**Moving cards.** Both renderers support `graphDraggable: true` for free movement and `'horizontal'` to keep the current rank. Dragging a card reroutes edges without changing relationships. The last valid position is saved as `graphPosition`.

**Graph clipboard.** Enable `graphClipboard: true` (default with `graphDraggable: true`). Ctrl/⌘-click selects cards and text boxes together. Dragging a selection keeps the spacing. Ctrl/⌘ + C/X/V or `copySelection()`, `cutSelection()` and `pasteSelection()` transfer only edges between selected cards. Delete or `deleteSelection()` removes selected items and incident edges without deleting unselected reports or replacing the clipboard. Card selections and copied content survive renderer switches. Use the current selection rather than passing explicit elements on Canvas.

**[Compare renderers](../demo/renderer-switch.html).** Canvas draws cards and edges natively. Right-click a connector to get `ctx.type === 'edge'` and a copy of `ctx.edge`. Text boxes use an editable HTML overlay that follows pan and zoom. Bitmap export draws their plain text, not arbitrary HTML or CSS.

Use the chart selection APIs rather than querying CSS classes. The chart owns selection across renderer switches. For legacy Graph marquees, a DOM adapter imports individual `.selected` changes on cards and text boxes, including changes made immediately before a selection read. Canvas and SVG consume the same text and decoration layout; structural SVG omits external images and live HTML controls.

**Switching renderers.** Changing only `renderer` preserves graph selection, collapse decisions and zoom without firing `selectionchange.orgchart` again. The selected card stays in place relative to the container. If no selection is visible, the first root anchors the view instead. A hidden selection is retained.

## What it can do

OrgChart is a browser component for building, exploring and maintaining organization charts, family trees and other hierarchical relationships. It covers the full workflow from loading records to editing a tree, tracing a relationship and sharing the result.

### Model the structure

- **Show a classic hierarchy.** Turn a [nested tree](../demo/local-datasource.html), [flat records with parent IDs](../demo/flat-datasource.html) or an [existing HTML list](../demo/ul-datasource.html) into a chart of departments, positions or other parent–child records.
- **Draw a multigenerational family tree.** [Group partners side by side](../demo/family-tree.html) and connect their descendants below them. The demos show how to [build the grouped data from flat family records](../demo/family-tree-with-flat-datasource.html) and [add your own kinship labels, adoption markers and former-partner markers](../demo/familytree-custom-properties.html).
- **Show matrix reporting without duplicating people.** The layered graph introduced in v9.0.0 can show [multiple managers at different levels](../demo/layered-layout.html) and [regional and functional reporting](../demo/global-reporting.html). Solid and dashed lines with a legend distinguish roles such as [service owner and backup](../demo/service-coverage.html). A shared report remains visible if another expanded path still reaches it. Multiple roots are allowed; reporting cycles are not.

### Load and lay out the chart

- **Connect local or remote data.** Build from existing records or [load JSON from a server](../demo/ajax-datasource.html). An application can [reload data and layout options](../demo/reload-data.html), or [fetch and attach branches on demand](../demo/ondemand-loading-data.html) rather than loading the whole directory up front.
- **Control orientation, density and alignment.** Tree charts can grow in any of four directions. Use [vertical stacking below a chosen level](../demo/vertical-level.html), [horizontal and vertical branches in the same chart](../demo/data-prop-hybrid.html), [compact groups](../demo/data-prop-compact.html), [level offsets](../demo/level-offset.html) and [cards of different widths](../demo/nodes-of-different-widths.html). The multi-parent graph uses a top-down layout.
- **Adapt the view to the space and the size of the structure.** Preview the chart in a [narrow container](../demo/responsive-design.html). For a large hierarchy, use compact branches, limit the initial depth or load branches when needed. The [10,000-node example](../demo/10000-nodes.html) measures initialization on your device; it is not a performance guarantee.

### Explore and trace relationships

- **Reveal just the branches you need.** Start with a [collapsed chart](../demo/default-collapsed.html) or [open it to a chosen depth](../demo/expand-to-given-depth.html). In tree mode, reveal or hide managers, reports or [peers on one side](../demo/toggle-sibs-resp.html) with animated transitions. Use mouse or touch controls, or [operate branch controls with the keyboard](../demo/keyboard-navigation.html).
- **Navigate a large chart without losing context.** Use [pan and zoom](../demo/pan-zoom.html) with a mouse or touch gestures and move around with a [minimap](../demo/minimap.html). Apps can [center on the selected card](../demo/center-on-selected-node.html), [filter records](../demo/filter-node.html), [highlight related people](../demo/get-related-nodes.html) or [trace the reporting path](../demo/report-path.html). In graph mode they can look up all direct managers and filter labeled relationships.

### Edit, customize and integrate

- **Maintain the tree directly.** [Add a parent, descendants or peers, and remove branches](../demo/edit-chart.html). [Update a card in place](../demo/update-node.html) without reopening its collapsed branch. [Drag a subtree to change its parent](../demo/drag-drop.html), [reorder siblings](../demo/sort-siblings.html), or [insert them before or after a chosen card](../demo/insert-siblings.html). Set [rules for valid drop targets](../demo/options-compact-drag.html). Drag reparenting and sibling ordering are tree features, not multi-parent graph editing.
- **Design cards for your data.** Choose which fields identify and describe each card. Use [custom templates](../demo/custom-template.html) to show photos, badges and actions, [styles to distinguish departments](../demo/color-coded.html), and [replace control icons](../demo/custom-icons.html). Use [card creation hooks](../demo/option-createNode.html) to add your own behavior.
- **Embed the chart in an application.** Use native browser rendering without jQuery, install from npm or use the standalone build, and use the bundled TypeScript declarations. Mount separate charts on a page, update their data or options, and destroy them when no longer needed. Use initialization, visibility, update and drop events to connect your workflow—for example, [show the selected location on a map](../demo/integrate-map.html).
- **Build and arrange SVG charts.** Start with the [blank-canvas builder](../demo/build-svg-chart.html) to add cards, connect reports and tidy the layout. Right-click a selected card or text box to cut, copy or delete the group. Right-click another item to replace the selection, or Ctrl/⌘-right-click to extend it. Right-clicking the grid clears the selection and disables Cut, Copy and Delete. Only the grid offers Paste, and only for valid chart content. Paste places the group at the click, shifting it just enough to fit the full canvas. Menus stay within view and close on scroll, pan, zoom, resize or chart switch without changing the selection. With `graphClipboard: true`, Ctrl/⌘-click nodes and text boxes to select a group. With `graphDraggable: true`, drag any selected item to move the group without changing its spacing. Ctrl/⌘ + C, X and V copy, cut and paste the group, preserving relative positions. Lines, their styles and notes are included only when both endpoints are selected. Right-click a line to select either endpoint or delete the line and its notes. Right-clicking an unselected line selects only that line. Ctrl/⌘-click several lines, then right-click any selected line to delete the group. Cut and Copy are disabled, and Paste is hidden. Box selection excludes lines. In the [live routing demo](../demo/live-svg-routing.html), `graphDraggable: true` lets you move cards without changing who reports to whom. Lines reroute as you drag. This option is unreleased.
- **Edit reporting lines.** The experimental [relationship editor and routing lab](../demo/review/relationship-editor.html) lets you annotate lines, style several at once, compare layouts and undo edits. Applications can [customize the line menu](#custom-line-menu).

### Analyze and review

- **Answer business questions by following the relationships.** The [bill of materials example](../demo/bicycle-parts.html) rolls up quantities of the same part across assemblies; the [ownership example](../demo/joint-ventures.html) follows multiple investment paths to calculate an indirect stake. OrgChart provides the structure; the application supplies the calculations.
- **Separate changes in structure from changes in responsibility.** The unreleased, post-v9.0.0 [comparison API](../demo/review/compare-api.html) identifies added, removed and renamed nodes, started and ended relationships, and changed duties on continuing relationships. The [local snapshot review](../demo/review/snapshots.html#sample) compares two dates for one team or the whole organization, without uploading the input files.

### Share, save and print

- **Share the current view.** Export a [PNG with card photos](../demo/export-chart-with-pictures.html) or a [PDF](../demo/export-chart-pdf.html). Expand any branches you want to include before exporting.
- **Save the full structure.** Retrieve a [nested hierarchy](../demo/get-hierarchy.html), [flat records](../demo/get-flat-datasource.html) or a multi-parent graph with `getGraph()`. The data includes collapsed branches, so your application can save and reload the entire organization.
- **Print an A4 review.** For a visual overview, preview a single-page vector map in the [SVG editor](../demo/review/relationship-editor.html). To trace individual relationships across pages, use the unreleased [A4 booklet example](../demo/review/relationship-booklet.html). It prints tables with cross-references, not a chart split across sheets.

## SVG builder and editor guide

**Build from a blank canvas.** In the [SVG builder](../demo/build-svg-chart.html), drag **Node** onto the grid. Drag a node to move it, or drag its bottom dot to a report to connect them. Hold Shift when starting for a dashed matrix line. Click a line to select it; double-click it to edit its properties. Press **Delete** to remove a selected node or line; deleting a node removes its lines but keeps its reports. **Tidy layout** centers the layered chart near the top of the grid without changing relationships. The [demo controller](../demo/build-svg-chart.js) owns the toolbar and uses `getGraph()`, `OrgChart.compareGraphs()`, and `init({ data })` to read, validate, and update the graph. No toolbar is bundled into the component.

Double-click different points on one line to add multiple notes. Each note has a small tail pointing to its spot on the line. Double-click a note or its anchor to edit it; clear the text to remove just that note. **Save** applies the line type and note together. **Cancel**, Escape, or clicking outside discards the draft.

Direct reports below one manager share a horizontal bar when the space is clear. Click the branch leading to a report to select its relationship; the common trunk and bar do not select a line. Separate managers enter a shared report independently. Manual placement keeps your card positions; **Tidy layout** centers managers over their reports and groups shared reports with their managers.

Drag from empty grid space to box-select nodes. **Greedy** (default) includes nodes the rectangle touches; **Non-greedy** includes only fully enclosed nodes. The box uses the current theme and never selects lines. Click empty space to clear the selection, or press **Delete** to remove the selected nodes and their incident lines.

**Experimental SVG workflow:** The [relationship editor and routing lab](../demo/review/relationship-editor.html) brings manual connections, per-line styling and annotations, batch edits, layout comparison, and a cross-referenced vector A4 map together on a six-card sample. Right-click a line or open **Line properties** after selecting it; set start and end symbols independently. The lab does not change the default chart or export API.

To see live avoidance, [drag Park onto the dashed circle without releasing](../demo/live-svg-routing.html): A → B detours and C → D stays put. The movable SVG layout is a graph-mode option; editing lines, notes and custom menus are lab features. CSS connector demos keep their original behavior. In the lab, right-click a point on one line, fill in **New annotation at …% along the line**, and click **Save**. Repeat at a new point to append another note. To move a card, choose **Placement → Drag cards and reroute live** and turn off **Connect on chart**. Use **Load JSON** to reopen a saved layout, or **Preview A4 map** for a single vector sheet in manual mode.

Click a line to select it, or Ctrl-click or ⌘-click to build a highlighted selection. Press **Delete** or use the delete button to remove only those lines. Right-click a selected line to edit the whole selection, or right-click an unselected line to edit it alone. Batch edits apply only the checked properties and preserve each line's annotations and duty. Undo reverses the whole batch.

In the lab, **Layered layout** keeps managers above reports and allows horizontal dragging (`graphDraggable: 'horizontal'`). **Free layout** uses `graphDraggable: true` and does not encode rank by card position. Both views and the printed map use arrows from manager to report, independent of custom endpoint symbols.

To connect across levels, enable **Connect on chart** and drag from **C** to **Z**. The dashed preview is straight over empty space and orthogonal over a valid target. Release there to create a solid line, or press Esc to cancel. The relationship must not be a duplicate or create a cycle; the target's position does not determine validity. If the current placement leaves no clear route, the editor asks you to make room.

Deleting a line also removes its annotations from the working graph, JSON exports, and print previews. Undo restores the line and its annotations together.

To delete cards in the SVG editor, click one card, Ctrl-click or ⌘-click others, then press **Delete**. This removes only the selected cards and their incoming/outgoing lines and annotations in one undoable step. Card and line selections are separate; keep at least one card.

#### Custom line menu

The built-in popup commits edits only when you choose **Save**. **Cancel**, Escape, and clicking outside all discard unsaved changes. A custom renderer controls its own content and actions.

After the lab's script loads, call `window.relationshipEditor.setLineMenu(render)`. On each invocation the lab clears the popup and calls `render(container, context, controls)` before showing it. Append your own DOM to the `div` and bind your own events; there is no menu-item schema. The lab handles positioning, Escape, and outside dismissal. Interacting with your content does not automatically close the popup. Leave the container empty to suppress it, or pass `null` to restore the built-in **Line properties** menu. The **Line actions** button opens the same popup without a pointer.

```js
window.relationshipEditor.setLineMenu((container, { selectedEdges }, { openProperties }) => {
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = `Inspect ${selectedEdges.length} selected lines`;
  const output = document.createElement('pre');
  output.textContent = JSON.stringify(selectedEdges, null, 2);
  details.append(summary, output);

  const properties = document.createElement('button');
  properties.type = 'button';
  properties.textContent = 'Line properties';
  properties.addEventListener('click', openProperties);
  container.append(details, properties);
});
```

`context` is a snapshot: `edge` is the invoked relationship, `selectedEdges` is the selection, `point` is the chart-local pointer position (or `null` from the button), and `anchor` is the relative annotation position and side. Editing the snapshot does not edit the graph. `controls.close()` dismisses the popup; `controls.openProperties()` opens the built-in editor at the original anchor. This hook belongs to the experimental lab, not the core `OrgChart` constructor.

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

Browser bundlers can use `import OrgChart from 'orgchart'` and `import 'orgchart/style.css'`. The browser ESM entry imports Leafer and its viewport plugin for synchronous Canvas initialization; Node ESM forwards to CommonJS without loading the browser engine at import time. Classic script tags still expose `window.OrgChart`.

To defer loading Leafer, use `import OrgChart, { loadCanvas } from 'orgchart/light'` and `await loadCanvas()` before the first Canvas construction or renderer switch. Both browser ESM entries load html2canvas and jsPDF only when required by an export, unless supplied globally. Use a bundler with code splitting to deliver dependencies in separate chunks.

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

In supported demos, use the radio buttons below **Theme** to switch between **DOM** (default) and **Canvas**. Canvas dependencies load on first use. Dedicated SVG and Canvas demos keep their own renderer. Use **Example files** below the preview to read the HTML and referenced local source files without resetting the chart. The library bundle, shared theme picker, and BrowserSync development client do not get their own tabs.

- [I want to render 10,000 nodes within 500 milliseconds](https://dabeng.github.io/OrgChart/10000-nodes.html)

- [using ul datasource (nested HTML list)](https://dabeng.github.io/OrgChart/ul-datasource.html)(this feature comes from [Tobyee's good idea :blush:](https://github.com/dabeng/OrgChart/issues/1))

- [using local datasource](https://dabeng.github.io/OrgChart/local-datasource.html)
- [Navigate cards with the arrow keys and expand or collapse branches](https://dabeng.github.io/OrgChart/keyboard-navigation.html)

- [using flat rows with parent_id (flat parent_id rows)](https://dabeng.github.io/OrgChart/flat-datasource.html)
- [Switch between regional and dual reporting (Data: flat roster; SVG connectors in dual view)](../demo/global-reporting.html): switch the same roster from a regional tree to a graph with functional managers, without duplicating a lab team.
- [Bicycle parts tree (SKU + quantity tree)](../demo/bicycle-parts.html): multiply quantities down assembly branches and combine repeated part numbers into a picking list. Change the batch size without reopening collapsed branches.

- [Managers at different levels (Data: nodes and reporting lines; SVG connectors)](../demo/multi-parent.html)
- [Matrix reporting: who manages which responsibility? (Data: functional and project reporting lines; SVG connectors)](../demo/matrix-reporting.html)
- [Layered layout: trace, pan and zoom shared reporting paths (Data: nodes and reporting lines; SVG connectors)](../demo/layered-layout.html)
- [Relationship editor and routing lab](../demo/review/relationship-editor.html) (unreleased demo): select **Keep sample layout when possible**, then connect **A → Y**. Compare the result with **Recalculate layout**. Draw by dragging or picking two cards, inspect a line, batch-change duties or delete cards with an impact preview, and undo the batch in one step. The sample reserves evenly spaced lanes for new edges and falls back visibly if it cannot keep the sample layout. Choose orthogonal, rounded, or Bézier bends. The A4 map prints the orthogonal geometry with reciprocal continuation IDs, independently of the appearance chosen for the screen. The editor supports the sample card IDs and does not add a core editing or print API.

**From business data to a graph.** These examples adapt their own sources to `{ nodes, edges }`; they are not new built-in input formats. Each rendered snapshot must still be acyclic.

| Demo | What you can explore |
| --- | --- |
| [Trace direct and indirect ownership (Data: shareholdings table; SVG connectors)](../demo/joint-ventures.html) | Trace an investor's economic interest in a joint venture. Multiply stakes along each ownership path, then add the contributions. |
| [Review a management handover](../demo/reorg-timeline.html) | Compare two effective dates on one fixed diagram. See who takes over line management and who still owns project delivery, then print the complete sample review on A4, independently of collapsed branches. |
| [Review two local snapshots](../demo/review/snapshots.html) | Load two anonymized `{ nodes, edges }` files. Choose **Entire organization** for the full roster and reporting tables, or one team for a printable map of its direct managers and their before/after duties. Stable IDs preserve renames; teams present on only one date remain selectable. Includes sample files. |
| [Snapshot comparison API playground](../demo/review/compare-api.html) | Edit two JSON snapshots and compare the before/after charts with the API result. See how a manager change differs from a change in duties. The API itself does not require rendering. |
| [Cross-referenced A4 relationship booklet](../demo/review/relationship-booklet.html) | Select a service on the chart to open its sheet. Follow the same relationship number to the other endpoint and back before printing the index. |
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

- [I wanna itegrate organization chart with geographic information](https://dabeng.github.io/OrgChart/integrate-map.html)

The [map demo](../demo/integrate-map.html) uses OpenLayers and bundled US state boundaries from [us-atlas](https://github.com/topojson/us-atlas). Click a node to center the map on its office city. No tile service or map API key is required.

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

You need the solution based on new datasource structure with **levelOffset data prop** + callback createNode() + CSS custom properties(variables)

- [I want a orgchart with nodes of different widths](https://dabeng.github.io/OrgChart/nodes-of-different-widths.html)

- [I want to drag&drop in the hybrid chart](https://dabeng.github.io/OrgChart/drag-drop-hybrid-chart.html)

- [ I only want specific children of a certain branch of the chart to be displayed as vertical. Is it possible to set VerticalLevel by data?](https://dabeng.github.io/OrgChart/data-prop-hybrid.html)

**hybrid data property** is designed for your use case. Once node data includes a "hybrid" prop with truthy value, its descendant nodes will be arranged vertically.

- [I want to replace built-in icons with Font Awesome icons](https://dabeng.github.io/OrgChart/custom-icons.html)

- [ I want to alternate layout if children is too many](https://dabeng.github.io/OrgChart/data-prop-compact.html)

**compact data property** is designed for your use case. Once node data includes a "compact" prop with truthy value, itself and its descendant nodes will be arranged with compact mode.

Compact layouts support `draggable`, `visibleLevel`, direction, pan, zoom and minimap together. Use `compact: true` to compact every branch, or a callback to select dense branches. `drag` is an alias for `draggable`; when both are supplied, `draggable` takes precedence. Compact drag/drop and node editing may rebuild the chart, so reacquire rendered node elements afterward.

Grouped family sources use the configured `nodeId` for every member and the same one-based depth as JSON and UL sources. Compact family children are arranged as household grids. Dragging moves the entire household and its descendants in both renderers. Every member must pass the configured drop checks. Editing or removing one member does not remove their partner. Family mutations may rebuild rendered nodes. `getHierarchy()` preserves grouped family arrays, and related-node queries include all members with the same chart parent.

- [ I want to visualize genealogy/pedigree/family tree information (grouped family arrays)](https://dabeng.github.io/OrgChart/family-tree.html)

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

Enable the `minimap` option to display an overview navigator. Drag its viewport to move the chart, or use the mouse wheel over the minimap to zoom.

### how to start up demos locally

- you have to install node.js v6+ because our unit tests are based on jsdom v11
- you have to install modern browsers because many behaviors of orgchart plugin are based on HTML5 and CSS3
- run ```npm install``` to install necessary dependencies
- Edit `src/scss/orgchart.scss` for the chart or `src/scss/style.scss` for the demos. Run `npm run build:css` to compile, lint and minify the styles. Applications can keep loading `dist/css/orgchart.min.css` without installing Sass.
- To update the [live demos](https://dabeng.github.io/OrgChart/), run `npm run deploy:demo` from your development branch. It runs the unit and integration tests, builds the demo assets, then publishes the contents of `demo/` to the root of `origin/gh-pages`. Existing Pages-only files are preserved. You need push access to `origin`, and GitHub Pages must serve the `gh-pages` branch from `/ (root)`. This does not publish an npm release.
- Run `npm start` for local development. Open the URL printed by BrowserSync (usually http://localhost:3000). TypeScript and Sass changes rebuild the corresponding demo assets; demo edits reload the browser directly. Use the source map to debug `src/orgchart.ts`. Documentation is rebuilt only when missing or outdated.
- Development skips type checks, tests, linting and minification. Run `npm run test:types` for type checks, `npm test` for the test suite, or `npm run build` for the full production build including tests.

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

**Manual graph placement (`graphDraggable`, default `false`).** Use `graphDraggable: true` to move individual cards in graph mode. It is separate from the tree’s drag-to-reparent and from `pan: true` (dragging the background moves the whole chart). Attached lines and unrelated lines obstructed by the card reroute orthogonally as you drag. Positions that would overlap a card or leave no clear route are blocked. A completed move stores `{ x, y }` in that node’s `graphPosition` in chart-local pixels, available via `getGraph()` for saving and reloading. If a changed layout makes saved positions incompatible, the graph uses automatic placement instead. Try the [layered example](../demo/layered-layout.html) or select **Drag cards and reroute live** in the [relationship editor](../demo/review/relationship-editor.html), where moves support undo/redo and a single-sheet vector A4 preview.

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

#### Snapshot review

`OrgChart.compareGraphs(before, after, { nodeId: 'id', nodeTitle: 'name' })` is a static method. Both inputs are complete `{ nodes, edges }` graphs; no chart, browser DOM or renderer is required. Each snapshot is validated independently (unique IDs and directed edges, known endpoints, no cycles). Reversing a line between dates is valid. Numeric and string forms of an ID match. Names default to the ID if absent; other attributes, input order and screen coordinates do not count as changes.

```js
const { nodes, edges } = OrgChart.compareGraphs(baseline, proposal);
// nodes: { id, before?, after?, status }[]; status is added, removed, renamed or unchanged.
// edges.started / ended / continuing: { from, to, kind? }[]
// edges.changed: { before, after }[] for a duty change on the same pair of endpoints.
```

[Try the Studio review without files](../demo/review/snapshots.html#sample), or load two files in the [local reviewer](../demo/review/snapshots.html). Print one team's incoming relationships, the complete tables, or explicitly select **Preview A4 booklet for all nodes**. The booklet uses a sheet per node, with continuation sheets for long tables. Each relationship has the same R-number at both ends and points to the exact sheet of the other end. This is a relationship directory, not a cropped chart image; use A4 portrait at 100%. In the [service handover demo](../demo/service-coverage.html), choose a service and open its proposal directly as a booklet. If the browser blocks the new tab, use the two snapshot downloads.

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

**Default keyboard controls:** Press **Tab** to focus a node and reveal its available controls. Tab to a control, then press **Enter** or **Space** to expand or collapse that branch. **Shift+Tab** moves back. The focus ring shows where you are, and moving the mouse away does not remove a keyboard-focused control. Mouse hover and touch selection still work. The [keyboard navigation demo](https://dabeng.github.io/OrgChart/keyboard-navigation.html) adds arrow-key movement between cards, **Enter** or **Space** to toggle reports directly, and a single Tab stop for the chart.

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

### Canvas compatibility

**Sizing and lifecycle.** Enable `canvasAutoSize: true` for HTML cards, as in **HTML cards** in the [renderer demo](../demo/renderer-switch.html). By default slots are fixed. With this option, `ResizeObserver` measures mounted cards only. All slots grow to the largest observed width and height until the renderer is rebuilt. Use `canvasTemplateMode: 'html'` for simple templates that depend on CSS. Initial readiness does not wait for later measurements.

Listen on the container for `cardmount.orgchart` after insertion and `cardunmount.orgchart` before removal. `detail.node` is the HTML element and `detail.data` a shallow snapshot. These events exclude scratch cards used for export and drop checks. With fixed or automatic sizing, the focused editor stays mounted offscreen until blur. Save drafts before blur, updates or renderer changes.

Node visibility events, graph drag/move and context menu events also expose `event.ref` (null for non-node targets). On `nodedrop.orgchart`, `ref`, `parentRef` and `targetRef` identify the dragged node, its original parent and the drop target. Missing references are null. The existing event details and cancellation rules are unchanged.

Use `nodeStyle(data)` to return `{ backgroundColor, color, contentColor }` for the card, title and content. Use literal CSS colors such as `#123456`; omit fields or return `undefined` to use the theme. Hover and selection take precedence over the background.

Both renderers also accept `avatarSize` (positive pixels, capped at row height) and `avatarRadius` (nonnegative pixels, `0` for square) for `img.avatar` inside the title. Set `textAlign` to `left`, `center` or `right` for both rows. `statusColor` adds a dot; `badge` adds a short text label in place of `span.office`, with `badgeColor` and `badgeTextColor` for background and text. See **Avatars** in the [renderer demo](../demo/renderer-switch.html).

Use `canDrop({ draggedData, parentData, targetData })` to allow or deny reparenting and sibling sorting when enabled. Both callbacks receive shallow snapshots, not elements, and may run repeatedly. `parentData` may be `null`. If configured, `dropCriteria` must also allow the drop.

`centerNode(id)` centers a visible card without changing zoom or selection. It returns `true` on success, `false` for hidden cards without expanding them, and throws `RangeError` for missing IDs. Try [jumping to the millionth node](../demo/1000000-nodes-canvas.html).

`chart.batch(() => { ... })` groups synchronous edits, deferring Canvas layout and DOM graph refresh until the outer callback exits. DOM edits and events remain synchronous; exceptions do not roll back completed operations. `await chart.loadChildren(id, (parent, signal) => fetch(url, { signal }).then(r => r.json()))` appends tree or family children. The loader receives a node reference and an abort signal. Concurrent calls share one promise per ID. `chart.cancelLoad(id)` reports whether it canceled a pending request. Removal of the parent, rebuilding or destroying the chart also aborts requests with `AbortError`. Retry failed loads by calling again.

`const ref = chart.getNodeRef(id)` resolves the ID against the current chart. `ref.data` returns a fresh shallow snapshot; `ref.element` returns the mounted card or `null`. Use `state(relation?)`, `select()`, `center()`, `update(patch)`, `parents()`, `children()` and `siblings()` across renderer switches. Relationships return snapshot arrays. Missing IDs throw `RangeError`; reinserting the ID restores access. `selectionchange.orgchart`, `update.orgchart`, `cardmount.orgchart` and `cardunmount.orgchart` expose `event.ref` without changing `event.detail`. The reference is `null` on deselection or without a valid ID.

For single-root trees, `selectNode(id)` uses `nodeId` and throws `RangeError` for a missing ID without changing selection. `getSelectedNode()` returns a shallow snapshot without `children`, `level` or `parentId`, or `null`. `clearSelection()` deselects. Clicks and these calls emit a bubbling `selectionchange.orgchart` only when the selection changes. Listen on the container for `event.detail.previous` and `event.detail.data` (snapshots or `null`). Switching renderers preserves selection without emitting another event.

For ordinary trees, both renderers use the same model for edits. `updateNode(id, patch)` emits one bubbling `update.orgchart` event for a nonempty patch. Read `event.detail.data` for the updated record in either renderer. `event.detail.node` is the existing element in DOM mode and `null` in Canvas mode. Empty patches do not emit an event.

For a single-root tree, use IDs to share application code between renderers. `getParent`, `getParents`, `getChildren`, `getSiblings` and `getRelatedNodes` return shallow record snapshots without `children`, `level` or `parentId` for ID arguments. Passing an element still returns elements in DOM mode. `getNodeState(id, relation)` reports logical visibility, not whether the node is inside the viewport.

```js
const chart = new OrgChart({
  chartContainer: '#chart-container',
  renderer: 'canvas', // or 'dom'
  data: { id: 'team', name: 'Team', children: [{ id: 'lead', name: 'Lead' }] }
});
chart.addParent('team', { id: 'org', name: 'Organization' });
chart.addChildren('lead', [{ id: 1, name: 'Alex' }]);
chart.addSiblings(1, [{ id: 2, name: 'Sam' }], 'after');
console.log(chart.getChildren('lead'));
```

Use IDs for `hideParent` / `showParent` and `hideSiblings` / `showSiblings` (optionally `'left'` or `'right'`). Canvas caches recent lookup paths; the first lookup can scan the entire tree.

`renderer: 'canvas'` never falls back to DOM. Keep `orgchart.css` and give the container a height.

- Single-root `t2b` trees accept nested data, flat `parent_id` rows or HTML lists. Use `nodeId`, `nodeTitle`, `nodeContent`, `visibleLevel`, `verticalLevel`, `collapsed` and `hybrid`. `chartClass` styles the wrapper; `icons` applies to hover controls.
- `getHierarchy()`, `getHierarchy(true)` and `getFlatDatasource()` require IDs and allocate space for all nodes, including collapsed and offscreen nodes. Edit the data and call `init({ data })` to replace the tree.
- Both renderers support `setChartScale()`, `resetView()` (return to 100%) and `resetView(true)` (fit the visible tree), subject to the zoom limits. `resetCanvasView()` remains available for Canvas. `setOptions()` changes `pan`, `zoom`, `zoominLimit` and `zoomoutLimit` without rebuilding. Data or layout changes reinitialize the chart. `initCompleted` and `destroy()` work with both renderers.
- On a single-root tree, `chart.setOptions('renderer', 'canvas')` and `chart.setOptions('renderer', 'dom')` preserve edits, child expansion, hidden ancestors and siblings, selection and zoom within the new limits. The visible selection or the visible root anchors the view. A replacement tree, a different `nodeId` or a new `visibleLevel` starts from the configured defaults.
- `showParent(id)` restores one level. `showSiblings(id, 'left')` or `showSiblings(id, 'right')` restores one side. Arrow events such as `hide-children.orgchart` expose a shallow node snapshot in `event.detail.data` in both renderers.
- `export()` and the export button, name, filename, extension and scale options render the expanded tree without the grid or hover controls. Large images use bounded resolution and reduced detail. PDF requires jsPDF.
- Both renderers accept a string or numeric `nodeId` value for `hideChildren(id)`, `showChildren(id)`, `updateNode(id, patch)` and `removeNodes(id)`. Canvas searches the full tree, including hidden nodes, without allocating per-node elements. Missing IDs throw `RangeError` on Canvas. Removing the root destroys the chart.
- `toggleSiblingsResp` controls each side separately. Use `draggable` to change parents and `sortableSiblings` to reorder siblings. With both enabled, drop in the middle half of a card to change parents, or on its edges to sort. Canvas supports pointer drops on cards, not gaps or external DOM items.
- Both renderers support all four `direction` values: `t2b`, `b2t`, `l2r` and `r2l`. Canvas keeps text upright on screen and in exports.
- `minimap: true` enables a draggable overview with wheel zoom. Toggle it with `setOptions('minimap', true)` without rebuilding. For `contextMenu` node actions use `ctx.data` and the configured node ID. `ctx.node` is an `HTMLElement` in DOM mode and `null` on Canvas.
- Use `compact: true`, a `compact(data)` predicate or a branch's `compact: true` to start groups closed. `showChildren(id)` opens a grid; `hideChildren(id)` closes it and resets nested groups. Vertical layout takes precedence.
- **Trusted HTML only.** Escape untrusted fields before interpolating them. The default `canvasTemplateMode: 'auto'` draws simple `nodeTemplate` results natively: a `div.title`, optional `div.content` and `span.office`, plain text or entities, and the optional avatar below. Other markup mounts as real HTML. Use `'html'` to force HTML for templates with custom CSS or `'native'` to reject unsupported markup and `createNode`. Templates are cached; keep them pure.
- **Avatars**: include one `<img class="avatar" src="photo.jpg" alt="">` inside `div.title`. Canvas loads images on demand, caches them by source and crops them to a circle on the left. Cross-origin images must allow anonymous CORS. Export waits for images at label detail (scale ≥ 0.5). On failure or a 10-second timeout, Canvas emits `avatarerror.orgchart` (`event.detail.src`) and uses a placeholder without aborting export. Try **Avatars** in the [renderer demo](../demo/renderer-switch.html).
- Canvas accepts grouped family rows at every generation, e.g. `[[{id: 'a'}, {id: 'b', children: [[{id: 'c'}]]}]]`. A couple with one child list shares a connector; queries and exports retain the member who owns that list. Multiple partners keep separate branches. Use IDs to update fields or toggle descendants.
- `addChildren(id, rows)` appends groups to that member. `addSiblings(id, rows, 'before' | 'after')` inserts relative to the entire group; omit the position to append. Flat arrays create one group per member. `removeNodes(id)` removes the member and their descendants, not their partners. Use `init({ data })` to replace parents or regroup partners.
- ID-based `hideSiblings` / `showSiblings` toggle other groups, keeping partners together. `hideParent` isolates the current group and its descendants; `showParent` restores one generation at a time. Canvas arrows follow these rules. Legacy DOM element sibling controls can still toggle individual partners.
- Family drag moves the whole group, keeping each member's descendants. With `draggable`, drop on a card's center to append the group under that member. With `sortableSiblings`, drop near a sibling card's edge to reorder whole groups. All members must pass `canDrop`. A single `nodedrop.orgchart` event identifies the member grabbed; `preventDefault()` cancels the entire move.
- Set `toggleSiblingsResp: true` to toggle family groups to the left and right independently. Each partner controls the same groups. `hideSiblings(id, 'left')` and `showSiblings(id, 'right')` also work at the root level.
- Family layouts keep partners side by side. `compact: true` packs child families into a grid, initially collapsed. Call `showChildren(id)` on the member who owns the list to open it. `verticalLevel: 3` stacks groups from the third generation onward, overriding compact layout at those levels. Try **Family → Family layout** in the [renderer demo](../demo/renderer-switch.html).
- Switching renderers preserves both sides' visibility, selection, zoom and explicit child expansion. The visible selection anchors the viewport, otherwise a visible top member does. Replacing data or changing `nodeId` or `visibleLevel` resets this state.
- Try **HTML cards** in the [renderer demo](../demo/renderer-switch.html). `createNode` uses real HTML cards. At label detail (scale ≥ 0.5), cards are mounted in fixed-size slots and recycled offscreen. Save edits in data, not elements; callbacks may run again. Tree `dropCriteria` gets real cards (temporary if necessary), not a complete DOM hierarchy. Both it and `canDrop` must allow a move. HTML export requires html2canvas and inherits its CSS limitations.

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
      <td>renderer</td><td>string</td><td>no</td><td>dom</td>
      <td>Use <code>canvas</code> in a container with a defined height. Keep orgchart.css and load leafer-ui/dist/web.min.js and @leafer-in/viewport/dist/viewport.min.js before OrgChart. Click to select a node; use the arrows on hover to toggle parents, siblings or children. Supports compact, direction, verticalLevel, visibleLevel, collapsed, pan and zoom. Call <code>resetView(true)</code> to fit the visible tree or <code>resetView()</code> to reset. Complex templates use HTML overlays. <a href="../demo/1000000-nodes-canvas.html">Million-node demo</a></td>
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
      <td>contextMenu</td>
      <td>function / false</td>
      <td>no</td>
      <td>off</td>
      <td>Return action items or an existing popover for the canvas, a node or a graph edge. See Context menus below.</td>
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
| `oc.addDescendants(data, parent)` | Array of descendant data and a parent ID, or a parent `.node` in DOM mode. | Appends descendant hierarchy; no return value. |
| `oc.addParent(target, data)` | Node ID or DOM card and its new parent data. | Wraps the root, a non-root node or an individual family member in place without moving siblings or partners; no return value. |
| `oc.setOptions('sortableSiblings', enabled)` | Boolean, default `false`; independent of `draggable`. | Drag a subtree to an insertion line to reorder it under the same parent. With `draggable: true`, dropping on a highlighted center changes its parent instead. [Drag sorting demo](https://dabeng.github.io/OrgChart/sort-siblings.html) |
| `oc.addSiblings(node, data, position?)` | Rendered anchor, sibling data, optional `'before'` or `'after'`. | Inserts the batch in input order without enabling drag sorting. Omit `position` for the original behavior. No return value. [Positioned insertion demo](https://dabeng.github.io/OrgChart/insert-siblings.html) |
| `oc.addChildren(node, data)` | Rendered parent and an array of child data. | Adds child nodes; no return value. |
| `oc.removeNodes(node)` | ID or DOM node. | Removes the node and its descendants; no return value. |
| `oc.updateNode(id, patch)` | Node ID (string or number) and fields to change. | DOM: existing element or `null` if absent. Canvas: `null` on success, `RangeError` if absent. |
| `oc.getHierarchy(includeNodeData)` | Optional boolean, default `false`. | Returns a hierarchy object for tree sources or grouped arrays for family sources; returns an error string when the chart or required node ids are unavailable. |
| `oc.getFlatDatasource()` | None. | Returns node data as flat records with current parent_id references, null for roots, and generated family_id values for grouped family sources. Validation errors match getHierarchy(). |
| `oc.getGraph()` | Graph datasource only. | Returns `{ nodes, edges }` in input order, including hidden reports. Graph mode returns an error string from `getHierarchy()` and `getFlatDatasource()` rather than discarding relationships. |
| `oc.getEdges(filter?)` | Graph only. Optional `{ from?, to?, kind? }`; IDs use the same matching rules as graph endpoints. | Returns copies of all matching edge records in input order, including hidden relationships. Filters combine with AND; no filter returns all edges. Throws for tree data. |
| `oc.getParents(node)` | Rendered card. | Returns all direct managers, even when hidden. `getParent(node)` returns `null` when the node has no manager or more than one. |
| `oc.getNodeState(node, relation)` | Rendered `.node`; `relation` is `parent`, `children`, or `siblings`. | Returns `{ exist, visible }`. |
| `oc.getParent(node)` | Rendered `.node`. | Returns its parent `.node`, or `null`. |
| `oc.getChildren(node)`<br>`oc.getSiblings(node)` | Rendered `.node`. | Returns an array of direct child or sibling `.node` elements. |
| `oc.getRelatedNodes(node, relation)` | Rendered `.node`; `relation` is `parent`, `children`, or `siblings`. | Equivalent generalized query; parent returns a node or `null`, other relations return arrays. |
| `oc.hideParent(node)` / `oc.showParent(node)`<br>`oc.hideChildren(node)` / `oc.showChildren(node)` | Rendered `.node`; child methods also accept IDs in both renderers. | Hides or reveals the related branch; no return value. |
| `oc.hideSiblings(node, direction)`<br>`oc.showSiblings(node, direction)` | Rendered `.node`; optional `direction` is `left` or `right`. | Hides or reveals siblings on one side, or all siblings when omitted; no return value. |
| `oc.setChartScale(chart, multiplier, zoomAnchor)` | Usually pass `oc.chart`; positive relative scale multiplier; optional viewport point `{ x: event.clientX, y: event.clientY }` in CSS pixels. | Both engines keep the anchor fixed within configured zoom limits. Do not subtract the container offset or rotate the coordinates. |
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

Use the configured `nodeId` value. DOM returns the same element or `null` if absent. Canvas returns `null` on success and throws `RangeError` for a missing ID. An invalid ID or patch, or an attempt to change identity, structure or layout (such as `children`, `parent_id` or `collapsed`), throws `TypeError` without applying the patch.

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

### Text boxes

Tree and graph charts support plain-text notes without the SVG builder. Coordinates and dimensions are in chart-local CSS pixels. The default size is 192 × 64. Omit `text` to start typing immediately.

```js
const box = chart.addTextBox({ x: 12, y: 8, width: 160, height: 48, text: 'Draft' });
const notes = chart.getTextBoxes();
chart.removeTextBox(box);
```

`init()` preserves the boxes; `destroy()` clears them. Save `getTextBoxes()` separately from the graph or hierarchy and restore each record with `addTextBox()`. Empty boxes disappear on blur.

### SVG clipboard

Set `graphClipboard: true` on a graph to enable built-in selection and clipboard shortcuts without the builder. It defaults to on when `graphDraggable: true`; set `graphClipboard: false` to disable it. Hold Ctrl or ⌘ and click to toggle cards and text boxes. Ctrl/⌘ + C, X and V copy, cut and paste within this chart. Text editing retains native shortcuts.

`copySelection()` and `cutSelection()` use the current selection or an explicit array of elements. Check `canPaste()` before calling `pasteSelection()` or `pasteSelection({ x, y })` to place the group by its top-left corner. Copies get new IDs on each paste. Cut immediately removes incident lines and their notes and can be pasted once. Listen for `orgchart:clipboard` (`detail.action`, `detail.count`) or `orgchart:clipboardblocked` when placement fails. A blocked paste keeps the clipboard.

### Context menus

In the SVG builder, right-click empty space and choose **Add text box**. Click or box-select text nodes, drag the body to move, and drag the lower-right corner to resize. Double-click or press Enter to edit, Esc to finish, and Delete to remove a selected box. Text nodes stay behind cards and lines and cannot be connected.

The [SVG builder](../demo/build-svg-chart.html) uses `contextMenu` to add a card at the pointer or tidy the canvas, cut, copy, paste or delete a node, and navigate to either endpoint or delete a line with its notes. The chart manages positioning, Escape, outside clicks and cleanup on `init()` or `destroy()`.

```js
chart.setOptions({
  contextMenu(ctx) {
    if (ctx.type === 'node') return [
      { label: 'Focus node', disabled: !ctx.node, action: () => ctx.node?.focus() }
    ];
    if (ctx.type === 'edge') return document.getElementById('line-actions');
    return null; // keep the browser menu on the canvas
  }
});
```

`ctx.target` is the hit element; `ctx.originalEvent` supplies viewport coordinates. `canvas` covers blank space; `node` supplies `node` and a shallow `data` copy without children; `edge` supplies a shallow `edge` copy (graph mode). `textBox` exposes `textBox` and `editor`. `control` covers other interactive elements and the legend. Check `ctx.type` explicitly; return `null` for unhandled targets. Custom hit areas and notes can identify an edge with `data-oc-from` and `data-oc-to`.

- Return items `{ label, action(ctx, click), disabled?, keepOpen? }`, a newly created HTML element (removed on close), or an existing connected `popover="auto"` element.
- Return `false` to suppress both menus, e.g. after opening your own dialog. Return `null` or `[]` for the browser menu. `contextMenu: false` disables the feature. Callbacks still run without Popover API support, but built-in menus require that API.
- To replace just one behavior, synchronously call `detail.respondWith(result)` before the configured callback runs. Other targets keep their existing behavior. Example for the SVG builder:

```js
document.querySelector('#workspace').addEventListener('orgchart:contextmenu', ({ detail }) => {
  if (detail.type !== 'edge') return;
  detail.respondWith([{ label: 'Inspect line', action: () => console.log(detail.edge) }]);
});
```

### Events
OrgChart dispatches bubbling native `CustomEvent` objects. Subscribe with `addEventListener`; event payloads are available on `event.detail`.

With `contextMenu` enabled, `orgchart:contextmenu` fires before the callback. Call `preventDefault()` on this custom event to skip the chart menu. `orgchart:contextmenuopen` and `orgchart:contextmenuclose` include `detail.menu`. Generated items emit `orgchart:contextmenuaction` with `menu`, `item` and the click `event`. Cancel it to skip the action and leave the menu open. Otherwise the menu closes before the action unless `keepOpen: true`.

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
      <td>For tree nodes, <code>event.detail</code> includes shallow snapshots <code>draggedData</code>, <code>parentData</code> and <code>targetData</code> (previous parent may be null). Only DOM supplies draggedNode, dragZone and dropZone elements. <code>position</code> is <code>'before'</code> or <code>'after'</code> only when sorting siblings. Call <code>event.preventDefault()</code> to reject the drop in either renderer.</td>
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
