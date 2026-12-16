# Option Compatibility Regression

## Build verification: 2026-12-16

`npm run build` passed on Windows with Node v24.22.1. These are counts from that build, not coverage percentages or totals for the snapshot reviewer alone.

| Suite | Passing |
| --- | ---: |
| Mocha compatibility (DOM and browser) | 5,958 |
| Unit | 245 |
| Integration | 109 |
| Cypress E2E (18 specs) | 324 |

Type checks, linting and minification also completed. The [browser regressions](./browser.tests.js) cover the service proposal handoff to a printable booklet, reciprocal sheet references across continuations, and restoration of the selected team's print scope if a row cannot fit on A4.

## Initial option audit: 2026-10-10

The original audit used Node v24.14.0, Mocha, jsdom, and headless Chrome through Puppeteer. It reproduced 39 failing assertions before fixes. The counts below describe that audit:

- All 18 top-level `defaultOptions` keys were included: 153 unordered pairs and 830 representative value combinations. All combinations passed the configuration and supported-workflow matrix, plus one coverage-completeness assertion.
- At the end of the audit, 5,848 compatibility tests passed: 5,677 DOM tests and 171 browser tests. The unit/integration baseline had 270 passing tests.
- All 72 real export checks passed: JSON/UL/family sources, four directions, scales 1/2/3, and PNG/PDF. Scale-3 checks also enable navigation/export options, perform pan/zoom, and click the export button; family cases enable compact layout. Canvas dimensions, all six node colors, PDF headers/page dimensions, filenames, and export-state cleanup are checked.
- All 128 assignments of seven boolean switches are tested on three datasource types, four directions and three depths: 4,608 structural configurations.
- A verified 64-profile covering array exercises every one of the eight binary assignments of every triple among 26 public options (2,600 triples), using two representative values per option on JSON/UL/family sources.
- Twenty real-browser batches execute 128 switch masks each: 2,560 expand/zoom/pan/drag/reconfigure/export workflows across JSON, UL, family, hybrid and compact-data sources in four directions.

The configuration matrix is accompanied by actual browser, lifecycle and data-mutation checks. Coverage uses representative valid configurations, not arbitrary invalid values or every possible Cartesian product.

## Reproduction

When updating test dependencies, check `npm audit --include=dev` after `npm ci`.
The npm overrides in [package.json](../../package.json) select patched `glob` and
`minimatch` releases for the Mocha/Jest toolchain and a patched `ws` for BrowserSync's
Engine.IO client. Remove each override once its parent packages accept a fixed version;
verify Mocha/Jest file discovery and the BrowserSync live-reload connection after changing these ranges.

Run the complete build gate, or just its compatibility stage:

```sh
npm run build
```

```sh
npm run compatibility-tests
```

Use `npm run e2e-tests` to run the full Cypress suite independently. For the focused Mocha commands below, first run `npm run addAssets` if the compiled library or demo assets are missing or out of date. No development server is required for the Puppeteer cases.

The large-export checks decode both the downloaded PNG and the image passed to jsPDF, sample every node in each, and verify that the image fills the PDF page without stretching. Exact PNG bytes are checked against the canvas from **that export**: two independent browser captures can differ at edge pixels even when neither loses a node.

To reproduce the wide chart, 721-node column and connector-style checks:

```sh
npx mocha test/compatibility/browser.tests.js --grep "large export includes every node|keeps relationship dashes"
```

To reproduce the booklet handoff, team print scope and A4 pagination checks:

```sh
npx mocha test/compatibility/browser.tests.js --grep "printable cross-referenced booklet|excludes unrelated units|physical A4"
```

Run only the pairwise matrix:

```sh
npx mocha test/compatibility/options.tests.js --grep "pairwise" --reporter dot
```

Run the real export checks:

```sh
npx mocha test/compatibility/browser.tests.js --grep "actual PNG and PDF export pixels"
```

Run the existing baseline:

```sh
npx mocha "test/unit/*.js" "test/integration/*.js" --reporter dot
```

## Resolved Findings

| ID | Configuration / action | Fix |
| --- | --- | --- |
| F01 | Non-default direction with zoom or minimap movement | Preserve the complete rotation/reflection matrix and adjust only scale/translation. |
| F02 | Custom `nodeId` with hybrid drag/drop | Use the configured identifier for source and target datasource lookups. |
| F03 | Wheel over minimap with zoom enabled | Handle the event once and stop propagation to the container. |
| F04 | Repeated initialization or disabling zoom | Unbind old chart/container/document listeners before replacing the chart; retain merged option state. |
| F05 | Minimap with hidden nodes or limited depth | Filter nodes by their own and their ancestors' visibility; refresh on mutations and resize. |
| F06 | First pan movement with minimap | Refresh on the first matrix assignment as well as later moves. |
| F07 | Drag preview after direction/zoom changes | Measure scale from the full matrix instead of one direction-dependent entry. |
| F08 | Multiple instances with export buttons | Own each button by its chart instance, including loading-state isolation. |
| F09 | Updating or disabling an export button | Update the existing label or remove the instance's button during initialization. |
| F10 | Multiple chart class tokens during export | Match class tokens without building an invalid descendant selector; reuse the anchor. |
| F11 | Native scrolling with minimap | Listen for scrolling and keep both the overlay and viewport synchronized. |

