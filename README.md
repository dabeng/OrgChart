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

- **Reveal just the branches you need.** Start with a [collapsed chart](https://dabeng.github.io/OrgChart/default-collapsed.html) or [open it to a chosen depth](https://dabeng.github.io/OrgChart/expand-to-given-depth.html). In tree mode, reveal or hide managers, reports or [peers on one side](https://dabeng.github.io/OrgChart/toggle-sibs-resp.html) with animated transitions. Use mouse or touch controls, or [operate branch controls with the keyboard](https://dabeng.github.io/OrgChart/keyboard-navigation.html).
- **Navigate a large chart without losing context.** Use [pan and zoom](https://dabeng.github.io/OrgChart/pan-zoom.html) with a mouse or touch gestures and move around with a [minimap](https://dabeng.github.io/OrgChart/minimap.html). Apps can [center on the selected card](https://dabeng.github.io/OrgChart/center-on-selected-node.html), [filter records](https://dabeng.github.io/OrgChart/filter-node.html), [highlight related people](https://dabeng.github.io/OrgChart/get-related-nodes.html) or [trace the reporting path](https://dabeng.github.io/OrgChart/report-path.html). In graph mode they can look up all direct managers and filter labeled relationships.

### Edit, customize and integrate

- **Maintain the tree directly.** [Add a parent, descendants or peers, and remove branches](https://dabeng.github.io/OrgChart/edit-chart.html). [Update a card in place](https://dabeng.github.io/OrgChart/update-node.html) without reopening its collapsed branch. [Drag a subtree to change its parent](https://dabeng.github.io/OrgChart/drag-drop.html), [reorder siblings](https://dabeng.github.io/OrgChart/sort-siblings.html), or [insert them before or after a chosen card](https://dabeng.github.io/OrgChart/insert-siblings.html). Set [rules for valid drop targets](https://dabeng.github.io/OrgChart/options-compact-drag.html). Drag reparenting and sibling ordering are tree features, not multi-parent graph editing.
- **Design cards for your data.** Choose which fields identify and describe each card. Use [custom templates](https://dabeng.github.io/OrgChart/custom-template.html) to show photos, badges and actions, [styles to distinguish departments](https://dabeng.github.io/OrgChart/color-coded.html), and [replace control icons](https://dabeng.github.io/OrgChart/custom-icons.html). Use [card creation hooks](https://dabeng.github.io/OrgChart/option-createNode.html) to add your own behavior.
- **Embed the chart in an application.** Use native browser rendering without jQuery, install from npm or use the standalone build, and use the bundled TypeScript declarations. Mount separate charts on a page, update their data or options, and destroy them when no longer needed. Use initialization, visibility, update and drop events to connect your workflow—for example, [show the selected location on a map](https://dabeng.github.io/OrgChart/integrate-map.html).

### Analyze and review

- **Answer business questions by following the relationships.** The [bill of materials example](https://dabeng.github.io/OrgChart/bicycle-parts.html) rolls up quantities of the same part across assemblies; the [ownership example](https://dabeng.github.io/OrgChart/joint-ventures.html) follows multiple investment paths to calculate an indirect stake. OrgChart provides the structure; the application supplies the calculations.
- **Separate changes in structure from changes in responsibility.** The unreleased, post-v9.0.0 [comparison API](https://dabeng.github.io/OrgChart/review/compare-api.html) identifies added, removed and renamed nodes, started and ended relationships, and changed duties on continuing relationships. The [local snapshot review](https://dabeng.github.io/OrgChart/review/snapshots.html#sample) compares two dates for one team or the whole organization, without uploading the input files.

### Share, save and print

- **Export the displayed chart.** Download a [PNG, including card photos](https://dabeng.github.io/OrgChart/export-chart-with-pictures.html), or a [PDF](https://dabeng.github.io/OrgChart/export-chart-pdf.html) from a configurable export button or an application action. Collapsed branches are not drawn in this output.
- **Save the complete structure, not just the picture.** Retrieve [nested hierarchy data](https://dabeng.github.io/OrgChart/get-hierarchy.html), including grouped family data, [flat records](https://dabeng.github.io/OrgChart/get-flat-datasource.html) or the full multi-parent graph with its relationship types. Collapsed branches remain in the data, so an application can save, reload or process the full structure.
- **Prepare a paper review of the relationships.** The unreleased [A4 relationship booklet example](https://dabeng.github.io/OrgChart/review/relationship-booklet.html) paginates relationship tables and uses two-way page references. This is a separate review workflow, not an automatic paginated export of any chart.

**Move cards without changing reporting relationships (unreleased).** Enable `graphDraggable: true` in SVG graph mode for live orthogonal rerouting; `pan: true` separately lets you drag the background. In the [live routing demo](https://dabeng.github.io/OrgChart/live-svg-routing.html), drag **Park** onto the dashed circle and keep holding: **A → B** detours while **C → D** stays put. Classic CSS connector demos keep their existing behavior.

**Build an SVG org chart from scratch.** The blank-canvas builder (not yet available on the demo site) starts with an 800 × 800 grid centered at the top of the chart container. Drag department, team, and position cards from the toolbar floating inside the container, connect them with solid or dashed reporting lines, then use **Tidy layout** to compact the layers and reroute the lines without changing the relationships.

**Experimental SVG workflow:** The [relationship editor and routing lab](https://dabeng.github.io/OrgChart/review/relationship-editor.html) brings manual connections, per-line styling and annotations, batch edits, layout comparison, and a vector A4 map together on a six-card sample. Choose **Drag cards and reroute live** under **Placement** to try moving cards with undo and redo. Right-click a line or open **Line properties** after selecting it; set start and end symbols independently.

In **Layered layout**, drag horizontally within a rank; in **Free layout**, move cards without changing their reporting relationships. Arrows always point from manager to report, independently of custom endpoint symbols. The printed map uses the same convention.

Turn on **Connect on chart**, hold the left button on **C**, and drag to **Z** to skip a level. The preview is straight and dashed over empty space, then orthogonal and dashed over a valid target. Eligibility depends on the reporting data, not the target's position. Release there to create a solid line. Press Esc or release elsewhere to cancel.

To add an annotation, right-click the desired point on one line, enter text in **New annotation at …% along the line**, and click **Save**. Repeat at another point to add a second note. Use **Load JSON** to reopen a saved layout, or **Preview A4 map** to see it on one vector A4 sheet in manual mode. Line editing, annotations and custom menus are lab features, not default interactions in every SVG demo.

Click a line to select it, or Ctrl-click or ⌘-click to build a highlighted selection. Press **Delete** or use the delete button to remove only those lines. Right-click a selected line to edit the whole selection, or right-click an unselected line to edit it alone. Batch edits apply only the checked properties and preserve each line's annotations and duty. Undo reverses the whole batch.

Deleting a line also removes its annotations from the working graph, JSON exports, and print previews. Undo restores the line and its annotations together.

To delete cards in the SVG editor, click one card, Ctrl-click or ⌘-click others, then press **Delete**. This removes only the selected cards and their incoming/outgoing lines and annotations in one undoable step. Card and line selections are separate; keep at least one card.

The lab's [line menu hook](https://dabeng.github.io/OrgChart/docs/#custom-line-menu) gives applications the popup container so they can provide their own DOM and behavior.
In the built-in popup, **Save** applies the changes; **Cancel**, Escape, or a click outside discards them.