Additional regressions cover compact drag/drop and editing, hierarchy queries, vertical/hybrid depth limits, nested event routing, pinch-state changes, loading styles, templates and callbacks. Minimap previews are checked after compact expansion animations; pan preserves fractional translations introduced by zoom.

Compact and family moves update the datasource and rebuild affected chart layout while retaining expansion and navigation state. They move the selected node and its own descendants, never the surrounding manager or household. Callers should reacquire rendered node elements after a rebuild.

Family regressions check configured identifiers, one-based depth, grouped hierarchy export, complete sibling queries, per-parent container isolation and independent expansion. Editing regressions verify that addChildren/addDescendants/addParent/addSiblings/removeNodes retain their results when options subsequently change. Initialization observers are cleaned up so immediate reconfiguration does not duplicate initCompleted callbacks.

## Configuration Rules

### Partial Icons

`icons` is merged field by field with the defaults. All 11 individual overrides are tested, together with complete custom objects.

### Zoom Limits

The supported scale interval is inclusive: `zoomoutLimit <= targetScale <= zoominLimit`. Wheel steps multiply by `0.8` or `1.2` and clamp to the configured bounds. Limits must be finite, positive and ordered.

Both container zoom and minimap zoom are checked:

| Limits | Result from scale `1` |
| --- | --- |
| `zoomoutLimit=0.8`, `zoominLimit=1.2` | Steps reach both boundaries. |
| `zoomoutLimit=0.9`, `zoominLimit=1.1` | Steps clamp to both boundaries. |
| `zoomoutLimit=2`, `zoominLimit=1` | A RangeError is thrown before replacing the chart. |

`compact` accepts boolean values, a branch-selection callback, or per-node data properties. `drag` aliases `draggable`; the canonical option wins when both are supplied. `visibleLevel` accepts nonnegative integers, `true` for the default depth, and `false` for one level.

Vertical/hybrid rules take precedence at nodes where configured; compact layout applies to other branches. A node does not render two different child layouts at once, but depth limits and interactions use the same actual hierarchy in either layout.

`minimap=true` intentionally supports its own wheel zoom even when `zoom=false`; the README documents this, so it is not counted as a conflict.

## Representative Values

| Option | Values checked in the pairwise matrix |
| --- | --- |
| `icons` | Complete defaults; complete custom class-name object |
| `nodeTitle` | `name`, `label` |
| `nodeId` | `id`, `key` |
| `toggleSiblingsResp` | `false`, `true` |
| `visibleLevel` | `1`, `2`, `999` |
| `chartClass` | Empty; one token; two tokens |
| `exportButton` | `false`, `true` |
| `exportButtonName` | `Export`, `Save Chart` |
| `exportFilename` | `OrgChart`, `compat-export` |
| `exportFileextension` | `png`, `pdf`, `PDF` |
| `exportScale` | `1`, `2`, `3` |
| `draggable` | `false`, `true` |
| `direction` | `t2b`, `b2t`, `l2r`, `r2l` |
| `pan` | `false`, `true` |
| `minimap` | `false`, `true` |
| `zoom` | `false`, `true` |
| `zoominLimit` | `2.5`, `7` |
| `zoomoutLimit` | `0.5`, `0.6` |

Each matrix case uses a fresh six-node JSON tree and checks merged options, labels/IDs, classes/icons, initial visibility, sibling collapse/reveal, pan enablement, container zoom enablement, horizontal drag/reparenting when enabled, and export routing/options/button behavior. Export rendering is stubbed only in the DOM suite; the browser suite uses the actual html2canvas/jsPDF implementations.

## Scope Limits

- All seven selected boolean switches are enumerated. Other values and callbacks use finite representatives; the full Cartesian product of every public option and every possible number/string/function is not asserted.
- Browser tests use 1280px and 390px viewport widths for selected minimap checks. Pinch-state transitions and drag events are programmatic; OS drag feedback and actual download dialogs are not asserted.
- Structural switch and triple-profile coverage includes JSON, native UL and grouped family sources. Browser workflows additionally include hybrid and compact data; arbitrary AJAX callbacks and external assets are outside the finite configuration matrix.
- Custom icon checks verify configuration and DOM classes, not external icon-font assets. Complete export checks verify node-color presence rather than screenshot-perfect typography.
- The existing unit/integration suite remains a separate regression gate. The standard build also runs Cypress demo tests.
