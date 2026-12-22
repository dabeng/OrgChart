(function (module) {
/*
 * JavaScript OrgChart Component
 * https://github.com/dabeng/OrgChart
 *
 * Copyright 2016, dabeng
 * https://github.com/dabeng
 *
 * Licensed under the MIT license:
 * http://www.opensource.org/licenses/MIT
 */
'use strict';
function nativeOf(event) {
    return 'originalEvent' in event ? event.originalEvent : event;
}
const reservedNodeFields = ['id', 'children', 'parent_id', 'parentId', 'family_id', 'level', 'relationship',
    'className', 'collapsed', 'compact', 'hybrid', 'vertical', 'associatedCompact', 'outsider'];
function createOrgChart(window, document) {
    const elementDataStore = new WeakMap();
    const nodeLayoutStore = new WeakMap();
    const templateParts = new WeakMap();
    const fieldTexts = new WeakMap();
    let exportSequence = 0;
    const getWindow = () => (typeof globalThis !== 'undefined' && globalThis.window ? globalThis.window : window);
    const getDocument = () => {
        const currentWindow = getWindow();
        return currentWindow && currentWindow.document
            ? currentWindow.document
            : (typeof globalThis !== 'undefined' && globalThis.document ? globalThis.document : document);
    };
    const isNode = (value) => !!value && typeof value === 'object' && 'nodeType' in value && typeof value.nodeType === 'number';
    const isElementNode = (value) => !!value && 'nodeType' in value && value.nodeType === 1;
    const isHtmlElement = (value) => isElementNode(value) && value.namespaceURI === 'http://www.w3.org/1999/xhtml';
    const isStyledElement = (element) => 'style' in element;
    const isNodeList = (value) => !!value && typeof value === 'object' && 'length' in value && typeof value.length === 'number' && !isNode(value);
    const isHtmlString = (value) => typeof value === 'string' && value.trim().startsWith('<') && value.trim().endsWith('>');
    const isPlainObject = (value) => Object.prototype.toString.call(value) === '[object Object]';
    const unique = (elements) => Array.from(new Set(elements.filter(Boolean)));
    function getElement(input, context) {
        const node = normalizeInput(input, context || getDocument())[0];
        return isHtmlElement(node) ? node : null;
    }
    function getElements(input, context) {
        return normalizeInput(input, context || getDocument()).filter((node) => isHtmlElement(node));
    }
    function findAll(parent, selector) {
        return Array.from(parent.querySelectorAll(selector));
    }
    function childrenOf(parent) {
        return Array.from(parent.children);
    }
    function getChildNodesContainer(nodeElement) {
        const nodeData = getState(nodeElement, 'sourceData');
        const containers = (nodeElement?.parentElement ? childrenOf(nodeElement.parentElement) : []).filter(function (element) {
            return element.classList.contains('nodes');
        });
        const ownedContainer = containers.find(function (container) {
            return nodeData && getState(container, 'parentData') === nodeData;
        });
        if (ownedContainer) {
            return ownedContainer;
        }
        if (containers.some(function (container) { return !!getState(container, 'parentData'); })) {
            return null;
        }
        const nextElement = nodeElement.nextElementSibling;
        if (nextElement && nextElement.classList.contains('nodes')) {
            return nextElement;
        }
        if (nodeElement.parentElement && nodeElement.parentElement.classList.contains('hierarchy')) {
            return childrenOf(nodeElement.parentElement).find(function (element) {
                return element.classList.contains('nodes');
            }) || null;
        }
        return null;
    }
    function getChildControlNode(nodeElement) {
        const familyElement = nodeElement.parentElement;
        if (getChildNodesContainer(nodeElement) || !familyElement || !familyElement.classList.contains('couple')) {
            return nodeElement;
        }
        const containers = childrenOf(familyElement).filter(function (element) {
            return element.classList.contains('nodes');
        });
        if (containers.length !== 1) {
            return nodeElement;
        }
        const parentData = getState(containers[0], 'parentData');
        return childrenOf(familyElement).filter(isHtmlElement).find(function (element) {
            return element.classList.contains('node') && getState(element, 'sourceData') === parentData;
        }) || nodeElement;
    }
    function mergeObjects(...objects) {
        return Object.assign({}, ...objects);
    }
    function mergeChartOptions(defaults, ...overridesList) {
        const options = mergeObjects({}, defaults);
        options.icons = mergeObjects({}, defaults.icons);
        overridesList.forEach(function (overrides) {
            if (!overrides) {
                return;
            }
            Object.assign(options, overrides, { icons: mergeObjects({}, options.icons, overrides.icons ?? {}) });
            if (Object.prototype.hasOwnProperty.call(overrides, 'drag')
                && !Object.prototype.hasOwnProperty.call(overrides, 'draggable')) {
                options.draggable = overrides.drag;
            }
            if (Object.prototype.hasOwnProperty.call(overrides, 'visibleLevel')
                && overrides.visibleLevel === true) {
                options.visibleLevel = defaults.visibleLevel;
            }
        });
        options.visibleLevel = options.visibleLevel === true ? defaults.visibleLevel
            : options.visibleLevel === false ? 1 : Number(options.visibleLevel);
        if (!Number.isInteger(options.visibleLevel) || options.visibleLevel < 0) {
            throw new RangeError('visibleLevel must be a nonnegative integer or boolean');
        }
        options.zoomoutLimit = Number(options.zoomoutLimit);
        options.zoominLimit = Number(options.zoominLimit);
        if (!Number.isFinite(options.zoomoutLimit) || !Number.isFinite(options.zoominLimit)
            || options.zoomoutLimit <= 0 || options.zoominLimit < options.zoomoutLimit) {
            throw new RangeError('zoom limits must be positive and zoomoutLimit must not exceed zoominLimit');
        }
        if (!['t2b', 'b2t', 'l2r', 'r2l'].includes(options.direction)) {
            throw new RangeError('direction must be t2b, b2t, l2r, or r2l');
        }
        return options;
    }
    function isFamilySource(rows) {
        return Array.isArray(rows[0]);
    }
    function isListDatasource(data) {
        return isNode(data) && isElementNode(data) && data.tagName === 'UL';
    }
    function makeGraph(data, opts) {
        const format = opts.dataFormat ?? 'auto';
        if (format === 'tree')
            return;
        if (format !== 'auto' && format !== 'graph')
            throw new TypeError('dataFormat must be auto, tree or graph');
        if (format === 'auto' && (!isPlainObject(data) || !('nodes' in data && 'edges' in data) || 'children' in data
            || (opts.nodeId !== 'nodes' && opts.nodeId !== 'edges' && opts.nodeId in data)))
            return;
        if (opts.edgeTypes !== undefined) {
            if (!isPlainObject(opts.edgeTypes))
                throw new TypeError('edgeTypes must be a mapping of relationship types');
            for (const [kind, style] of Object.entries(opts.edgeTypes)) {
                if (!isPlainObject(style) || (style.label !== undefined && typeof style.label !== 'string')
                    || (style.lineStyle !== undefined && style.lineStyle !== 'solid' && style.lineStyle !== 'dashed')) {
                    throw new TypeError(`Invalid edgeTypes entry: ${kind}; expected a label and/or a solid or dashed lineStyle`);
                }
            }
        }
        if (opts.direction !== 't2b' || opts.compact || opts.verticalLevel || opts.draggable || opts.sortableSiblings) {
            throw new Error('Graph mode uses a top-down layout without tree drag or sibling sorting');
        }
        const graph = indexGraph(data, opts.nodeId, opts.visibleLevel);
        if (opts.graphDraggable || opts.graphClipboard) {
            for (const [id, vertex] of graph.byId) {
                const position = vertex.data.graphPosition;
                if (position === undefined)
                    continue;
                if (!isPlainObject(position) || !Number.isFinite(position.x) || !Number.isFinite(position.y) ||
                    position.x < 0 || position.y < 0) {
                    throw new TypeError(`Invalid graphPosition for ${id}; expected nonnegative finite x and y coordinates`);
                }
                vertex.data.graphPosition = { x: Math.round(position.x), y: Math.round(position.y) };
            }
        }
        return graph;
    }
    function indexGraph(data, nodeId, visibleLevel = Infinity) {
        if (!isPlainObject(data) || !Array.isArray(data.nodes) || !Array.isArray(data.edges))
            throw new TypeError('Graph data requires nodes and edges arrays');
        const graph = { data: { nodes: [], edges: [] }, byId: new Map(), order: [] };
        const validId = (id) => typeof id === 'string' ? id.length > 0 : typeof id === 'number' && Number.isFinite(id);
        for (const item of data.nodes) {
            if (!isPlainObject(item) || !validId(item[nodeId]))
                throw new TypeError('Graph nodes require a nonempty string or finite numeric ID');
            if ('children' in item || 'parent_id' in item)
                throw new Error('Graph nodes use edges, not children or parent_id');
            const id = String(item[nodeId]);
            if (graph.byId.has(id))
                throw new Error('Duplicate graph node ID: ' + id);
            const record = { ...item };
            graph.data.nodes.push(record);
            graph.byId.set(id, { data: record, parents: new Set(), children: new Map(), rank: 0, collapsed: item.collapsed === true });
        }
        for (const edge of data.edges) {
            if (!isPlainObject(edge) || !validId(edge.from) || !validId(edge.to))
                throw new TypeError('Graph edges require from and to node IDs');
            const from = graph.byId.get(String(edge.from)), to = graph.byId.get(String(edge.to));
            if (!from || !to)
                throw new Error(`Unknown graph edge endpoint: ${edge.from} -> ${edge.to}`);
            if (from.children.has(to))
                throw new Error(`Duplicate graph edge: ${edge.from} -> ${edge.to}`);
            if (edge.kind !== undefined && typeof edge.kind !== 'string')
                throw new TypeError('Graph edge kind must be a string');
            const record = { ...edge, from: edge.from, to: edge.to };
            from.children.set(to, record);
            to.parents.add(from);
            graph.data.edges.push(record);
        }
        // Longest-path rank: a card is below every parent, including parents reached on a deeper path.
        const remaining = new Map();
        for (const v of graph.byId.values()) {
            remaining.set(v, v.parents.size);
            if (!v.parents.size)
                graph.order.push(v);
        }
        for (let i = 0; i < graph.order.length; i++) {
            const v = graph.order[i];
            for (const child of v.children.keys()) {
                child.rank = Math.max(child.rank, v.rank + 1);
                const n = remaining.get(child) - 1;
                remaining.set(child, n);
                if (!n)
                    graph.order.push(child);
            }
        }
        if (graph.order.length !== graph.byId.size)
            throw new Error('Graph contains a reporting cycle');
        for (const v of graph.order)
            if (v.rank + 1 >= visibleLevel)
                v.collapsed = true;
        return graph;
    }
    function compareGraphs(before, after, { nodeId = 'id', nodeTitle = 'name' } = {}) {
        const old = indexGraph(before, nodeId), next = indexGraph(after, nodeId);
        const name = (vertex, id) => {
            if (!vertex)
                return undefined;
            const value = vertex.data[nodeTitle];
            if (value !== undefined && typeof value !== 'string')
                throw new TypeError(`Expected a string ${nodeTitle} on node ${id}`);
            return value ?? id;
        };
        const nodes = [];
        for (const id of new Set([...old.byId.keys(), ...next.byId.keys()])) {
            const before = name(old.byId.get(id), id), after = name(next.byId.get(id), id);
            nodes.push({ id, before, after, status: before === undefined ? 'added' : after === undefined ? 'removed'
                    : before !== after ? 'renamed' : 'unchanged' });
        }
        const lookup = (graph, edge) => {
            const to = graph.byId.get(String(edge.to));
            return to && graph.byId.get(String(edge.from))?.children.get(to);
        };
        const edges = { started: [], ended: [], changed: [], continuing: [] };
        for (const edge of old.data.edges)
            if (!lookup(next, edge))
                edges.ended.push(edge);
        for (const edge of next.data.edges) {
            const previous = lookup(old, edge);
            if (!previous)
                edges.started.push(edge);
            else if (previous.kind !== edge.kind)
                edges.changed.push({ before: previous, after: edge });
            else
                edges.continuing.push(edge);
        }
        return { nodes, edges };
    }
    function requireTree(chart) {
        if (chart.canvasTree)
            throw new Error('This operation requires DOM nodes. Edit the tree and call init({ data }) instead.');
        if (chart.graph)
            throw new Error('This tree operation is not defined for graphs. Edit nodes/edges and call init({ data }) instead.');
    }
    function setGraphCollapsed(chart, node, collapsed) {
        const graph = chart.graph;
        const v = graph?.byId.get(node.id);
        if (!v || chart.nodeIndex.get(v.data) !== node || !graph)
            return;
        v.collapsed = collapsed;
        graph.refresh?.();
    }
    function orderGraphRanks(ranks) {
        const sweep = (down) => {
            for (let i = 0; i < ranks.length; i++) {
                const row = ranks[down ? i : ranks.length - 1 - i];
                const score = (slot) => {
                    const neighbors = down ? slot.up : slot.down;
                    return neighbors.length ? neighbors.reduce((sum, n) => sum + n.x, 0) / neighbors.length : slot.x;
                };
                row.sort((a, b) => score(a) - score(b));
                row.forEach((s, j) => { s.x = (j + 0.5) / row.length; });
            }
        };
        ranks.forEach(row => row.forEach((s, i) => { s.x = (i + 0.5) / row.length; }));
        for (let i = 0; i < 3; i++) {
            sweep(true);
            sweep(false);
        }
    }
    function positionGraphRanks(ranks) {
        const gap = 24;
        const widths = ranks.map(row => row.reduce((sum, s) => sum + s.width + gap, -gap));
        const width = widths.reduce((max, w) => Math.max(max, w), 0);
        ranks.forEach((row, i) => {
            let left = (width - widths[i]) / 2;
            for (const s of row) {
                s.x = left + s.width / 2;
                left += s.width + gap;
            }
        });
        // Pull cards towards their neighbors, keeping the established order and clearances.
        for (let pass = 0; pass < 6; pass++) {
            for (let i = 0; i < ranks.length; i++) {
                const row = ranks[pass % 2 ? ranks.length - 1 - i : i];
                let left = 0;
                for (const s of row) {
                    const degree = s.up.length + s.down.length;
                    const wanted = degree ? (s.up.reduce((sum, n) => sum + n.x, 0)
                        + s.down.reduce((sum, n) => sum + n.x, 0)) / degree : s.x;
                    s.x = Math.max(left + s.width / 2, wanted);
                    left = s.x + s.width / 2 + gap;
                }
                let right = width;
                for (let j = row.length - 1; j >= 0; j--) {
                    const s = row[j];
                    s.x = Math.min(s.x, right - s.width / 2);
                    right = s.x - s.width / 2 - gap;
                }
            }
        }
        return width;
    }
    const graphClearance = 8;
    const graphSegments = (points) => points.slice(1).flatMap((b, i) => {
        const a = points[i];
        return a[0] === b[0] && a[1] === b[1] ? [] : [[a, b]];
    });
    const graphOverlap = (a, b, c, d) => Math.min(Math.max(a, b), d) > Math.max(Math.min(a, b), c);
    const graphBlocked = ([a, b], [l, t, r, d]) => a[0] === b[0]
        ? a[0] > l && a[0] < r && graphOverlap(a[1], b[1], t, d)
        : a[1] > t && a[1] < d && graphOverlap(a[0], b[0], l, r);
    const graphPad = ([l, t, r, b]) => [l - graphClearance, t - graphClearance, r + graphClearance, b + graphClearance];
    function routeMovedGraphEdge(start, end, obstacles, occupied) {
        if ([...start, ...end].some(coordinate => coordinate < 0))
            return undefined;
        const outerX = Math.max(start[0], end[0], ...obstacles.map(r => r[2])) + graphClearance;
        const outerY = Math.max(start[1], end[1], ...obstacles.map(r => r[3])) + graphClearance;
        const axis = (i, outer) => [...new Set([0, outer, start[i], end[i],
                ...obstacles.flatMap(r => [r[i], r[i + 2]])])].filter(n => n >= 0).sort((a, b) => a - b);
        const xs = axis(0, outerX), ys = axis(1, outerY);
        const targetX = xs.indexOf(end[0]), targetY = ys.indexOf(end[1]);
        const open = [], best = new Map();
        const id = (x, y, dir) => (y * xs.length + x) * 2 + dir;
        function enqueue(x, y, dir, cost, prev) {
            const key = id(x, y, dir);
            if (cost >= (best.get(key) ?? Infinity))
                return;
            best.set(key, cost);
            const step = { x, y, dir, cost, score: cost + Math.abs(xs[x] - end[0]) + Math.abs(ys[y] - end[1]), prev };
            let i = open.length;
            while (i > 0) {
                const parent = (i - 1) >> 1;
                if (open[parent].score <= step.score)
                    break;
                open[i] = open[parent];
                i = parent;
            }
            open[i] = step;
        }
        function dequeue() {
            const first = open[0], last = open.pop();
            if (!open.length)
                return first;
            let i = 0;
            while (i * 2 + 1 < open.length) {
                let child = i * 2 + 1;
                if (child + 1 < open.length && open[child + 1].score < open[child].score)
                    child++;
                if (last.score <= open[child].score)
                    break;
                open[i] = open[child];
                i = child;
            }
            open[i] = last;
            return first;
        }
        enqueue(xs.indexOf(start[0]), ys.indexOf(start[1]), 1, 0);
        while (open.length) {
            const step = dequeue(), { x, y, dir, cost } = step;
            if (best.get(id(x, y, dir)) !== cost)
                continue;
            if (x === targetX && y === targetY) {
                const result = [];
                for (let link = step; link; link = link.prev)
                    result.push([xs[link.x], ys[link.y]]);
                return result.reverse();
            }
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = x + dx, ny = y + dy;
                if (nx < 0 || nx >= xs.length || ny < 0 || ny >= ys.length)
                    continue;
                const a = [xs[x], ys[y]], b = [xs[nx], ys[ny]];
                if (obstacles.some(rect => graphBlocked([a, b], rect)))
                    continue;
                const along = dx ? 0 : 1, across = 1 - along;
                const length = Math.abs(b[along] - a[along]);
                const crowded = occupied.some(([c, d]) => c[across] === d[across] && Math.abs(a[across] - c[across]) < 5
                    && graphOverlap(a[along], b[along], Math.min(c[along], d[along]), Math.max(c[along], d[along])));
                enqueue(nx, ny, along, cost + length * (crowded ? 3 : 1) + (along === dir ? 0 : 16), step);
            }
        }
        return undefined;
    }
    function simplifyGraphRoute(points) {
        const route = [points[0]];
        for (const [, b] of graphSegments(points)) {
            const last = route[route.length - 1], before = route[route.length - 2];
            if (before && (last[0] === before[0] && last[0] === b[0] || last[1] === before[1] && last[1] === b[1])) {
                route[route.length - 1] = b;
            }
            else
                route.push(b);
        }
        return route;
    }
    function graphRoutePath(route, verticals) {
        let d = `M ${route[0].join(' ')}`;
        for (const [a, b] of graphSegments(route)) {
            if (a[0] === b[0]) {
                d += ` V ${b[1]}`;
                continue;
            }
            const sign = Math.sign(b[0] - a[0]);
            const cuts = new Set();
            for (const [c, e] of verticals) {
                if ((c[0] - a[0]) * sign > 4 && (b[0] - c[0]) * sign > 4 &&
                    a[1] > Math.min(c[1], e[1]) && a[1] < Math.max(c[1], e[1]))
                    cuts.add(c[0]);
            }
            let last = a[0];
            for (const x of [...cuts].sort((a, b) => sign * (a - b))) {
                if ((x - last) * sign > 3)
                    d += ` H ${x - sign * 3}`;
                d += ` M ${x + sign * 3} ${a[1]}`;
                last = x + sign * 3;
            }
            d += ` H ${b[0]}`;
        }
        return d;
    }
    function renderGraph(chart, el, graph) {
        const doc = el.ownerDocument, svgNS = 'http://www.w3.org/2000/svg';
        const svg = doc.createElementNS(svgNS, 'svg');
        svg.setAttribute('class', 'graph-lines');
        svg.setAttribute('aria-hidden', 'true');
        el.classList.add('graph-chart');
        const stage = el.appendChild(doc.createElement('div'));
        stage.className = 'graph-stage';
        stage.appendChild(svg);
        const ranks = [];
        const slots = new Map();
        const addSlot = (rank, vertex) => {
            const slot = { rank, vertex, up: [], down: [], x: 0, width: 12, height: 0 };
            (ranks[rank] || (ranks[rank] = [])).push(slot);
            return slot;
        };
        const cards = new Map();
        const toggles = new Map();
        for (const v of graph.order) {
            slots.set(v, addSlot(v.rank, v));
            const card = chart.createNode(v.data);
            cards.set(v, stage.appendChild(card));
            card.classList.remove('slide-up');
            if (!v.children.size)
                continue;
            const toggle = card.appendChild(doc.createElement('button'));
            toggle.type = 'button';
            toggle.className = 'graph-toggle';
            toggle.textContent = v.collapsed ? '+' : '−';
            toggle.addEventListener('click', () => setGraphCollapsed(chart, card, !v.collapsed));
            toggles.set(v, toggle);
        }
        const paths = [];
        const gaps = ranks.map(() => []);
        const styles = new Map(Object.entries(chart.options.edgeTypes ?? {}));
        const kinds = new Set();
        for (const from of graph.order) {
            for (const [to, edge] of from.children) {
                const path = svg.appendChild(doc.createElementNS(svgNS, 'path'));
                path.setAttribute('data-from', String(from.data[chart.options.nodeId]));
                path.setAttribute('data-to', String(to.data[chart.options.nodeId]));
                if (chart.options.contextMenu)
                    path.style.pointerEvents = 'visibleStroke';
                if (edge.kind !== undefined) {
                    kinds.add(edge.kind);
                    path.setAttribute('data-kind', edge.kind);
                    if (styles.get(edge.kind)?.lineStyle === 'dashed')
                        path.setAttribute('stroke-dasharray', '6 4');
                }
                const hops = [];
                let a = slots.get(from);
                // Virtual slots reserve a passage through each intervening rank, not extra employees.
                for (let rank = from.rank + 1; rank <= to.rank; rank++) {
                    const b = rank === to.rank ? slots.get(to) : addSlot(rank);
                    const hop = { a, b, start: 0, end: 0, track: 0, shown: true };
                    a.down.push(b);
                    b.up.push(a);
                    gaps[rank - 1].push(hop);
                    hops.push(hop);
                    a = b;
                }
                paths.push({ from, to, path, hops });
            }
        }
        if (kinds.size) {
            const legend = el.appendChild(doc.createElement('ul'));
            legend.className = 'graph-legend';
            for (const kind of kinds) {
                const style = styles.get(kind);
                const item = legend.appendChild(doc.createElement('li'));
                const swatch = item.appendChild(doc.createElement('span'));
                swatch.setAttribute('aria-hidden', 'true');
                swatch.style.borderTopStyle = style?.lineStyle ?? 'solid';
                item.appendChild(doc.createTextNode(style?.label ?? kind));
            }
        }
        orderGraphRanks(ranks);
        // DOM/tab order follows visual order; the original graph and its edge order stay intact.
        for (const row of ranks)
            for (const s of row)
                if (s.vertex)
                    stage.appendChild(cards.get(s.vertex));
        const visible = new Set();
        let active;
        const highlight = (v) => {
            active = v;
            for (const [peer, card] of cards) {
                card.classList.toggle('graph-muted', !!v && peer !== v && !v.parents.has(peer) && !v.children.has(peer));
                card.classList.toggle('graph-selected', peer === v);
            }
            // Presentation attributes also survive SVG serialization during PNG/PDF export.
            for (const { from, to, path } of paths) {
                const related = v === from || v === to;
                path.setAttribute('opacity', !v || related ? '1' : '0.2');
                path.setAttribute('stroke-width', v && related ? '3' : '2');
            }
        };
        const vertexAt = (target) => {
            const card = isElementNode(target) ? target.closest('.node') : null;
            return card && stage.contains(card) ? graph.byId.get(card.id) : undefined;
        };
        el.addEventListener('focusin', e => highlight(vertexAt(e.target)));
        el.addEventListener('focusout', e => { if (!vertexAt(e.relatedTarget))
            highlight(); });
        el.addEventListener('click', e => highlight(vertexAt(e.target)));
        el.addEventListener('keydown', e => { if (e.key === 'Escape')
            highlight(); });
        const movable = chart.options.graphDraggable || chart.options.graphClipboard;
        const baseRects = new Map();
        let baseWidth = 0, baseHeight = 0;
        const shownPaths = () => paths.filter(entry => entry.hops[0].shown);
        const verticals = (routes) => routes.flatMap(route => graphSegments(route).filter(([a, b]) => a[0] === b[0]));
        let move, frame, suppressClick = false;
        const win = getWindow();
        const setSize = (width, height) => {
            stage.style.width = `${width}px`;
            stage.style.height = `${height}px`;
            svg.setAttribute('width', String(width));
            svg.setAttribute('height', String(height));
        };
        const applyPositions = (preview) => {
            const layout = new Map(baseRects), moved = new Set();
            const routePaths = shownPaths();
            for (const [v, [l, t, r, b]] of baseRects) {
                const saved = v.data.graphPosition;
                const origin = preview?.origins.get(v);
                const point = preview && origin ? [origin[0] + preview.dx, origin[1] + preview.dy] : saved && [saved.x, saved.y];
                if (!point || (point[0] === l && point[1] === t))
                    continue;
                const [x, y] = movable === 'horizontal' ? [point[0], t] : point;
                if (x === l && y === t)
                    continue;
                layout.set(v, [x, y, x + r - l, y + b - t]);
                moved.add(v);
            }
            const changedRects = [...moved].map(v => graphPad(layout.get(v)));
            for (const v of moved) {
                const [l, t, r, b] = graphPad(layout.get(v));
                for (const [other, rect] of layout) {
                    if (other !== v && graphOverlap(l, r, rect[0], rect[2]) && graphOverlap(t, b, rect[1], rect[3]))
                        return false;
                }
            }
            const routes = new Map();
            const reroute = [];
            for (const entry of routePaths) {
                if (moved.has(entry.from) || moved.has(entry.to) ||
                    graphSegments(entry.route).some(segment => changedRects.some(rect => graphBlocked(segment, rect)))) {
                    reroute.push(entry);
                }
                else
                    routes.set(entry, entry.route);
            }
            const obstacles = [...layout.values()].map(graphPad);
            const occupied = [...routes.values()].flatMap(graphSegments);
            for (const entry of reroute) {
                const route = entry.route, start = route[0], end = route[route.length - 1];
                const from = layout.get(entry.from), to = layout.get(entry.to);
                const a = [start[0] + from[0] - baseRects.get(entry.from)[0], from[3]];
                const b = [end[0] + to[0] - baseRects.get(entry.to)[0], to[1]];
                const out = [a[0], a[1] + graphClearance], into = [b[0], b[1] - graphClearance];
                const exits = [[a, out]];
                const entries = [[b, into]];
                if (movable !== 'horizontal') {
                    const sides = ([l, t, r, b], other) => {
                        const y = Math.round((t + b) / 2);
                        const candidates = [[[r, y], [r + graphClearance, y]], [[l, y], [l - graphClearance, y]]];
                        return other[2] <= l ? candidates.reverse() : candidates;
                    };
                    exits.push(...sides(from, to));
                    entries.push(...sides(to, from), [[b[0], to[3]], [b[0], to[3] + graphClearance]]);
                }
                let nextRoute;
                for (const [port, stub] of exits) {
                    if ([...layout].some(([v, rect]) => v !== entry.from && graphBlocked([port, stub], rect)))
                        continue;
                    for (const [destination, approach] of entries) {
                        if ([...layout].some(([v, rect]) => v !== entry.to && graphBlocked([approach, destination], rect)))
                            continue;
                        const middle = routeMovedGraphEdge(stub, approach, obstacles, occupied);
                        if (!middle)
                            continue;
                        nextRoute = simplifyGraphRoute([port, ...middle, destination]);
                        break;
                    }
                    if (nextRoute)
                        break;
                }
                if (!nextRoute)
                    return false;
                routes.set(entry, nextRoute);
                occupied.push(...graphSegments(nextRoute));
            }
            let width = baseWidth, height = baseHeight;
            for (const [v, [l, t, r, b]] of layout) {
                const card = cards.get(v);
                if (card.offsetLeft !== l)
                    card.style.left = `${l}px`;
                if (card.offsetTop !== t)
                    card.style.top = `${t}px`;
                width = Math.max(width, r);
                height = Math.max(height, b);
            }
            const upright = verticals([...routes.values()]);
            for (const [entry, route] of routes) {
                const crossed = graphRoutePath(route, upright);
                const d = route === entry.route && crossed === entry.crossedPath ? entry.basePath : crossed;
                if (entry.path.getAttribute('d') !== d)
                    entry.path.setAttribute('d', d);
                for (const [x, y] of route) {
                    // Leave space for strokes on a route outside the last row/column.
                    if (x >= width)
                        width = x + 2;
                    if (y >= height)
                        height = y + 2;
                }
            }
            setSize(width, height);
            return true;
        };
        const draw = () => {
            for (const [v, card] of cards) {
                if (card.classList.contains('hidden'))
                    continue;
                const s = slots.get(v);
                s.width = card.offsetWidth;
                s.height = card.offsetHeight;
            }
            const width = positionGraphRanks(ranks);
            // Keep consecutive virtual slots on one vertical line whenever their clearances overlap.
            for (const { hops } of paths) {
                if (hops.length < 2)
                    continue;
                let left = 0, right = width;
                for (const { b } of hops.slice(0, -1)) {
                    const row = ranks[b.rank], j = row.indexOf(b);
                    left = Math.max(left, j ? row[j - 1].x + row[j - 1].width / 2 + 12 : 6);
                    right = Math.min(right, j + 1 < row.length ? row[j + 1].x - row[j + 1].width / 2 - 12 : width - 6);
                }
                if (left <= right) {
                    const x = Math.max(left, Math.min(right, hops[0].a.x));
                    for (let i = 0; i + 1 < hops.length; i++)
                        hops[i].b.x = x;
                }
            }
            const heights = ranks.map(row => row.reduce((max, s) => Math.max(max, s.height), 0));
            const tops = [0];
            for (let rank = 0; rank < ranks.length; rank++) {
                const hops = gaps[rank];
                const tracks = [];
                // Fan out ports in the same order as their neighbors. Unrelated horizontal
                // spans may share a track only if there is daylight between them.
                const occupied = new Map();
                const reserve = (x, h, room) => {
                    const near = Math.round(x);
                    for (let delta = 0; delta <= room; delta += 4) {
                        for (const candidate of delta ? [near - delta, near + delta] : [near]) {
                            if ([-2, -1, 0, 1, 2].every(dx => !occupied.has(candidate + dx) || occupied.get(candidate + dx) === h)) {
                                occupied.set(candidate, h);
                                return candidate;
                            }
                        }
                    }
                    return near;
                };
                // A vertical arrival must not coincide with another edge's vertical departure.
                // Reserve through-lines first; a real card has more room to shift its ports.
                for (const h of hops)
                    if (!h.a.vertex)
                        occupied.set(Math.round(h.a.x), h);
                for (const h of hops)
                    if (!h.b.vertex)
                        h.b.x = reserve(h.b.x, h, 4);
                const port = (h, s, neighbors, other) => {
                    if (!s.vertex)
                        return Math.round(s.x);
                    const pitch = Math.min(10, s.width / (neighbors.length + 1));
                    const x = s.x + (neighbors.indexOf(other) - (neighbors.length - 1) / 2) * pitch;
                    return reserve(x, h, Math.min(12, s.width / 2 - Math.abs(x - s.x) - 2));
                };
                for (const s of ranks[rank])
                    s.down.sort((a, b) => a.x - b.x);
                for (const s of ranks[rank + 1] || [])
                    s.up.sort((a, b) => a.x - b.x);
                for (const h of hops) {
                    h.start = port(h, h.a, h.a.down, h.b);
                    h.end = port(h, h.b, h.b.up, h.a);
                }
                const spans = hops.filter(h => h.start !== h.end)
                    .sort((a, b) => Math.min(a.start, a.end) - Math.min(b.start, b.end));
                for (const h of spans) {
                    const left = Math.min(h.start, h.end);
                    let i = tracks.findIndex(right => right + 5 < left);
                    if (i < 0)
                        i = tracks.length;
                    h.track = i;
                    tracks[i] = Math.max(h.start, h.end);
                }
                tops.push(tops[rank] + heights[rank] + 30 + tracks.length * 8);
            }
            baseRects.clear();
            let height = 0;
            for (const [v, card] of cards) {
                const s = slots.get(v);
                const x = Math.round(s.x - s.width / 2), y = tops[s.rank];
                card.style.left = `${x}px`;
                card.style.top = `${y}px`;
                if (visible.has(v)) {
                    height = Math.max(height, y + s.height);
                    if (movable)
                        baseRects.set(v, [x, y, x + s.width, y + s.height]);
                }
            }
            baseWidth = width;
            baseHeight = height;
            setSize(width, height);
            const color = getWindow().getComputedStyle(el).getPropertyValue('--oc-line-color').trim() || '#ac4444';
            for (const { from, to, hops } of paths) {
                const shown = visible.has(from) && visible.has(to) && !from.collapsed;
                for (const h of hops)
                    h.shown = shown;
            }
            const trackY = (h) => tops[h.a.rank] + heights[h.a.rank] + 16 + h.track * 8;
            for (const entry of paths) {
                const { path, hops } = entry;
                if (!hops[0].shown) {
                    path.removeAttribute('d');
                    continue;
                }
                const first = hops[0];
                const start = [first.start, tops[first.a.rank] + first.a.height];
                const points = [start];
                let d = `M ${start.join(' ')}`;
                for (const h of hops) {
                    const y = trackY(h), sign = Math.sign(h.end - h.start);
                    if (movable)
                        points.push([h.start, y], [h.end, y], [h.end, tops[h.b.rank]]);
                    d += ` V ${y}`;
                    if (sign) {
                        const cuts = new Set();
                        for (const other of gaps[h.a.rank]) {
                            if (other === h || !other.shown)
                                continue;
                            const otherY = trackY(other);
                            const x = y < otherY ? other.start : other.end;
                            if ((x - h.start) * sign > 4 && (h.end - x) * sign > 4)
                                cuts.add(x);
                        }
                        // Interrupt the horizontal stroke at a crossing; never imply a junction.
                        let last = h.start;
                        for (const x of [...cuts].sort((a, b) => sign * (a - b))) {
                            if ((x - last) * sign > 3)
                                d += ` H ${x - sign * 3}`;
                            d += ` M ${x + sign * 3} ${y}`;
                            last = x + sign * 3;
                        }
                        d += ` H ${h.end}`;
                    }
                    d += ` V ${tops[h.b.rank]}`;
                }
                path.setAttribute('d', d);
                path.setAttribute('stroke', color);
                path.setAttribute('fill', 'none');
                if (movable) {
                    entry.route = simplifyGraphRoute(points);
                    entry.basePath = d;
                }
            }
            if (movable) {
                const shown = shownPaths(), upright = verticals(shown.map(entry => entry.route));
                for (const entry of shown)
                    entry.crossedPath = graphRoutePath(entry.route, upright);
                const restored = !(move?.started || [...baseRects.keys()].some(v => v.data.graphPosition)) ||
                    applyPositions(move?.started ? move : undefined);
                el.classList.toggle('graph-placement-blocked', !restored);
            }
        };
        graph.refresh = () => {
            visible.clear();
            for (const v of graph.order) {
                if (!v.parents.size && chart.options.visibleLevel !== 0)
                    visible.add(v);
                const shown = visible.has(v);
                cards.get(v).classList.toggle('hidden', !shown);
                if (shown) {
                    if (!v.collapsed)
                        for (const child of v.children.keys())
                            visible.add(child);
                }
                const button = toggles.get(v);
                if (button) {
                    button.textContent = v.collapsed ? '+' : '−';
                    button.setAttribute('aria-expanded', String(!v.collapsed));
                    button.setAttribute('aria-label', `${v.collapsed ? 'Expand' : 'Collapse'} reports: ${v.data[chart.options.nodeTitle] ?? v.data[chart.options.nodeId]}`);
                }
            }
            highlight(active && visible.has(active) ? active : undefined);
            draw();
            chart.scheduleMinimapUpdate(true);
        };
        draw(); // Measure even the cards that start collapsed.
        graph.refresh();
        if (chart.options.graphDraggable) {
            stage.classList.add('graph-draggable');
            const local = (event) => {
                const point = new win.DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
                return [point.x, point.y];
            };
            const notify = (name, current) => {
                for (const [vertex, [left, top]] of current.origins) {
                    cards.get(vertex).dispatchEvent(new win.CustomEvent(name, {
                        bubbles: true, detail: { id: vertex.data[chart.options.nodeId], x: left + current.dx,
                            y: top + current.dy, blocked: current.blocked }
                    }));
                }
            };
            const positionBoxes = (current) => {
                for (const [box, [x, y]] of current.boxes) {
                    box.style.left = `${x + current.dx}px`;
                    box.style.top = `${y + current.dy}px`;
                }
            };
            const update = (current, point) => {
                const dx = clampValue(Math.round(point[0] - current.point[0]), current.minX, current.maxX);
                const dy = movable === 'horizontal' ? 0 :
                    clampValue(Math.round(point[1] - current.point[1]), current.minY, current.maxY);
                current.blocked = current.origins.size > 0 && !applyPositions({ ...current, dx, dy });
                if (!current.blocked) {
                    current.dx = dx;
                    current.dy = dy;
                    positionBoxes(current);
                }
                stage.classList.toggle('graph-drop-blocked', current.blocked);
                if (!current.blocked)
                    notify('orgchart:graphdrag', current);
            };
            el.addEventListener('pointerdown', event => {
                if (move || event.defaultPrevented || !event.isPrimary || event.button !== 0 || !isElementNode(event.target) ||
                    event.target.closest(`${editingControl}, [data-no-graph-drag], .oc-text-resize`))
                    return;
                const item = event.target.closest(clipboardItem);
                if (!item || item.closest('.orgchart') !== el || (chart.disposeClipboard && (event.ctrlKey || event.metaKey)))
                    return;
                const items = item.classList.contains('selected') ? graphSelection(el) : [item];
                if (items.length < 2 && !vertexAt(item))
                    return;
                const origins = new Map(), boxes = new Map();
                let minX = -Infinity, minY = -Infinity, maxX = Infinity, maxY = Infinity;
                for (const member of items) {
                    const x = member.offsetLeft, y = member.offsetTop;
                    minX = Math.max(minX, -x);
                    minY = Math.max(minY, -y);
                    const vertex = vertexAt(member);
                    if (vertex)
                        origins.set(vertex, [x, y]);
                    else {
                        boxes.set(member, [x, y]);
                        maxX = Math.min(maxX, Math.max(0, chart.textLayer.clientWidth - member.offsetWidth - x));
                        maxY = Math.min(maxY, Math.max(0, chart.textLayer.clientHeight - member.offsetHeight - y));
                    }
                }
                if (items.length > 1) {
                    // Keep the group intact until we know whether this is a drag or a click.
                    event.preventDefault();
                    event.stopImmediatePropagation();
                }
                move = { origins, boxes, dx: 0, dy: 0, minX, minY, maxX, maxY,
                    point: local(event), pointer: event.pointerId, started: false, blocked: false };
                event.target.setPointerCapture(event.pointerId);
            }, true);
            el.addEventListener('pointermove', event => {
                const current = move;
                if (!current || current.pointer !== event.pointerId)
                    return;
                // A captured text box must not also run its independent move handler.
                if (current.boxes.size)
                    event.stopPropagation();
                const point = local(event);
                if (!current.started) {
                    if (Math.hypot(point[0] - current.point[0], point[1] - current.point[1]) < 4)
                        return;
                    stage.classList.add('graph-dragging');
                    current.started = true;
                }
                if (frame !== undefined)
                    win.cancelAnimationFrame(frame);
                frame = win.requestAnimationFrame(() => { frame = undefined; update(current, point); });
            }, true);
            const finish = (event, commit) => {
                const current = move;
                if (!current || event.pointerId !== current.pointer)
                    return;
                move = undefined;
                if (!current.started) {
                    if (commit && current.origins.size + current.boxes.size > 1 && isElementNode(event.target)) {
                        for (const member of graphSelection(el))
                            member.classList.remove('selected');
                        event.target.closest(clipboardItem)?.focus({ preventScroll: true });
                    }
                    return;
                }
                if (frame !== undefined) {
                    win.cancelAnimationFrame(frame);
                    frame = undefined;
                }
                if (commit)
                    update(current, local(event));
                const changed = commit && (current.dx !== 0 || current.dy !== 0);
                if (changed) {
                    for (const [vertex, [x, y]] of current.origins) {
                        vertex.data.graphPosition = { x: x + current.dx, y: y + current.dy };
                    }
                }
                stage.classList.remove('graph-dragging', 'graph-drop-blocked');
                if (commit) {
                    suppressClick = true;
                    win.setTimeout(() => { suppressClick = false; }, 0);
                }
                else {
                    applyPositions();
                    current.dx = current.dy = 0;
                    positionBoxes(current);
                    notify('orgchart:graphdrag', current);
                }
                chart.scheduleMinimapUpdate(true);
                if (changed)
                    notify('orgchart:graphmove', current);
            };
            el.addEventListener('pointerup', event => finish(event, true));
            el.addEventListener('pointercancel', event => finish(event, false));
            el.addEventListener('lostpointercapture', event => finish(event, false));
            el.addEventListener('click', event => {
                if (suppressClick) {
                    event.preventDefault();
                    event.stopPropagation();
                }
            }, true);
        }
        const Resize = getWindow().ResizeObserver;
        let observer;
        if (Resize) {
            observer = new Resize(draw);
            observer.observe(el);
            for (const card of cards.values())
                observer.observe(card);
        }
        graph.dispose = () => {
            observer?.disconnect();
            if (frame !== undefined)
                win.cancelAnimationFrame(frame);
        };
    }
    function normalizeDatasource(data, nodeId) {
        if (!Array.isArray(data) || isFamilySource(data)) {
            return data;
        }
        if (!data.length) {
            return {};
        }
        const nodes = new Map();
        const roots = [];
        data.forEach(function (row) {
            const id = row && row[nodeId];
            if (!isPlainObject(row) || (typeof id !== 'string' && typeof id !== 'number')
                || id === '' || (typeof id === 'number' && !Number.isFinite(id))) {
                throw new TypeError('Flat datasource rows must have a nonempty string or finite numeric node ID');
            }
            const key = String(id);
            if (nodes.has(key)) {
                throw new Error('Duplicate node ID in flat datasource: ' + key);
            }
            // Flat rows derive children exclusively from parent_id.
            const { children: _children, ...record } = row;
            nodes.set(key, record);
        });
        nodes.forEach(function (node) {
            if (node.parent_id === null || node.parent_id === undefined) {
                roots.push(node);
            }
            else {
                const parent = nodes.get(String(node.parent_id));
                if (!parent) {
                    throw new Error('Missing parent in flat datasource: ' + node.parent_id);
                }
                (parent.children ?? (parent.children = [])).push(node);
            }
        });
        if (roots.length !== 1) {
            throw new Error('Flat datasource must contain exactly one root');
        }
        const pending = [roots[0]];
        let visitedCount = 0;
        let node;
        while ((node = pending.pop()) !== undefined) {
            visitedCount += 1;
            if (node.children) {
                for (const child of node.children)
                    pending.push(child);
            }
        }
        if (visitedCount !== nodes.size) {
            throw new Error('Flat datasource contains a cycle');
        }
        return roots[0];
    }
    function treeVisibility() {
        const hiddenPeers = new WeakSet();
        const filtered = new Set();
        const path = [];
        function transfer(node, copy) {
            if (hiddenPeers.has(node))
                hiddenPeers.add(copy);
            if (filtered.delete(node))
                filtered.add(copy);
            const index = path.indexOf(node);
            if (index >= 0)
                path[index] = copy;
        }
        function filterPeers(parent, node, hidden, direction) {
            const children = childrenOfNode(parent);
            const index = children.indexOf(node);
            children.forEach((peer, i) => {
                if (peer === node || !direction || (direction === 'left' ? i < index : i > index)) {
                    if (hidden && peer !== node)
                        hiddenPeers.add(peer);
                    else
                        hiddenPeers.delete(peer);
                }
            });
            if (children.some(peer => hiddenPeers.has(peer)))
                filtered.add(parent);
            else
                filtered.delete(parent);
        }
        return { path, hiddenPeers, filtered, transfer, filterPeers };
    }
    function cloneDatasource(data, states, viewport) {
        if (Array.isArray(data)) {
            return data.map(item => cloneDatasource(item, states, viewport));
        }
        if (!isPlainObject(data)) {
            return data;
        }
        const copy = Object.assign({}, data);
        viewport?.visibility.transfer(data, copy);
        if (viewport && viewport.selected === data)
            viewport.selected = copy;
        const closed = states?.get(data);
        if (closed !== undefined)
            states?.set(copy, closed);
        if (Array.isArray(data.children)) {
            copy.children = data.children.map(child => cloneDatasource(child, states, viewport));
        }
        return copy;
    }
    function prepareNodeData(data, resetLayout = false) {
        if (Array.isArray(data)) {
            data.forEach(function (item) {
                prepareNodeData(item, resetLayout);
            });
            return;
        }
        if (!isPlainObject(data)) {
            return;
        }
        const layoutKeys = ['compact', 'associatedCompact', 'vertical', 'level', 'parentId'];
        let layout = nodeLayoutStore.get(data);
        if (!layout) {
            layout = {};
            layoutKeys.forEach(function (key) {
                if (Object.prototype.hasOwnProperty.call(data, key)) {
                    layout[key] = data[key];
                }
            });
            nodeLayoutStore.set(data, layout);
        }
        if (resetLayout) {
            delete layout.level;
            delete layout.parentId;
        }
        layoutKeys.forEach(function (key) {
            if (Object.prototype.hasOwnProperty.call(layout, key)) {
                data[key] = layout[key];
            }
            else {
                delete data[key];
            }
        });
        if (Array.isArray(data.children))
            data.children.forEach(child => prepareNodeData(child, resetLayout));
    }
    function compactColumns(count) {
        return Math.floor(Math.sqrt(count + 1));
    }
    function usesCompactLayout(data, options, level, compact = !!data.compact) {
        return compact && !data.hybrid && !data.vertical
            && !(options.verticalLevel && level + 1 >= options.verticalLevel);
    }
    function findDataLocation(datasource, target) {
        const visit = function (data, parent, list, index, outerList, outerIndex) {
            if (Array.isArray(data)) {
                for (const [itemIndex, item] of data.entries()) {
                    const found = visit(item, parent, data, itemIndex, list, index);
                    if (found)
                        return found;
                }
            }
            else if (data === target) {
                return { parent, list, index, outerList, outerIndex };
            }
            else if (data?.children) {
                return visit(data.children, data, null, -1, null, -1);
            }
            return null;
        };
        return visit(datasource, null, null, -1, null, -1);
    }
    function hasHybridNodes(data) {
        if (Array.isArray(data)) {
            return data.some(hasHybridNodes);
        }
        return !!data && (data.hybrid === true || (Array.isArray(data.children) && data.children.some(hasHybridNodes)));
    }
    // Move a whole subtree, not just its visible card. Compact children have no hierarchy wrapper.
    function siblingUnit(node) {
        const parent = node.parentElement;
        return parent?.matches('.node') ? node : parent?.matches('.hierarchy:not(.spouse)') ? parent : null;
    }
    function sortablePair(source, target) {
        const unit = siblingUnit(source);
        return source !== target && !!unit && unit.parentElement === siblingUnit(target)?.parentElement;
    }
    function sortAxis(chart, target) {
        const verticalList = !!target.closest('.nodes.vertical');
        const dir = chart.options.direction;
        const rotated = dir === 'l2r' || dir === 'r2l';
        return { verticalList, screenY: verticalList !== rotated, reverse: dir === 'b2t' || (dir === 'r2l' && verticalList) };
    }
    function dropIntent(chart, target, point) {
        const source = getState(chart.chart, 'dragged');
        if (!target.classList.contains('allowedDrop') || target.closest('.orgchart') !== chart.chart)
            return null;
        const inside = chart.options.draggable ? { marker: 'inside' } : null;
        if (!source)
            return null;
        const { verticalList, screenY, reverse } = sortAxis(chart, target);
        const r = target.getBoundingClientRect();
        const coord = screenY ? point.clientY : point.clientX;
        const size = screenY ? r.height : r.width;
        if (coord === undefined || !size)
            return inside;
        return resolveDrop((coord - (screenY ? r.top : r.left)) / size, chart.options.draggable, sortablePair(source, target), verticalList, reverse);
    }
    function resolveDrop(fraction, draggable, siblings, verticalList, reverse = false) {
        if (draggable && fraction > 0.25 && fraction < 0.75)
            return { marker: 'inside', position: undefined };
        if (!siblings)
            return null;
        const before = (fraction < 0.5) !== reverse;
        return { position: before ? 'before' : 'after',
            marker: verticalList ? (before ? 'top' : 'bottom') : (before ? 'left' : 'right') };
    }
    function markDrop(chart, target, marker) {
        const previous = getState(chart.chart, 'dropMarker');
        if (previous !== target || !marker)
            previous?.removeAttribute('data-oc-drop');
        if (target && marker)
            target.setAttribute('data-oc-drop', marker);
        setState(chart.chart, 'dropMarker', marker ? target : null);
    }
    // A gap belongs to adjacent siblings only, not to an arbitrary node at the same depth.
    function gapTarget(chart, element, point) {
        const source = getState(chart.chart, 'dragged');
        const layer = source && siblingUnit(source)?.parentElement;
        if (!source || !layer || (element !== layer && element.parentElement !== layer))
            return null;
        const { screenY } = sortAxis(chart, source);
        const along = screenY ? point.clientY : point.clientX;
        const across = screenY ? point.clientX : point.clientY;
        let prev = null, next = null;
        let left = Infinity, right = Infinity;
        for (const peer of [source, ...chart.getSiblings(source)]) {
            const r = peer.getBoundingClientRect();
            if (!r.width || !r.height || across < (screenY ? r.left : r.top) || across > (screenY ? r.right : r.bottom))
                continue;
            const a = along - (screenY ? r.bottom : r.right);
            const b = (screenY ? r.top : r.left) - along;
            if (a < 0 && b < 0)
                return null;
            if (a >= 0 && a < left) {
                prev = peer;
                left = a;
            }
            if (b >= 0 && b < right) {
                next = peer;
                right = b;
            }
        }
        if (!prev || !next)
            return null;
        return prev === source || (next !== source && right < left) ? next : prev;
    }
    function moveSibling(chart, source, target, position) {
        if (!sortablePair(source, target))
            return;
        const from = findDataLocation(chart.datasource, getState(source, 'sourceData'));
        const to = findDataLocation(chart.datasource, getState(target, 'sourceData'));
        const list = from?.outerList || from?.list;
        if (!list || !from || !to || list !== (to.outerList || to.list))
            return;
        const i = from.outerList ? from.outerIndex : from.index;
        const j = (to.outerList ? to.outerIndex : to.index) + Number(position === 'after');
        const at = j - Number(i < j);
        if (i === at)
            return;
        const unit = siblingUnit(source);
        const anchor = siblingUnit(target);
        anchor.parentNode.insertBefore(unit, position === 'before' ? anchor : anchor.nextSibling);
        list.splice(at, 0, list.splice(i, 1)[0]);
        chart.refreshNodeControls(chart.getParent(target));
        chart.scheduleMinimapUpdate(true);
    }
    function insertSiblings(chart, node, data, position) {
        const record = getState(node, 'sourceData');
        const location = findDataLocation(chart.datasource, record);
        if (!location?.list || chart.nodeIndex.get(record) !== node || !chart.chart.contains(node)) {
            throw new RangeError('Positioned insertion requires a sibling list in this chart');
        }
        if (!data.length)
            return;
        const grouped = !!location.outerList;
        if (!grouped && data.some(Array.isArray))
            throw new TypeError('Expected an array of sibling nodes');
        const entries = grouped ? data.map(item => Array.isArray(item) ? item : [item]) : data;
        const list = location.outerList || location.list;
        const groupAnchor = grouped ? location.list[position === 'before' ? 0 : location.list.length - 1] : record;
        const anchorNode = chart.nodeIndex.get(groupAnchor);
        const anchor = anchorNode?.parentElement?.matches('.node') ? anchorNode : anchorNode?.parentElement;
        if (!anchor?.parentElement)
            throw new RangeError('Sibling anchor is no longer rendered');
        // Render only the new branches, using the existing builder for vertical, compact and family layouts.
        const staging = node.ownerDocument.createElement('li');
        const stageNode = staging.appendChild(node.ownerDocument.createElement('div'));
        const parent = location.parent;
        const parentNode = parent ? chart.nodeIndex.get(parent) : null;
        prepareNodeData(entries);
        if (parent) {
            const parentId = parent[chart.options.nodeId];
            if (parentId !== undefined)
                entries.flat().forEach(child => { child.parentId = parentId; });
            chart.buildInferiorNodes(staging, stageNode, { ...parent, children: entries }, record.level - 1);
        }
        else {
            chart.buildHierarchy(staging, entries);
        }
        const container = parent ? staging.querySelector(':scope > .nodes') || stageNode : staging;
        if (!parent)
            stageNode.remove();
        const fragment = node.ownerDocument.createDocumentFragment();
        fragment.append(...Array.from(container.children));
        anchor.parentElement.insertBefore(fragment, position === 'before' ? anchor : anchor.nextSibling);
        if (chart.tree && parent && !grouped)
            chart.tree.insertChildren(parent, data, record, position);
        else
            list.splice((grouped ? location.outerIndex : location.index) + Number(position === 'after'), 0, ...entries);
        for (const child of entries.flat()) {
            chart.nodeIndex.get(child)?.classList.toggle('slide-up', node.classList.contains('slide-up'));
        }
        if (parentNode?.classList.contains('compact')) {
            parentNode.style.gridTemplateColumns = `repeat(${compactColumns(list.length)}, auto)`;
            const layer = getChildNodesContainer(parentNode);
            if (layer && isStyledElement(layer))
                layer.style.setProperty('--compact-columns', String(Math.ceil(Math.sqrt(list.length))));
        }
        chart.handleCompactNodes();
        chart.refreshNodeControls(parentNode);
        chart.scheduleMinimapUpdate(true);
    }
    function forEachValue(collection, callback) {
        for (let index = 0; index < collection.length; index += 1) {
            if (callback.call(collection[index], index, collection[index]) === false) {
                break;
            }
        }
    }
    function createEventLike(type) {
        return {
            type,
            defaultPrevented: false,
            preventDefault: function () {
                this.defaultPrevented = true;
            },
            isDefaultPrevented: function () {
                return this.defaultPrevented;
            }
        };
    }
    function normalizeSelector(selector) {
        if (!selector) {
            return selector;
        }
        return selector.replace(/:not\("([^"]+)"\)/g, ':not($1)');
    }
    function parseSelector(selector) {
        const normalizedSelector = normalizeSelector(selector || '*');
        const meta = {
            selector: normalizedSelector,
            first: false,
            last: false,
            gt: null,
            hidden: false,
            visible: false
        };
        meta.selector = meta.selector.replace(/:first(?![\w-])/g, function () {
            meta.first = true;
            return '';
        });
        meta.selector = meta.selector.replace(/:last(?![\w-])/g, function () {
            meta.last = true;
            return '';
        });
        meta.selector = meta.selector.replace(/:gt\((\d+)\)/g, function (_, index) {
            meta.gt = Number(index);
            return '';
        });
        meta.selector = meta.selector.replace(/:hidden\b/g, function () {
            meta.hidden = true;
            return '';
        });
        meta.selector = meta.selector.replace(/:visible\b/g, function () {
            meta.visible = true;
            return '';
        });
        meta.selector = meta.selector.trim() || '*';
        return meta;
    }
    function isVisibleElement(element, cache) {
        if (!element || element.nodeType !== 1) {
            return false;
        }
        const visited = [];
        let visible = true;
        let currentElement = element;
        while (currentElement && currentElement.nodeType === 1) {
            const cached = cache?.get(currentElement);
            if (cached !== undefined) {
                visible = cached;
                break;
            }
            visited.push(currentElement);
            const style = getWindow().getComputedStyle(currentElement);
            if (currentElement.classList.contains('hidden') || style.display === 'none'
                || style.visibility === 'hidden' || style.visibility === 'collapse' || style.opacity === '0') {
                visible = false;
                break;
            }
            currentElement = currentElement.parentElement;
        }
        if (cache) {
            visited.forEach(function (ancestor) { cache.set(ancestor, visible); });
        }
        return visible;
    }
    function matchesSelector(element, selector) {
        if (!selector || selector === '*') {
            return true;
        }
        if (!element || element.nodeType !== 1) {
            return false;
        }
        try {
            return element.matches(selector);
        }
        catch (error) {
            return false;
        }
    }
    function filterBySelector(elements, selector) {
        const meta = parseSelector(selector);
        let filtered = elements.filter((element) => matchesSelector(element, meta.selector));
        if (meta.hidden) {
            const cache = new WeakMap();
            filtered = filtered.filter((element) => !isVisibleElement(element, cache));
        }
        if (meta.visible) {
            const cache = new WeakMap();
            filtered = filtered.filter((element) => isVisibleElement(element, cache));
        }
        const { gt } = meta;
        if (gt !== null) {
            filtered = filtered.filter((_, index) => index > gt);
        }
        if (meta.first) {
            filtered = filtered.slice(0, 1);
        }
        if (meta.last) {
            filtered = filtered.slice(-1);
        }
        return filtered;
    }
    function createNodesFromHtml(html) {
        const template = getDocument().createElement('template');
        template.innerHTML = html.trim();
        return Array.from(template.content.childNodes);
    }
    function renderFieldText(field, value) {
        let text = fieldTexts.get(field);
        if (!text || !field.contains(text)) {
            // An inline editor may have replaced the original text node. Leave icons and other elements alone.
            text = Array.from(field.childNodes).find((part) => part.nodeType === 3)
                || field.appendChild(field.ownerDocument.createTextNode(''));
            fieldTexts.set(field, text);
        }
        text.data = String(value ?? '');
    }
    function toDataKey(key) {
        return String(key).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    }
    function getStoredState(element) {
        if (!elementDataStore.has(element)) {
            elementDataStore.set(element, {});
        }
        return elementDataStore.get(element);
    }
    function setState(element, key, value) {
        const store = getStoredState(element);
        store[toDataKey(key)] = value;
    }
    function getState(element, key) {
        const store = getStoredState(element);
        const normalizedKey = toDataKey(key);
        if (Object.prototype.hasOwnProperty.call(store, normalizedKey)) {
            return store[normalizedKey];
        }
        return undefined;
    }
    function getDatasetSnapshot(element) {
        return element.dataset ? Object.assign({}, element.dataset) : {};
    }
    function normalizeInput(input, context) {
        if (input === null || input === undefined) {
            return [];
        }
        if (Array.isArray(input)) {
            return unique(input.flatMap((item) => normalizeInput(item, context)));
        }
        if (isNode(input)) {
            return [input];
        }
        if (isNodeList(input)) {
            return Array.from(input).flatMap((item) => normalizeInput(item, context));
        }
        if (typeof input === 'string') {
            if (isHtmlString(input)) {
                return createNodesFromHtml(input);
            }
            const currentDocument = getDocument();
            const selector = input;
            const select = function (parent) {
                try {
                    return findAll(parent, selector);
                }
                catch (error) {
                    const meta = parseSelector(selector);
                    if (meta.selector === selector) {
                        throw error;
                    }
                    return filterBySelector(findAll(parent, meta.selector), selector);
                }
            };
            return select(context || currentDocument);
        }
        return [];
    }
    function createTriggeredEvent(eventLike, extraData) {
        const type = typeof eventLike === 'string' ? eventLike : eventLike.type;
        const event = new (getWindow().CustomEvent)(type, {
            bubbles: true,
            cancelable: true,
            detail: extraData
        });
        return Object.assign(event, { originalEvent: event, data: extraData, delegateTarget: null });
    }
    function clampValue(value, min, max) {
        return Math.min(Math.max(value, min), max);
    }
    function isTransparentColor(colorValue) {
        const normalizedColor = (colorValue || '').replace(/\s+/g, '').toLowerCase();
        return !normalizedColor
            || normalizedColor === 'transparent'
            || normalizedColor === 'rgba(0,0,0,0)'
            || normalizedColor === 'hsla(0,0%,0%,0)';
    }
    function toReadableMinimapColor(colorValue) {
        const rgbaMatch = /^rgba?\(([^)]+)\)$/i.exec((colorValue || '').trim());
        const darkenFactor = 0.68;
        let channelValues;
        if (!rgbaMatch) {
            return colorValue;
        }
        channelValues = rgbaMatch[1].split(',').slice(0, 3).map(function (value) {
            return clampValue(Math.round(parseFloat(value.trim()) * darkenFactor), 0, 255);
        });
        if (channelValues.some(function (value) { return Number.isNaN(value); })) {
            return colorValue;
        }
        return 'rgb(' + channelValues.join(', ') + ')';
    }
    function getMinimapNodeColor(nodeElement) {
        const fallbackColor = 'rgba(217, 83, 79, 0.8)';
        const titleElement = nodeElement ? nodeElement.querySelector('.title') : null;
        const primaryColor = titleElement ? getWindow().getComputedStyle(titleElement).backgroundColor : '';
        if (!isTransparentColor(primaryColor)) {
            return toReadableMinimapColor(primaryColor);
        }
        const secondaryColorCandidates = [
            nodeElement,
            titleElement,
            nodeElement ? nodeElement.querySelector('.content') : null
        ].flatMap(function (element) {
            const style = element ? getWindow().getComputedStyle(element) : null;
            if (!style) {
                return [];
            }
            return [
                style.backgroundColor,
                style.borderTopColor,
                style.borderRightColor,
                style.borderBottomColor,
                style.borderLeftColor
            ];
        });
        return toReadableMinimapColor((!isTransparentColor(primaryColor) && primaryColor) || secondaryColorCandidates.find(function (color) {
            return !isTransparentColor(color);
        }) || fallbackColor);
    }
    const MINIMAP_NODE_HEIGHT = 18;
    function renderMinimapNodes(chartElement, minimapContentElement, chartRect, chartScale) {
        const fragment = getDocument().createDocumentFragment();
        const visibilityCache = new WeakMap();
        findAll(chartElement, '.node').filter(function (nodeElement) {
            return isVisibleElement(nodeElement, visibilityCache);
        }).forEach(function (nodeElement) {
            const nodeRect = nodeElement.getBoundingClientRect();
            const minimapNodeElement = getDocument().createElement('div');
            const nodeTop = (nodeRect.top - chartRect.top) / chartScale;
            minimapNodeElement.className = 'orgchart-minimap-node';
            minimapNodeElement.style.left = Math.max((nodeRect.left - chartRect.left) / chartScale, 0) + 'px';
            minimapNodeElement.style.top = Math.max(nodeTop + ((nodeRect.height / chartScale - MINIMAP_NODE_HEIGHT) / 2), 0) + 'px';
            minimapNodeElement.style.width = Math.max(nodeRect.width / chartScale, 6) + 'px';
            minimapNodeElement.style.height = MINIMAP_NODE_HEIGHT + 'px';
            minimapNodeElement.style.backgroundColor = getMinimapNodeColor(nodeElement);
            fragment.appendChild(minimapNodeElement);
        });
        minimapContentElement.innerHTML = '';
        minimapContentElement.appendChild(fragment);
    }
    function getChartTransform(chartElement) {
        let currentTransform;
        let matrixValues = [1, 0, 0, 1, 0, 0];
        let currentScale = 1;
        let currentTranslateX = 0;
        let currentTranslateY = 0;
        if (!chartElement) {
            return {
                scale: currentScale,
                translateX: currentTranslateX,
                translateY: currentTranslateY,
                matrix: matrixValues
            };
        }
        currentTransform = getWindow().getComputedStyle(chartElement).transform || chartElement.style.transform || 'none';
        if (currentTransform && currentTransform !== 'none') {
            if (currentTransform.indexOf('matrix3d(') === 0) {
                matrixValues = currentTransform.slice(9, -1).split(',').map(function (value) {
                    return getWindow().parseFloat(value.trim());
                });
                currentScale = Math.hypot(matrixValues[0], matrixValues[1], matrixValues[2]) || 1;
                currentTranslateX = matrixValues[12] || 0;
                currentTranslateY = matrixValues[13] || 0;
            }
            else if (currentTransform.indexOf('matrix(') === 0) {
                matrixValues = currentTransform.slice(7, -1).split(',').map(function (value) {
                    return getWindow().parseFloat(value.trim());
                });
                currentScale = Math.hypot(matrixValues[0], matrixValues[1]) || 1;
                currentTranslateX = matrixValues[4] || 0;
                currentTranslateY = matrixValues[5] || 0;
            }
            else if (currentTransform.indexOf('scale3d(') === 0) {
                matrixValues = currentTransform.slice(8, -1).split(',').map(function (value) {
                    return getWindow().parseFloat(value.trim());
                });
                currentScale = Math.abs(matrixValues[0]) || 1;
                matrixValues = [matrixValues[0], 0, 0, 0, 0, matrixValues[1], 0, 0, 0, 0, matrixValues[2], 0, 0, 0, 0, 1];
            }
            else if (currentTransform.indexOf('scale(') === 0) {
                matrixValues = currentTransform.slice(6, -1).split(',').map(function (value) {
                    return getWindow().parseFloat(value.trim());
                });
                currentScale = Math.abs(matrixValues[0]) || 1;
                matrixValues = [matrixValues[0], 0, 0, matrixValues[1] === undefined ? matrixValues[0] : matrixValues[1], 0, 0];
            }
        }
        return {
            scale: currentScale,
            translateX: currentTranslateX,
            translateY: currentTranslateY,
            matrix: matrixValues
        };
    }
    function applyChartTransform(chartElement, chartTransform, scale, translateX, translateY) {
        const matrixValues = chartTransform.matrix.slice();
        const scaleRatio = scale / chartTransform.scale;
        const is3d = matrixValues.length === 16;
        const linearIndexes = is3d ? [0, 1, 2, 4, 5, 6, 8, 9, 10] : [0, 1, 2, 3];
        linearIndexes.forEach(function (index) {
            matrixValues[index] *= scaleRatio;
        });
        matrixValues[is3d ? 12 : 4] = translateX;
        matrixValues[is3d ? 13 : 5] = translateY;
        chartElement.style.transformOrigin = '0 0';
        chartElement.style.transform = (is3d ? 'matrix3d(' : 'matrix(') + matrixValues.join(', ') + ')';
    }
    function getCommonAncestorData(orgChart, firstNode, secondNode) {
        const ancestors = new Set();
        let current = firstNode;
        while (current) {
            ancestors.add(current);
            current = orgChart.getParent(current);
        }
        current = secondNode;
        while (current) {
            if (ancestors.has(current)) {
                return getState(current, 'sourceData');
            }
            current = orgChart.getParent(current);
        }
        return null;
    }
    function synchronizeNodeData(orgChart, node, level, parentData) {
        const data = getState(node, 'sourceData');
        if (!data) {
            return;
        }
        data.level = level;
        if (parentData && parentData[orgChart.options.nodeId] !== undefined) {
            data.parentId = parentData[orgChart.options.nodeId];
            node.setAttribute('data-parent', data.parentId);
        }
        else {
            delete data.parentId;
            node.removeAttribute('data-parent');
        }
        const stored = Object.assign({}, data);
        delete stored.children;
        setState(node, 'nodeData', stored);
        Object.assign(node, { __ocNodeData: stored });
        orgChart.getChildren(node).forEach(function (child) {
            synchronizeNodeData(orgChart, child, level + 1, data);
        });
    }
    function rebuildFromData(orgChart, expandedData, updatedDatasource, affectedData) {
        const chartElement = orgChart.chart;
        const datasource = updatedDatasource || getState(chartElement, 'datasource') || orgChart.options.data;
        const expansionStates = new Map();
        const transform = chartElement.style.transform;
        const transformOrigin = chartElement.style.transformOrigin;
        const scrollLeft = orgChart.chartContainer.scrollLeft;
        const scrollTop = orgChart.chartContainer.scrollTop;
        const activeElement = getDocument().activeElement;
        const focusedNode = activeElement && activeElement.closest ? activeElement.closest('.node') : null;
        const hadFocus = !!focusedNode && chartElement.contains(focusedNode);
        const focusedData = focusedNode ? getState(focusedNode, 'sourceData') : null;
        const focusControl = activeElement ? ['topEdge', 'bottomEdge', 'leftEdge', 'rightEdge', 'toggleBtn', 'backToCompactSymbol', 'backToLooseSymbol']
            .find(function (className) { return activeElement.classList.contains(className); }) : null;
        const rebuildData = affectedData || expandedData;
        let rebuildNode = !updatedDatasource && rebuildData ? orgChart.nodeIndex.get(rebuildData) ?? null : null;
        while (rebuildNode?.parentElement?.classList.contains('node')) {
            rebuildNode = rebuildNode.parentElement;
        }
        const oldNodes = [];
        const pendingNodes = rebuildNode ? [rebuildNode] : findAll(chartElement, '.node');
        if (rebuildNode) {
            let node;
            while ((node = pendingNodes.pop()) !== undefined) {
                oldNodes.push(node);
                Array.prototype.push.apply(pendingNodes, orgChart.getChildren(node));
            }
        }
        else {
            Array.prototype.push.apply(oldNodes, pendingNodes);
        }
        oldNodes.forEach(function (nodeElement) {
            const hierarchy = nodeElement.closest('.hierarchy');
            expansionStates.set(getState(nodeElement, 'sourceData'), {
                visible: orgChart.getNodeState(nodeElement).visible,
                focused: nodeElement.classList.contains('focused'),
                selected: nodeElement.classList.contains('selected'),
                controls: nodeElement.classList.contains('controls-active'),
                hidden: nodeElement.classList.contains('hidden'),
                hierarchyHidden: hierarchy && hierarchy.classList.contains('hidden'),
                hierarchyClasses: hierarchy ? ['isSiblingsCollapsed', 'left-sibs', 'right-sibs', 'isAncestorsCollapsed']
                    .filter(function (className) { return hierarchy.classList.contains(className); }) : [],
                expanded: nodeElement.classList.contains('compact')
                    ? nodeElement.classList.contains('looseMode')
                    : orgChart.getNodeState(nodeElement, 'children').visible
            });
        });
        if (rebuildNode) {
            const data = getState(rebuildNode, 'sourceData');
            const parent = orgChart.getParent(rebuildNode);
            const parentData = parent ? getState(parent, 'sourceData') : null;
            const level = orgChart.getUpperLevel(rebuildNode);
            const layer = getChildNodesContainer(rebuildNode);
            const oldNodeSet = new Set(oldNodes);
            const transitions = getState(chartElement, 'pendingTransitions');
            if (transitions) {
                transitions.forEach(function (cancel) {
                    if (oldNodeSet.has(cancel.element)) {
                        cancel();
                    }
                });
            }
            oldNodes.slice(1).forEach(function (node) { orgChart.nodeIndex.delete(getState(node, 'sourceData')); });
            if (layer) {
                layer.remove();
            }
            childrenOf(rebuildNode).filter(function (child) { return child.matches('.node, .nodes'); })
                .forEach(function (child) { child.remove(); });
            prepareNodeData(data, true);
            data.level = level;
            if (parentData && (parentData.hybrid || parentData.vertical)) {
                data.vertical = true;
            }
            else if (parentData && parentData.compact) {
                data.compact = !!(data.children && data.children.length);
                data.associatedCompact = !data.compact;
            }
            if ((orgChart.options.compact === true && data.children && data.children.length)
                || (typeof orgChart.options.compact === 'function' && orgChart.options.compact(data))) {
                data.compact = true;
            }
            const compact = !!(data.children && data.children.length) && usesCompactLayout(data, orgChart.options, level);
            rebuildNode.classList.toggle('compact', compact);
            rebuildNode.style.gridTemplateColumns = compact ? 'repeat(' + compactColumns(data.children.length) + ', auto)' : '';
            rebuildNode.classList.remove('sliding');
            if (data.children && data.children.length) {
                data.children.flat().forEach(function (child) { child.parentId = data[orgChart.options.nodeId]; });
                orgChart.buildInferiorNodes(rebuildNode.parentElement, rebuildNode, data, level);
            }
            synchronizeNodeData(orgChart, rebuildNode, level, parentData);
            orgChart.handleCompactNodes();
            orgChart.refreshNodeControls(rebuildNode);
        }
        else {
            prepareNodeData(datasource, true);
            orgChart.datasource = datasource;
            orgChart.init({ data: datasource });
        }
        orgChart.chart.style.transform = transform;
        orgChart.chart.style.transformOrigin = transformOrigin;
        const restoredNodes = rebuildNode ? [rebuildNode] : findAll(orgChart.chart, '.node');
        if (rebuildNode) {
            const pending = orgChart.getChildren(rebuildNode);
            let node;
            while ((node = pending.pop()) !== undefined) {
                restoredNodes.push(node);
                Array.prototype.push.apply(pending, orgChart.getChildren(node));
            }
        }
        restoredNodes.forEach(function (nodeElement) {
            const nodeData = getState(nodeElement, 'sourceData');
            const state = expansionStates.get(nodeData);
            const expanded = nodeData === expandedData || (state && state.expanded);
            if (state) {
                nodeElement.classList.toggle('focused', state.focused);
                nodeElement.classList.toggle('selected', state.selected);
                nodeElement.classList.toggle('hidden', state.hidden);
                const hierarchy = nodeElement.closest('.hierarchy');
                if (hierarchy) {
                    hierarchy.classList.toggle('hidden', !!state.hierarchyHidden);
                    state.hierarchyClasses.forEach(function (className) { hierarchy.classList.add(className); });
                }
            }
            if (state && state.visible) {
                nodeElement.classList.remove('slide-up');
            }
            if (nodeElement.classList.contains('compact')) {
                if (expanded && orgChart.getChildren(nodeElement).length) {
                    orgChart.backToLooseHandler({ compactNode: nodeElement });
                }
            }
            else {
                const childContainer = getChildNodesContainer(nodeElement);
                if (childContainer && (state || nodeData === expandedData)) {
                    childContainer.classList.toggle('hidden', !expanded);
                    nodeElement.closest('.hierarchy')?.classList.toggle('isChildrenCollapsed', !expanded);
                    if (expanded) {
                        orgChart.getChildren(nodeElement).forEach(function (child) { child.classList.remove('slide-up'); });
                    }
                }
            }
        });
        expansionStates.forEach(function (state, data) {
            const node = orgChart.nodeIndex.get(data);
            if (node && state.controls) {
                orgChart.nodeEnterLeaveHandler({ type: 'mouseenter', node: node });
            }
        });
        const focusTarget = focusedData ? orgChart.nodeIndex.get(focusedData) : null;
        if (focusTarget && hadFocus) {
            const control = focusControl ? focusTarget.querySelector(':scope > .' + focusControl) : null;
            (control || focusTarget).focus({ preventScroll: true });
        }
        orgChart.chartContainer.scrollLeft = scrollLeft;
        orgChart.chartContainer.scrollTop = scrollTop;
        orgChart.scheduleMinimapUpdate(true);
    }
    function waitForTransition(element, callback) {
        const chart = element.closest('.orgchart');
        let pending = chart ? getState(chart, 'pendingTransitions') : null;
        if (chart && !pending) {
            pending = new Set();
            setState(chart, 'pendingTransitions', pending);
        }
        const style = getWindow().getComputedStyle(element);
        const durations = (style.transitionDuration || '0.3s').split(',');
        const delays = (style.transitionDelay || '0s').split(',');
        const milliseconds = function (value) {
            return parseFloat(value) * (value.trim().endsWith('ms') ? 1 : 1000) || 0;
        };
        const duration = Math.max.apply(Math, durations.map(function (value, index) {
            return milliseconds(value) + milliseconds(delays[index % delays.length]);
        }));
        let timer;
        let finished = false;
        const cancel = function () {
            finished = true;
            getWindow().clearTimeout(timer);
            element.removeEventListener('transitionend', finish);
            element.removeEventListener('transitioncancel', finish);
            if (pending) {
                pending.delete(cancel);
            }
        };
        cancel.element = element;
        const finish = function (event) {
            if (finished || (event && (event.target !== element
                || (event.propertyName && !['transform', 'opacity'].includes(event.propertyName))))) {
                return;
            }
            cancel();
            callback(event || { target: element });
        };
        if (pending) {
            pending.add(cancel);
        }
        element.addEventListener('transitionend', finish);
        element.addEventListener('transitioncancel', finish);
        if (duration > 0) {
            timer = getWindow().setTimeout(function () { finish(); }, duration + 50);
        }
        else {
            Promise.resolve().then(function () { finish(); });
        }
    }
    function createTextBox(chart, root, { x, y, text = '', width = 192, height = 64 }, pasted = false) {
        if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0 || typeof text !== 'string') {
            throw new TypeError('Text boxes require finite coordinates, positive dimensions and plain text');
        }
        const doc = root.ownerDocument;
        if (!chart.textLayer) {
            chart.textLayer = root.appendChild(doc.createElement('div'));
            chart.textLayer.className = 'oc-text-layer';
        }
        const layer = chart.textLayer;
        if (pasted) {
            // Preserve the group offset even if the graph shrank when its cards were cut.
            layer.style.minWidth = `${Math.max(parseFloat(layer.style.minWidth) || 0, x + width)}px`;
            layer.style.minHeight = `${Math.max(parseFloat(layer.style.minHeight) || 0, y + height)}px`;
        }
        const box = layer.appendChild(doc.createElement('div'));
        box.className = 'oc-text-box';
        box.tabIndex = 0;
        box.setAttribute('aria-label', 'Text box. Press Enter to edit.');
        const editor = box.appendChild(doc.createElement('textarea'));
        editor.tabIndex = -1;
        editor.setAttribute('aria-label', 'Canvas text');
        editor.placeholder = 'Type here…';
        editor.value = text;
        const corner = box.appendChild(doc.createElement('span'));
        corner.className = 'oc-text-resize';
        function place(left, top) {
            box.style.left = `${clampValue(left, 0, Math.max(0, layer.clientWidth - box.offsetWidth))}px`;
            box.style.top = `${clampValue(top, 0, Math.max(0, layer.clientHeight - box.offsetHeight))}px`;
        }
        box.style.width = `${width}px`;
        box.style.height = `${height}px`;
        place(x, y);
        function edit() {
            box.classList.add('editing');
            editor.focus({ preventScroll: true });
        }
        box.addEventListener('focusin', () => box.classList.add('selected'));
        box.addEventListener('focusout', event => {
            if (event.relatedTarget === box || event.relatedTarget === editor)
                return;
            box.classList.remove('selected');
            if (!editor.value.trim() && layer.isConnected)
                chart.removeTextBox(box);
        });
        editor.addEventListener('blur', () => box.classList.remove('editing'));
        box.addEventListener('dblclick', event => {
            if (event.target === box)
                edit();
        });
        box.addEventListener('keydown', event => {
            if (event.isComposing || event.defaultPrevented)
                return;
            if (event.key === 'Enter' && event.target === box) {
                event.preventDefault();
                edit();
            }
            else if (event.key === 'Escape')
                box.focus({ preventScroll: true });
            else if (event.key === 'Delete' && event.target === box) {
                event.preventDefault();
                chart.removeTextBox(box);
            }
        });
        let drag;
        box.addEventListener('pointerdown', event => {
            if (!event.isPrimary || event.button !== 0 || event.target === editor)
                return;
            event.preventDefault();
            box.focus({ preventScroll: true });
            drag = { x: event.clientX, y: event.clientY, left: box.offsetLeft, top: box.offsetTop,
                width: box.offsetWidth, height: box.offsetHeight, resize: event.target === corner };
            box.setPointerCapture(event.pointerId);
        });
        box.addEventListener('pointermove', event => {
            if (!box.hasPointerCapture(event.pointerId))
                return;
            const rect = layer.getBoundingClientRect();
            const dx = (event.clientX - drag.x) * layer.clientWidth / rect.width;
            const dy = (event.clientY - drag.y) * layer.clientHeight / rect.height;
            if (drag.resize) {
                box.style.width = `${clampValue(drag.width + dx, 0, layer.clientWidth - drag.left)}px`;
                box.style.height = `${clampValue(drag.height + dy, 0, layer.clientHeight - drag.top)}px`;
            }
            else
                place(drag.left + dx, drag.top + dy);
        });
        if (!text)
            editor.focus({ preventScroll: true });
        return box;
    }
    function contextTarget(chart, target) {
        const textBox = target.closest('.oc-text-box');
        if (textBox && chart.textLayer?.contains(textBox)) {
            return { type: 'textBox', textBox, editor: textBox.querySelector('textarea') };
        }
        const node = target.closest('.node');
        if (node && chart.chart?.contains(node)) {
            return { type: 'node', node, data: { ...getState(node, 'nodeData') } };
        }
        const line = target.closest('.graph-lines > path[data-from][data-to], [data-oc-from][data-oc-to]');
        if (line && chart.graph) {
            const from = chart.graph.byId.get(line.getAttribute('data-oc-from') ?? line.getAttribute('data-from'));
            const to = chart.graph.byId.get(line.getAttribute('data-oc-to') ?? line.getAttribute('data-to'));
            const edge = from && to && from.children.get(to);
            return edge && { type: 'edge', edge: { ...edge } };
        }
        const control = target.closest('.graph-legend, input, textarea, select, button, a, [contenteditable]');
        return control ? { type: 'control', control } : { type: 'canvas' };
    }
    function actionMenu(root, items, context) {
        const doc = root.ownerDocument;
        const menu = doc.createElement('div');
        menu.className = 'oc-context-menu';
        menu.popover = 'auto';
        menu.setAttribute('role', 'menu');
        for (const item of items) {
            const button = menu.appendChild(doc.createElement('button'));
            button.type = 'button';
            button.setAttribute('role', 'menuitem');
            button.textContent = item.label;
            button.disabled = !!item.disabled;
            button.addEventListener('click', event => {
                const detail = { ...context, menu, item, event };
                if (!root.dispatchEvent(createTriggeredEvent('orgchart:contextmenuaction', detail)) || !menu.matches(':popover-open'))
                    return;
                if (!item.keepOpen)
                    menu.hidePopover();
                item.action(context, event);
            });
        }
        menu.addEventListener('keydown', event => {
            if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key))
                return;
            event.preventDefault();
            const buttons = Array.from(menu.querySelectorAll('button:enabled'));
            const index = buttons.findIndex(button => button === doc.activeElement);
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
                (index + (event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length;
            buttons[next]?.focus();
        });
        return menu;
    }
    const clipboardItem = ':is(.graph-stage > .node, .oc-text-layer > .oc-text-box)';
    const editingControl = 'input, textarea, select, button, a, [contenteditable], [role="textbox"]';
    function graphSelection(root) {
        const items = Array.from(root.querySelectorAll(`${clipboardItem}.selected:not(.hidden)`));
        if (!items.length) {
            const active = root.querySelector('.graph-stage > .node.graph-selected:not(.hidden)');
            if (active)
                items.push(active);
        }
        return items;
    }
    function bindClipboard(chart, root, container) {
        root.tabIndex = -1;
        root.addEventListener('pointerdown', event => {
            if (event.button || !isElementNode(event.target) || event.target.closest(editingControl))
                return;
            const item = event.target.closest(clipboardItem);
            if (item && (event.ctrlKey || event.metaKey)) {
                const selected = new Set(graphSelection(root));
                if (!selected.delete(item))
                    selected.add(item);
                event.preventDefault();
                event.stopPropagation();
                root.focus({ preventScroll: true });
                item.classList.remove('selected');
                for (const el of selected)
                    el.classList.add('selected');
            }
            else {
                for (const el of graphSelection(root))
                    el.classList.remove('selected');
            }
        }, true);
        root.addEventListener('click', event => {
            if ((event.ctrlKey || event.metaKey) && isElementNode(event.target) &&
                !event.target.closest(editingControl) && event.target.closest(clipboardItem))
                event.stopImmediatePropagation();
        }, true);
        function keydown(event) {
            const target = event.target;
            if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
                !(event.ctrlKey || event.metaKey) || !isElementNode(target) || target.closest(editingControl) ||
                (target !== container && target.closest('.orgchart') !== root) || root.querySelector('.graph-dragging'))
                return;
            const key = event.key.toLowerCase();
            if (key === 'v' ? !chart.canPaste() : !['c', 'x'].includes(key) || !graphSelection(root).length)
                return;
            event.preventDefault();
            if (event.repeat)
                return;
            if (key === 'v')
                chart.pasteSelection();
            else if (key === 'x')
                chart.cutSelection();
            else
                chart.copySelection();
        }
        container.addEventListener('keydown', keydown);
        chart.disposeClipboard = () => container.removeEventListener('keydown', keydown);
    }
    function positionedGraph(chart) {
        const data = chart.getGraph();
        for (const node of data.nodes) {
            const vertex = chart.graph.byId.get(String(node[chart.options.nodeId]));
            const card = chart.nodeIndex.get(vertex.data);
            if (!card.classList.contains('hidden'))
                node.graphPosition = { x: card.offsetLeft, y: card.offsetTop };
        }
        return data;
    }
    function commitClipboardGraph(chart, data) {
        const before = chart.getGraph();
        chart.init({ data });
        if (!chart.chart.classList.contains('graph-placement-blocked'))
            return true;
        chart.init({ data: before });
        chart.chart.focus({ preventScroll: true });
        chart.chart.dispatchEvent(createTriggeredEvent('orgchart:clipboardblocked'));
        return false;
    }
    function storeSelection(chart, cut, items) {
        const root = chart.chart;
        if (!root || !chart.graph || !chart.disposeClipboard)
            return false;
        const selected = new Set(items ?? graphSelection(root));
        if (!selected.size)
            return false;
        const cards = new Map();
        for (const item of selected) {
            if (item.closest('.orgchart') !== root || !item.matches(`${clipboardItem}:not(.hidden)`))
                throw new Error('Invalid clipboard selection');
            if (item.matches('.node'))
                cards.set(item.id, item);
        }
        const data = positionedGraph(chart);
        const nodes = [];
        data.nodes = data.nodes.filter(node => {
            const card = cards.get(String(node[chart.options.nodeId]));
            if (!card)
                return true;
            nodes.push({ data: node, x: card.offsetLeft, y: card.offsetTop, width: card.offsetWidth, height: card.offsetHeight });
            return false;
        });
        const elements = Array.from(root.querySelectorAll('.oc-text-layer > .oc-text-box'));
        const boxes = chart.getTextBoxes().filter((_, i) => selected.has(elements[i]));
        const edges = structuredClone(data.edges.filter(edge => cards.has(String(edge.from)) && cards.has(String(edge.to))));
        if (cut) {
            data.edges = data.edges.filter(edge => !cards.has(String(edge.from)) && !cards.has(String(edge.to)));
            if (nodes.length && !commitClipboardGraph(chart, data))
                return false;
            for (const box of elements)
                if (selected.has(box))
                    chart.removeTextBox(box);
            chart.chart.focus({ preventScroll: true });
        }
        chart.clipboard = { nodeId: chart.options.nodeId, nodes, edges, boxes, cut, offset: 0 };
        chart.chart.dispatchEvent(createTriggeredEvent('orgchart:clipboard', { action: cut ? 'cut' : 'copy', count: selected.size }));
        return true;
    }
    function freePasteOffset(root, nodes, offset) {
        const blocked = [];
        for (const card of root.querySelectorAll('.graph-stage > .node:not(.hidden)')) {
            const x = card.offsetLeft, y = card.offsetTop;
            const [l, t, r, b] = graphPad([x, y, x + card.offsetWidth, y + card.offsetHeight]);
            for (const p of nodes) {
                if (graphOverlap(p.y + offset, p.y + offset + p.height, t, b))
                    blocked.push([l - p.x - p.width, r - p.x]);
            }
        }
        // Skip occupied horizontal offsets for the whole group, including staggered rows.
        let dx = offset;
        for (const [start, end] of blocked.sort((a, b) => a[0] - b[0])) {
            if (dx > start && dx < end)
                dx = end;
        }
        return dx;
    }
    function readClipboard(chart) {
        if (!chart.graph || !chart.chart || !chart.disposeClipboard)
            return;
        try {
            const clip = chart.clipboard;
            if (clip === undefined)
                return;
            if (!clip || clip.nodeId !== chart.options.nodeId || typeof clip.cut !== 'boolean' ||
                !Number.isSafeInteger(clip.offset) || clip.offset < 0 || !Array.isArray(clip.nodes) ||
                !Array.isArray(clip.edges) || !Array.isArray(clip.boxes) || !(clip.nodes.length || clip.boxes.length)) {
                throw new TypeError('Invalid graph clipboard content');
            }
            for (const item of [...clip.nodes, ...clip.boxes]) {
                if (!item || ![item.x, item.y, item.width, item.height].every(Number.isFinite) ||
                    item.x < 0 || item.y < 0 || item.width <= 0 || item.height <= 0) {
                    throw new TypeError('Invalid clipboard geometry');
                }
            }
            for (const box of clip.boxes) {
                if (typeof box.text !== 'string' || !box.text.trim())
                    throw new TypeError('Invalid clipboard text box');
            }
            const nodes = clip.nodes.map(({ data, x, y }) => {
                if (data.graphPosition?.x !== x || data.graphPosition.y !== y)
                    throw new TypeError('Inconsistent clipboard position');
                return data;
            });
            indexGraph({ nodes, edges: clip.edges }, clip.nodeId);
            return clip;
        }
        catch (error) {
            chart.chart.dispatchEvent(createTriggeredEvent('orgchart:clipboardblocked', { error }));
            return;
        }
    }
    function pasteGraphSelection(chart, point) {
        const clip = readClipboard(chart);
        if (!clip || !chart.graph || !chart.chart)
            return false;
        const data = positionedGraph(chart);
        if (point && (!Number.isFinite(point.x) || !Number.isFinite(point.y)))
            throw new TypeError('Invalid paste position');
        const positions = [...clip.nodes, ...clip.boxes];
        const left = Math.min(...positions.map(p => p.x)), top = Math.min(...positions.map(p => p.y));
        let dx, dy;
        if (point) {
            const width = Math.max(...positions.map(p => p.x + p.width)) - left;
            const height = Math.max(...positions.map(p => p.y + p.height)) - top;
            const maxX = chart.chart.scrollWidth - width, maxY = chart.chart.scrollHeight - height;
            if (maxX < 0 || maxY < 0) {
                chart.chart.dispatchEvent(createTriggeredEvent('orgchart:clipboardblocked'));
                return false;
            }
            dx = clampValue(Math.round(point.x), 0, maxX) - left;
            dy = clampValue(Math.round(point.y), 0, maxY) - top;
        }
        else {
            dy = clip.cut ? 0 : clip.offset + 24;
            dx = freePasteOffset(chart.chart, clip.nodes, dy);
        }
        const idKey = chart.options.nodeId;
        const used = new Set(chart.graph.byId.keys());
        const ids = new Map();
        for (const { data: node, x, y } of clip.nodes) {
            const source = String(node[idKey]);
            let id = source, n = 1;
            while (used.has(id) || (!clip.cut && id === source))
                id = `${source}-copy-${n++}`;
            used.add(id);
            const original = node[idKey];
            const pasted = id === source && typeof original === 'number' ? original : id;
            ids.set(source, pasted);
            data.nodes.push({ ...node, [idKey]: pasted,
                graphPosition: { x: x + dx, y: y + dy } });
        }
        for (const edge of structuredClone(clip.edges)) {
            data.edges.push({ ...edge, from: ids.get(String(edge.from)), to: ids.get(String(edge.to)) });
        }
        if (clip.nodes.length && !commitClipboardGraph(chart, data))
            return false;
        const root = chart.chart;
        root.focus({ preventScroll: true });
        for (const el of graphSelection(root))
            el.classList.remove('selected');
        for (const id of ids.values())
            chart.nodeIndex.get(chart.graph.byId.get(String(id)).data).classList.add('selected');
        for (const box of clip.boxes) {
            createTextBox(chart, root, { ...box, x: box.x + dx, y: box.y + dy }, true).classList.add('selected');
        }
        if (clip.cut)
            chart.clipboard = undefined;
        else if (!point)
            clip.offset = dy;
        root.dispatchEvent(createTriggeredEvent('orgchart:clipboard', { action: 'paste', count: positions.length }));
        return true;
    }
    function trackMenuViewport(root, menu, event) {
        const win = root.ownerDocument.defaultView;
        const controller = new win.AbortController();
        const { signal } = controller;
        const dismiss = () => { if (menu.matches(':popover-open'))
            menu.hidePopover(); };
        // A scroll queued before the right-click can arrive after the menu opens.
        function watchScroll(target, position) {
            const initial = position();
            target.addEventListener('scroll', () => {
                if (position() !== initial)
                    dismiss();
            }, { signal });
        }
        const sizes = new Map();
        const size = (el) => `${el.clientWidth}:${el.clientHeight}`;
        const resize = new win.ResizeObserver(entries => {
            if (entries.some(({ target }) => sizes.get(target) !== size(target)))
                dismiss();
        });
        const transform = win.getComputedStyle(root).transform;
        const changes = new win.MutationObserver(() => {
            if (win.getComputedStyle(root).transform !== transform)
                dismiss();
        });
        changes.observe(root, { attributes: true, attributeFilter: ['style', 'class'] });
        const clips = [];
        let left = -Infinity, top = -Infinity, right = Infinity, bottom = Infinity;
        let x = 0, y = 0;
        // A gallery iframe can be taller than its visible portion in the parent page.
        for (let anchor = root; anchor;) {
            const view = anchor.ownerDocument.defaultView;
            const viewport = view.visualViewport;
            const doc = anchor.ownerDocument.documentElement;
            const l = (viewport?.offsetLeft ?? 0) - x, t = (viewport?.offsetTop ?? 0) - y;
            left = Math.max(left, l);
            top = Math.max(top, t);
            right = Math.min(right, l + Math.min(doc.clientWidth, viewport?.width ?? Infinity));
            bottom = Math.min(bottom, t + Math.min(doc.clientHeight, viewport?.height ?? Infinity));
            view.addEventListener('resize', dismiss, { signal });
            view.addEventListener('pagehide', dismiss, { signal });
            viewport?.addEventListener('resize', dismiss, { signal });
            if (viewport)
                watchScroll(viewport, () => `${viewport.offsetLeft}:${viewport.offsetTop}`);
            watchScroll(view, () => `${view.scrollX}:${view.scrollY}`);
            for (let el = anchor; el && el !== doc; el = el.parentElement) {
                sizes.set(el, size(el));
                resize.observe(el);
                const scroller = el;
                watchScroll(scroller, () => `${scroller.scrollLeft}:${scroller.scrollTop}`);
                if (el === root || view.getComputedStyle(el).overflow === 'visible')
                    continue;
                const rect = el.getBoundingClientRect();
                clips.push(new win.DOMRect(rect.left + el.clientLeft - x, rect.top + el.clientTop - y, el.clientWidth, el.clientHeight));
            }
            anchor = view.frameElement;
            if (anchor) {
                const rect = anchor.getBoundingClientRect();
                x += rect.left + anchor.clientLeft;
                y += rect.top + anchor.clientTop;
            }
        }
        function switchChart(e) {
            if (!isElementNode(e.target) || menu.contains(e.target))
                return;
            const other = e.target.closest('.orgchart');
            if (other && other !== root)
                dismiss();
        }
        for (const type of ['focusin', 'pointerdown', 'contextmenu']) {
            root.ownerDocument.addEventListener(type, switchChart, { capture: true, signal });
        }
        menu.addEventListener('beforetoggle', () => {
            controller.abort();
            resize.disconnect();
            changes.disconnect();
        }, { once: true });
        return () => {
            const { width, height } = menu.getBoundingClientRect();
            let l = left, t = top, r = right, b = bottom;
            for (const clip of clips) {
                if (Math.min(r, clip.right) - Math.max(l, clip.left) >= width) {
                    l = Math.max(l, clip.left);
                    r = Math.min(r, clip.right);
                }
                if (Math.min(b, clip.bottom) - Math.max(t, clip.top) >= height) {
                    t = Math.max(t, clip.top);
                    b = Math.min(b, clip.bottom);
                }
            }
            menu.style.left = `${clampValue(event.clientX, l, Math.max(l, r - width))}px`;
            menu.style.top = `${clampValue(event.clientY, t, Math.max(t, b - height))}px`;
        };
    }
    function bindContextMenu(chart, root, container, resolve) {
        const doc = root.ownerDocument;
        let active;
        function open(event) {
            const target = event.target;
            if (event.defaultPrevented || !isElementNode(target) ||
                (target !== container && target.closest('.orgchart') !== root))
                return;
            const hit = chart.canvasTree && target !== container
                ? chart.canvasTree.menuTarget(event) : contextTarget(chart, target);
            if (!hit)
                return;
            active?.hidePopover();
            const context = { ...hit, target, originalEvent: event };
            let override;
            const request = createTriggeredEvent('orgchart:contextmenu', {
                ...context, respondWith(result) { override = result; }
            });
            if (!root.dispatchEvent(request) || chart.chart !== root)
                return;
            const result = override === undefined ? resolve(context) : override;
            if (result === false)
                event.preventDefault();
            if (!result || chart.chart !== root || (Array.isArray(result) && !result.length) || typeof root.showPopover !== 'function')
                return;
            const menu = Array.isArray(result) ? actionMenu(root, result, context) : result;
            const generated = !menu.parentNode;
            if (generated) {
                menu.popover = 'auto';
                doc.body.append(menu);
            }
            if (!menu.isConnected || menu.popover !== 'auto') {
                throw new TypeError('contextMenu requires a connected element with popover="auto"');
            }
            menu.style.position = 'fixed';
            menu.style.margin = '0';
            menu.style.inset = 'auto';
            menu.showPopover();
            if (!menu.matches(':popover-open')) {
                if (generated)
                    menu.remove();
                return;
            }
            event.preventDefault();
            active = menu;
            const detail = { ...context, menu };
            menu.addEventListener('beforetoggle', () => {
                active = undefined;
                if (generated)
                    menu.remove();
                root.dispatchEvent(createTriggeredEvent('orgchart:contextmenuclose', detail));
            }, { once: true });
            const position = trackMenuViewport(root, menu, event);
            position();
            if (generated)
                menu.querySelector('button:enabled')?.focus({ preventScroll: true });
            root.dispatchEvent(createTriggeredEvent('orgchart:contextmenuopen', detail));
            // Opening handlers can apply target-specific styling that changes menu size.
            if (active === menu)
                position();
        }
        // Leafer handles native context menus at the canvas, after capture.
        const capture = !!chart.canvasTree;
        container.addEventListener('contextmenu', open, capture);
        chart.disposeContextMenu = () => {
            container.removeEventListener('contextmenu', open, capture);
            active?.hidePopover();
        };
    }
    function canvasLibrary() {
        const browser = getWindow();
        if (browser.LeaferUI && browser.LeaferIN?.viewport)
            return browser.LeaferUI;
        if (typeof require === 'function') {
            const ui = require('leafer-ui');
            require('@leafer-in/viewport');
            return ui;
        }
        throw new Error('Canvas rendering requires leafer-ui and @leafer-in/viewport');
    }
    function wheelScale(event) {
        return 1 + (event.deltaY > 0 ? -0.2 : 0.2);
    }
    function childrenOfNode(node) {
        const children = node.children ?? [];
        if (isFamilySource(children))
            throw new TypeError('Expected a single tree, not family rows');
        return children;
    }
    function createTreeModel(chart, collapsed = new WeakMap()) {
        const paths = new Map();
        function root() {
            const data = chart.datasource;
            if (Array.isArray(data) || chart.graph)
                throw new TypeError('Expected a single tree');
            return data;
        }
        function replaceRoot(data) {
            paths.clear();
            chart.datasource = chart.opts.data = chart.options.data = data;
            if (chart.chart)
                setState(chart.chart, 'datasource', data);
        }
        function locate(id) {
            const key = String(id);
            const cached = paths.get(key);
            if (cached)
                return cached;
            const path = [];
            function visit(node) {
                path.push(node);
                const value = node[chart.options.nodeId];
                if (value != null && String(value) === key)
                    return true;
                if (node.children?.length && childrenOfNode(node).some(visit))
                    return true;
                path.pop();
                return false;
            }
            if (!visit(root()))
                throw new RangeError(`Node ID not found: ${key}`);
            // DOM edits mutate child lists in place. Only cache paths for copy-on-write trees.
            if (chart.canvasTree) {
                if (paths.size >= 512)
                    paths.clear();
                paths.set(key, path);
            }
            return path;
        }
        function related(id, relation) {
            const path = locate(id);
            const node = path[path.length - 1], parent = path[path.length - 2];
            if (relation === 'parent')
                return parent ? [parent] : [];
            if (relation === 'children')
                return childrenOfNode(node);
            return parent ? childrenOfNode(parent).filter(child => child !== node) : [];
        }
        function isClosed(node, level, compact = false) {
            return collapsed.get(node) ?? (compact || node.collapsed === true || level >= chart.options.visibleLevel);
        }
        function recordCollapse(element, hidden) {
            const data = getState(element, 'sourceData');
            if (isPlainObject(data))
                collapsed.set(data, hidden);
        }
        function change(target, mutate) {
            if (typeof target === 'object') {
                mutate(target);
                return target;
            }
            const path = locate(target);
            const node = path[path.length - 1];
            const draft = { ...node };
            mutate(draft);
            commit(path, draft);
            return draft;
        }
        function commit(path, replacement) {
            const target = path[path.length - 1];
            if (!replacement && target === root()) {
                chart.destroy();
                return;
            }
            const copies = new Map();
            if (replacement)
                copies.set(target, replacement);
            for (let i = path.length - 2; i >= 0; i--) {
                const parent = path[i], child = path[i + 1];
                const next = childrenOfNode(parent).slice();
                const index = next.indexOf(child);
                const updated = copies.get(child);
                const copy = { ...parent };
                copy.children = next;
                if (updated)
                    next[index] = updated;
                else
                    detach(copy, child);
                copies.set(parent, copy);
            }
            publish(copies, replacement ? undefined : target);
        }
        function publish(copies, removed) {
            for (const [node, copy] of copies) {
                const closed = collapsed.get(node);
                if (closed !== undefined)
                    collapsed.set(copy, closed);
            }
            replaceRoot(copies.get(root()));
            chart.canvasTree?.refresh(copies, removed);
        }
        // Copy the two ancestor paths once, including their shared prefix.
        function move(from, to, position) {
            const node = from[from.length - 1], parent = from[from.length - 2];
            const target = to[to.length - 1];
            if (!parent || to.includes(node) || from[0] !== root() || to[0] !== root())
                return;
            if (position && parent !== to[to.length - 2])
                return;
            const copies = new Map();
            function draft(path, count) {
                let previous;
                for (let i = 0; i < count; i++) {
                    const original = path[i];
                    let copy = copies.get(original);
                    if (!copy) {
                        copy = { ...original, children: childrenOfNode(original).slice() };
                        copies.set(original, copy);
                        if (previous) {
                            const children = childrenOfNode(previous);
                            children[children.indexOf(original)] = copy;
                        }
                    }
                    previous = copy;
                }
                return copies.get(path[count - 1]);
            }
            const source = draft(from, from.length - 1);
            const destination = position ? source : draft(to, to.length);
            detach(source, node);
            insertChildren(destination, [node], target, position);
            publish(copies);
        }
        function update(target, patch, validate) {
            return change(target, draft => {
                Object.assign(draft, patch);
                validate?.(draft);
            });
        }
        function insertChildren(target, entries, anchor, position) {
            if (isFamilySource(entries) || entries.some(Array.isArray))
                throw new TypeError('Expected an array of child nodes');
            if (!entries.length)
                return;
            change(target, draft => {
                const children = childrenOfNode(draft);
                const index = anchor && position ? children.indexOf(anchor) + Number(position === 'after') : children.length;
                if (typeof target === 'object' && draft.children)
                    children.splice(index, 0, ...entries);
                else
                    draft.children = [...children.slice(0, index), ...entries, ...children.slice(index)];
            });
        }
        function wrapRoot(parent, siblings = []) {
            if (isFamilySource(siblings) || siblings.some(Array.isArray))
                throw new TypeError('Expected an array of sibling nodes');
            const children = siblings.slice();
            children.splice(Math.ceil(children.length / 2), 0, root());
            parent.children = children;
            replaceRoot(parent);
            chart.canvasTree?.refresh(new Map(), undefined, true);
        }
        function insert(id, relation, data, position) {
            const path = locate(id);
            const node = path[path.length - 1];
            if (position !== undefined && (position !== 'before' && position !== 'after' || !Array.isArray(data))) {
                throw new TypeError('Expected addSiblings(anchor, nodes, "before" or "after")');
            }
            if (!Array.isArray(data)) {
                if (node !== root())
                    throw new RangeError('Expected a parent record for the root');
                const parent = cloneDatasource(data);
                wrapRoot(parent, relation === 'siblings' ? parent.children : undefined);
                return;
            }
            if (relation === 'children')
                return insertChildren(id, cloneDatasource(data));
            const parent = path[path.length - 2];
            if (!parent)
                throw new RangeError('Sibling insertion requires a parent');
            if (isFamilySource(data) || data.some(Array.isArray))
                throw new TypeError('Expected an array of sibling nodes');
            if (!data.length)
                return;
            const draft = { ...parent, children: childrenOfNode(parent).slice() };
            insertChildren(draft, cloneDatasource(data), node, position);
            commit(path.slice(0, -1), draft);
        }
        function detach(parent, target) {
            const children = childrenOfNode(parent);
            const index = children.indexOf(target);
            if (index < 0)
                throw new RangeError('Node is not a child of this parent');
            children.splice(index, 1);
            if (!children.length)
                delete parent.children;
        }
        function remove(target, parent) {
            if (typeof target !== 'object')
                return commit(locate(target));
            if (parent)
                detach(parent, target);
            else
                chart.destroy();
        }
        return { root, replaceRoot, locate, related, collapsed, isClosed, recordCollapse, update, insertChildren, insert, wrapRoot, remove, move };
    }
    // Transfer a card's center relative to the container, not the renderer-specific translation.
    function cardRect(node) {
        const face = node.matches('.compact.looseMode') && node.querySelector(':scope > .title');
        return (face || node).getBoundingClientRect();
    }
    function captureDomViewport(chart, container) {
        if (!chart.chart || !chart.tree)
            return;
        const selected = chart.chart.querySelector('.node.focused');
        const visibility = treeVisibility();
        // Read the intent classes, which are set before the hide animations finish.
        for (const el of findAll(chart.chart, '.hierarchy.isCollapsedSibling > .node')) {
            const parent = chart.getParent(el);
            if (!parent)
                continue;
            visibility.hiddenPeers.add(getState(el, 'sourceData'));
            visibility.filtered.add(getState(parent, 'sourceData'));
        }
        const isolated = findAll(chart.chart, '.hierarchy.isAncestorsCollapsed > .node')
            .filter(el => !el.closest('.isCollapsedSibling') && chart.getParent(el));
        const top = isolated[isolated.length - 1] ?? chart.nodeIndex.get(chart.tree.root());
        if (isolated.length) {
            visibility.path.push(chart.tree.root(), ...isolated.map(el => getState(el, 'sourceData')));
        }
        const anchor = selected && chart.getNodeState(selected).visible &&
            !selected.closest('.isCollapsedSibling, .slide-down') ? selected : top;
        if (!anchor)
            return;
        const rect = cardRect(anchor);
        return {
            visibility, scale: getChartTransform(chart.chart).scale,
            x: rect.left + rect.width / 2 - container.left,
            y: rect.top + rect.height / 2 - container.top,
            selected: selected ? getState(selected, 'sourceData') : undefined,
            anchorSelection: anchor === selected
        };
    }
    function restoreDomViewport(chart, state) {
        if (!chart.chart || !chart.chartContainer || !chart.tree)
            return;
        const { path, filtered, hiddenPeers } = state.visibility;
        for (const parent of filtered) {
            const peers = childrenOfNode(parent);
            const first = peers.findIndex(peer => !hiddenPeers.has(peer));
            let last = peers.length - 1;
            while (last >= 0 && hiddenPeers.has(peers[last]))
                last--;
            peers.forEach((peer, i) => {
                const group = chart.nodeIndex.get(peer)?.closest('.hierarchy');
                if (!group)
                    return;
                if (hiddenPeers.has(peer))
                    group.classList.add('hidden', 'isCollapsedSibling');
                else {
                    if (i === first && i > 0)
                        group.classList.add('isSiblingsCollapsed', 'left-sibs');
                    if (i === last && i < peers.length - 1)
                        group.classList.add('isSiblingsCollapsed', 'right-sibs');
                }
            });
        }
        for (let i = 1; i < path.length; i++) {
            chart.nodeIndex.get(path[i - 1])?.classList.add('hidden', 'slide-down');
            chart.nodeIndex.get(path[i])?.closest('.hierarchy')?.classList.add('isAncestorsCollapsed');
        }
        const selected = state.selected && chart.nodeIndex.get(state.selected);
        selected?.classList.add('focused');
        const anchor = state.anchorSelection && selected ? selected : chart.nodeIndex.get(path[path.length - 1] ?? chart.tree.root());
        if (!anchor)
            return;
        const transform = getChartTransform(chart.chart);
        applyChartTransform(chart.chart, transform, state.scale, 0, 0);
        const rect = cardRect(anchor);
        const container = chart.chartContainer.getBoundingClientRect();
        applyChartTransform(chart.chart, transform, state.scale, container.left + state.x - rect.left - rect.width / 2, container.top + state.y - rect.top - rect.height / 2);
    }
    function domRenderer(chart, view) {
        return {
            selection() {
                const node = view.querySelector('.node.focused');
                return node ? getState(node, 'sourceData') : undefined;
            },
            select(data) {
                const node = data && chart.nodeIndex.get(data);
                if (data && !node)
                    throw new Error('Selected node is not mounted');
                findAll(view, '.node.focused').forEach(el => el.classList.remove('focused'));
                node?.classList.add('focused');
            },
            capture: container => captureDomViewport(chart, container),
            setScale: (factor, anchor) => scaleDomChart(chart, view, factor, anchor),
            reset(fit) {
                const container = chart.chartContainer;
                if (!container)
                    throw new Error('resetView requires a chart container');
                const transform = getChartTransform(view);
                const { zoomoutLimit, zoominLimit } = chart.options;
                const bounds = view.getBoundingClientRect();
                const scale = clampValue(fit && bounds.width && bounds.height
                    ? transform.scale * Math.min((container.clientWidth - 40) / bounds.width, (container.clientHeight - 40) / bounds.height) : 1, zoomoutLimit, zoominLimit);
                applyChartTransform(view, transform, scale, 0, 0);
                const rect = container.getBoundingClientRect();
                const box = view.getBoundingClientRect();
                const root = chart.tree && chart.nodeIndex.get(chart.tree.root());
                const anchor = !fit && root && !root.closest('.hidden') ? root.getBoundingClientRect() : box;
                const direction = chart.options.direction;
                const horizontal = direction === 'l2r' || direction === 'r2l';
                const dx = fit || !horizontal ? rect.left + rect.width / 2 - anchor.left - anchor.width / 2
                    : direction === 'l2r' ? rect.left + container.clientLeft - box.left : rect.right - container.clientLeft - box.right;
                const dy = fit || horizontal ? rect.top + rect.height / 2 - anchor.top - anchor.height / 2
                    : direction === 'b2t' ? rect.bottom - container.clientTop - box.bottom : rect.top + container.clientTop - box.top;
                applyChartTransform(view, transform, scale, dx, dy);
                chart.scheduleMinimapUpdate();
            },
            configure(options, changes) {
                if (Object.prototype.hasOwnProperty.call(changes, 'pan')) {
                    if (options.pan)
                        chart.bindPan();
                    else {
                        chart.panEndHandler({ chart: view });
                        chart.unbindPan();
                    }
                }
                if (Object.prototype.hasOwnProperty.call(changes, 'zoom')) {
                    if (options.zoom)
                        chart.bindZoom();
                    else
                        chart.unbindZoom();
                }
                if ('zoominLimit' in changes || 'zoomoutLimit' in changes)
                    scaleDomChart(chart, view, 1);
            },
            destroy() {
                chart.panEndHandler({ chart: view });
                chart.unbindPan();
                chart.unbindZoom();
                chart.destroyDragImage();
            }
        };
    }
    function canvasTemplate(options, root) {
        const template = options.nodeTemplate;
        if (!template)
            return;
        const parser = getDocument().createElement('template');
        const cache = new Map();
        const read = (node, level, parent) => {
            const parentId = parent?.[options.nodeId];
            const cached = cache.get(node);
            if (cached && cached.level === level && cached.parentId === parentId)
                return cached.face;
            const face = {};
            const invalid = () => new TypeError(`Canvas nodeTemplate at ${node[options.nodeId] ?? node[options.nodeTitle]} requires a text-only div.title and optional div.content and span.office`);
            parser.innerHTML = template({ ...node, level, parentId });
            for (const part of Array.from(parser.content.childNodes)) {
                if (part.nodeType === 3 && !part.textContent?.trim())
                    continue;
                if (!isHtmlElement(part) || part.attributes.length !== 1 || part.childElementCount)
                    throw invalid();
                const key = part.className.trim();
                if (key !== 'title' && key !== 'content' && key !== 'office')
                    throw invalid();
                if (part.localName !== (key === 'office' ? 'span' : 'div') || face[key] !== undefined)
                    throw invalid();
                face[key] = (part.textContent ?? '').trim().replace(/\s+/g, ' ');
            }
            if (face.title === undefined)
                throw invalid();
            if (cache.size >= 1024)
                cache.delete(cache.keys().next().value);
            cache.set(node, { level, parentId, face });
            return face;
        };
        // Validate the root before replacing a working renderer. Other cards are parsed on demand.
        read(root, 1);
        return read;
    }
    function mountCanvasTree(chart, view, model, options, ui, initial, template) {
        const { locate, related, collapsed, isClosed } = model;
        let root = model.root();
        const style = getWindow().getComputedStyle(view);
        const css = (name, fallback) => style.getPropertyValue('--oc-' + name).trim() || fallback;
        const direction = options.direction;
        const horizontal = direction === 'l2r' || direction === 'r2l';
        const faceWidth = parseFloat(css('node-width', '130'));
        const lineHeight = parseFloat(css('row-height', '20'));
        const faceHeight = !template && options.nodeContent === undefined ? lineHeight : lineHeight * 2;
        const width = horizontal ? Math.max(faceHeight, 2 * lineHeight) : faceWidth;
        const height = horizontal ? faceWidth : faceHeight;
        const gutter = parseFloat(css('node-padding', '3')) + parseFloat(css('border-width', '2'));
        const grid = parseFloat(css('grid-step', '20'));
        const row = height + 2 * gutter, column = width + (horizontal ? 2 : 4) * gutter, indent = gutter, levelGap = row + grid;
        const leafGroups = new WeakSet();
        function compactAt(node, level, inherited, parent) {
            if (!node.children?.length)
                return false;
            const enabled = inherited || !!node.compact || options.compact === true ||
                (typeof options.compact === 'function' && options.compact({ ...node, level, parentId: parent?.[options.nodeId] }));
            return usesCompactLayout(node, options, level, enabled);
        }
        function layoutOnPath(path) {
            let compact = false, vertical = false;
            return path.map((node, i) => {
                vertical = vertical || !!(node.vertical || node.hybrid || (options.verticalLevel && i + 2 >= options.verticalLevel));
                compact = !vertical && compactAt(node, i + 1, compact, path[i - 1]);
                return { compact, closed: isClosed(node, i + 1, compact) };
            });
        }
        const visibility = initial?.visibility ?? treeVisibility();
        const { hiddenPeers, filtered, filterPeers, path: isolated } = visibility;
        function measure(node, level, parent, shallow = false) {
            const children = !shallow && filtered.has(node)
                ? childrenOfNode(node).filter(child => !hiddenPeers.has(child)) : node.children;
            const vertical = !!(parent?.vertical || node.hybrid || node.vertical || (options.verticalLevel && level + 1 >= options.verticalLevel));
            const compact = !vertical && compactAt(node, level, !!parent?.compact, parent?.node);
            const closed = isClosed(node, level, compact);
            const box = { node, parent, level, x: 0, y: 0, width: column, height, vertical, compact, closed, children: [] };
            if (shallow || !children?.length || closed)
                return box;
            if (isFamilySource(children))
                throw new TypeError('Canvas requires a tree, not family rows');
            // A uniform run of leaves needs no per-node layout objects, even for a million records.
            if (leafGroups.has(node) || children.every(child => !child.children?.length)) {
                if (!filtered.has(node))
                    leafGroups.add(node);
                box.leaves = children;
                if (compact) {
                    box.columns = compactColumns(children.length);
                    box.width = column * box.columns;
                    box.height = height + row * Math.floor(children.length / box.columns);
                    return box;
                }
                box.width = vertical ? column : column * children.length;
                box.height += vertical ? levelGap + row * (children.length - 1) : levelGap;
                return box;
            }
            if (compact) {
                const columns = box.columns = compactColumns(children.length);
                const widths = Array(columns).fill(column);
                const heights = Array(Math.ceil((children.length + 1) / columns)).fill(height);
                children.forEach((child, i) => {
                    const sub = measure(child, level + 1, box);
                    const col = (i + 1) % columns, line = Math.floor((i + 1) / columns);
                    widths[col] = Math.max(widths[col], sub.width);
                    heights[line] = Math.max(heights[line], sub.height);
                    box.children.push(sub);
                });
                box.width = box.height = 0;
                widths.forEach((size, i) => { widths[i] = box.width; box.width += size; });
                heights.forEach((size, i) => { heights[i] = box.height; box.height += size + 2 * gutter; });
                box.height -= 2 * gutter;
                box.children.forEach((sub, i) => {
                    sub.x = widths[(i + 1) % columns];
                    sub.y = heights[Math.floor((i + 1) / columns)];
                });
                return box;
            }
            let offset = 0;
            for (const child of children) {
                const sub = measure(child, level + 1, box);
                if (vertical) {
                    sub.x = indent;
                    sub.y = levelGap + offset;
                    offset += sub.height + row - height;
                    box.width = Math.max(box.width, indent + sub.width);
                    box.height = sub.y + sub.height;
                }
                else {
                    sub.x = offset;
                    sub.y = levelGap;
                    offset += sub.width;
                    box.width = offset;
                    box.height = Math.max(box.height, levelGap + sub.height);
                }
                box.children.push(sub);
            }
            return box;
        }
        function visibleLayout() {
            if (!isolated.length)
                return measure(root, 1);
            let parent;
            for (let i = 0; i < isolated.length - 1; i++)
                parent = measure(isolated[i], i + 1, parent, true);
            return measure(isolated[isolated.length - 1], isolated.length, parent);
        }
        let layout = visibleLayout();
        // Layout uses sibling/depth coordinates. Match the DOM direction matrix,
        // translating the reflected axes into Leafer's positive layer bounds.
        const across = direction === 'b2t' ? -1 : 1;
        const depth = direction === 'b2t' || direction === 'r2l' ? -1 : 1;
        const axes = horizontal ? [0, across, depth, 0] : [across, 0, 0, depth];
        function extent() {
            return horizontal ? { width: layout.height, height: layout.width } : { width: layout.width, height: layout.height };
        }
        function project(x, y) {
            if (across < 0)
                x = layout.width - x;
            if (depth < 0)
                y = layout.height - y;
            return horizontal ? { x: y, y: x } : { x, y };
        }
        function unproject(point) {
            const x = horizontal ? point.y : point.x, y = horizontal ? point.x : point.y;
            return { x: across < 0 ? layout.width - x : x, y: depth < 0 ? layout.height - y : y };
        }
        const engine = new ui.Leafer({
            view, type: 'design',
            move: { drag: options.pan, disabled: !options.pan },
            wheel: { getScale: wheelScale, disabled: !options.zoom },
            zoom: { min: options.zoomoutLimit, max: options.zoominLimit, disabled: !options.zoom }
        });
        const viewport = engine.zoomLayer;
        let hovered;
        let selected = initial?.selected;
        function hitPath(hit) {
            const path = [hit.node];
            for (let box = hit.parent; box; box = box.parent)
                path.push(box.node);
            return path.reverse();
        }
        function sideVisible(hit, left) {
            if (!hit.parent)
                return;
            const peers = childrenOfNode(hit.parent.node);
            const neighbor = peers[peers.indexOf(hit.node) + (left ? -1 : 1)];
            return neighbor && !hiddenPeers.has(neighbor) && hit.node !== layout.node;
        }
        const controls = getDocument().createElement('div');
        controls.className = 'node controls-active';
        controls.tabIndex = -1;
        Object.assign(controls.style, { position: 'absolute', display: 'none', transformOrigin: '0 0',
            width: `${width + 2 * gutter}px`, height: `${row}px`, boxSizing: 'border-box', transition: 'none', pointerEvents: 'none' });
        view.appendChild(controls);
        function nodeState(relation) {
            const parent = hovered?.parent;
            if (!hovered)
                return { exist: false, visible: false };
            if (relation === 'parent')
                return { exist: !!parent, visible: !!parent && hovered.node !== layout.node };
            if (relation === 'siblings') {
                const exist = (parent?.node.children?.length ?? 0) > 1;
                return { exist, visible: exist && !!parent && !filtered.has(parent.node) && hovered.node !== layout.node };
            }
            if (relation === 'children') {
                const exist = !!hovered.node.children?.length;
                return { exist, visible: exist && !hovered.closed };
            }
            return { exist: true, visible: true };
        }
        function positionOverlay(element, hit, inset) {
            const scale = viewport.scaleX;
            const point = project(hit.x - width / 2 - inset, hit.y - inset);
            element.style.left = `${viewport.x + point.x * scale}px`;
            element.style.top = `${viewport.y + point.y * scale}px`;
            element.style.transform = `scale(${scale}) matrix(${axes.join(',')},0,0)`;
        }
        function hover(hit) {
            if (hit?.node === hovered?.node && hit?.closed === hovered?.closed)
                return;
            hovered = hit;
            controls.style.display = hit ? 'block' : 'none';
            if (hit) {
                positionOverlay(controls, hit, gutter);
                controls.classList.toggle('compact', !!hit.compact);
                controls.classList.toggle('looseMode', !!hit.compact && !hit.closed);
                setState(controls, 'sourceData', { level: hit.level, hybrid: hit.node.hybrid, vertical: hit.parent?.vertical,
                    compact: hit.compact, associatedCompact: hit.parent?.compact && !hit.compact });
                chart.nodeEnterLeaveHandler({ node: controls, type: 'mouseenter' });
                for (const control of controls.children) {
                    if (isHtmlElement(control))
                        control.style.pointerEvents = 'auto';
                    if (options.toggleSiblingsResp && control.classList.contains('horizontalEdge')) {
                        const left = control.classList.contains('leftEdge');
                        const visible = sideVisible(hit, left);
                        control.classList.toggle('hidden', visible === undefined);
                        control.setAttribute('aria-expanded', String(!!visible));
                        control.classList.toggle(options.icons.expandToRight, left === visible);
                        control.classList.toggle(options.icons.collapseToLeft, left !== visible);
                    }
                }
            }
            layer.forceUpdate();
        }
        const center = (box) => box.vertical || box.compact ? column / 2 : box.width / 2;
        function findCenter(node, box = layout, x = 0, y = 0) {
            if (box.node === node)
                return { x: x + center(box), y: y + height / 2 };
            if (box.leaves) {
                const i = box.leaves.indexOf(node);
                if (i < 0)
                    return;
                if (box.columns)
                    return {
                        x: x + ((i + 1) % box.columns + 0.5) * column,
                        y: y + Math.floor((i + 1) / box.columns) * row + height / 2
                    };
                return {
                    x: x + (box.vertical ? indent + column / 2 : (i + 0.5) * column),
                    y: y + levelGap + (box.vertical ? i * row : 0) + height / 2
                };
            }
            for (const child of box.children) {
                const point = findCenter(node, child, x + child.x, y + child.y);
                if (point)
                    return point;
            }
            return;
        }
        function capture(container) {
            const rect = view.getBoundingClientRect();
            const point = selected && findCenter(selected);
            const anchor = project(point?.x ?? center(layout), point?.y ?? height / 2);
            const scale = viewport.scaleX;
            return {
                visibility, scale, selected, anchorSelection: !!point,
                x: rect.left - container.left + viewport.x + anchor.x * scale,
                y: rect.top - container.top + viewport.y + anchor.y * scale
            };
        }
        class TreeLayer extends ui.Rect {
            __draw(canvas) {
                this.paint(canvas.context, viewport.scaleX, true);
                if (options.minimap)
                    chart.scheduleMinimapUpdate();
            }
            paint(ctx, scale, interactive, overview = false) {
                const base = ctx.getTransform();
                const { a, d, e, f } = base;
                const start = unproject({ x: -e / a, y: -f / d });
                const end = unproject({ x: (ctx.canvas.width - e) / a, y: (ctx.canvas.height - f) / d });
                const left = Math.min(start.x, end.x), right = Math.max(start.x, end.x);
                const top = Math.min(start.y, end.y), bottom = Math.max(start.y, end.y);
                const labels = !overview && scale >= 0.5;
                const line = css('line-color', '#3a695e');
                const text = css('node-color', '#173c36');
                const paper = css('node-background', '#fff');
                const branch = css('branch-background', paper);
                const head = css('root-background', paper);
                const headText = css('root-color', text);
                const contentText = css('node-content-color', text);
                const headContent = css('root-content-color', contentText);
                const highlight = css('hover-color', '#d7eae1');
                const focus = css('selected-color', '#bfdccd');
                const shadow = css('node-shadow', '').match(/rgba?\([^)]+\)/)?.[0] || 'transparent';
                if (interactive) {
                    let step = grid * scale;
                    while (step > 0 && step < 8)
                        step *= 5;
                    view.style.backgroundSize = `${step * 5}px ${step * 5}px, ${step * 5}px ${step * 5}px, ${step}px ${step}px, ${step}px ${step}px`;
                    view.style.backgroundPosition = `${viewport.x}px ${viewport.y - (grid * 3 + gutter) * scale}px`;
                }
                if (!options.visibleLevel)
                    return;
                ctx.save();
                const origin = project(0, 0);
                ctx.transform(...axes, origin.x, origin.y);
                ctx.font = `bold 12px ${style.fontFamily}`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.strokeStyle = line;
                ctx.lineWidth = 2;
                function card(node, x, y, level, parentBox) {
                    if (y + height < top || y > bottom || x + width / 2 < left || x - width / 2 > right)
                        return;
                    const parent = !!node.children?.length;
                    const active = interactive && hovered?.node === node;
                    ctx.fillStyle = overview ? line : selected === node ? focus : active ? highlight : node === root ? head : parent ? branch : paper;
                    if (!labels) {
                        ctx.fillRect(x - width / 2, y, width, height);
                        return;
                    }
                    const face = template?.(node, level, parentBox?.node);
                    ctx.shadowColor = shadow;
                    ctx.shadowBlur = (active ? 8 : 3) * a;
                    ctx.shadowOffsetY = (active ? 4 : 2) * d;
                    ctx.fillRect(x - width / 2, y, width, height);
                    ctx.shadowColor = 'transparent';
                    if (direction !== 't2b') {
                        const point = project(x, y + height / 2);
                        ctx.save();
                        ctx.setTransform(base);
                        x = point.x;
                        y = point.y - faceHeight / 2;
                    }
                    ctx.fillStyle = node === root ? headText : text;
                    const title = face?.title ?? String(node[options.nodeTitle] ?? '');
                    const badge = face?.office;
                    const badgeWidth = badge ? Math.min(faceWidth * 0.4, ctx.measureText(badge).width + 8) : 0;
                    const content = face ? face.content : options.nodeContent === undefined ? undefined : String(node[options.nodeContent] ?? '');
                    const titleY = y + (content === undefined ? faceHeight : lineHeight) / 2;
                    ctx.fillText(title, x + (parent ? 7 : 0) - badgeWidth / 2, titleY, faceWidth - (parent ? 16 : 0) - badgeWidth);
                    if (parent) {
                        for (let i = -1; i <= 1; i++)
                            ctx.fillRect(x - faceWidth / 2 + 4, titleY - 1 + i * 4, 8, 2);
                    }
                    if (badge) {
                        ctx.save();
                        ctx.font = `10px ${style.fontFamily}`;
                        ctx.fillStyle = line;
                        ctx.fillRect(x + faceWidth / 2 - badgeWidth, y, badgeWidth, lineHeight);
                        ctx.fillStyle = paper;
                        ctx.fillText(badge, x + (faceWidth - badgeWidth) / 2, y + lineHeight / 2, badgeWidth - 4);
                        ctx.restore();
                    }
                    if (content !== undefined) {
                        ctx.save();
                        ctx.font = `11px ${style.fontFamily}`;
                        ctx.fillStyle = node === root ? headContent : contentText;
                        ctx.fillText(content, x, y + lineHeight * 1.5, faceWidth);
                        ctx.restore();
                    }
                    if (direction !== 't2b')
                        ctx.restore();
                }
                function draw(box, x, y) {
                    if (x > right || x + box.width < left || y > bottom || y + box.height < top)
                        return;
                    const cx = x + center(box);
                    card(box.node, cx, y, box.level, box.parent);
                    const { leaves, children, vertical } = box;
                    const count = leaves?.length ?? children.length;
                    if (!count)
                        return;
                    if (box.columns) {
                        if (!leaves) {
                            for (const child of children)
                                draw(child, x + child.x, y + child.y);
                        }
                        else if (row * scale < 2) {
                            ctx.fillStyle = line;
                            ctx.fillRect(x, y, box.width, box.height);
                        }
                        else {
                            const firstCol = Math.max(0, Math.floor((left - x) / column));
                            const endCol = Math.min(box.columns, Math.ceil((right - x) / column));
                            const endRow = Math.min(Math.floor(count / box.columns), Math.floor((bottom - y) / row));
                            for (let r = Math.max(0, Math.floor((top - y) / row)); r <= endRow; r++) {
                                for (let col = firstCol; col < endCol; col++) {
                                    const leaf = leaves[r * box.columns + col - 1];
                                    if (leaf)
                                        card(leaf, x + (col + 0.5) * column, y + r * row, box.level + 1, box);
                                }
                            }
                        }
                        return;
                    }
                    const first = leaves ? Math.max(0, Math.floor(vertical ? (top - y - levelGap) / row : (left - x) / column)) : 0;
                    const end = leaves ? Math.min(count, Math.ceil(vertical ? (bottom - y - levelGap) / row : (right - x) / column)) : count;
                    // When rows merge into pixels, paint their combined extent rather than a million subpixel shapes.
                    if (leaves && (vertical ? row : column) * scale < 2) {
                        ctx.fillStyle = line;
                        if (vertical)
                            ctx.fillRect(cx + indent - width / 2, y + levelGap, width, box.height - levelGap);
                        else
                            ctx.fillRect(x, y + levelGap, box.width, height);
                        return;
                    }
                    const childX = (i) => x + (leaves ? (vertical ? indent + column / 2 : (i + 0.5) * column)
                        : children[i].x + center(children[i]));
                    const childY = (i) => y + (leaves ? levelGap + (vertical ? i * row : 0) : children[i].y);
                    const trunk = cx - width / 2 - gutter;
                    const split = y + (height + levelGap) / 2;
                    ctx.beginPath();
                    if (vertical) {
                        ctx.moveTo(cx, y + height + gutter);
                        ctx.lineTo(cx, split);
                        ctx.lineTo(trunk, split);
                        ctx.lineTo(trunk, childY(count - 1) + height / 2);
                    }
                    else {
                        ctx.moveTo(cx, y + height + gutter);
                        ctx.lineTo(cx, split);
                        ctx.moveTo(Math.min(cx, childX(0)), split);
                        ctx.lineTo(Math.max(cx, childX(count - 1)), split);
                    }
                    for (let i = first; i < end; i++) {
                        if (vertical) {
                            ctx.moveTo(trunk, childY(i) + height / 2);
                            ctx.lineTo(childX(i) - width / 2, childY(i) + height / 2);
                        }
                        else {
                            ctx.moveTo(childX(i), split);
                            ctx.lineTo(childX(i), childY(i) - gutter);
                        }
                    }
                    ctx.stroke();
                    for (let i = first; i < end; i++) {
                        if (leaves)
                            card(leaves[i], childX(i), childY(i), box.level + 1, box);
                        else
                            draw(children[i], x + children[i].x, y + children[i].y);
                    }
                }
                try {
                    draw(layout, 0, 0);
                    if (interactive && hovered)
                        positionOverlay(controls, hovered, gutter);
                }
                finally {
                    ctx.restore();
                }
            }
        }
        const layer = new TreeLayer({ ...extent(), hittable: false });
        engine.add(layer);
        function minimapBounds() {
            const rect = view.getBoundingClientRect();
            return { ...extent(), scale: viewport.scaleX, left: rect.left + viewport.x, top: rect.top + viewport.y };
        }
        function renderOverview(content, scale) {
            const size = extent();
            const canvas = view.ownerDocument.createElement('canvas');
            canvas.width = Math.ceil(size.width * scale);
            canvas.height = Math.ceil(size.height * scale);
            const ctx = canvas.getContext('2d');
            if (!ctx)
                throw new Error('Cannot create Canvas minimap context');
            ctx.scale(scale, scale);
            layer.paint(ctx, scale, false, true);
            content.replaceChildren(canvas);
        }
        function moveFromMinimap(left, top, minimapScale) {
            const size = extent();
            const scale = viewport.scaleX;
            const x = minimapAxis(size.width, view.clientWidth / scale, minimapScale);
            const y = minimapAxis(size.height, view.clientHeight / scale, minimapScale);
            hover();
            viewport.set({
                x: x.ratio ? -clampValue(left, 0, x.travel) / x.ratio * scale : viewport.x,
                y: y.ratio ? -clampValue(top, 0, y.travel) / y.ratio * scale : viewport.y,
                scale
            });
            chart.scheduleMinimapUpdate();
        }
        function setScale(multiplier, anchor) {
            const rect = view.getBoundingClientRect();
            const x = anchor ? anchor.x - rect.left : rect.width / 2;
            const y = anchor ? anchor.y - rect.top : rect.height / 2;
            const scale = clampValue(viewport.scaleX * multiplier, options.zoomoutLimit, options.zoominLimit);
            const ratio = scale / viewport.scaleX;
            hover();
            viewport.set({ x: x + (viewport.x - x) * ratio, y: y + (viewport.y - y) * ratio, scale });
            if (options.minimap)
                chart.scheduleMinimapUpdate();
        }
        function configure(next) {
            options = next;
            Object.assign(engine.config.move, { drag: next.pan, disabled: !next.pan });
            engine.config.wheel.disabled = !next.zoom;
            Object.assign(engine.config.zoom, { disabled: !next.zoom, min: next.zoomoutLimit, max: next.zoominLimit });
            setScale(1);
        }
        function snapshot() {
            const padding = 3 * grid;
            const size = extent();
            const w = size.width + padding * 2, h = size.height + padding * 2;
            const scale = boundedExportScale(w, h, options.exportScale);
            const canvas = view.ownerDocument.createElement('canvas');
            canvas.width = Math.max(1, Math.floor(w * scale));
            canvas.height = Math.max(1, Math.floor(h * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx)
                throw new Error('Cannot create Canvas export context');
            ctx.fillStyle = css('paper-color', '#fff');
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.scale(scale, scale);
            ctx.translate(padding, padding);
            layer.paint(ctx, scale, false);
            return { canvas, scale };
        }
        function reset(fit = false) {
            hover();
            const size = extent();
            const scale = clampValue(fit ? Math.min((view.clientWidth - 40) / size.width, (view.clientHeight - 40) / size.height) : 1, options.zoomoutLimit, options.zoominLimit);
            const anchor = project(center(layout), 0);
            const margin = grid * 3 + gutter;
            const edge = depth > 0 ? margin : (horizontal ? view.clientWidth : view.clientHeight) - margin;
            viewport.set({
                x: fit ? (view.clientWidth - size.width * scale) / 2 : (horizontal ? edge : view.clientWidth / 2) - anchor.x * scale,
                y: fit ? (view.clientHeight - size.height * scale) / 2 : (horizontal ? view.clientHeight / 2 : edge) - anchor.y * scale, scale
            });
        }
        if (initial && chart.chartContainer) {
            const container = chart.chartContainer.getBoundingClientRect();
            const rect = view.getBoundingClientRect();
            const point = initial.anchorSelection && selected ? findCenter(selected) : undefined;
            const anchor = project(point?.x ?? center(layout), point?.y ?? height / 2);
            viewport.set({
                scale: initial.scale,
                x: container.left + initial.x - rect.left - anchor.x * initial.scale,
                y: container.top + initial.y - rect.top - anchor.y * initial.scale
            });
        }
        else
            reset();
        function hitAt(point) {
            if (!options.visibleLevel)
                return;
            const labels = viewport.scaleX >= 0.5;
            const contains = (x, y) => Math.abs(point.x - x) <= width / 2 + gutter &&
                point.y >= y - gutter && point.y <= y + height + gutter;
            let box = layout, x = 0, y = 0;
            // Follow the current layout even if a second gesture precedes the next frame.
            while (true) {
                const cx = x + center(box);
                if ((labels || box.node.children?.length) && contains(cx, y)) {
                    return { node: box.node, parent: box.parent, level: box.level, x: cx, y, closed: box.closed, compact: box.compact };
                }
                if (box.columns) {
                    if (box.leaves) {
                        if (!labels)
                            return;
                        const col = Math.floor((point.x - x) / column), r = Math.floor((point.y - y + gutter) / row);
                        if (col < 0 || col >= box.columns || r < 0)
                            return;
                        const node = box.leaves[r * box.columns + col - 1];
                        const leafX = x + (col + 0.5) * column, leafY = y + r * row;
                        if (!node || !contains(leafX, leafY))
                            return;
                        return { node, parent: box, level: box.level + 1, x: leafX, y: leafY, closed: false };
                    }
                    const child = box.children.find(sub => point.x >= x + sub.x && point.x < x + sub.x + sub.width &&
                        point.y >= y + sub.y - gutter && point.y < y + sub.y + sub.height + gutter);
                    if (!child)
                        return;
                    box = child;
                    x += box.x;
                    y += box.y;
                    continue;
                }
                if (box.leaves) {
                    if (!labels)
                        return;
                    const i = Math.floor(box.vertical ? (point.y - y - levelGap + gutter) / row : (point.x - x) / column);
                    const node = box.leaves[i];
                    const leafX = box.vertical ? cx + indent : x + (i + 0.5) * column;
                    const leafY = y + levelGap + (box.vertical ? i * row : 0);
                    if (!node || !contains(leafX, leafY))
                        return;
                    return { node, parent: box, level: box.level + 1, x: leafX, y: leafY, closed: false };
                }
                const axis = box.vertical ? 'y' : 'x';
                const offset = box.vertical ? point.y - y + gutter : point.x - x;
                let lo = 0, hi = box.children.length;
                while (lo < hi) {
                    const mid = Math.floor((lo + hi) / 2);
                    if (box.children[mid][axis] <= offset)
                        lo = mid + 1;
                    else
                        hi = mid;
                }
                if (!lo)
                    return;
                box = box.children[lo - 1];
                x += box.x;
                y += box.y;
            }
        }
        function pointerPoint(event) {
            const bounds = view.getBoundingClientRect();
            return unproject({ x: (event.clientX - bounds.left - viewport.x) / viewport.scaleX,
                y: (event.clientY - bounds.top - viewport.y) / viewport.scaleX });
        }
        function menuTarget(event) {
            const hit = hitAt(pointerPoint(event));
            return hit ? { type: 'node', node: null, data: snapshotOf(hit.node) } : { type: 'canvas' };
        }
        if (options.draggable || options.sortableSiblings) {
            const marker = view.ownerDocument.createElement('div');
            Object.assign(marker.style, { position: 'absolute', pointerEvents: 'none', display: 'none',
                boxSizing: 'border-box', zIndex: '2', color: css('line-color', '#287654') });
            view.appendChild(marker);
            let drag;
            function cancel() {
                marker.style.display = 'none';
                if (drag && view.hasPointerCapture(drag.id))
                    view.releasePointerCapture(drag.id);
                drag = undefined;
            }
            function destination(source, event) {
                const point = pointerPoint(event);
                const target = hitAt(point);
                if (!target || hitPath(target).includes(source.node))
                    return;
                const vertical = !!target.parent?.vertical;
                const fraction = vertical ? (point.y - target.y + gutter) / row
                    : (point.x - target.x) / (width + 2 * gutter) + 0.5;
                const intent = resolveDrop(options.sortableSiblings ? fraction : 0.5, options.draggable, source.parent?.node === target.parent?.node, vertical);
                if (intent)
                    return { target, ...intent };
                return;
            }
            view.addEventListener('pointerdown', event => {
                if (drag || event.button !== 0 || (isElementNode(event.target) && controls.contains(event.target)))
                    return;
                const source = hitAt(pointerPoint(event));
                if (!source?.parent || source.node === layout.node)
                    return;
                event.stopImmediatePropagation();
                event.preventDefault();
                if (event.isTrusted)
                    view.setPointerCapture(event.pointerId);
                drag = { source, layout, id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
            }, true);
            view.addEventListener('pointermove', event => {
                if (!drag || drag.id !== event.pointerId)
                    return;
                event.stopImmediatePropagation();
                if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4)
                    return;
                drag.moved = true;
                hover();
                const drop = destination(drag.source, event);
                marker.style.display = drop ? 'block' : 'none';
                if (!drop)
                    return;
                positionOverlay(marker, drop.target, 0);
                Object.assign(marker.style, {
                    transformOrigin: '0 0', width: `${width}px`, height: `${height}px`, border: 'none'
                });
                marker.style.setProperty(drop.position ? 'border-' + drop.marker : 'border', '3px solid currentColor');
            }, true);
            view.addEventListener('pointerup', event => {
                if (!drag || drag.id !== event.pointerId)
                    return;
                event.stopImmediatePropagation();
                const { source, moved, layout: startLayout } = drag;
                cancel();
                if (layout !== startLayout)
                    return;
                if (!moved)
                    return changeSelection(chart, source.node);
                const drop = destination(source, event);
                if (!drop || !source.parent)
                    return;
                const from = hitPath(source), to = hitPath(drop.target);
                const request = createTriggeredEvent('nodedrop.orgchart', {
                    ...dropSnapshots(source.node, source.parent.node, drop.target.node),
                    ...(drop.position ? { position: drop.position } : {})
                });
                request.delegateTarget = view;
                if (view.dispatchEvent(request) && chart.chart === view && layout === startLayout)
                    model.move(from, to, drop.position);
            }, true);
            for (const type of ['pointercancel', 'lostpointercapture']) {
                view.addEventListener(type, event => { if (drag?.id === event.pointerId)
                    cancel(); });
            }
            view.addEventListener('keydown', event => { if (event.key === 'Escape')
                cancel(); });
        }
        view.addEventListener('pointermove', event => {
            if (event.buttons)
                return;
            hover(hitAt(pointerPoint(event)));
        });
        view.addEventListener('pointerleave', () => hover());
        view.addEventListener('wheel', () => hover(), { passive: true });
        engine.on(ui.PointerEvent.TAP, event => {
            const hit = hitAt(unproject(event.getInnerPoint(layer)));
            hover(hit);
            changeSelection(chart, hit?.node);
        });
        function redraw(previous, anchorX = center(layout)) {
            const anchor = project(anchorX, 0);
            viewport.x += (previous.x - anchor.x) * viewport.scaleX;
            viewport.y += (previous.y - anchor.y) * viewport.scaleX;
            hover();
            layer.set(extent());
            layer.forceUpdate();
            if (options.minimap)
                chart.scheduleMinimapUpdate(true);
        }
        function stateById(id, relation) {
            const path = locate(id);
            const node = path[path.length - 1], parent = path[path.length - 2];
            const start = path.indexOf(layout.node);
            const states = layoutOnPath(path);
            function shown(end) {
                if (!options.visibleLevel || start < 0 || end < start)
                    return false;
                for (let i = start; i < end; i++) {
                    if (states[i].closed || hiddenPeers.has(path[i + 1]))
                        return false;
                }
                return true;
            }
            if (relation === 'parent')
                return { exist: !!parent, visible: shown(path.length - 2) };
            if (relation === 'siblings') {
                const peers = related(id, 'siblings');
                return { exist: !!peers.length, visible: !!peers.length && shown(path.length - 2) &&
                        !states[path.length - 2].closed && peers.every(peer => !hiddenPeers.has(peer)) };
            }
            const visible = shown(path.length - 1);
            if (relation === 'children') {
                const exist = !!node.children?.length;
                return { exist, visible: exist && visible && !states[path.length - 1].closed };
            }
            return { exist: true, visible };
        }
        function isolate(path) {
            for (let i = 1; i < path.length; i++)
                filterPeers(path[i - 1], path[i], true);
            isolated.splice(0, isolated.length, ...path);
        }
        function revealParent() {
            isolated.pop();
            if (isolated.length === 1)
                isolated.length = 0;
        }
        function setRelatedHidden(id, relation, hidden, direction) {
            const path = locate(id);
            const node = path[path.length - 1], parent = path[path.length - 2];
            if (!parent)
                return;
            const previous = project(center(layout), 0);
            if (relation === 'parent') {
                if (hidden) {
                    if (!stateById(id, 'self').visible || layout.node === node)
                        return;
                    isolate(path);
                }
                else {
                    if (layout.node !== node)
                        return;
                    revealParent();
                }
            }
            else {
                filterPeers(parent, node, hidden, direction);
                if (!hidden && layout.node === node)
                    revealParent();
            }
            layout = visibleLayout();
            redraw(previous);
        }
        function setClosed(node, hidden, compact) {
            collapsed.set(node, hidden);
            if (compact && hidden && !leafGroups.has(node)) {
                for (const child of childrenOfNode(node)) {
                    if (child.children?.length)
                        setClosed(child, true, true);
                }
            }
        }
        function setChildrenHidden(id, hidden) {
            const path = locate(id);
            const node = path[path.length - 1];
            if (!node.children?.length)
                return;
            const { closed, compact } = layoutOnPath(path)[path.length - 1];
            if (closed === hidden)
                return;
            setClosed(node, hidden, compact);
            const previous = project(center(layout), 0);
            layout = measure(layout.node, layout.level, layout.parent);
            redraw(previous);
        }
        function refresh(copies, removed, newRoot = false) {
            for (const [node, copy] of copies)
                visibility.transfer(node, copy);
            root = model.root();
            if (selected)
                selected = copies.get(selected) ?? selected;
            const previous = project(center(layout), 0);
            if (removed && isolated.includes(removed)) {
                const index = isolated.indexOf(removed);
                if (index > 0) {
                    const parent = isolated[index - 1];
                    childrenOfNode(parent).forEach(peer => hiddenPeers.delete(peer));
                    filtered.delete(parent);
                }
                isolated.length = index > 1 ? index : 0;
            }
            if (newRoot)
                isolated.length = 0;
            if (removed) {
                for (const parent of filtered) {
                    if (findDataLocation(removed, parent) || !childrenOfNode(parent).some(peer => hiddenPeers.has(peer)))
                        filtered.delete(parent);
                }
            }
            layout = visibleLayout();
            if (removed && selected && findDataLocation(removed, selected))
                selected = undefined;
            redraw(previous);
        }
        function toggle(control) {
            if (!hovered)
                return;
            const { node, closed, parent, x: hitX } = hovered;
            const previous = project(hitX, 0);
            const relation = control.classList.contains('topEdge') ? 'parent'
                : control.classList.contains('horizontalEdge') ? 'siblings' : 'children';
            const direction = relation === 'siblings' && options.toggleSiblingsResp
                ? control.classList.contains('leftEdge') ? 'left' : 'right' : undefined;
            const hiding = direction ? sideVisible(hovered, direction === 'left') : nodeState(relation).visible;
            if (hiding === undefined)
                return;
            if (relation === 'children')
                setClosed(node, !closed, !!hovered.compact);
            if (relation === 'siblings' && parent) {
                filterPeers(parent.node, node, hiding, direction);
            }
            if (relation === 'parent' && parent && hiding) {
                isolate(hitPath(hovered));
            }
            else if (relation !== 'children' && layout.node === node && !hiding)
                revealParent();
            layout = visibleLayout();
            // Keep the selected parent under the pointer when its subtree changes width.
            const point = findCenter(node);
            redraw(previous, point?.x);
            view.dispatchEvent(createTriggeredEvent((hiding ? 'hide-' : 'show-') + relation + '.orgchart', { node, data: snapshotOf(node) }));
        }
        controls.addEventListener('click', event => {
            if (isElementNode(event.target) && event.target !== controls)
                toggle(event.target);
        });
        controls.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                if (isHtmlElement(event.target))
                    event.target.click();
            }
        });
        const theme = new (getWindow().MutationObserver)(() => {
            layer.forceUpdate();
            if (options.minimap)
                chart.scheduleMinimapUpdate(true);
        });
        theme.observe(view.ownerDocument.documentElement, { attributes: true, attributeFilter: ['data-oc-theme'] });
        engine.once(ui.LeaferEvent.VIEW_READY, () => {
            if (!view.isConnected)
                return;
            options.initCompleted?.(view);
            view.dispatchEvent(createTriggeredEvent('init.orgchart'));
        });
        return { reset, capture, nodeState, setScale, configure, snapshot, refresh, stateById, setRelatedHidden, setChildrenHidden, get root() { return root; },
            menuTarget, minimapBounds, renderOverview, moveFromMinimap,
            validatePatch: template && ((id, draft) => {
                const path = locate(id);
                template(draft, path.length, path[path.length - 2]);
            }),
            selection: () => selected,
            select(data) {
                selected = data;
                layer.forceUpdate();
            },
            destroy: () => { theme.disconnect(); engine.destroy(); } };
    }
    function releaseChart(orgChart) {
        orgChart.rendererView?.destroy();
        orgChart.rendererView = undefined;
        orgChart.canvasTree = undefined;
        orgChart.disposeContextMenu?.();
        orgChart.disposeClipboard?.();
        orgChart.disposeClipboard = undefined;
        orgChart.disposeContextMenu = undefined;
        orgChart.graph?.dispose?.();
        orgChart.graph = undefined;
        orgChart.detachMinimap();
        if (!orgChart.chart) {
            return;
        }
        const initObserver = getState(orgChart.chart, 'initMutationObserver');
        if (initObserver) {
            initObserver.disconnect();
        }
        const transitions = getState(orgChart.chart, 'pendingTransitions');
        if (transitions) {
            transitions.forEach(function (cancel) { cancel(); });
        }
        orgChart.touchHandled = false;
        orgChart.touchTargetNode = null;
        if (orgChart.exportState) {
            orgChart.exportState.active = false;
            orgChart.exportState.mask.remove();
            orgChart.chartContainer?.classList.remove('canvasContainer');
            orgChart.exportState = null;
        }
        orgChart.chart.remove();
    }
    function isOptions(input) {
        return isPlainObject(input);
    }
    const OrgChart = function (...args) {
        if (!(this instanceof OrgChart)) {
            return Reflect.construct(OrgChart, args);
        }
        const [elem, opts] = args;
        if (isOptions(elem) && !opts) {
            this.opts = elem;
            this.chartContainer = getElement(elem.chartContainer || elem.container);
        }
        else {
            this.chartContainer = getElement(elem);
            this.opts = opts || {};
        }
        this.chart = null;
        this.exportButtonElement = null;
        this.defaultOptions = {
            'icons': {
                'theme': 'oci',
                'parentNode': 'oci-menu',
                'expandToUp': 'oci-chevron-up',
                'collapseToDown': 'oci-chevron-down',
                'collapseToLeft': 'oci-chevron-left',
                'expandToRight': 'oci-chevron-right',
                'backToCompact': 'oci-corner-top-left',
                'backToLoose': 'oci-corner-bottom-right',
                'collapsed': 'oci-plus-square',
                'expanded': 'oci-minus-square',
                'spinner': 'oci-spinner'
            },
            'nodeTitle': 'name',
            'nodeId': 'id',
            'toggleSiblingsResp': false,
            'visibleLevel': 999,
            'chartClass': '',
            'exportButton': false,
            'exportButtonName': 'Export',
            'exportFilename': 'OrgChart',
            'exportFileextension': 'png',
            'exportScale': 2,
            'draggable': false,
            'sortableSiblings': false,
            'direction': 't2b',
            'renderer': 'dom',
            'pan': false,
            'graphDraggable': false,
            'minimap': false,
            'zoom': false,
            'zoominLimit': 7,
            'zoomoutLimit': 0.5
        };
        if (this.chartContainer) {
            this.init();
        }
    };
    if (typeof exports === 'object') {
        Object.defineProperty(OrgChart, '__testing__', {
            value: {
                getState: getState,
                setState: setState
            }
        });
    }
    //
    const lifecycleMethods = {
        //
        init: function (opts) {
            const options = mergeChartOptions(this.defaultOptions, this.opts, opts);
            if (options.renderer !== 'dom' && options.renderer !== 'canvas')
                throw new RangeError('renderer must be dom or canvas');
            const graph = makeGraph(options.data, options);
            const normalizedData = options.renderer === 'canvas' && isListDatasource(options.data)
                ? this.buildJsonDS(options.data.firstElementChild) : normalizeDatasource(options.data, options.nodeId);
            const ui = options.renderer === 'canvas' ? canvasLibrary() : undefined;
            if (ui && (graph || !isPlainObject(normalizedData))) {
                throw new TypeError('Canvas requires a single tree');
            }
            if (ui) {
                if (!['t2b', 'b2t', 'l2r', 'r2l'].includes(options.direction))
                    throw new RangeError('Invalid Canvas direction');
                const unsupported = ['createNode', 'dropCriteria',
                    'graphDraggable', 'graphClipboard', 'edgeTypes']
                    .filter(key => options[key]);
                if (unsupported.length)
                    throw new TypeError('Unsupported Canvas options: ' + unsupported.join(', '));
            }
            const template = ui && isPlainObject(normalizedData) ? canvasTemplate(options, normalizedData) : undefined;
            // Canvas reads the caller's tree directly. The DOM builder annotates its own copy.
            const switching = this.tree && normalizedData === this.datasource && options.renderer !== this.options.renderer
                && options.visibleLevel === this.options.visibleLevel && options.nodeId === this.options.nodeId;
            const states = switching ? this.tree?.collapsed : undefined;
            const viewport = switching && this.chartContainer
                ? this.rendererView?.capture(this.chartContainer.getBoundingClientRect()) : undefined;
            if (viewport)
                viewport.scale = clampValue(viewport.scale, options.zoomoutLimit, options.zoominLimit);
            const reuseData = ui || (!this.canvasTree && normalizedData === this.datasource);
            const data = graph?.data ?? (reuseData ? normalizedData : cloneDatasource(normalizedData, states, viewport));
            options.data = data;
            this.opts = options;
            this.options = options;
            // build the org-chart
            const chartContainerElement = this.chartContainer;
            let chartElement;
            let rootElement;
            let rootNodesContainerElement;
            let rootHierarchyElement;
            releaseChart(this);
            this.graph = graph;
            this.tree = !graph && !Array.isArray(data) ? createTreeModel(this, states) : undefined;
            chartElement = getDocument().createElement('div');
            chartElement.className = 'orgchart' + (this.options.chartClass !== '' ? ' ' + this.options.chartClass : '') + (this.options.direction !== 't2b' ? ' ' + this.options.direction : '');
            setState(chartElement, 'options', this.options);
            this.chart = chartElement;
            this.nodeIndex = new WeakMap();
            this.touchHandled = false;
            this.touchMoved = false;
            this.touchTargetNode = null;
            if (ui && this.tree && chartContainerElement && !isListDatasource(data) && !Array.isArray(data)) {
                this.exportButtonElement?.remove();
                this.exportButtonElement = null;
                this.tree.replaceRoot(data);
                chartElement.classList.add('orgchart-canvas');
                Object.assign(chartElement.style, { display: 'block', width: '100%', height: '100%', minHeight: '0',
                    padding: '0', margin: '0', overflow: 'hidden', position: 'relative',
                    transform: options.direction === 't2b' ? '' : 'none', touchAction: 'none' });
                chartContainerElement.appendChild(chartElement);
                this.canvasTree = mountCanvasTree(this, chartElement, this.tree, options, ui, viewport, template);
                this.rendererView = this.canvasTree;
                if (options.contextMenu)
                    bindContextMenu(this, chartElement, chartContainerElement, options.contextMenu);
                if (options.minimap)
                    this.attachMinimap();
                if (options.exportButton)
                    this.attachExportButton();
                return this;
            }
            this.rendererView = domRenderer(this, chartElement);
            if (!graph)
                this.bindNodeEvents(chartElement);
            if (!graph && (this.options.draggable || this.options.sortableSiblings)) {
                this.bindDragDrop(chartElement);
            }
            chartElement.addEventListener('click', event => {
                const nativeEvent = nativeOf(event);
                const clickTargetElement = isElementNode(nativeEvent.target) ? nativeEvent.target : null;
                if (!clickTargetElement || !(typeof clickTargetElement.closest === 'function' && clickTargetElement.closest('.node'))) {
                    if (this.chart !== chartElement)
                        return;
                    if (this.tree)
                        changeSelection(this);
                    else
                        findAll(chartElement, '.node.focused').forEach(el => el.classList.remove('focused'));
                    const activeElement = getDocument().activeElement;
                    if (isHtmlElement(activeElement) && chartElement.contains(activeElement) && activeElement.closest('.node')) {
                        activeElement.blur();
                    }
                }
            });
            if (typeof getWindow().MutationObserver !== 'undefined') {
                this.triggerInitEvent();
            }
            const isListElementData = isListDatasource(data);
            const datasource = isListElementData ? this.buildJsonDS(data.firstElementChild) : data;
            if (!graph)
                prepareNodeData(datasource);
            this.datasource = datasource;
            setState(chartElement, 'datasource', datasource);
            this.options.data = datasource;
            this.opts.data = datasource;
            if (!graph) {
                rootNodesContainerElement = getDocument().createElement('ul');
                rootNodesContainerElement.className = 'nodes';
                chartElement.appendChild(rootNodesContainerElement);
                if (!isListElementData && Array.isArray(datasource)) {
                    rootElement = rootNodesContainerElement;
                }
                else {
                    rootHierarchyElement = getDocument().createElement('li');
                    rootHierarchyElement.className = 'hierarchy';
                    rootNodesContainerElement.appendChild(rootHierarchyElement);
                    rootElement = rootHierarchyElement;
                }
                this.buildHierarchy(rootElement, datasource);
            }
            if (chartContainerElement) {
                chartContainerElement.appendChild(chartElement);
            }
            if (graph)
                renderGraph(this, chartElement, graph);
            if (this.textLayer)
                chartElement.append(this.textLayer);
            if (graph && chartContainerElement && (options.graphClipboard ?? options.graphDraggable === true)) {
                bindClipboard(this, chartElement, chartContainerElement);
            }
            else
                this.clipboard = undefined;
            if (chartContainerElement && options.contextMenu)
                bindContextMenu(this, chartElement, chartContainerElement, options.contextMenu);
            // append the export button
            if (this.options.exportButton) {
                if (!this.exportButtonElement || !this.exportButtonElement.parentElement) {
                    this.attachExportButton();
                }
                else {
                    this.exportButtonElement.textContent = this.options.exportButtonName;
                }
            }
            else if (this.exportButtonElement) {
                this.exportButtonElement.remove();
                this.exportButtonElement = null;
            }
            if (this.options.pan) {
                this.bindPan();
            }
            if (this.options.zoom) {
                this.bindZoom();
            }
            if (viewport)
                restoreDomViewport(this, viewport);
            if (this.options.minimap) {
                this.attachMinimap();
            }
            return this;
        },
        resetView: function (fit = false) {
            if (!this.rendererView)
                throw new Error('resetView requires an initialized chart');
            this.rendererView.reset(fit);
        },
        resetCanvasView: function (fit = false) {
            if (!this.canvasTree)
                throw new Error('resetCanvasView requires the canvas renderer');
            this.resetView(fit);
        },
        destroy: function () {
            releaseChart(this);
            this.tree = undefined;
            this.textLayer = undefined;
            this.clipboard = undefined;
            if (this.exportButtonElement) {
                this.exportButtonElement.remove();
                this.exportButtonElement = null;
            }
            if (this.exportMaskElement) {
                this.exportMaskElement.remove();
                this.exportMaskElement = null;
            }
            if (this.downloadAnchorElement) {
                this.downloadAnchorElement.remove();
                this.downloadAnchorElement = null;
            }
            this.chart = null;
            this.nodeIndex = new WeakMap();
            return this;
        },
        handleCompactNodes: function () {
            const chartElement = this.chart;
            if (!chartElement) {
                return;
            }
            // caculate the compact nodes' level which is used to add different styles
            findAll(chartElement, '.node.compact').forEach(function (compactNodeEl) {
                let compactAncestorCount = 0;
                let currentAncestorElement = compactNodeEl.parentElement;
                while (currentAncestorElement) {
                    if (currentAncestorElement.classList && currentAncestorElement.classList.contains('compact')) {
                        compactAncestorCount += 1;
                    }
                    currentAncestorElement = currentAncestorElement.parentElement;
                }
                compactNodeEl.classList.add(compactAncestorCount % 2 === 0 ? 'even' : 'odd');
            }); // the following code snippets are kept only as a reminder for a future native-DOM approach
            // that would add direction arrows for the top compact node once the styles are corrected.
        },
        //
        triggerInitEvent: function () {
            const orgChart = this;
            const chartElement = this.chart;
            if (!chartElement || !this.chartContainer)
                return;
            const options = this.options;
            const MutationObserverCtor = getWindow().MutationObserver;
            const mo = new MutationObserverCtor(function (mutations) {
                mo.disconnect();
                setState(chartElement, 'initMutationObserver', null);
                initTime: for (let i = 0; i < mutations.length; i++) {
                    for (let j = 0; j < mutations[i].addedNodes.length; j++) {
                        if (mutations[i].addedNodes[j] === chartElement) {
                            orgChart.handleCompactNodes();
                            if (!chartElement.isConnected) {
                                break initTime;
                            }
                            if (options.initCompleted && typeof options.initCompleted === 'function') {
                                options.initCompleted(chartElement);
                            }
                            chartElement.dispatchEvent(createTriggeredEvent('init.orgchart'));
                            break initTime;
                        }
                    }
                }
            });
            setState(chartElement, 'initMutationObserver', mo);
            mo.observe(this.chartContainer, { childList: true });
        },
        triggerShowEvent: function (targetEl, rel) {
            if (targetEl && typeof targetEl.dispatchEvent === 'function') {
                const node = getState(targetEl, 'sourceData');
                targetEl.dispatchEvent(createTriggeredEvent('show-' + rel + '.orgchart', node ? { node, data: snapshotOf(node) } : undefined));
            }
        },
        triggerHideEvent: function (targetEl, rel) {
            if (targetEl && typeof targetEl.dispatchEvent === 'function') {
                const node = getState(targetEl, 'sourceData');
                targetEl.dispatchEvent(createTriggeredEvent('hide-' + rel + '.orgchart', node ? { node, data: snapshotOf(node) } : undefined));
            }
        },
        // add export button for orgchart
        attachExportButton: function () {
            const orgChart = this;
            const chartContainerElement = this.chartContainer;
            let exportButtonElement;
            if (!chartContainerElement || !chartContainerElement.parentElement) {
                return;
            }
            exportButtonElement = getDocument().createElement('button');
            exportButtonElement.className = 'oc-export-btn';
            exportButtonElement.textContent = this.options.exportButtonName;
            setState(exportButtonElement, 'orgChart', this);
            exportButtonElement.addEventListener('click', function (event) {
                event.preventDefault();
                const result = orgChart.export();
                if (result && typeof result.catch === 'function') {
                    result.catch(function () { });
                }
            });
            this.exportButtonElement = exportButtonElement;
            chartContainerElement.insertAdjacentElement('afterend', exportButtonElement);
        },
        setOptions: function (opts, val) {
            const overrides = typeof opts === 'string' ? { [opts]: val } : opts;
            if (!overrides || typeof overrides !== 'object') {
                return this;
            }
            const options = mergeChartOptions(this.defaultOptions, this.opts, this.options, overrides);
            const needsRebuild = Object.keys(overrides).some(function (key) {
                return !['pan', 'zoom', 'minimap', 'zoominLimit', 'zoomoutLimit', 'exportScale', 'exportFilename', 'exportFileextension'].includes(key);
            });
            if (needsRebuild) {
                return this.init(options);
            }
            this.opts = options;
            this.options = options;
            if (this.chart) {
                setState(this.chart, 'options', options);
            }
            this.rendererView?.configure(options, overrides);
            if (Object.prototype.hasOwnProperty.call(overrides, 'minimap')) {
                if (options.minimap) {
                    this.attachMinimap();
                }
                else {
                    this.detachMinimap();
                }
            }
            return this;
        },
    };
    // A minimum-size handle must still reach both ends of a very large tree.
    function minimapAxis(size, visible, scale) {
        const handle = Math.max(Math.min(size, visible) * scale, 12);
        const travel = Math.max(0, size * scale - handle);
        return { handle, travel, ratio: size > visible ? travel / (size - visible) : 0 };
    }
    const minimapMethods = {
        attachMinimap: function () {
            const orgChart = this;
            const chartContainerElement = this.chartContainer;
            const chartElement = this.chart;
            let minimapElement;
            let minimapStageElement;
            let minimapContentElement;
            let minimapViewportElement;
            let minimapWheelBoundHandler;
            let minimapPointerDownBoundHandler;
            let minimapViewportChangeBoundHandler;
            let minimapMutationObserver;
            let minimapResizeObserver;
            if (!chartContainerElement || !chartElement) {
                return;
            }
            this.detachMinimap();
            if (!getWindow().getComputedStyle(chartContainerElement).position || getWindow().getComputedStyle(chartContainerElement).position === 'static') {
                setState(chartContainerElement, 'minimapOriginalPosition', chartContainerElement.style.position || '');
                setState(chartContainerElement, 'minimapManagedPosition', true);
                chartContainerElement.style.position = 'relative';
            }
            minimapElement = getDocument().createElement('div');
            minimapElement.className = 'orgchart-minimap';
            minimapStageElement = getDocument().createElement('div');
            minimapStageElement.className = 'orgchart-minimap-stage';
            minimapContentElement = getDocument().createElement('div');
            minimapContentElement.className = 'orgchart-minimap-content';
            minimapViewportElement = getDocument().createElement('div');
            minimapViewportElement.className = 'orgchart-minimap-viewport';
            minimapStageElement.appendChild(minimapContentElement);
            minimapStageElement.appendChild(minimapViewportElement);
            minimapElement.appendChild(minimapStageElement);
            chartContainerElement.appendChild(minimapElement);
            minimapWheelBoundHandler = function (event) {
                orgChart.minimapWheelHandler(event);
            };
            minimapPointerDownBoundHandler = function (event) {
                orgChart.minimapStartHandler(event);
            };
            minimapViewportChangeBoundHandler = function () {
                orgChart.scheduleMinimapUpdate();
            };
            minimapElement.addEventListener('wheel', minimapWheelBoundHandler, { passive: false });
            minimapViewportElement.addEventListener('mousedown', minimapPointerDownBoundHandler);
            chartContainerElement.addEventListener('scroll', minimapViewportChangeBoundHandler);
            getWindow().addEventListener('resize', minimapViewportChangeBoundHandler);
            if (!this.canvasTree && typeof getWindow().MutationObserver !== 'undefined') {
                minimapMutationObserver = new (getWindow().MutationObserver)(function (mutations) {
                    const controlsSelector = '.edge, .toggleBtn, .backToCompactSymbol, .backToLooseSymbol';
                    const needsRefresh = mutations.some(function (mutation) {
                        if (mutation.type === 'childList') {
                            return Array.from(mutation.addedNodes).concat(Array.from(mutation.removedNodes)).some(function (node) {
                                return !isElementNode(node) || !node.matches(controlsSelector);
                            });
                        }
                        if (!isElementNode(mutation.target) || mutation.target.matches(controlsSelector)) {
                            return false;
                        }
                        const layoutClasses = function (value) {
                            return (value || '').split(/\s+/).filter(function (className) {
                                return className && !['controls-active', 'focused', 'allowedDrop', 'currentDropTarget'].includes(className);
                            }).sort().join(' ');
                        };
                        return layoutClasses(mutation.oldValue) !== layoutClasses(mutation.target.getAttribute('class'));
                    });
                    if (needsRefresh) {
                        orgChart.scheduleMinimapUpdate(true);
                    }
                });
                minimapMutationObserver.observe(chartElement, {
                    childList: true,
                    subtree: true,
                    attributes: true,
                    attributeOldValue: true,
                    attributeFilter: ['class']
                });
            }
            if (typeof getWindow().ResizeObserver !== 'undefined') {
                minimapResizeObserver = new (getWindow().ResizeObserver)(function () {
                    orgChart.scheduleMinimapUpdate(true);
                });
                minimapResizeObserver.observe(chartContainerElement);
                minimapResizeObserver.observe(chartElement);
            }
            setState(chartElement, 'minimapElement', minimapElement);
            setState(chartElement, 'minimapStageElement', minimapStageElement);
            setState(chartElement, 'minimapContentElement', minimapContentElement);
            setState(chartElement, 'minimapViewportElement', minimapViewportElement);
            setState(chartElement, 'minimapWheelBoundHandler', minimapWheelBoundHandler);
            setState(chartElement, 'minimapPointerDownBoundHandler', minimapPointerDownBoundHandler);
            setState(chartElement, 'minimapViewportChangeBoundHandler', minimapViewportChangeBoundHandler);
            setState(chartElement, 'minimapMutationObserver', minimapMutationObserver || null);
            setState(chartElement, 'minimapResizeObserver', minimapResizeObserver || null);
            this.updateMinimap(true);
        },
        detachMinimap: function () {
            const chartContainerElement = this.chartContainer;
            const chartElement = this.chart;
            let minimapElement;
            let minimapViewportElement;
            let minimapWheelBoundHandler;
            let minimapPointerDownBoundHandler;
            let minimapMoveBoundHandler;
            let minimapEndBoundHandler;
            let minimapMutationObserver;
            let minimapViewportChangeBoundHandler;
            let minimapResizeObserver;
            if (chartElement) {
                const frame = getState(chartElement, 'minimapFrame');
                if (frame !== null && frame !== undefined) {
                    if (getWindow().cancelAnimationFrame) {
                        getWindow().cancelAnimationFrame(frame);
                    }
                    else {
                        getWindow().clearTimeout(frame);
                    }
                    setState(chartElement, 'minimapFrame', null);
                }
                minimapElement = getState(chartElement, 'minimapElement');
                minimapViewportElement = getState(chartElement, 'minimapViewportElement');
                minimapWheelBoundHandler = getState(chartElement, 'minimapWheelBoundHandler');
                minimapPointerDownBoundHandler = getState(chartElement, 'minimapPointerDownBoundHandler');
                minimapMoveBoundHandler = getState(chartElement, 'minimapMoveBoundHandler');
                minimapEndBoundHandler = getState(chartElement, 'minimapEndBoundHandler');
                minimapMutationObserver = getState(chartElement, 'minimapMutationObserver');
                minimapViewportChangeBoundHandler = getState(chartElement, 'minimapViewportChangeBoundHandler');
                minimapResizeObserver = getState(chartElement, 'minimapResizeObserver');
                if (minimapElement && minimapWheelBoundHandler) {
                    minimapElement.removeEventListener('wheel', minimapWheelBoundHandler);
                }
                if (minimapViewportElement && minimapPointerDownBoundHandler) {
                    minimapViewportElement.removeEventListener('mousedown', minimapPointerDownBoundHandler);
                }
                if (minimapMoveBoundHandler) {
                    getDocument().removeEventListener('mousemove', minimapMoveBoundHandler);
                }
                if (minimapEndBoundHandler) {
                    getDocument().removeEventListener('mouseup', minimapEndBoundHandler);
                }
                if (minimapMutationObserver) {
                    minimapMutationObserver.disconnect();
                }
                if (minimapViewportChangeBoundHandler) {
                    chartContainerElement?.removeEventListener('scroll', minimapViewportChangeBoundHandler);
                    getWindow().removeEventListener('resize', minimapViewportChangeBoundHandler);
                }
                if (minimapResizeObserver) {
                    minimapResizeObserver.disconnect();
                }
                if (minimapElement && minimapElement.parentElement) {
                    minimapElement.remove();
                }
                [
                    'minimapElement',
                    'minimapStageElement',
                    'minimapContentElement',
                    'minimapViewportElement',
                    'minimapWheelBoundHandler',
                    'minimapPointerDownBoundHandler',
                    'minimapMoveBoundHandler',
                    'minimapEndBoundHandler',
                    'minimapMutationObserver',
                    'minimapViewportChangeBoundHandler',
                    'minimapResizeObserver',
                    'minimapDragState',
                    'minimapScale',
                    'minimapOffsetX',
                    'minimapOffsetY',
                    'minimapContentWidth',
                    'minimapContentHeight'
                ].forEach(function (key) {
                    setState(chartElement, key, null);
                });
            }
            if (chartContainerElement && getState(chartContainerElement, 'minimapManagedPosition')) {
                chartContainerElement.style.position = getState(chartContainerElement, 'minimapOriginalPosition') || '';
                setState(chartContainerElement, 'minimapManagedPosition', null);
                setState(chartContainerElement, 'minimapOriginalPosition', null);
            }
        },
        minimapWheelHandler: function (event) {
            const chartContainerElement = this.chartContainer;
            if (!this.chart || !chartContainerElement) {
                return;
            }
            if (typeof event.preventDefault === 'function') {
                event.preventDefault();
            }
            if (typeof event.stopPropagation === 'function') {
                event.stopPropagation();
            }
            this.setChartScale(this.chart, wheelScale(event), {
                x: chartContainerElement.getBoundingClientRect().left + (chartContainerElement.clientWidth / 2),
                y: chartContainerElement.getBoundingClientRect().top + (chartContainerElement.clientHeight / 2)
            });
        },
        minimapStartHandler: function (event) {
            const chartElement = this.chart;
            const minimapViewportElement = chartElement ? getState(chartElement, 'minimapViewportElement') : null;
            const minimapMoveBoundHandler = this.minimapMoveHandler.bind(this);
            const minimapEndBoundHandler = this.minimapEndHandler.bind(this);
            const viewportRect = minimapViewportElement ? minimapViewportElement.getBoundingClientRect() : null;
            if (!chartElement || !minimapViewportElement || !viewportRect) {
                return;
            }
            if (typeof event.preventDefault === 'function') {
                event.preventDefault();
            }
            setState(chartElement, 'minimapDragState', {
                startClientX: event.clientX,
                startClientY: event.clientY,
                startLeft: viewportRect.left,
                startTop: viewportRect.top,
                viewportWidth: viewportRect.width,
                viewportHeight: viewportRect.height
            });
            setState(chartElement, 'minimapMoveBoundHandler', minimapMoveBoundHandler);
            setState(chartElement, 'minimapEndBoundHandler', minimapEndBoundHandler);
            getDocument().addEventListener('mousemove', minimapMoveBoundHandler);
            getDocument().addEventListener('mouseup', minimapEndBoundHandler);
        },
        minimapMoveHandler: function (event) {
            const chartElement = this.chart;
            const dragState = chartElement ? getState(chartElement, 'minimapDragState') : null;
            const minimapStageElement = chartElement ? getState(chartElement, 'minimapStageElement') : null;
            let stageRect;
            if (!chartElement || !dragState || !minimapStageElement) {
                return;
            }
            stageRect = minimapStageElement.getBoundingClientRect();
            this.moveChartFromMinimap(dragState.startLeft + (event.clientX - dragState.startClientX) - stageRect.left, dragState.startTop + (event.clientY - dragState.startClientY) - stageRect.top, dragState.viewportWidth, dragState.viewportHeight);
        },
        minimapEndHandler: function () {
            const chartElement = this.chart;
            if (!chartElement)
                return;
            const minimapMoveBoundHandler = chartElement ? getState(chartElement, 'minimapMoveBoundHandler') : null;
            const minimapEndBoundHandler = chartElement ? getState(chartElement, 'minimapEndBoundHandler') : null;
            if (minimapMoveBoundHandler) {
                getDocument().removeEventListener('mousemove', minimapMoveBoundHandler);
                setState(chartElement, 'minimapMoveBoundHandler', null);
            }
            if (minimapEndBoundHandler) {
                getDocument().removeEventListener('mouseup', minimapEndBoundHandler);
                setState(chartElement, 'minimapEndBoundHandler', null);
            }
            if (chartElement) {
                setState(chartElement, 'minimapDragState', null);
            }
        },
        moveChartFromMinimap: function (stageLeft, stageTop, viewportWidth, viewportHeight) {
            const chartElement = this.chart;
            const chartContainerElement = this.chartContainer;
            const minimapStageElement = chartElement ? getState(chartElement, 'minimapStageElement') : null;
            const minimapScale = chartElement ? getState(chartElement, 'minimapScale') : null;
            const minimapOffsetX = chartElement ? getState(chartElement, 'minimapOffsetX') : 0;
            const minimapOffsetY = chartElement ? getState(chartElement, 'minimapOffsetY') : 0;
            const minimapContentWidth = chartElement ? getState(chartElement, 'minimapContentWidth') : 0;
            const minimapContentHeight = chartElement ? getState(chartElement, 'minimapContentHeight') : 0;
            const chartRect = chartElement ? chartElement.getBoundingClientRect() : null;
            const containerRect = chartContainerElement ? chartContainerElement.getBoundingClientRect() : null;
            let localViewportWidth;
            let localViewportHeight;
            let localLeft;
            let localTop;
            let transformedRect;
            if (!chartElement || !chartContainerElement || !minimapStageElement || !minimapScale || !chartRect || !containerRect) {
                return;
            }
            if (this.canvasTree) {
                this.canvasTree.moveFromMinimap(stageLeft - minimapOffsetX, stageTop - minimapOffsetY, minimapScale);
                return;
            }
            const chartTransform = getChartTransform(chartElement);
            localViewportWidth = viewportWidth / minimapScale;
            localViewportHeight = viewportHeight / minimapScale;
            localLeft = clampValue((stageLeft - minimapOffsetX) / minimapScale, 0, Math.max(minimapContentWidth - localViewportWidth, 0));
            localTop = clampValue((stageTop - minimapOffsetY) / minimapScale, 0, Math.max(minimapContentHeight - localViewportHeight, 0));
            applyChartTransform(chartElement, chartTransform, chartTransform.scale, chartTransform.translateX, chartTransform.translateY);
            transformedRect = chartElement.getBoundingClientRect();
            applyChartTransform(chartElement, chartTransform, chartTransform.scale, chartTransform.translateX + containerRect.left - (localLeft * chartTransform.scale) - transformedRect.left, chartTransform.translateY + containerRect.top - (localTop * chartTransform.scale) - transformedRect.top);
            this.scheduleMinimapUpdate();
        },
        scheduleMinimapUpdate: function (forceRefresh) {
            const chart = this.chart;
            if (!chart || !this.options.minimap || !getState(chart, 'minimapElement')) {
                return;
            }
            setState(chart, 'minimapNeedsRefresh', !!forceRefresh || !!getState(chart, 'minimapNeedsRefresh'));
            if (getState(chart, 'minimapFrame') !== null && getState(chart, 'minimapFrame') !== undefined) {
                return;
            }
            const schedule = getWindow().requestAnimationFrame
                ? getWindow().requestAnimationFrame.bind(getWindow())
                : function (callback) { return getWindow().setTimeout(callback, 0); };
            setState(chart, 'minimapFrame', schedule(function () {
                setState(chart, 'minimapFrame', null);
                const refresh = getState(chart, 'minimapNeedsRefresh');
                setState(chart, 'minimapNeedsRefresh', false);
                if (this.chart === chart && this.options.minimap) {
                    this.updateMinimap(refresh);
                }
            }.bind(this)));
        },
        updateMinimap: function (forceRefresh) {
            const chartElement = this.chart;
            const chartContainerElement = this.chartContainer;
            if (!this.options || !this.options.minimap || !chartElement || !chartContainerElement
                || !getState(chartElement, 'minimapElement')) {
                return;
            }
            const minimapStageElement = chartElement ? getState(chartElement, 'minimapStageElement') : null;
            const minimapContentElement = chartElement ? getState(chartElement, 'minimapContentElement') : null;
            const minimapViewportElement = chartElement ? getState(chartElement, 'minimapViewportElement') : null;
            const canvasBounds = this.canvasTree?.minimapBounds();
            const chartTransform = canvasBounds ?? getChartTransform(chartElement);
            const chartRect = chartElement.getBoundingClientRect();
            const containerRect = chartContainerElement ? chartContainerElement.getBoundingClientRect() : null;
            let contentWidth;
            let contentHeight;
            let stageWidth;
            let stageHeight;
            let minimapScale;
            let minimapOffsetX;
            let minimapOffsetY;
            let viewportLeft;
            let viewportTop;
            let viewportWidth;
            let viewportHeight;
            if (!this.options || !this.options.minimap || !chartElement || !chartContainerElement || !minimapStageElement || !minimapContentElement || !minimapViewportElement || !chartRect || !containerRect) {
                return;
            }
            contentWidth = canvasBounds ? canvasBounds.width : chartTransform.scale !== 0 && chartRect.width
                ? chartRect.width / chartTransform.scale
                : (chartElement.scrollWidth || chartElement.offsetWidth || 1);
            contentHeight = canvasBounds ? canvasBounds.height : chartTransform.scale !== 0 && chartRect.height
                ? chartRect.height / chartTransform.scale
                : (chartElement.scrollHeight || chartElement.offsetHeight || 1);
            stageWidth = minimapStageElement.clientWidth || 180;
            stageHeight = minimapStageElement.clientHeight || 120;
            minimapScale = Math.min(stageWidth / Math.max(contentWidth, 1), stageHeight / Math.max(contentHeight, 1));
            minimapOffsetX = (stageWidth - (contentWidth * minimapScale)) / 2;
            minimapOffsetY = (stageHeight - (contentHeight * minimapScale)) / 2;
            if (forceRefresh || !minimapContentElement.firstElementChild) {
                if (this.canvasTree)
                    this.canvasTree.renderOverview(minimapContentElement, minimapScale);
                else
                    renderMinimapNodes(chartElement, minimapContentElement, chartRect, chartTransform.scale || 1);
            }
            const minimapElement = getState(chartElement, 'minimapElement');
            minimapElement.style.transform = 'translate(' + chartContainerElement.scrollLeft + 'px, ' + chartContainerElement.scrollTop + 'px)';
            const contentScale = canvasBounds ? minimapScale : 1;
            minimapContentElement.style.width = contentWidth * contentScale + 'px';
            minimapContentElement.style.height = contentHeight * contentScale + 'px';
            minimapContentElement.style.transformOrigin = '0 0';
            minimapContentElement.style.transform = 'translate(' + minimapOffsetX + 'px, ' + minimapOffsetY + 'px) scale(' + (minimapScale / contentScale) + ')';
            if (canvasBounds) {
                const x = minimapAxis(contentWidth, chartElement.clientWidth / canvasBounds.scale, minimapScale);
                const y = minimapAxis(contentHeight, chartElement.clientHeight / canvasBounds.scale, minimapScale);
                viewportLeft = clampValue((chartRect.left - canvasBounds.left) / canvasBounds.scale * x.ratio, 0, x.travel);
                viewportTop = clampValue((chartRect.top - canvasBounds.top) / canvasBounds.scale * y.ratio, 0, y.travel);
                viewportWidth = x.handle;
                viewportHeight = y.handle;
            }
            else {
                viewportLeft = clampValue((containerRect.left - chartRect.left) / chartTransform.scale, 0, contentWidth) * minimapScale;
                viewportTop = clampValue((containerRect.top - chartRect.top) / chartTransform.scale, 0, contentHeight) * minimapScale;
                viewportWidth = Math.max(Math.min(contentWidth, containerRect.width / chartTransform.scale) * minimapScale, 12);
                viewportHeight = Math.max(Math.min(contentHeight, containerRect.height / chartTransform.scale) * minimapScale, 12);
            }
            minimapViewportElement.style.width = viewportWidth + 'px';
            minimapViewportElement.style.height = viewportHeight + 'px';
            minimapViewportElement.style.transform = 'translate(' + (minimapOffsetX + viewportLeft) + 'px, ' + (minimapOffsetY + viewportTop) + 'px)';
            setState(chartElement, 'minimapScale', minimapScale);
            setState(chartElement, 'minimapOffsetX', minimapOffsetX);
            setState(chartElement, 'minimapOffsetY', minimapOffsetY);
            setState(chartElement, 'minimapContentWidth', contentWidth);
            setState(chartElement, 'minimapContentHeight', contentHeight);
        },
        //
    };
    const viewportMethods = {
        panStartHandler: function (e) {
            const orgChart = this;
            const nativeEvent = nativeOf(e);
            if ('button' in nativeEvent && nativeEvent.button === 2)
                return;
            const chartElement = getElement(e.chart || nativeEvent.currentTarget);
            const targetElement = isElementNode(nativeEvent.target) ? nativeEvent.target : null;
            if (!chartElement) {
                return;
            }
            this.panEndHandler({ chart: chartElement });
            if ((targetElement && typeof targetElement.closest === 'function' && targetElement.closest('.node, .oc-text-box')) || ('touches' in nativeEvent && nativeEvent.touches.length > 1)) {
                setState(chartElement, 'panning', false);
                return;
            }
            else {
                chartElement.style.cursor = 'move';
                setState(chartElement, 'panning', true);
            }
            const chartTransform = getChartTransform(chartElement);
            const point = 'targetTouches' in nativeEvent ? nativeEvent.targetTouches[0] : nativeEvent;
            const startX = typeof point.pageX === 'number' ? point.pageX : point.clientX;
            const startY = typeof point.pageY === 'number' ? point.pageY : point.clientY;
            const beforeRect = chartElement.getBoundingClientRect();
            applyChartTransform(chartElement, chartTransform, chartTransform.scale, chartTransform.translateX, chartTransform.translateY);
            const afterRect = chartElement.getBoundingClientRect();
            chartTransform.translateX += beforeRect.left - afterRect.left;
            chartTransform.translateY += beforeRect.top - afterRect.top;
            applyChartTransform(chartElement, chartTransform, chartTransform.scale, chartTransform.translateX, chartTransform.translateY);
            const panMoveHandler = function (event) {
                if (!getState(chartElement, 'panning') || ('targetTouches' in event && event.targetTouches.length !== 1)) {
                    return;
                }
                const currentPoint = 'targetTouches' in event ? event.targetTouches[0] : event;
                const currentX = typeof currentPoint.pageX === 'number' ? currentPoint.pageX : currentPoint.clientX;
                const currentY = typeof currentPoint.pageY === 'number' ? currentPoint.pageY : currentPoint.clientY;
                applyChartTransform(chartElement, chartTransform, chartTransform.scale, chartTransform.translateX + currentX - startX, chartTransform.translateY + currentY - startY);
                orgChart.scheduleMinimapUpdate();
            };
            setState(chartElement, 'panMoveHandler', panMoveHandler);
            chartElement.addEventListener('mousemove', panMoveHandler);
            chartElement.addEventListener('touchmove', panMoveHandler);
        },
        //
        panEndHandler: function (e) {
            const nativeEvent = e.originalEvent || e;
            const chartElement = getElement(e.chart || nativeEvent.chart || nativeEvent.currentTarget);
            let panMoveHandler;
            if (!chartElement) {
                return;
            }
            if (getState(chartElement, 'panning') || getState(chartElement, 'panMoveHandler')) {
                panMoveHandler = getState(chartElement, 'panMoveHandler');
                setState(chartElement, 'panning', false);
                chartElement.style.cursor = 'default';
                if (panMoveHandler) {
                    chartElement.removeEventListener('mousemove', panMoveHandler);
                    chartElement.removeEventListener('touchmove', panMoveHandler);
                    setState(chartElement, 'panMoveHandler', null);
                }
            }
        },
        //
        bindPan: function () {
            const orgChart = this;
            const chartContainerElement = this.chartContainer;
            const chartElement = this.chart;
            let panStartBoundHandler;
            let panEndBoundHandler;
            if (!chartContainerElement || !chartElement) {
                return;
            }
            this.unbindPan();
            setState(chartElement, 'panOriginalOverflow', chartContainerElement.style.overflow);
            setState(chartElement, 'panManagedOverflow', true);
            chartContainerElement.style.overflow = 'hidden';
            panStartBoundHandler = function (event) {
                orgChart.panStartHandler({
                    chart: chartElement,
                    originalEvent: event
                });
            };
            panEndBoundHandler = function () {
                orgChart.panEndHandler({
                    chart: chartElement
                });
            };
            setState(chartElement, 'panStartBoundHandler', panStartBoundHandler);
            setState(chartElement, 'panEndBoundHandler', panEndBoundHandler);
            chartElement.addEventListener('mousedown', panStartBoundHandler);
            chartElement.addEventListener('touchstart', panStartBoundHandler);
            getDocument().addEventListener('mouseup', panEndBoundHandler);
            getDocument().addEventListener('touchend', panEndBoundHandler);
            getDocument().addEventListener('touchcancel', panEndBoundHandler);
        },
        //
        unbindPan: function () {
            const chartContainerElement = this.chartContainer;
            const chartElement = this.chart;
            let panStartBoundHandler;
            let panEndBoundHandler;
            if (!chartContainerElement || !chartElement) {
                return;
            }
            if (getState(chartElement, 'panManagedOverflow')) {
                chartContainerElement.style.overflow = getState(chartElement, 'panOriginalOverflow') || '';
                setState(chartElement, 'panManagedOverflow', false);
            }
            panStartBoundHandler = getState(chartElement, 'panStartBoundHandler');
            panEndBoundHandler = getState(chartElement, 'panEndBoundHandler');
            if (panStartBoundHandler) {
                chartElement.removeEventListener('mousedown', panStartBoundHandler);
                chartElement.removeEventListener('touchstart', panStartBoundHandler);
                setState(chartElement, 'panStartBoundHandler', null);
            }
            if (panEndBoundHandler) {
                getDocument().removeEventListener('mouseup', panEndBoundHandler);
                getDocument().removeEventListener('touchend', panEndBoundHandler);
                getDocument().removeEventListener('touchcancel', panEndBoundHandler);
                setState(chartElement, 'panEndBoundHandler', null);
            }
        },
        //
        zoomWheelHandler: function (e) {
            const nativeEvent = nativeOf(e);
            const orgChart = e.orgChart;
            const chartContainerElement = orgChart ? orgChart.chartContainer : null;
            const chartContainerRect = chartContainerElement && typeof chartContainerElement.getBoundingClientRect === 'function'
                ? chartContainerElement.getBoundingClientRect()
                : null;
            const hasPointerPosition = nativeEvent && typeof nativeEvent.clientX === 'number' && typeof nativeEvent.clientY === 'number';
            let zoomAnchor = null;
            if (!orgChart || !orgChart.chart || !chartContainerElement) {
                return;
            }
            if (chartContainerRect && hasPointerPosition) {
                if (nativeEvent.clientX < chartContainerRect.left || nativeEvent.clientX > chartContainerRect.right
                    || nativeEvent.clientY < chartContainerRect.top || nativeEvent.clientY > chartContainerRect.bottom) {
                    return;
                }
                zoomAnchor = {
                    x: nativeEvent.clientX,
                    y: nativeEvent.clientY
                };
            }
            if (nativeEvent && typeof nativeEvent.preventDefault === 'function') {
                nativeEvent.preventDefault();
            }
            const newScale = wheelScale(nativeEvent);
            orgChart.setChartScale(orgChart.chart, newScale, zoomAnchor ?? undefined);
        },
        //
        zoomStartHandler: function (e) {
            let orgChart;
            let chartElement;
            let dist;
            let pinchCenter;
            const nativeEvent = nativeOf(e);
            if (nativeEvent.touches && nativeEvent.touches.length === 2) {
                orgChart = e.orgChart;
                chartElement = orgChart.chart;
                if (!chartElement) {
                    return;
                }
                setState(chartElement, 'pinching', true);
                dist = orgChart.getPinchDist(nativeEvent);
                pinchCenter = orgChart.getPinchCenter(nativeEvent);
                setState(chartElement, 'pinchDistStart', dist);
                setState(chartElement, 'pinchDistEnd', dist);
                setState(chartElement, 'pinchCenterStart', pinchCenter);
                setState(chartElement, 'pinchCenterEnd', pinchCenter);
            }
        },
        zoomingHandler: function (e) {
            const nativeEvent = nativeOf(e);
            const orgChart = e.orgChart;
            const chartElement = orgChart.chart;
            let dist;
            let pinchCenter;
            if (chartElement && getState(chartElement, 'pinching') && nativeEvent.touches && nativeEvent.touches.length === 2) {
                dist = orgChart.getPinchDist(nativeEvent);
                pinchCenter = orgChart.getPinchCenter(nativeEvent);
                setState(chartElement, 'pinchDistEnd', dist);
                setState(chartElement, 'pinchCenterEnd', pinchCenter);
            }
        },
        zoomEndHandler: function (e) {
            const orgChart = e.orgChart;
            const chartElement = orgChart.chart;
            let diff;
            let pinchCenter;
            if (chartElement && getState(chartElement, 'pinching')) {
                setState(chartElement, 'pinching', false);
                diff = getState(chartElement, 'pinchDistEnd') - getState(chartElement, 'pinchDistStart');
                pinchCenter = getState(chartElement, 'pinchCenterEnd') || getState(chartElement, 'pinchCenterStart') || null;
                if (diff > 0) {
                    orgChart.setChartScale(orgChart.chart, 1.2, pinchCenter);
                }
                else if (diff < 0) {
                    orgChart.setChartScale(orgChart.chart, 0.8, pinchCenter);
                }
            }
        },
        //
        bindZoom: function () {
            const orgChart = this;
            const chartContainerElement = this.chartContainer;
            const chartElement = this.chart;
            let zoomWheelBoundHandler;
            let zoomStartBoundHandler;
            let zoomingBoundHandler;
            let zoomEndBoundHandler;
            if (!chartContainerElement || !chartElement) {
                return;
            }
            this.unbindZoom();
            zoomWheelBoundHandler = function (event) {
                orgChart.zoomWheelHandler({
                    orgChart: orgChart,
                    originalEvent: event
                });
            };
            zoomStartBoundHandler = function (event) {
                orgChart.zoomStartHandler({
                    orgChart: orgChart,
                    originalEvent: event
                });
            };
            zoomingBoundHandler = function (event) {
                orgChart.zoomingHandler({
                    orgChart: orgChart,
                    originalEvent: event
                });
            };
            zoomEndBoundHandler = function () {
                orgChart.zoomEndHandler({
                    orgChart: orgChart
                });
            };
            setState(chartElement, 'zoomWheelBoundHandler', zoomWheelBoundHandler);
            setState(chartElement, 'zoomStartBoundHandler', zoomStartBoundHandler);
            setState(chartElement, 'zoomingBoundHandler', zoomingBoundHandler);
            setState(chartElement, 'zoomEndBoundHandler', zoomEndBoundHandler);
            chartContainerElement.addEventListener('wheel', zoomWheelBoundHandler);
            chartContainerElement.addEventListener('touchstart', zoomStartBoundHandler);
            getDocument().addEventListener('touchmove', zoomingBoundHandler);
            getDocument().addEventListener('touchend', zoomEndBoundHandler);
        },
        unbindZoom: function () {
            const chartContainerElement = this.chartContainer;
            const chartElement = this.chart;
            let zoomWheelBoundHandler;
            let zoomStartBoundHandler;
            let zoomingBoundHandler;
            let zoomEndBoundHandler;
            if (!chartContainerElement || !chartElement) {
                return;
            }
            zoomWheelBoundHandler = getState(chartElement, 'zoomWheelBoundHandler');
            zoomStartBoundHandler = getState(chartElement, 'zoomStartBoundHandler');
            zoomingBoundHandler = getState(chartElement, 'zoomingBoundHandler');
            zoomEndBoundHandler = getState(chartElement, 'zoomEndBoundHandler');
            if (zoomWheelBoundHandler) {
                chartContainerElement.removeEventListener('wheel', zoomWheelBoundHandler);
                setState(chartElement, 'zoomWheelBoundHandler', null);
            }
            if (zoomStartBoundHandler) {
                chartContainerElement.removeEventListener('touchstart', zoomStartBoundHandler);
                setState(chartElement, 'zoomStartBoundHandler', null);
            }
            if (zoomingBoundHandler) {
                getDocument().removeEventListener('touchmove', zoomingBoundHandler);
                setState(chartElement, 'zoomingBoundHandler', null);
            }
            if (zoomEndBoundHandler) {
                getDocument().removeEventListener('touchend', zoomEndBoundHandler);
                setState(chartElement, 'zoomEndBoundHandler', null);
            }
        },
        //
        getPinchDist: function (e) {
            const nativeEvent = nativeOf(e);
            return Math.sqrt((nativeEvent.touches[0].clientX - nativeEvent.touches[1].clientX) * (nativeEvent.touches[0].clientX - nativeEvent.touches[1].clientX) +
                (nativeEvent.touches[0].clientY - nativeEvent.touches[1].clientY) * (nativeEvent.touches[0].clientY - nativeEvent.touches[1].clientY));
        },
        getPinchCenter: function (e) {
            const nativeEvent = nativeOf(e);
            return {
                x: (nativeEvent.touches[0].clientX + nativeEvent.touches[1].clientX) / 2,
                y: (nativeEvent.touches[0].clientY + nativeEvent.touches[1].clientY) / 2
            };
        },
        //
        setChartScale: function (chartEl, newScale, zoomAnchor) {
            const chartElement = getElement(chartEl);
            if (!chartElement || !Number.isFinite(newScale) || newScale <= 0)
                return;
            if (chartElement === this.chart && this.rendererView)
                this.rendererView.setScale(newScale, zoomAnchor);
            else
                scaleDomChart(this, chartElement, newScale, zoomAnchor);
        },
        //
    };
    function scaleDomChart(chart, element, factor, anchor) {
        const opts = getState(element, 'options');
        const transform = getChartTransform(element);
        const scale = clampValue(transform.scale * factor, opts.zoomoutLimit, opts.zoominLimit);
        if (scale === transform.scale)
            return;
        let { translateX, translateY } = transform;
        const before = element.getBoundingClientRect?.();
        const container = !anchor && chart.chartContainer?.getBoundingClientRect?.();
        if (container)
            anchor = { x: container.left + container.width / 2, y: container.top + container.height / 2 };
        applyChartTransform(element, transform, scale, translateX, translateY);
        if (anchor && before && typeof anchor.x === 'number' && typeof anchor.y === 'number' && transform.scale !== 0) {
            const ratio = scale / transform.scale;
            const after = element.getBoundingClientRect();
            translateX += anchor.x + (before.left - anchor.x) * ratio - after.left;
            translateY += anchor.y + (before.top - anchor.y) * ratio - after.top;
            applyChartTransform(element, transform, scale, translateX, translateY);
        }
        chart.scheduleMinimapUpdate();
    }
    function boundedExportScale(width, height, requested) {
        return Math.min(Number.isFinite(requested) && requested > 0 ? requested : 1, 16384 / Math.max(width, height), Math.sqrt(16777216 / (width * height)));
    }
    const missingId = 'Error: All nodes of orghcart to be exported must have data-id attribute!';
    // Walk the source, not the viewport. Flat exports must not allocate a second million-node hierarchy.
    function canvasData(root, key, includeData, rows) {
        function visit(node, level, parent, vertical) {
            const id = node[key];
            if ((typeof id !== 'number' && typeof id !== 'string') || id === '')
                return null;
            const record = { id: String(id) };
            if (includeData) {
                const { children, ...fields } = node;
                Object.assign(record, fields);
                if (vertical)
                    record.vertical = true;
                if (!rows) {
                    record.level = level;
                    if (parent !== null)
                        record.parentId = parent;
                }
            }
            if (rows) {
                delete record.level;
                delete record.parentId;
                rows.push(Object.assign(record, { parent_id: parent }));
            }
            if (node.children?.length) {
                if (isFamilySource(node.children))
                    throw new TypeError('Canvas requires a tree, not family rows');
                const children = [];
                for (const child of node.children) {
                    const result = visit(child, level + 1, id, vertical || !!node.hybrid || !!node.vertical);
                    if (!result)
                        return null;
                    if (!rows)
                        children.push(result);
                }
                if (!rows)
                    record.children = children;
            }
            return record;
        }
        return visit(root, 1, null, false);
    }
    function collectHierarchy(chart, node, includeNodeData) {
        const result = {
            id: node.id, ...(includeNodeData ? getState(node, 'nodeData') : {})
        };
        const children = chart.getChildren(node);
        if (children.length) {
            result.children = children.map(child => collectHierarchy(chart, child, includeNodeData));
        }
        return result;
    }
    function renderedNode(owner, target) {
        if (typeof target !== 'string' && typeof target !== 'number')
            return getElement(target);
        const chart = owner.chart;
        if (!chart)
            return null;
        const domId = String(target);
        const ownsNode = (el) => !!el && el.id === domId
            && chart.contains(el) && owner.nodeIndex.get(getState(el, 'sourceData')) === el;
        const candidate = chart.ownerDocument.getElementById(domId);
        // The document lookup can hit another chart with the same ID, or miss a detached chart.
        return ownsNode(candidate) ? candidate : findAll(chart, '.node[id]').find(ownsNode) ?? null;
    }
    function canvasId(target) {
        if ((typeof target === 'string' && target.length) || (typeof target === 'number' && Number.isFinite(target)))
            return target;
        throw new TypeError('Canvas requires a nonempty string or finite numeric node ID');
    }
    function snapshotOf(data) {
        const { children, parentId, level, ...fields } = data;
        return fields;
    }
    function changeSelection(chart, data) {
        const view = chart.rendererView;
        if (!chart.tree || !view || !chart.chart)
            throw new Error('Selection requires an initialized single-root tree');
        const previous = view.selection();
        if (previous === data)
            return;
        view.select(data);
        chart.chart.dispatchEvent(createTriggeredEvent('selectionchange.orgchart', {
            data: data ? snapshotOf(data) : null,
            previous: previous ? snapshotOf(previous) : null
        }));
    }
    function relatedData(chart, id, relation) {
        if (chart.tree)
            return chart.tree.related(id, relation).map(snapshotOf);
        const node = renderedNode(chart, id);
        if (!node)
            throw new RangeError(`Node ID not found: ${id}`);
        const elements = relation === 'parent' ? chart.getParents(node) : chart.getRelatedNodes(node, relation);
        return elements.map(el => snapshotOf(getState(el, 'sourceData')));
    }
    function getParents(node) {
        if (typeof node === 'string' || typeof node === 'number')
            return relatedData(this, node, 'parent');
        if (this.graph) {
            const v = this.graph.byId.get(node.id);
            if (!v || this.nodeIndex.get(v.data) !== node)
                return [];
            return Array.from(v.parents, parent => this.nodeIndex.get(parent.data));
        }
        const parent = this.getParent(node);
        return parent ? [parent] : [];
    }
    function getParent(node) {
        if (typeof node !== 'string' && typeof node !== 'number')
            return this.getRelatedNodes(node, 'parent');
        const parents = relatedData(this, node, 'parent');
        return parents.length === 1 ? parents[0] : null;
    }
    function getChildren(node) {
        return typeof node === 'string' || typeof node === 'number' ? relatedData(this, node, 'children') : this.getRelatedNodes(node, 'children');
    }
    function getSiblings(node) {
        return typeof node === 'string' || typeof node === 'number' ? relatedData(this, node, 'siblings') : this.getRelatedNodes(node, 'siblings');
    }
    const datasourceMethods = {
        selectNode: function (id) {
            if (!this.tree)
                throw new Error('Selection requires an initialized single-root tree');
            if (!(typeof id === 'string' && id.length || typeof id === 'number' && Number.isFinite(id))) {
                throw new TypeError('Expected a nonempty string or finite numeric node ID');
            }
            const path = this.tree.locate(id);
            changeSelection(this, path[path.length - 1]);
        },
        clearSelection: function () {
            changeSelection(this);
        },
        getSelectedNode: function () {
            if (!this.tree || !this.rendererView)
                throw new Error('Selection requires an initialized single-root tree');
            const selected = this.rendererView.selection();
            return selected ? snapshotOf(selected) : null;
        },
        updateNode: function (id, patch) {
            if (!isPlainObject(patch))
                throw new TypeError('updateNode requires a patch object');
            if ((typeof id !== 'string' || !id.length) && (typeof id !== 'number' || !Number.isFinite(id))) {
                throw new TypeError('updateNode requires a nonempty string or finite numeric node ID');
            }
            const chart = this.chart;
            if (!chart)
                return null;
            const opts = this.options;
            const keys = Object.keys(patch);
            for (const key of keys) {
                if (key === opts.nodeId || reservedNodeFields.some(field => field === key)
                    || ['__proto__', 'constructor', 'prototype'].includes(key)) {
                    throw new TypeError(`updateNode cannot change "${key}"`);
                }
            }
            if (this.canvasTree && this.tree) {
                if (!keys.length) {
                    this.tree.locate(id);
                    return null;
                }
                const validate = this.canvasTree.validatePatch;
                const data = this.tree.update(id, patch, validate && (draft => validate(id, draft)));
                chart.dispatchEvent(createTriggeredEvent('update.orgchart', { node: null, data }));
                return null;
            }
            const node = renderedNode(this, id);
            if (!node)
                return null;
            if (!keys.length)
                return node;
            const data = getState(node, 'sourceData');
            const updates = { ...patch };
            if (opts.nodeTemplate) {
                // Only replace the roots supplied by the template, never controls or nested compact nodes.
                const parts = templateParts.get(node) || [];
                const fragment = node.ownerDocument.createElement('template');
                fragment.innerHTML = opts.nodeTemplate({ ...data, ...updates });
                const nextParts = Array.from(fragment.content.childNodes);
                node.insertBefore(fragment.content, parts.find(part => part.parentNode === node) || node.firstChild);
                parts.forEach(part => { if (part.parentNode === node)
                    part.remove(); });
                templateParts.set(node, nextParts);
            }
            else {
                if (keys.includes(opts.nodeTitle)) {
                    const title = node.querySelector(':scope > .title');
                    if (title)
                        renderFieldText(title, updates[opts.nodeTitle]);
                }
                if (opts.nodeContent !== undefined && keys.includes(opts.nodeContent)) {
                    const content = node.querySelector(':scope > .content');
                    if (content)
                        renderFieldText(content, updates[opts.nodeContent]);
                }
            }
            if (this.tree)
                this.tree.update(data, updates);
            else
                Object.assign(data, updates);
            Object.assign(getState(node, 'nodeData'), updates);
            this.graph?.refresh?.();
            node.dispatchEvent(createTriggeredEvent('update.orgchart', { node, data }));
            this.scheduleMinimapUpdate(true);
            return node;
        },
        buildJsonDS: function (liEl) {
            const orgChart = this;
            const liElement = getElement(liEl);
            let childListElement;
            if (!liElement) {
                return {};
            }
            childListElement = childrenOf(liElement).find(function (childEl) {
                return childEl.tagName === 'UL';
            }) || null;
            const jsonNodeData = {
                name: (liElement.firstChild?.textContent ?? '').trim(), ...getDatasetSnapshot(liElement)
            };
            if (childListElement) {
                childrenOf(childListElement).forEach(function (childEl) {
                    if (childEl.tagName !== 'LI') {
                        return;
                    }
                    if (!jsonNodeData.children) {
                        jsonNodeData.children = [];
                    }
                    jsonNodeData.children.push(orgChart.buildJsonDS(childEl));
                });
            }
            return jsonNodeData;
        },
        loopChart: function (chartEl, includeNodeData) {
            const chartElement = getElement(chartEl);
            let nodeElement;
            includeNodeData = (includeNodeData !== null && includeNodeData !== undefined) ? includeNodeData : false;
            if (!chartElement) {
                return {};
            }
            nodeElement = chartElement.classList && chartElement.classList.contains('node')
                ? chartElement
                : chartElement.classList && chartElement.classList.contains('hierarchy')
                    ? childrenOf(chartElement).find(function (childEl) {
                        return childEl.classList && childEl.classList.contains('node');
                    })
                    : chartElement.querySelector('.node');
            if (!nodeElement || !isHtmlElement(nodeElement)) {
                return {};
            }
            return collectHierarchy(this, nodeElement, includeNodeData);
        },
        //
        addTextBox: function (options) {
            if (!this.chart)
                throw new Error('addTextBox() requires an initialized chart');
            return createTextBox(this, this.chart, options);
        },
        copySelection: function (items) { return storeSelection(this, false, items); },
        cutSelection: function (items) { return storeSelection(this, true, items); },
        pasteSelection: function (point) { return pasteGraphSelection(this, point); },
        canPaste: function () { return !!readClipboard(this); },
        getTextBoxes: function () {
            if (!this.textLayer)
                return [];
            return Array.from(this.textLayer.querySelectorAll('.oc-text-box'), box => ({
                x: parseFloat(box.style.left), y: parseFloat(box.style.top),
                width: box.offsetWidth, height: box.offsetHeight, text: box.querySelector('textarea').value
            }));
        },
        removeTextBox: function (box) {
            if (!this.textLayer || box.parentElement !== this.textLayer)
                throw new Error('Text box does not belong to this chart');
            box.remove();
            if (!this.textLayer.childElementCount) {
                this.textLayer.remove();
                this.textLayer = undefined;
            }
        },
        getGraph: function () {
            if (!this.graph)
                throw new Error('getGraph() requires a graph datasource');
            return { nodes: this.graph.data.nodes.map(node => isPlainObject(node.graphPosition)
                    ? { ...node, graphPosition: { ...node.graphPosition } } : { ...node }), edges: this.graph.data.edges.map(edge => ({ ...edge })) };
        },
        getEdges: function (filter = {}) {
            if (!this.graph)
                throw new Error('getEdges() requires a graph datasource');
            return this.graph.data.edges.filter(edge => (filter.from === undefined || String(filter.from) === String(edge.from)) &&
                (filter.to === undefined || String(filter.to) === String(edge.to)) &&
                (filter.kind === undefined || filter.kind === edge.kind)).map(edge => ({ ...edge }));
        },
        getParents,
        getHierarchy: function (includeNodeData = false) {
            if (this.canvasTree)
                return canvasData(this.canvasTree.root, this.options.nodeId, includeNodeData) ?? missingId;
            if (this.graph)
                return 'Error: graph data has no single hierarchy; use getGraph()';
            const chartElement = this.chart;
            let nodeElements;
            includeNodeData = (includeNodeData !== null && includeNodeData !== undefined) ? includeNodeData : false;
            if (!chartElement) {
                return 'Error: orgchart does not exist';
            }
            else {
                nodeElements = chartElement ? findAll(chartElement, '.node') : [];
                if (!nodeElements.length) {
                    return 'Error: nodes do not exist';
                }
                else {
                    if (nodeElements.some(function (nodeEl) { return !nodeEl.id; })) {
                        return missingId;
                    }
                }
            }
            const datasource = getState(chartElement, 'datasource');
            if (Array.isArray(datasource)) {
                const exportFamily = (groups) => groups.map(group => group.map(data => {
                    const node = this.nodeIndex.get(data);
                    if (!node)
                        throw new Error('Missing rendered family member');
                    const result = {
                        ...(includeNodeData ? getState(node, 'nodeData') : {}), id: node.id
                    };
                    if (data.children && data.children.length) {
                        result.children = isFamilySource(data.children) ? exportFamily(data.children)
                            // loopChart preserves the empty placeholder for an unrendered child.
                            : data.children.map(childData => this.loopChart(this.nodeIndex.get(childData), includeNodeData));
                    }
                    return result;
                }));
                return exportFamily(datasource);
            }
            return collectHierarchy(this, nodeElements[0], includeNodeData);
        },
        getFlatDatasource: function () {
            if (this.canvasTree) {
                const rows = [];
                return canvasData(this.canvasTree.root, this.options.nodeId, true, rows) ? rows : missingId;
            }
            const hierarchy = this.getHierarchy(true);
            if (typeof hierarchy === 'string') {
                return hierarchy;
            }
            const records = [];
            const nodeId = this.options.nodeId;
            let familyIndex = 0;
            const flatten = function (data, parentId, familyId) {
                if (Array.isArray(data)) {
                    data.forEach(function (group) {
                        const groupId = 'family-' + (++familyIndex);
                        group.forEach(function (member) {
                            flatten(member, parentId, groupId);
                        });
                    });
                    return;
                }
                const record = Object.assign({}, data, { parent_id: parentId });
                delete record.children;
                delete record.level;
                delete record.parentId;
                if (familyId !== undefined) {
                    record.family_id = familyId;
                }
                records.push(record);
                const id = data[nodeId];
                const childParentId = typeof id === 'number' || typeof id === 'string' ? id : data.id;
                (data.children || []).forEach(function (child) {
                    flatten(Array.isArray(child) ? [child] : child, childParentId, undefined);
                });
            };
            flatten(hierarchy, null, undefined);
            return records;
        },
        // detect the exist/display state of related node
        getNodeState: function (nodeEl, relation) {
            if (this.canvasTree && typeof nodeEl !== 'object')
                return this.canvasTree.stateById(canvasId(nodeEl), relation ?? 'self');
            const nodeElement = renderedNode(this, nodeEl);
            if (this.canvasTree && nodeElement?.parentElement === this.chart)
                return this.canvasTree.nodeState(relation ?? 'self');
            if (!nodeElement || !nodeElement.classList || !nodeElement.classList.contains('node')) {
                return { 'exist': false, 'visible': false };
            }
            relation = relation || 'self';
            if (relation === 'parent') {
                if (this.graph) {
                    const parents = this.getParents(nodeElement);
                    return { exist: parents.length > 0, visible: parents.some(parent => !parent.closest('.hidden')) };
                }
                const parentElement = this.getParent(nodeElement);
                return { exist: !!parentElement, visible: !!parentElement && this.getNodeState(parentElement).visible };
            }
            else if (relation === 'children') {
                const childElements = this.getChildren(nodeElement);
                const childContainer = getChildNodesContainer(nodeElement);
                return {
                    exist: childElements.length > 0 || !!childContainer,
                    visible: childElements.length > 0
                        ? childElements.some(function (childElement) { return this.getNodeState(childElement).visible; }, this)
                        : !!childContainer && !childContainer.closest('.hidden') && this.getNodeState(nodeElement).visible
                };
            }
            else if (relation === 'siblings') {
                const siblingElements = this.getSiblings(nodeElement);
                return {
                    exist: siblingElements.length > 0,
                    visible: siblingElements.length > 0
                        && siblingElements.every(function (siblingElement) { return this.getNodeState(siblingElement).visible; }, this)
                };
            }
            const collapsedCompactAncestor = nodeElement.parentElement
                ? nodeElement.parentElement.closest('.node.compact:not(.looseMode)') : null;
            return { exist: true, visible: !nodeElement.closest('.hidden') && !collapsedCompactAncestor };
        },
        getParent, getChildren, getSiblings,
        getRelatedNodes,
    };
    function getRelatedNodes(nodeEl, relation) {
        if (typeof nodeEl === 'string' || typeof nodeEl === 'number') {
            const records = relatedData(this, nodeEl, relation);
            return relation === 'parent' ? (records.length === 1 ? records[0] : null) : records;
        }
        if (this.canvasTree)
            throw new Error('Canvas has no per-node elements. Use getHierarchy() or getFlatDatasource() instead.');
        const nodeElement = getElement(nodeEl);
        let nodesContainerEl;
        let childNodesContainerElement;
        let hierarchyEl;
        if (!nodeElement || !nodeElement.classList || !nodeElement.classList.contains('node')) {
            return relation === 'parent' ? null : [];
        }
        if (this.graph) {
            const v = this.graph.byId.get(nodeElement.id);
            if (!v || this.nodeIndex.get(v.data) !== nodeElement)
                return relation === 'parent' ? null : [];
            if (relation === 'parent')
                return v.parents.size === 1 ? this.getParents(nodeElement)[0] : null;
            const related = relation === 'children' ? v.children.keys() : new Set(Array.from(v.parents).flatMap(p => Array.from(p.children.keys())).filter(s => s !== v));
            return Array.from(related, peer => this.nodeIndex.get(peer.data));
        }
        if (relation === 'parent') {
            if (nodeElement.parentElement && nodeElement.parentElement.classList.contains('node')) {
                return nodeElement.parentElement;
            }
            nodesContainerEl = nodeElement.closest('.nodes');
            const parentData = nodesContainerEl ? getState(nodesContainerEl, 'parentData') : null;
            if (parentData) {
                return this.nodeIndex.get(parentData) || null;
            }
            const previous = nodesContainerEl?.previousElementSibling ?? null;
            return isHtmlElement(previous) ? previous : null;
        }
        else if (relation === 'children') {
            const nestedNodeElements = childrenOf(nodeElement).filter(function (childElement) {
                return childElement.classList.contains('node');
            });
            if (nestedNodeElements.length) {
                return nestedNodeElements.filter(isHtmlElement);
            }
            childNodesContainerElement = getChildNodesContainer(nodeElement);
            if (!childNodesContainerElement) {
                return [];
            }
            return childrenOf(childNodesContainerElement).filter(function (childEl) {
                return childEl.classList && childEl.classList.contains('hierarchy');
            }).flatMap(function (childHierarchyEl) {
                return childrenOf(childHierarchyEl).filter(isHtmlElement).filter(function (element) { return element.classList.contains('node'); });
            });
        }
        else if (relation === 'siblings') {
            if (nodeElement.parentElement && nodeElement.parentElement.classList.contains('node')) {
                return childrenOf(nodeElement.parentElement).filter(isHtmlElement).filter(function (siblingElement) {
                    return siblingElement !== nodeElement && siblingElement.classList.contains('node');
                });
            }
            hierarchyEl = nodeElement.closest('.hierarchy');
            if (!hierarchyEl || !hierarchyEl.parentElement) {
                return [];
            }
            return childrenOf(hierarchyEl.parentElement).filter(function (siblingEl) {
                return siblingEl.classList.contains('hierarchy');
            }).flatMap(function (siblingHierarchyEl) {
                return childrenOf(siblingHierarchyEl).filter(isHtmlElement).filter(function (element) {
                    return element !== nodeElement && element.classList.contains('node');
                });
            });
        }
        return [];
    }
    const visibilityMethods = {
        hideParentEnd: function (event) {
            const nativeEvent = event.originalEvent || event;
            const animatedNodeElement = getElement(event.animatedNode || nativeEvent.animatedNode || nativeEvent.target);
            const parentElement = getElement(event.parent || nativeEvent.parent);
            if (animatedNodeElement && animatedNodeElement.classList) {
                animatedNodeElement.classList.remove('sliding');
            }
            if (parentElement && parentElement.classList) {
                parentElement.classList.add('hidden');
            }
        },
        // recursively hide the ancestor node and sibling nodes of the specified node
        hideParent: function (nodeEl) {
            if (this.canvasTree)
                return this.canvasTree.setRelatedHidden(canvasId(nodeEl), 'parent', true);
            requireTree(this);
            const nodeElement = renderedNode(this, nodeEl);
            let parentEl;
            let chartElement;
            let hierarchyElement;
            if (!nodeElement) {
                return;
            }
            parentEl = this.getParent(nodeElement);
            chartElement = nodeElement.closest('.orgchart');
            hierarchyElement = nodeElement.closest('.hierarchy');
            if (parentEl && parentEl.querySelector && parentEl.querySelector('.spinner')) {
                if (chartElement) {
                    setState(chartElement, 'inAjax', false);
                }
            }
            if (this.getNodeState(nodeElement, 'siblings').visible) {
                this.hideSiblings(nodeElement);
            }
            if (hierarchyElement) {
                hierarchyElement.classList.add('isAncestorsCollapsed');
            }
            if (!parentEl)
                return;
            if (this.getNodeState(parentEl).visible) {
                parentEl.classList.add('sliding', 'slide-down');
                waitForTransition(parentEl, function (event) {
                    event.animatedNode = parentEl;
                    event.parent = parentEl;
                    OrgChart.prototype.hideParentEnd(event);
                });
            }
            if (this.getNodeState(parentEl, 'parent').visible) {
                this.hideParent(parentEl);
            }
        },
        showParentEnd: function (event) {
            const nativeEvent = event.originalEvent || event;
            const animatedNodeElement = getElement(event.animatedNode || nativeEvent.animatedNode || nativeEvent.target);
            const nodeElement = getElement(event.node || nativeEvent.node);
            if (animatedNodeElement && animatedNodeElement.classList) {
                animatedNodeElement.classList.remove('sliding');
            }
            this.refreshNodeControls(nodeElement);
        },
        // show the parent node of the specified node
        showParent: function (nodeEl) {
            if (this.canvasTree)
                return this.canvasTree.setRelatedHidden(canvasId(nodeEl), 'parent', false);
            requireTree(this);
            const orgChart = this;
            const nodeElement = renderedNode(this, nodeEl);
            let parentEl;
            let hierarchyElement;
            if (!nodeElement) {
                return;
            }
            parentEl = this.getParent(nodeElement);
            hierarchyElement = nodeElement.closest('.hierarchy');
            if (parentEl && parentEl.classList) {
                parentEl.classList.remove('hidden');
            }
            if (hierarchyElement) {
                hierarchyElement.classList.remove('isAncestorsCollapsed');
            }
            this.repaint(parentEl);
            if (parentEl && parentEl.classList) {
                parentEl.classList.add('sliding');
                parentEl.classList.remove('slide-down');
                waitForTransition(parentEl, function (event) {
                    event.animatedNode = parentEl;
                    event.node = nodeElement;
                    orgChart.showParentEnd(event);
                });
            }
        },
        stopAjax: function (nodeLevelEl) {
            const nodeLevelElement = getElement(nodeLevelEl);
            let chartElement;
            if (!nodeLevelElement || !nodeLevelElement.querySelector('.spinner')) {
                return;
            }
            chartElement = nodeLevelElement.closest('.orgchart');
            if (chartElement) {
                setState(chartElement, 'inAjax', false);
            }
        },
        isVisibleNode: function (index, elem) {
            return this.getNodeState(elem).visible;
        },
        isCompactDescendant: function (index, elem) {
            return !!(elem && elem.parentElement && elem.parentElement.matches('.node.compact'));
        },
        // do some necessary cleanup tasks when hide animation is finished
        hideChildrenEnd: function (event) {
            const nativeEvent = event.originalEvent || event;
            const nodeElement = getElement(event.node || nativeEvent.node);
            const animatedNodeElements = event.animatedNodes || nativeEvent.animatedNodes;
            getElements(animatedNodeElements).forEach(function (animatedNodeEl) {
                let lowerNodesElement;
                if (animatedNodeEl.classList) {
                    animatedNodeEl.classList.remove('sliding');
                }
                lowerNodesElement = animatedNodeEl && typeof animatedNodeEl.closest === 'function'
                    ? animatedNodeEl.closest('.nodes')
                    : null;
                if (lowerNodesElement && lowerNodesElement.classList) {
                    lowerNodesElement.classList.add('hidden');
                }
            });
            this.refreshNodeControls(nodeElement);
        },
        // recursively hide the descendant nodes of the specified node
        hideChildren: function (nodeEl) {
            if (this.canvasTree)
                return this.canvasTree.setChildrenHidden(canvasId(nodeEl), true);
            const nodeElement = renderedNode(this, nodeEl);
            if (this.graph && nodeElement) {
                setGraphCollapsed(this, nodeElement, true);
                return;
            }
            if (nodeElement?.classList.contains('compact')) {
                this.backToCompactHandler({ compactNode: nodeElement });
                this.refreshNodeControls(nodeElement);
                this.scheduleMinimapUpdate(true);
                return;
            }
            const orgChart = this;
            let hierarchyElement;
            let lowerLevelElement;
            let animatedNodeElements;
            let isVerticalDesc;
            if (!nodeElement) {
                return;
            }
            hierarchyElement = nodeElement.closest('.hierarchy');
            lowerLevelElement = getChildNodesContainer(nodeElement);
            if (!lowerLevelElement) {
                return;
            }
            this.tree?.recordCollapse(nodeElement, true);
            if (hierarchyElement) {
                hierarchyElement.classList.add('isChildrenCollapsed');
            }
            this.stopAjax(lowerLevelElement);
            animatedNodeElements = findAll(lowerLevelElement, '.node').filter(function (visibleNodeEl, index) {
                return this.isVisibleNode(index, visibleNodeEl) && !this.isCompactDescendant(index, visibleNodeEl);
            }, this);
            isVerticalDesc = lowerLevelElement.classList.contains('vertical');
            if (!isVerticalDesc) {
                animatedNodeElements.forEach(function (animatedNodeEl) {
                    const animatedHierarchyElement = animatedNodeEl.closest('.hierarchy');
                    if (animatedHierarchyElement) {
                        animatedHierarchyElement.classList.add('isCollapsedDescendant');
                    }
                });
            }
            if (lowerLevelElement.classList.contains('vertical') || lowerLevelElement.querySelector('.vertical')) {
                animatedNodeElements.forEach(function (animatedNodeEl) {
                    findAll(animatedNodeEl, '.' + this.options.icons.expanded).forEach(function (expandedIconEl) {
                        expandedIconEl.classList.remove(this.options.icons.expanded);
                        expandedIconEl.classList.add(this.options.icons.collapsed);
                    }, this);
                }, this);
            }
            this.repaint(animatedNodeElements[0]);
            animatedNodeElements.forEach(function (animatedNodeEl) {
                animatedNodeEl.classList.add('sliding', 'slide-up');
            });
            if (animatedNodeElements[0]) {
                waitForTransition(animatedNodeElements[0], function (event) {
                    event.node = nodeElement;
                    event.animatedNodes = animatedNodeElements;
                    orgChart.hideChildrenEnd(event);
                });
            }
        },
        //
        showChildrenEnd: function (event) {
            const nativeEvent = event.originalEvent || event;
            const nodeElement = getElement(event.node || nativeEvent.node);
            const animatedNodeElements = event.animatedNodes || nativeEvent.animatedNodes;
            getElements(animatedNodeElements).forEach(function (animatedNodeEl) {
                if (animatedNodeEl.classList) {
                    animatedNodeEl.classList.remove('sliding');
                }
            });
            this.refreshNodeControls(nodeElement);
        },
        // show the children nodes of the specified node
        showChildren: function (nodeEl) {
            if (this.canvasTree)
                return this.canvasTree.setChildrenHidden(canvasId(nodeEl), false);
            const nodeElement = renderedNode(this, nodeEl);
            if (this.graph && nodeElement) {
                setGraphCollapsed(this, nodeElement, false);
                return;
            }
            if (nodeElement?.classList.contains('compact')) {
                this.backToLooseHandler({ compactNode: nodeElement });
                this.refreshNodeControls(nodeElement);
                this.scheduleMinimapUpdate(true);
                return;
            }
            const orgChart = this;
            let hierarchyElement;
            let levelsElement;
            let isVerticalDesc;
            let animatedNodeElements;
            if (!nodeElement) {
                return;
            }
            hierarchyElement = nodeElement.closest('.hierarchy');
            levelsElement = getChildNodesContainer(nodeElement);
            if (!levelsElement) {
                return;
            }
            this.tree?.recordCollapse(nodeElement, false);
            if (hierarchyElement) {
                hierarchyElement.classList.remove('isChildrenCollapsed');
            }
            levelsElement.classList.remove('hidden');
            isVerticalDesc = levelsElement.classList.contains('vertical');
            animatedNodeElements = isVerticalDesc
                ? findAll(levelsElement, '.node').filter(function (visibleNodeEl, index) {
                    return this.isVisibleNode(index, visibleNodeEl);
                }, this)
                : this.getChildren(nodeElement).filter(function (visibleNodeEl, index) {
                    return this.isVisibleNode(index, visibleNodeEl);
                }, this);
            if (!isVerticalDesc) {
                animatedNodeElements.forEach(function (animatedNodeEl) {
                    const animatedHierarchyElement = animatedNodeEl.closest('.hierarchy');
                    if (animatedHierarchyElement && !animatedNodeEl.matches(':only-child')) {
                        animatedHierarchyElement.classList.add('isChildrenCollapsed');
                    }
                    if (animatedHierarchyElement) {
                        animatedHierarchyElement.classList.remove('isCollapsedDescendant');
                    }
                });
            }
            this.repaint(animatedNodeElements[0]);
            animatedNodeElements.forEach(function (animatedNodeEl) {
                animatedNodeEl.classList.add('sliding');
                animatedNodeEl.classList.remove('slide-up');
            });
            if (animatedNodeElements[0]) {
                waitForTransition(animatedNodeElements[0], function (event) {
                    event.node = nodeElement;
                    event.animatedNodes = animatedNodeElements;
                    orgChart.showChildrenEnd(event);
                });
            }
        },
        //
        hideSiblingsEnd: function (event) {
            const orgChart = this;
            const nativeEvent = event.originalEvent || event;
            const nodeElement = getElement(event.node || nativeEvent.node);
            const nodeContainerElement = getElement(event.nodeContainer || nativeEvent.nodeContainer);
            let direction = typeof event.direction !== 'undefined' ? event.direction : nativeEvent.direction;
            const animatedNodeElements = event.animatedNodes || nativeEvent.animatedNodes;
            if (typeof direction === 'undefined') {
                direction = nativeEvent.direction;
            }
            let siblingElements = [];
            let currentSiblingElement;
            if (nodeContainerElement) {
                if (direction === 'left') {
                    currentSiblingElement = nodeContainerElement.previousElementSibling;
                    while (currentSiblingElement) {
                        if (!currentSiblingElement.classList.contains('hidden')) {
                            siblingElements.push(currentSiblingElement);
                        }
                        currentSiblingElement = currentSiblingElement.previousElementSibling;
                    }
                }
                else if (direction === 'right') {
                    currentSiblingElement = nodeContainerElement.nextElementSibling;
                    while (currentSiblingElement) {
                        if (!currentSiblingElement.classList.contains('hidden')) {
                            siblingElements.push(currentSiblingElement);
                        }
                        currentSiblingElement = currentSiblingElement.nextElementSibling;
                    }
                }
                else if (nodeContainerElement.parentElement) {
                    siblingElements = childrenOf(nodeContainerElement.parentElement).filter(function (childEl) {
                        return childEl !== nodeContainerElement;
                    });
                }
            }
            getElements(animatedNodeElements).forEach(function (animatedNodeEl) {
                if (animatedNodeEl.classList) {
                    animatedNodeEl.classList.remove('sliding');
                }
            });
            siblingElements.forEach(function (siblingElement) {
                findAll(siblingElement, '.node').filter(function (siblingNodeEl) {
                    return siblingNodeEl.parentElement !== siblingElement && orgChart.isVisibleNode(0, siblingNodeEl);
                })
                    .forEach(function (siblingNodeEl) {
                    siblingNodeEl.classList.remove('slide-left', 'slide-right');
                    if (!orgChart.options.compact) {
                        siblingNodeEl.classList.add('slide-up');
                    }
                });
                findAll(siblingElement, '.nodes, .vertical').forEach(function (descendantEl) {
                    descendantEl.classList.add('hidden');
                });
                siblingElement.classList.add('hidden');
            });
            getElements(event.siblingNodes || nativeEvent.siblingNodes).forEach(function (siblingNodeEl) {
                siblingNodeEl.classList.add('hidden');
            });
            if (nodeElement && this.isInAction(nodeElement)) {
                this.switchHorizontalArrow(nodeElement);
            }
        },
        // hide the sibling nodes of the specified node
        hideSiblings: function (nodeEl, direction) {
            if (this.canvasTree)
                return this.canvasTree.setRelatedHidden(canvasId(nodeEl), 'siblings', true, direction);
            requireTree(this);
            const orgChart = this;
            const nodeElement = renderedNode(this, nodeEl);
            let chartElement;
            let nodeContainerElement;
            let siblingContainerElements = [];
            let animatedNodeElements = [];
            if (!nodeElement) {
                return;
            }
            chartElement = nodeElement.closest('.orgchart');
            nodeContainerElement = nodeElement.closest('.hierarchy');
            if (!nodeContainerElement) {
                return;
            }
            nodeContainerElement.classList.add('isSiblingsCollapsed');
            siblingContainerElements = nodeContainerElement.parentElement
                ? childrenOf(nodeContainerElement.parentElement).filter(function (childEl) {
                    return childEl !== nodeContainerElement;
                })
                : [];
            if (siblingContainerElements.some(function (siblingContainerEl) {
                return siblingContainerEl.querySelector('.spinner');
            })) {
                if (chartElement) {
                    setState(chartElement, 'inAjax', false);
                }
            }
            if (direction) {
                if (direction === 'left') {
                    let currentPreviousSiblingElement = nodeContainerElement.previousElementSibling;
                    nodeContainerElement.classList.add('left-sibs');
                    siblingContainerElements.forEach(function (siblingContainerEl) {
                        if (siblingContainerEl.classList.contains('isSiblingsCollapsed')) {
                            siblingContainerEl.classList.remove('isSiblingsCollapsed', 'left-sibs');
                        }
                    });
                    while (currentPreviousSiblingElement) {
                        currentPreviousSiblingElement.classList.add('isCollapsedSibling', 'isChildrenCollapsed');
                        animatedNodeElements = animatedNodeElements.concat(findAll(currentPreviousSiblingElement, '.node').filter(function (visibleNodeEl, index) {
                            return this.isVisibleNode(index, visibleNodeEl);
                        }, this));
                        currentPreviousSiblingElement = currentPreviousSiblingElement.previousElementSibling;
                    }
                    animatedNodeElements.forEach(function (animatedNodeEl) {
                        animatedNodeEl.classList.add('sliding', 'slide-right');
                    });
                }
                else {
                    let currentNextSiblingElement = nodeContainerElement.nextElementSibling;
                    nodeContainerElement.classList.add('right-sibs');
                    siblingContainerElements.forEach(function (siblingContainerEl) {
                        if (siblingContainerEl.classList.contains('isSiblingsCollapsed')) {
                            siblingContainerEl.classList.remove('isSiblingsCollapsed', 'right-sibs');
                        }
                    });
                    while (currentNextSiblingElement) {
                        currentNextSiblingElement.classList.add('isCollapsedSibling', 'isChildrenCollapsed');
                        animatedNodeElements = animatedNodeElements.concat(findAll(currentNextSiblingElement, '.node').filter(function (visibleNodeEl, index) {
                            return this.isVisibleNode(index, visibleNodeEl);
                        }, this));
                        currentNextSiblingElement = currentNextSiblingElement.nextElementSibling;
                    }
                    animatedNodeElements.forEach(function (animatedNodeEl) {
                        animatedNodeEl.classList.add('sliding', 'slide-left');
                    });
                }
            }
            else {
                siblingContainerElements.forEach(function (siblingContainerEl) {
                    const siblingAnimatedNodeElements = findAll(siblingContainerEl, '.node').filter(function (visibleNodeEl, index) {
                        return this.isVisibleNode(index, visibleNodeEl);
                    }, this);
                    siblingContainerEl.classList.add('isCollapsedSibling', 'isChildrenCollapsed');
                    animatedNodeElements = animatedNodeElements.concat(siblingAnimatedNodeElements);
                    siblingAnimatedNodeElements.forEach(function (animatedNodeEl) {
                        animatedNodeEl.classList.add('sliding');
                        if (siblingContainerEl.compareDocumentPosition(nodeContainerElement) & Node.DOCUMENT_POSITION_FOLLOWING) {
                            animatedNodeEl.classList.add('slide-right');
                        }
                        else {
                            animatedNodeEl.classList.add('slide-left');
                        }
                    });
                }, this);
            }
            const siblingNodeElements = this.getSiblings(nodeElement).filter(function (siblingNodeEl) {
                const isPrevious = !!(siblingNodeEl.compareDocumentPosition(nodeElement) & Node.DOCUMENT_POSITION_FOLLOWING);
                return siblingNodeEl.parentElement === nodeContainerElement
                    && orgChart.getNodeState(siblingNodeEl).visible
                    && (!direction || (direction === 'left' ? isPrevious : !isPrevious));
            });
            siblingNodeElements.forEach(function (siblingNodeEl) {
                const isPrevious = !!(siblingNodeEl.compareDocumentPosition(nodeElement) & Node.DOCUMENT_POSITION_FOLLOWING);
                siblingNodeEl.classList.add('sliding', isPrevious ? 'slide-right' : 'slide-left');
            });
            animatedNodeElements = animatedNodeElements.concat(siblingNodeElements);
            if (animatedNodeElements[0]) {
                waitForTransition(animatedNodeElements[0], function (event) {
                    event.node = nodeElement;
                    event.nodeContainer = nodeContainerElement;
                    event.direction = direction;
                    event.animatedNodes = animatedNodeElements;
                    event.siblingNodes = siblingNodeElements;
                    orgChart.hideSiblingsEnd(event);
                });
            }
        },
        //
        showSiblingsEnd: function (event) {
            const nativeEvent = event.originalEvent || event;
            const nodeElement = getElement(event.node || nativeEvent.node);
            const visibleNodeElements = event.visibleNodes || nativeEvent.visibleNodes;
            getElements(visibleNodeElements).forEach(function (visibleNodeEl) {
                if (visibleNodeEl.classList) {
                    visibleNodeEl.classList.remove('sliding');
                }
            });
            this.refreshNodeControls(nodeElement);
        },
        //
        showRelatedParentEnd: function (event) {
            const nativeEvent = event.originalEvent || event;
            const animatedNodeElement = getElement(event.animatedNode || nativeEvent.animatedNode || nativeEvent.target);
            if (animatedNodeElement && animatedNodeElement.classList) {
                animatedNodeElement.classList.remove('sliding');
            }
        },
        // show the sibling nodes of the specified node
        showSiblings: function (nodeEl, direction) {
            if (this.canvasTree)
                return this.canvasTree.setRelatedHidden(canvasId(nodeEl), 'siblings', false, direction);
            requireTree(this);
            const orgChart = this;
            const nodeElement = renderedNode(this, nodeEl);
            let nodeContainerElement;
            let siblingElements = [];
            let parentNodesContainerElement;
            let upperLevelElement;
            let visibleNodeElements;
            if (!nodeElement) {
                return;
            }
            // firstly, show the sibling nodes
            nodeContainerElement = nodeElement.closest('.hierarchy');
            if (!nodeContainerElement) {
                return;
            }
            if (direction) {
                if (direction === 'left') {
                    let currentPreviousSiblingElement = nodeContainerElement.previousElementSibling;
                    while (currentPreviousSiblingElement) {
                        currentPreviousSiblingElement.classList.remove('hidden');
                        siblingElements.push(currentPreviousSiblingElement);
                        currentPreviousSiblingElement = currentPreviousSiblingElement.previousElementSibling;
                    }
                }
                else {
                    let currentNextSiblingElement = nodeContainerElement.nextElementSibling;
                    while (currentNextSiblingElement) {
                        currentNextSiblingElement.classList.remove('hidden');
                        siblingElements.push(currentNextSiblingElement);
                        currentNextSiblingElement = currentNextSiblingElement.nextElementSibling;
                    }
                }
            }
            else {
                siblingElements = nodeContainerElement.parentElement
                    ? childrenOf(nodeContainerElement.parentElement).filter(function (childEl) {
                        return childEl !== nodeContainerElement;
                    })
                    : [];
                siblingElements.forEach(function (siblingEl) {
                    siblingEl.classList.remove('hidden');
                });
            }
            // secondly, show the lines
            parentNodesContainerElement = nodeElement.closest('.nodes');
            upperLevelElement = parentNodesContainerElement ? parentNodesContainerElement.previousElementSibling : null;
            if (direction) {
                nodeContainerElement.classList.remove(direction + '-sibs');
                if (!Array.from(nodeContainerElement.classList).some(function (className) { return className.indexOf('-sibs') > -1; })) {
                    nodeContainerElement.classList.remove('isSiblingsCollapsed');
                }
                siblingElements.forEach(function (siblingEl) {
                    siblingEl.classList.remove('isCollapsedSibling', direction + '-sibs');
                });
            }
            else {
                nodeContainerElement.classList.remove('isSiblingsCollapsed');
                siblingElements.forEach(function (siblingEl) {
                    siblingEl.classList.remove('isCollapsedSibling');
                });
            }
            // thirdly, show parent node if it is collapsed
            if (!this.getNodeState(nodeElement, 'parent').visible) {
                nodeContainerElement.classList.remove('isAncestorsCollapsed');
                if (isHtmlElement(upperLevelElement)) {
                    upperLevelElement.classList.remove('hidden');
                    this.repaint(upperLevelElement);
                    upperLevelElement.classList.add('sliding');
                    upperLevelElement.classList.remove('slide-down');
                    waitForTransition(upperLevelElement, function (event) {
                        event.animatedNode = upperLevelElement;
                        orgChart.showRelatedParentEnd(event);
                    });
                }
            }
            // lastly, show the sibling nodes with animation
            const siblingNodeElements = this.getSiblings(nodeElement).filter(function (siblingNodeEl) {
                const isPrevious = !!(siblingNodeEl.compareDocumentPosition(nodeElement) & Node.DOCUMENT_POSITION_FOLLOWING);
                return siblingNodeEl.parentElement === nodeContainerElement
                    && (!direction || (direction === 'left' ? isPrevious : !isPrevious));
            });
            siblingNodeElements.forEach(function (siblingNodeEl) {
                siblingNodeEl.classList.remove('hidden');
            });
            visibleNodeElements = siblingElements.flatMap(function (siblingEl) {
                return findAll(siblingEl, '.node');
            }, this).filter(function (visibleNodeEl, index) {
                return this.isVisibleNode(index, visibleNodeEl);
            }, this).concat(siblingNodeElements);
            this.repaint(visibleNodeElements[0]);
            visibleNodeElements.forEach(function (visibleNodeEl) {
                visibleNodeEl.classList.add('sliding');
                visibleNodeEl.classList.remove('slide-left', 'slide-right');
            });
            if (visibleNodeElements[0]) {
                waitForTransition(visibleNodeElements[0], function (event) {
                    event.node = nodeElement;
                    event.visibleNodes = visibleNodeElements;
                    orgChart.showSiblingsEnd(event);
                });
            }
        },
        // start up loading status for requesting new nodes
        startLoading: function (edgeEl) {
            const edgeElement = getElement(edgeEl);
            const chartElement = this.chart;
            let nodeElement;
            let spinnerElement;
            if (!edgeElement || !chartElement) {
                return false;
            }
            if (typeof getState(chartElement, 'inAjax') !== 'undefined' && getState(chartElement, 'inAjax') === true) {
                return false;
            }
            edgeElement.classList.add('hidden');
            nodeElement = edgeElement.parentElement;
            if (nodeElement) {
                setState(nodeElement, 'loadingEdge', edgeElement);
                nodeElement.insertAdjacentHTML('beforeend', `<i class="${this.options.icons.theme} ${this.options.icons.spinner} spinner"></i>`);
                spinnerElement = childrenOf(nodeElement).find(function (childEl) {
                    return childEl.classList && childEl.classList.contains('spinner');
                }) || null;
                childrenOf(nodeElement).forEach(function (childEl) {
                    if (childEl !== spinnerElement && 'style' in childEl) {
                        const style = childEl.style;
                        setState(childEl, 'loadingOriginalOpacity', style.opacity);
                        style.opacity = '0.2';
                    }
                });
            }
            setState(chartElement, 'inAjax', true);
            findAll(getDocument(), '.oc-export-btn').filter(function (exportButtonEl) {
                return !getState(exportButtonEl, 'orgChart') || getState(exportButtonEl, 'orgChart') === this;
            }, this).forEach(function (exportButtonEl) {
                exportButtonEl.disabled = true;
            });
            return true;
        },
        // terminate loading status for requesting new nodes
        endLoading: function (edgeEl) {
            const edgeElement = getElement(edgeEl);
            let nodeElement;
            const chartElement = this.chart;
            if (!edgeElement || !chartElement) {
                return;
            }
            nodeElement = edgeElement.parentElement;
            edgeElement.classList.remove('hidden');
            if (nodeElement) {
                findAll(nodeElement, '.spinner').forEach(function (spinnerEl) {
                    spinnerEl.remove();
                });
                childrenOf(nodeElement).forEach(function (childEl) {
                    if (!('style' in childEl))
                        return;
                    const style = childEl.style;
                    style.opacity = getState(childEl, 'loadingOriginalOpacity') || '';
                    if (!style.cssText) {
                        childEl.removeAttribute('style');
                    }
                });
                setState(nodeElement, 'loadingEdge', null);
                if (this.isInAction(nodeElement)) {
                    this.nodeEnterLeaveHandler({ type: 'mouseenter', node: nodeElement });
                }
                else {
                    this.removeNodeControls(nodeElement);
                }
            }
            setState(chartElement, 'inAjax', false);
            findAll(getDocument(), '.oc-export-btn').filter(function (exportButtonEl) {
                return !getState(exportButtonEl, 'orgChart') || getState(exportButtonEl, 'orgChart') === this;
            }, this).forEach(function (exportButtonEl) {
                exportButtonEl.disabled = false;
            });
        },
        // whether the cursor is hovering over the node
        isInAction: function (nodeEl) {
            const nodeElement = getElement(nodeEl);
            return !!nodeElement && nodeElement.classList.contains('controls-active');
        },
        renderNodeControls: function (nodeEl) {
            const nodeElement = getElement(nodeEl);
            if (!nodeElement || !this.isInAction(nodeElement) || getState(nodeElement, 'loadingEdge')
                || getState(nodeElement, 'updatingControls')) {
                return;
            }
            const data = getState(nodeElement, 'sourceData') || {};
            const opts = this.options;
            const icons = opts.icons;
            const hasChildren = this.getNodeState(nodeElement, 'children').exist;
            const isVertical = data.vertical || (opts.verticalLevel && data.level >= opts.verticalLevel)
                || !!nodeElement.closest('.nodes.vertical');
            const controls = [];
            if (isVertical) {
                if (hasChildren) {
                    controls.push(`<i class="toggleBtn ${icons.theme}"></i>`);
                }
            }
            else if (data.hybrid) {
                if (hasChildren) {
                    controls.push(`<i class="edge verticalEdge bottomEdge ${icons.theme}"></i>`);
                }
            }
            else if (usesCompactLayout(data, opts, data.level)) {
                if (hasChildren) {
                    const isLoose = nodeElement.classList.contains('looseMode');
                    controls.push(`<i class="${icons.theme} ${icons.backToCompact} backToCompactSymbol${isLoose ? '' : ' hidden'}"></i>`);
                    controls.push(`<i class="${icons.theme} ${icons.backToLoose} backToLooseSymbol${isLoose ? ' hidden' : ''}"></i>`);
                }
            }
            else if (!data.associatedCompact) {
                if (this.getNodeState(nodeElement, 'parent').exist) {
                    controls.push(`<i class="edge verticalEdge topEdge ${icons.theme}"></i>`);
                }
                if (this.getNodeState(nodeElement, 'siblings').exist) {
                    controls.push(`<i class="edge horizontalEdge rightEdge ${icons.theme}"></i>`);
                    controls.push(`<i class="edge horizontalEdge leftEdge ${icons.theme}"></i>`);
                }
                if (this.getNodeState(getChildControlNode(nodeElement), 'children').exist) {
                    controls.push(`<i class="edge verticalEdge bottomEdge ${icons.theme}"></i>`);
                }
            }
            const controlClasses = ['topEdge', 'bottomEdge', 'leftEdge', 'rightEdge', 'toggleBtn', 'backToCompactSymbol', 'backToLooseSymbol'];
            const newControls = createNodesFromHtml(controls.join('')).filter((node) => isHtmlElement(node));
            const desiredClasses = newControls.map(function (control) {
                return controlClasses.find(function (className) { return control.classList.contains(className); });
            });
            setState(nodeElement, 'updatingControls', true);
            try {
                childrenOf(nodeElement).filter(function (child) {
                    return controlClasses.some(function (className) { return child.classList.contains(className); })
                        && !desiredClasses.some(function (className) { return className !== undefined && child.classList.contains(className); });
                }).forEach(function (control) { control.remove(); });
                newControls.forEach(function (control, index) {
                    const existingControl = nodeElement.querySelector(':scope > .' + desiredClasses[index]);
                    const label = desiredClasses[index] === 'topEdge' ? 'Toggle parent nodes'
                        : desiredClasses[index] === 'leftEdge' || desiredClasses[index] === 'rightEdge' ? 'Toggle sibling nodes'
                            : desiredClasses[index] === 'backToCompactSymbol' ? 'Use compact layout'
                                : desiredClasses[index] === 'backToLooseSymbol' ? 'Expand compact layout' : 'Toggle child nodes';
                    if (existingControl) {
                        existingControl.className = control.className;
                    }
                    else {
                        control.tabIndex = 0;
                        control.setAttribute('role', 'button');
                        control.setAttribute('aria-label', label);
                        control.title = label;
                        nodeElement.insertBefore(control, nodeElement.querySelector(':scope > .node'));
                    }
                });
            }
            finally {
                setState(nodeElement, 'updatingControls', false);
            }
        },
        removeNodeControls: function (nodeEl) {
            const nodeElement = getElement(nodeEl);
            if (!nodeElement || getState(nodeElement, 'updatingControls')) {
                return;
            }
            setState(nodeElement, 'updatingControls', true);
            try {
                childrenOf(nodeElement).filter(function (child) {
                    return child.matches('.edge, .toggleBtn, .backToCompactSymbol, .backToLooseSymbol')
                        && child !== getState(nodeElement, 'loadingEdge');
                }).forEach(function (control) { control.remove(); });
            }
            finally {
                setState(nodeElement, 'updatingControls', false);
            }
        },
        refreshNodeControls: function (nodeEl) {
            const nodeElement = getElement(nodeEl);
            const familyElement = nodeElement ? nodeElement.parentElement : null;
            const relatedNodes = familyElement && familyElement.classList.contains('couple')
                ? childrenOf(familyElement).filter(isHtmlElement).filter(function (element) { return element.classList.contains('node'); })
                : nodeElement ? [nodeElement] : [];
            relatedNodes.forEach(function (relatedNode) {
                const titleElement = relatedNode.querySelector(':scope > .title');
                const symbol = titleElement ? titleElement.querySelector('.parentNodeSymbol') : null;
                const hasChildren = this.getNodeState(getChildControlNode(relatedNode), 'children').exist;
                if (titleElement && hasChildren && !symbol) {
                    titleElement.insertAdjacentHTML('afterbegin', `<i class="${this.options.icons.theme} ${this.options.icons.parentNode} parentNodeSymbol"></i>`);
                }
                else if (!hasChildren && symbol) {
                    symbol.remove();
                }
            }, this);
            if (this.chart) {
                findAll(this.chart, '.node.controls-active').forEach(function (activeNode) {
                    this.nodeEnterLeaveHandler({ type: 'mouseenter', node: activeNode });
                }, this);
            }
        },
        //
        switchVerticalArrow: function (arrowEl) {
            const arrowElement = getElement(arrowEl);
            if (!arrowElement || !arrowElement.classList) {
                return;
            }
            arrowElement.classList.toggle(this.options.icons.expandToUp);
            arrowElement.classList.toggle(this.options.icons.collapseToDown);
        },
        //
        switchHorizontalArrow: function (nodeEl) {
            const nodeElement = getElement(nodeEl);
            const opts = this.options;
            let hierarchyElement;
            let siblingsContainerElement;
            let leftEdgeElement;
            let rightEdgeElement;
            let previousSiblingElement;
            let nextSiblingElement;
            if (!nodeElement) {
                return;
            }
            hierarchyElement = nodeElement.closest('.hierarchy');
            siblingsContainerElement = nodeElement.closest('.nodes');
            leftEdgeElement = childrenOf(nodeElement).find(function (childEl) {
                return childEl.classList && childEl.classList.contains('leftEdge');
            }) || null;
            rightEdgeElement = childrenOf(nodeElement).find(function (childEl) {
                return childEl.classList && childEl.classList.contains('rightEdge');
            }) || null;
            if (opts.toggleSiblingsResp && (typeof opts.ajaxURL === 'undefined' || (siblingsContainerElement && getState(siblingsContainerElement, 'siblingsLoaded')))) {
                previousSiblingElement = hierarchyElement ? hierarchyElement.previousElementSibling : null;
                if (previousSiblingElement && leftEdgeElement) {
                    leftEdgeElement.setAttribute('aria-expanded', String(!previousSiblingElement.classList.contains('hidden')));
                    leftEdgeElement.classList.toggle(opts.icons.collapseToLeft, previousSiblingElement.classList.contains('hidden'));
                    leftEdgeElement.classList.toggle(opts.icons.expandToRight, !previousSiblingElement.classList.contains('hidden'));
                }
                nextSiblingElement = hierarchyElement ? hierarchyElement.nextElementSibling : null;
                if (nextSiblingElement && rightEdgeElement) {
                    rightEdgeElement.setAttribute('aria-expanded', String(!nextSiblingElement.classList.contains('hidden')));
                    rightEdgeElement.classList.toggle(opts.icons.expandToRight, nextSiblingElement.classList.contains('hidden'));
                    rightEdgeElement.classList.toggle(opts.icons.collapseToLeft, !nextSiblingElement.classList.contains('hidden'));
                }
            }
            else {
                const sibsVisible = this.getNodeState(nodeElement, 'siblings').visible;
                if (leftEdgeElement) {
                    leftEdgeElement.setAttribute('aria-expanded', String(sibsVisible));
                    leftEdgeElement.classList.toggle(opts.icons.expandToRight, sibsVisible);
                    leftEdgeElement.classList.toggle(opts.icons.collapseToLeft, !sibsVisible);
                }
                if (rightEdgeElement) {
                    rightEdgeElement.setAttribute('aria-expanded', String(sibsVisible));
                    rightEdgeElement.classList.toggle(opts.icons.collapseToLeft, sibsVisible);
                    rightEdgeElement.classList.toggle(opts.icons.expandToRight, !sibsVisible);
                }
            }
        },
        //
        repaint: function (node) {
            return node?.offsetWidth;
        },
        bindNodeEvents: function (chartElement) {
            const controlSelector = '.edge, .toggleBtn, .backToCompactSymbol, .backToLooseSymbol';
            const hoveredNodes = new WeakSet();
            let keyboardNode = null;
            const route = function (event) {
                const target = event.target;
                if (!isElementNode(target))
                    return;
                const node = target.closest('.node');
                if (!node || node.closest('.orgchart') !== chartElement) {
                    return;
                }
                const control = target.closest(controlSelector);
                const routed = { node: node, compactNode: node, edge: control, toggleButton: control, originalEvent: event };
                if (event.type === 'transitionend' || event.type === 'transitioncancel') {
                    if (target === node && event.propertyName && ['transform', 'opacity'].includes(event.propertyName)) {
                        this.scheduleMinimapUpdate(true);
                    }
                }
                else if (['mouseenter', 'mouseleave'].includes(event.type)) {
                    if (isNode(event.relatedTarget)
                        && node.contains(event.relatedTarget)) {
                        return;
                    }
                    if (event.type === 'mouseenter') {
                        hoveredNodes.add(node);
                    }
                    else {
                        hoveredNodes.delete(node);
                        if (keyboardNode === node)
                            return;
                    }
                    this.nodeEnterLeaveHandler(routed);
                }
                else if (event.type === 'focusin') {
                    keyboardNode = node;
                    this.nodeEnterLeaveHandler(routed);
                }
                else if (event.type === 'focusout') {
                    if (isElementNode(event.relatedTarget) && event.relatedTarget.closest('.node') === node)
                        return;
                    if (keyboardNode === node)
                        keyboardNode = null;
                    if (!hoveredNodes.has(node))
                        this.nodeEnterLeaveHandler(routed);
                }
                else if (event.type === 'keydown') {
                    if (keyboardNode !== node && ['Tab', 'Enter', ' '].includes(event.key || '')) {
                        keyboardNode = node;
                        this.nodeEnterLeaveHandler(routed);
                    }
                    if (control && control.parentElement === node && (event.key === 'Enter' || event.key === ' ')) {
                        event.preventDefault();
                        control.click();
                        if (control.matches('.backToCompactSymbol.hidden, .backToLooseSymbol.hidden')) {
                            node.querySelector(':scope > .backToCompactSymbol:not(.hidden), :scope > .backToLooseSymbol:not(.hidden)')?.focus();
                        }
                    }
                }
                else {
                    if (event.detail && keyboardNode === node)
                        keyboardNode = null;
                    this.nodeClickHandler(routed);
                    if (!control || control.parentElement !== node) {
                        return;
                    }
                    const handler = control.classList.contains('topEdge') ? this.topEdgeClickHandler
                        : control.classList.contains('bottomEdge') ? this.bottomEdgeClickHandler
                            : control.classList.contains('horizontalEdge') ? this.hEdgeClickHandler
                                : control.classList.contains('toggleBtn') ? this.toggleVNodes
                                    : control.classList.contains('backToCompactSymbol') ? this.backToCompactHandler : this.backToLooseHandler;
                    handler.call(this, routed);
                }
            }.bind(this);
            ['mouseenter', 'mouseleave', 'focusin', 'focusout', 'click', 'keydown', 'transitionend', 'transitioncancel'].forEach(function (type) {
                chartElement.addEventListener(type, route, true);
            });
        },
        // determines how to show arrow buttons
        nodeEnterLeaveHandler: function (event) {
            const nativeEvent = event.originalEvent || event;
            const eventType = nativeEvent.type;
            const nodeElement = event.node || getElement(nativeEvent.currentTarget);
            if (!nodeElement)
                return;
            if (!nodeElement || getState(nodeElement, 'updatingControls')) {
                return;
            }
            if (eventType === 'mouseleave' || eventType === 'focusout') {
                nodeElement.classList.remove('controls-active');
                this.removeNodeControls(nodeElement);
                return;
            }
            nodeElement.classList.add('controls-active');
            this.renderNodeControls(nodeElement);
            const toggle = nodeElement.querySelector(':scope > .toggleBtn');
            const topEdge = nodeElement.querySelector(':scope > .topEdge');
            const bottomEdge = nodeElement.querySelector(':scope > .bottomEdge');
            if (toggle) {
                const expanded = this.getNodeState(nodeElement, 'children').visible;
                toggle.setAttribute('aria-expanded', String(expanded));
                toggle.classList.toggle(this.options.icons.collapsed, !expanded);
                toggle.classList.toggle(this.options.icons.expanded, expanded);
            }
            if (topEdge) {
                const expanded = this.getNodeState(nodeElement, 'parent').visible;
                topEdge.setAttribute('aria-expanded', String(expanded));
                topEdge.classList.toggle(this.options.icons.expandToUp, !expanded);
                topEdge.classList.toggle(this.options.icons.collapseToDown, expanded);
            }
            if (bottomEdge) {
                const expanded = this.getNodeState(getChildControlNode(nodeElement), 'children').visible;
                bottomEdge.setAttribute('aria-expanded', String(expanded));
                bottomEdge.classList.toggle(this.options.icons.collapseToDown, !expanded);
                bottomEdge.classList.toggle(this.options.icons.expandToUp, expanded);
            }
            if (nodeElement.querySelector(':scope > .horizontalEdge')) {
                this.switchHorizontalArrow(nodeElement);
            }
        },
        //
        nodeClickHandler: function (event) {
            const chartElement = this.chart;
            const nativeEvent = event.originalEvent || event;
            const nodeElement = event.node || getElement(nativeEvent.currentTarget);
            if (!nodeElement)
                return;
            if (!chartElement || !nodeElement || !nodeElement.classList) {
                return;
            }
            if (isElementNode(nativeEvent.target) && nativeEvent.target.closest('.node') !== nodeElement) {
                return;
            }
            const data = getState(nodeElement, 'sourceData');
            if (this.tree && data && this.nodeIndex.get(data) === nodeElement) {
                changeSelection(this, data);
            }
            else {
                findAll(chartElement, '.focused').forEach(el => el.classList.remove('focused'));
                nodeElement.classList.add('focused');
            }
            if (!this.isInAction(nodeElement)) {
                nodeElement.focus({ preventScroll: true });
            }
        },
        addAncestors: function (data, parentId) {
            requireTree(this);
            data = cloneDatasource(data);
            const rootHierarchyElement = this.chart ? this.chart.querySelector(':scope > .nodes > .hierarchy') : null;
            let originalRootChildren;
            let ancestorWrapperElement;
            let targetParentNodeElement;
            let targetSiblingsContainerElement;
            if (!rootHierarchyElement) {
                return;
            }
            this.buildHierarchy(rootHierarchyElement, data);
            originalRootChildren = childrenOf(rootHierarchyElement).slice(0, 2);
            ancestorWrapperElement = getDocument().createElement('li');
            ancestorWrapperElement.className = 'hierarchy';
            rootHierarchyElement.insertBefore(ancestorWrapperElement, originalRootChildren[0] || null);
            originalRootChildren.forEach(function (childEl) {
                ancestorWrapperElement.appendChild(childEl);
            });
            targetParentNodeElement = getDocument().getElementById(String(parentId));
            targetSiblingsContainerElement = targetParentNodeElement
                ? (targetParentNodeElement?.parentElement ? childrenOf(targetParentNodeElement.parentElement) : []).find(function (childEl) {
                    return childEl !== targetParentNodeElement && childEl.classList && childEl.classList.contains('nodes');
                }) || null
                : null;
            if (targetSiblingsContainerElement && targetSiblingsContainerElement !== ancestorWrapperElement.parentElement) {
                targetSiblingsContainerElement.appendChild(ancestorWrapperElement);
            }
            this.refreshNodeControls(targetParentNodeElement);
        },
        addDescendants: function (data, parentEl) {
            requireTree(this);
            const orgChart = this;
            const parentElement = getElement(parentEl);
            let descendantsElement;
            if (!parentElement || !parentElement.parentElement) {
                return;
            }
            if (getState(parentElement, 'sourceData')) {
                this.addChildren(parentElement, data);
                return;
            }
            data = cloneDatasource(data);
            descendantsElement = getDocument().createElement('ul');
            descendantsElement.className = 'nodes';
            parentElement.after(descendantsElement);
            forEachValue(data, function () {
                const descendantHierarchyElement = getDocument().createElement('li');
                descendantHierarchyElement.className = 'hierarchy';
                descendantsElement.appendChild(descendantHierarchyElement);
                orgChart.buildHierarchy(descendantHierarchyElement, this);
            });
        },
        //
        HideFirstParentEnd: function (event) {
            const nativeEvent = event.originalEvent || event;
            const previousEdge = getElement(event.topEdge || nativeEvent.topEdge);
            const nodeElement = getElement(event.node || nativeEvent.node) || (previousEdge ? previousEdge.parentElement : null);
            const topEdgeElement = nodeElement ? nodeElement.querySelector(':scope > .topEdge') : null;
            if (this.isInAction(nodeElement)) {
                this.refreshNodeControls(nodeElement);
            }
        },
        // actions on clinking top edge of a node
        topEdgeClickHandler: function (event) {
            const orgChart = this;
            const nativeEvent = event.originalEvent || event;
            const nodeElement = event.node || getElement(nativeEvent.currentTarget);
            if (!nodeElement)
                return;
            const topEdgeElement = getElement(event.edge || nativeEvent.target);
            const parentEl = this.getParent(nodeElement);
            const parentState = this.getNodeState(nodeElement, 'parent');
            let parentSliding;
            let parentHiding;
            if (parentState.exist) {
                parentSliding = !!(parentEl && parentEl.classList && parentEl.classList.contains('sliding'));
                parentHiding = !!(parentEl && parentEl.classList && parentEl.classList.contains('slide-down'));
                if (parentSliding) {
                    return;
                }
                // hide the ancestor nodes and sibling nodes of the specified node
                if (parentState.visible && !parentHiding) {
                    this.hideParent(nodeElement);
                    if (parentEl) {
                        waitForTransition(parentEl, function (transitionEvent) {
                            transitionEvent.node = nodeElement;
                            orgChart.HideFirstParentEnd(transitionEvent);
                        });
                    }
                    this.triggerHideEvent(nodeElement, 'parent');
                }
                else { // show the ancestors and siblings
                    this.showParent(nodeElement);
                    this.triggerShowEvent(nodeElement, 'parent');
                }
            }
        },
        // actions on clinking bottom edge of a node
        bottomEdgeClickHandler: function (event) {
            const nativeEvent = event.originalEvent || event;
            const nodeElement = event.node || getElement(nativeEvent.currentTarget);
            if (!nodeElement)
                return;
            const childControlNode = getChildControlNode(nodeElement);
            const childrenState = this.getNodeState(childControlNode, 'children');
            let childNodesContainerElement;
            let childNodeElements;
            if (childrenState.exist) {
                childNodesContainerElement = getChildNodesContainer(childControlNode);
                childNodeElements = childNodesContainerElement ? this.getChildren(childControlNode) : [];
                if (childNodeElements.some(function (childNodeEl) { return childNodeEl.classList.contains('sliding'); })) {
                    return;
                }
                // hide the descendant nodes of the specified node
                if (childrenState.visible) {
                    this.hideChildren(childControlNode);
                    this.triggerHideEvent(nodeElement, 'children');
                }
                else { // show the descendants
                    this.showChildren(childControlNode);
                    this.triggerShowEvent(nodeElement, 'children');
                }
            }
        },
        // actions on clicking horizontal edges
        hEdgeClickHandler: function (event) {
            const nativeEvent = event.originalEvent || event;
            const nodeElement = event.node || getElement(nativeEvent.currentTarget);
            if (!nodeElement)
                return;
            const edgeElement = getElement(event.edge || nativeEvent.target);
            const opts = this.options;
            const siblingsState = this.getNodeState(nodeElement, 'siblings');
            let hierarchyElement;
            let siblingElements;
            let previousSiblingElement;
            let nextSiblingElement;
            if (siblingsState.exist) {
                hierarchyElement = nodeElement.closest('.hierarchy');
                siblingElements = hierarchyElement && hierarchyElement.parentElement
                    ? childrenOf(hierarchyElement.parentElement).filter(function (childEl) {
                        return childEl !== hierarchyElement;
                    })
                    : [];
                if (this.getSiblings(nodeElement).some(function (siblingEl) {
                    return siblingEl.classList.contains('sliding');
                }) || siblingElements.some(function (siblingEl) {
                    return siblingEl.querySelector('.sliding');
                })) {
                    return;
                }
                if (opts.toggleSiblingsResp) {
                    previousSiblingElement = hierarchyElement ? hierarchyElement.previousElementSibling : null;
                    nextSiblingElement = hierarchyElement ? hierarchyElement.nextElementSibling : null;
                    if (edgeElement && edgeElement.classList && edgeElement.classList.contains('leftEdge')) {
                        if (previousSiblingElement && previousSiblingElement.classList.contains('hidden')) {
                            this.showSiblings(nodeElement, 'left');
                            this.triggerShowEvent(nodeElement, 'siblings');
                        }
                        else {
                            this.hideSiblings(nodeElement, 'left');
                            this.triggerHideEvent(nodeElement, 'siblings');
                        }
                    }
                    else {
                        if (nextSiblingElement && nextSiblingElement.classList.contains('hidden')) {
                            this.showSiblings(nodeElement, 'right');
                            this.triggerShowEvent(nodeElement, 'siblings');
                        }
                        else {
                            this.hideSiblings(nodeElement, 'right');
                            this.triggerHideEvent(nodeElement, 'siblings');
                        }
                    }
                }
                else {
                    if (siblingsState.visible) {
                        this.hideSiblings(nodeElement);
                        this.triggerHideEvent(nodeElement, 'siblings');
                    }
                    else {
                        this.showSiblings(nodeElement);
                        this.triggerShowEvent(nodeElement, 'siblings');
                    }
                }
            }
        },
        // show the compact node's children in the compact mode
        backToCompactHandler: function (event) {
            const nativeEvent = event.originalEvent || event;
            const compactNodeEl = event.compactNode || getElement(nativeEvent.currentTarget);
            let nestedLooseModeElements;
            let backToCompactSymbolElement;
            let backToLooseSymbolElement;
            if (!compactNodeEl) {
                return;
            }
            compactNodeEl.classList.remove('looseMode');
            this.tree?.recordCollapse(compactNodeEl, true);
            const familyContainer = getChildNodesContainer(compactNodeEl);
            if (familyContainer && familyContainer.classList.contains('compact-family')) {
                familyContainer.classList.add('hidden');
            }
            nestedLooseModeElements = findAll(compactNodeEl, '.looseMode').concat(familyContainer ? findAll(familyContainer, '.looseMode') : []);
            nestedLooseModeElements.forEach((nestedLooseModeEl) => {
                this.tree?.recordCollapse(nestedLooseModeEl, true);
                const nestedBackToCompactSymbolElement = childrenOf(nestedLooseModeEl).find(function (childEl) {
                    return childEl.classList && childEl.classList.contains('backToCompactSymbol');
                }) || null;
                const nestedBackToLooseSymbolElement = childrenOf(nestedLooseModeEl).find(function (childEl) {
                    return childEl.classList && childEl.classList.contains('backToLooseSymbol');
                }) || null;
                nestedLooseModeEl.classList.remove('looseMode');
                const nestedContainer = getChildNodesContainer(nestedLooseModeEl);
                if (nestedContainer && nestedContainer.classList.contains('compact-family')) {
                    nestedContainer.classList.add('hidden');
                }
                if (nestedBackToCompactSymbolElement) {
                    nestedBackToCompactSymbolElement.classList.add('hidden');
                }
                if (nestedBackToLooseSymbolElement) {
                    nestedBackToLooseSymbolElement.classList.remove('hidden');
                }
            });
            backToCompactSymbolElement = childrenOf(compactNodeEl).find(function (childEl) {
                return childEl.classList && childEl.classList.contains('backToCompactSymbol');
            }) || null;
            backToLooseSymbolElement = childrenOf(compactNodeEl).find(function (childEl) {
                return childEl.classList && childEl.classList.contains('backToLooseSymbol');
            }) || null;
            if (backToCompactSymbolElement) {
                backToCompactSymbolElement.classList.add('hidden');
            }
            if (backToLooseSymbolElement) {
                backToLooseSymbolElement.classList.remove('hidden');
            }
        },
        // show the compact node's children in the loose mode
        backToLooseHandler: function (event) {
            const nativeEvent = event.originalEvent || event;
            const compactNodeEl = event.compactNode || getElement(nativeEvent.currentTarget);
            let backToLooseSymbolElement;
            let backToCompactSymbolElement;
            if (!compactNodeEl) {
                return;
            }
            compactNodeEl.classList.add('looseMode');
            this.tree?.recordCollapse(compactNodeEl, false);
            const familyContainer = getChildNodesContainer(compactNodeEl);
            if (familyContainer && familyContainer.classList.contains('compact-family')) {
                familyContainer.classList.remove('hidden');
            }
            this.getChildren(compactNodeEl).forEach(function (childElement) {
                childElement.classList.remove('slide-up');
            });
            backToLooseSymbolElement = childrenOf(compactNodeEl).find(function (childEl) {
                return childEl.classList && childEl.classList.contains('backToLooseSymbol');
            }) || null;
            backToCompactSymbolElement = childrenOf(compactNodeEl).find(function (childEl) {
                return childEl.classList && childEl.classList.contains('backToCompactSymbol');
            }) || null;
            if (backToLooseSymbolElement) {
                backToLooseSymbolElement.classList.add('hidden');
            }
            if (backToCompactSymbolElement) {
                backToCompactSymbolElement.classList.remove('hidden');
            }
        },
        //
        expandVNodesEnd: function (event) {
            const nativeEvent = event.originalEvent || event;
            const verticalNodeElements = event.vNodes || nativeEvent.vNodes;
            getElements(verticalNodeElements).forEach(function (verticalNodeEl) {
                if (verticalNodeEl.classList) {
                    verticalNodeEl.classList.remove('sliding');
                }
            });
            this.refreshNodeControls(event.node || nativeEvent.node);
        },
        //
        collapseVNodesEnd: function (event) {
            const nativeEvent = event.originalEvent || event;
            const verticalNodeElements = event.vNodes || nativeEvent.vNodes;
            getElements(verticalNodeElements).forEach(function (verticalNodeEl) {
                const verticalNodesWrapperElement = verticalNodeEl && typeof verticalNodeEl.closest === 'function'
                    ? verticalNodeEl.closest('ul')
                    : null;
                if (verticalNodeEl.classList) {
                    verticalNodeEl.classList.remove('sliding');
                }
                if (verticalNodesWrapperElement && verticalNodesWrapperElement.classList) {
                    verticalNodesWrapperElement.classList.add('hidden');
                }
            });
            this.refreshNodeControls(event.node || nativeEvent.node);
        },
        // event handler for toggle buttons in Hybrid(horizontal + vertical) OrgChart
        toggleVNodes: function (event) {
            const orgChart = this;
            const nativeEvent = event.originalEvent || event;
            const toggleBtnEl = event.toggleButton || getElement(nativeEvent.target);
            const descendantWrapperElement = toggleBtnEl && toggleBtnEl.parentElement ? toggleBtnEl.parentElement.nextElementSibling : null;
            let descendantNodeElements;
            let childNodeElements;
            if (!toggleBtnEl || !descendantWrapperElement) {
                return;
            }
            descendantNodeElements = findAll(descendantWrapperElement, '.node');
            childNodeElements = childrenOf(descendantWrapperElement).map(function (childEl) {
                return childEl.querySelector('.node');
            }).filter(node => node !== null);
            if (childNodeElements.some(function (childNodeEl) { return childNodeEl.classList.contains('sliding'); })) {
                return;
            }
            toggleBtnEl.classList.toggle(this.options.icons.collapsed);
            toggleBtnEl.classList.toggle(this.options.icons.expanded);
            const expanding = descendantWrapperElement.classList.contains('hidden') || descendantNodeElements[0]?.classList.contains('slide-up');
            if (toggleBtnEl.parentElement)
                this.tree?.recordCollapse(toggleBtnEl.parentElement, !expanding);
            if (expanding) {
                descendantWrapperElement.classList.remove('hidden');
                this.repaint(childNodeElements[0]);
                childNodeElements.forEach(function (childNodeEl) {
                    childNodeEl.classList.add('sliding');
                    childNodeEl.classList.remove('slide-up');
                });
                if (childNodeElements[0]) {
                    waitForTransition(childNodeElements[0], function (transitionEvent) {
                        transitionEvent.node = toggleBtnEl.parentElement;
                        transitionEvent.vNodes = childNodeElements;
                        orgChart.expandVNodesEnd(transitionEvent);
                    });
                }
            }
            else {
                descendantNodeElements.forEach(function (descendantNodeEl) {
                    descendantNodeEl.classList.add('sliding', 'slide-up');
                });
                if (descendantNodeElements[0]) {
                    waitForTransition(descendantNodeElements[0], function (transitionEvent) {
                        transitionEvent.node = toggleBtnEl.parentElement;
                        transitionEvent.vNodes = descendantNodeElements;
                        orgChart.collapseVNodesEnd(transitionEvent);
                    });
                }
                descendantNodeElements.forEach(function (descendantNodeEl) {
                    findAll(descendantNodeEl, '.toggleBtn').forEach(function (nestedToggleBtnEl) {
                        nestedToggleBtnEl.classList.remove(this.options.icons.collapsed, this.options.icons.expanded);
                    }, this);
                }, this);
            }
        },
        //
    };
    function dropSnapshots(source, parent, target) {
        return { draggedData: snapshotOf(source), parentData: parent ? snapshotOf(parent) : null, targetData: snapshotOf(target) };
    }
    const dragDropMethods = {
        createGhostNode: function (event) {
            const nativeEvent = nativeOf(event);
            const sourceNodeEl = event.sourceNode || getElement(nativeEvent.target);
            const chartElement = sourceNodeEl && typeof sourceNodeEl.closest === 'function'
                ? sourceNodeEl.closest('.orgchart')
                : null;
            const opts = this.options;
            const origEvent = nativeEvent;
            const isFirefox = /firefox/.test(getWindow().navigator.userAgent.toLowerCase());
            let sourceRect;
            let isVerticalChartDirection;
            let scaleFactor;
            let ghostNodeEl, nodeCoverEl;
            if (!sourceNodeEl || !chartElement || !origEvent.dataTransfer) {
                return;
            }
            if (!getDocument().querySelector('.ghost-node')) {
                ghostNodeEl = getDocument().createElementNS("http://www.w3.org/2000/svg", "svg");
                if (!ghostNodeEl.classList)
                    return;
                ghostNodeEl.classList.add('ghost-node');
                nodeCoverEl = getDocument().createElementNS('http://www.w3.org/2000/svg', 'rect');
                ghostNodeEl.appendChild(nodeCoverEl);
                chartElement.appendChild(ghostNodeEl);
            }
            else {
                ghostNodeEl = chartElement.querySelector('.ghost-node');
                nodeCoverEl = ghostNodeEl ? ghostNodeEl.firstElementChild : null;
            }
            if (!ghostNodeEl || !nodeCoverEl) {
                return;
            }
            sourceRect = sourceNodeEl.getBoundingClientRect();
            isVerticalChartDirection = opts.direction === 't2b' || opts.direction === 'b2t';
            scaleFactor = getChartTransform(chartElement).scale;
            ghostNodeEl.setAttribute('width', String(isVerticalChartDirection ? sourceRect.width : sourceRect.height));
            ghostNodeEl.setAttribute('height', String(isVerticalChartDirection ? sourceRect.height : sourceRect.width));
            nodeCoverEl.setAttribute('x', String(5 * scaleFactor));
            nodeCoverEl.setAttribute('y', String(5 * scaleFactor));
            nodeCoverEl.setAttribute('width', String(120 * scaleFactor));
            nodeCoverEl.setAttribute('height', String(40 * scaleFactor));
            nodeCoverEl.setAttribute('rx', String(4 * scaleFactor));
            nodeCoverEl.setAttribute('ry', String(4 * scaleFactor));
            nodeCoverEl.setAttribute('stroke-width', String(1 * scaleFactor));
            let xOffset = origEvent.offsetX * scaleFactor;
            let yOffset = origEvent.offsetY * scaleFactor;
            if (opts.direction === 'l2r') {
                xOffset = origEvent.offsetY * scaleFactor;
                yOffset = origEvent.offsetX * scaleFactor;
            }
            else if (opts.direction === 'r2l') {
                xOffset = sourceRect.width - origEvent.offsetY * scaleFactor;
                yOffset = origEvent.offsetX * scaleFactor;
            }
            else if (opts.direction === 'b2t') {
                xOffset = sourceRect.width - origEvent.offsetX * scaleFactor;
                yOffset = sourceRect.height - origEvent.offsetY * scaleFactor;
            }
            if (isFirefox) { // hack for old version of Firefox(< 48.0)
                nodeCoverEl.setAttribute('fill', 'rgb(255, 255, 255)');
                nodeCoverEl.setAttribute('stroke', 'rgb(191, 0, 0)');
                const ghostNodeImageEl = getDocument().createElement('img');
                ghostNodeImageEl.src = 'data:image/svg+xml;utf8,' + (new XMLSerializer()).serializeToString(ghostNodeEl);
                origEvent.dataTransfer.setDragImage(ghostNodeImageEl, xOffset, yOffset);
            }
            else {
                // IE/Edge do not support this, so only use it if we can
                if (origEvent.dataTransfer.setDragImage)
                    origEvent.dataTransfer.setDragImage(ghostNodeEl, xOffset, yOffset);
            }
        },
        // get the level amount of a hierachy
        getUpperLevel: function (nodeEl) {
            const nodeElement = getElement(nodeEl);
            let currentElement;
            let levelCount = 0;
            if (!nodeElement || !nodeElement.matches('.node')) {
                return 0;
            }
            currentElement = nodeElement;
            while (currentElement) {
                levelCount += 1;
                currentElement = this.getParent(currentElement);
            }
            return levelCount;
        },
        // get the level amount of a hierachy
        getLowerLevel: function (nodeEl) {
            const nodeElement = getElement(nodeEl);
            let levelCount = 1;
            let currentLevelNodes;
            if (!nodeElement || !nodeElement.matches('.node')) {
                return 0;
            }
            currentLevelNodes = this.getChildren(nodeElement);
            while (currentLevelNodes.length) {
                const nextLevelNodes = [];
                levelCount += 1;
                currentLevelNodes.forEach(function (childNodeEl) {
                    Array.prototype.push.apply(nextLevelNodes, this.getChildren(childNodeEl));
                }, this);
                currentLevelNodes = nextLevelNodes;
            }
            return levelCount;
        },
        // get nodes in level order traversal
        getLevelOrderNodes: function (rootEl) {
            const rootElement = getElement(rootEl);
            let pendingNodeElements = [];
            const nodesByLevel = [];
            if (!rootElement) {
                return [];
            }
            pendingNodeElements.push(rootElement);
            while (pendingNodeElements.length) {
                const levelNodeElements = pendingNodeElements;
                pendingNodeElements = [];
                levelNodeElements.forEach(function (node) {
                    Array.prototype.push.apply(pendingNodeElements, this.getChildren(node));
                }, this);
                nodesByLevel.push(levelNodeElements);
            }
            return nodesByLevel;
        },
        //
        filterAllowedDropNodes: function (draggedEl) {
            const draggedNodeEl = getElement(draggedEl);
            const opts = this.options;
            const chartElement = this.chart;
            if (!chartElement) {
                return;
            }
            // what is being dragged?  a node, or something within a node?
            const draggableHostEl = draggedNodeEl?.closest?.('[draggable]');
            const draggedRoot = draggableHostEl?.classList.contains('node') ? draggedNodeEl?.closest('.node') : null;
            const draggedParentNodeEl = draggedNodeEl ? this.getParent(draggedNodeEl) : null;
            const pendingNodes = draggedRoot ? [draggedRoot] : [];
            const excludedNodeEls = new Set();
            let currentNode;
            while ((currentNode = pendingNodes.pop()) !== undefined) {
                excludedNodeEls.add(currentNode);
                Array.prototype.push.apply(pendingNodes, this.getChildren(currentNode));
            }
            setState(chartElement, 'dragged', draggedNodeEl);
            findAll(chartElement, '.node').forEach(function (node) {
                node.classList.remove('allowedDrop');
                if (!excludedNodeEls.has(node) && (!opts.sortableSiblings || opts.draggable
                    || (draggedRoot && sortablePair(draggedRoot, node)))) {
                    if (opts.dropCriteria) {
                        if (draggedNodeEl && opts.dropCriteria(draggedNodeEl, draggedParentNodeEl, node)) {
                            node.classList.add('allowedDrop');
                        }
                    }
                    else {
                        node.classList.add('allowedDrop');
                    }
                }
            });
        },
        //
        dragstartHandler: function (event) {
            const nativeEvent = nativeOf(event);
            const draggedNodeEl = event.draggedNode || getElement(nativeEvent.target);
            const chartElement = this.chart;
            const transformValue = chartElement
                ? (chartElement.style.transform || getWindow().getComputedStyle(chartElement).transform || 'none')
                : 'none';
            if (!nativeEvent.dataTransfer || !draggedNodeEl)
                return;
            nativeEvent.dataTransfer.setData('text/html', 'hack for firefox');
            // if users enable zoom or direction options
            if (transformValue !== 'none') {
                this.createGhostNode({
                    sourceNode: draggedNodeEl,
                    originalEvent: nativeEvent
                });
            }
            this.filterAllowedDropNodes(draggedNodeEl);
        },
        //
        dragoverHandler: function (event) {
            const nativeEvent = nativeOf(event);
            const dropZoneEl = event.dropZone || getElement(nativeEvent.currentTarget);
            const sorting = this.options.sortableSiblings && getState(this.chart, 'dragged')?.matches('.node');
            const intent = sorting && dropZoneEl ? dropIntent(this, dropZoneEl, nativeEvent) : null;
            if (sorting)
                markDrop(this, dropZoneEl, intent?.marker);
            if (!dropZoneEl?.classList.contains('allowedDrop') || (sorting && !intent)) {
                if (nativeEvent.dataTransfer)
                    nativeEvent.dataTransfer.dropEffect = 'none';
            }
            else {
                // default action for drag-and-drop of div is not to drop, so preventing default action for nodes which have allowedDrop class
                //to fix drag and drop on IE and Edge
                if (typeof nativeEvent.preventDefault === 'function') {
                    nativeEvent.preventDefault();
                }
            }
        },
        //
        dragendHandler: function () {
            const chartElement = this.chart;
            if (!chartElement) {
                return;
            }
            if (this.options.sortableSiblings) {
                markDrop(this);
                setState(chartElement, 'dragged', null);
            }
            findAll(chartElement, '.allowedDrop').forEach(function (node) {
                node.classList.remove('allowedDrop');
            });
        },
        // when user drops the node, it will be removed from original parent node and be added to new parent node
        dropHandler: async function (event) {
            const nativeEvent = event.originalEvent || event;
            const chartElement = this.chart;
            const dropZoneEl = event.dropZone || getElement(nativeEvent.currentTarget);
            const draggedEl = chartElement ? getElement(getState(chartElement, 'dragged')) : null;
            const chartOptions = chartElement ? getState(chartElement, 'options') : null;
            let draggedParentNodeEl;
            let dropChildrenContainerEl;
            let draggedHierarchyEl;
            let draggedParentChildrenContainerEl;
            let remainingHierarchyEls;
            // Pass on drops which are not nodes (since they are not our doing)
            if (!draggedEl || !draggedEl.classList || !draggedEl.classList.contains('node')) {
                if (chartElement) {
                    chartElement.dispatchEvent(createTriggeredEvent('otherdropped.orgchart', {
                        'draggedItem': draggedEl,
                        'dropZone': dropZoneEl
                    }));
                }
                return;
            }
            if (!dropZoneEl || !dropZoneEl.classList || !dropZoneEl.classList.contains('allowedDrop')) {
                // We are trying to drop a node into a node which isn't allowed
                // IE/Edge have a habit of allowing this, so we need our own double-check
                return;
            }
            draggedParentNodeEl = this.getParent(draggedEl);
            const intent = this.options.sortableSiblings ? dropIntent(this, dropZoneEl, nativeEvent) : null;
            if (this.options.sortableSiblings && !intent)
                return;
            const position = intent?.position;
            const dropEvent = createEventLike('nodedrop.orgchart');
            if (chartElement) {
                const source = getState(draggedEl, 'sourceData');
                const target = getState(dropZoneEl, 'sourceData');
                const triggeredDropEvent = createTriggeredEvent(dropEvent, {
                    ...(source && target ? dropSnapshots(source, draggedParentNodeEl && getState(draggedParentNodeEl, 'sourceData'), target) : {}),
                    'draggedNode': draggedEl,
                    'dragZone': draggedParentNodeEl,
                    'dropZone': dropZoneEl,
                    ...(position ? { position } : {})
                });
                triggeredDropEvent.delegateTarget = chartElement;
                chartElement.dispatchEvent(triggeredDropEvent);
                dropEvent.defaultPrevented = triggeredDropEvent.defaultPrevented;
            }
            if (dropEvent.isDefaultPrevented()) {
                return;
            }
            if (this.options.sortableSiblings)
                this.dragendHandler();
            if (position) {
                moveSibling(this, draggedEl, dropZoneEl, position);
                return;
            }
            const sourceData = getState(draggedEl, 'sourceData');
            const parentData = draggedParentNodeEl ? getState(draggedParentNodeEl, 'sourceData') : null;
            const targetData = getState(dropZoneEl, 'sourceData');
            const datasource = getState(chartElement, 'datasource') || chartOptions.data;
            const sourceLocation = sourceData ? findDataLocation(datasource, sourceData) : null;
            if (sourceData && targetData && findDataLocation(sourceData, targetData)) {
                return;
            }
            const needsRebuild = Array.isArray(datasource) || this.options.compact || chartOptions.verticalLevel
                || chartElement.querySelector('.node.compact, .nodes.vertical') || hasHybridNodes(datasource);
            if (needsRebuild && sourceLocation && sourceLocation.list && targetData) {
                const affectedData = getCommonAncestorData(this, draggedParentNodeEl, dropZoneEl);
                sourceLocation.list.splice(sourceLocation.index, 1);
                if (!sourceLocation.list.length && sourceLocation.outerList) {
                    sourceLocation.outerList.splice(sourceLocation.outerIndex, 1);
                }
                if (sourceLocation.parent && sourceLocation.parent.children && !sourceLocation.parent.children.length) {
                    delete sourceLocation.parent.children;
                }
                const isGrouped = Array.isArray(datasource) || (targetData.children && Array.isArray(targetData.children[0]));
                if (!targetData.children) {
                    targetData.children = [];
                }
                targetData.children.push(isGrouped ? [sourceData] : sourceData);
                rebuildFromData(this, targetData, null, affectedData || datasource);
                return;
            }
            if (sourceData && parentData && targetData && parentData.children
                && parentData.children.indexOf(sourceData) !== -1) {
                parentData.children.splice(parentData.children.indexOf(sourceData), 1);
                if (!parentData.children.length) {
                    delete parentData.children;
                }
                if (!targetData.children) {
                    targetData.children = [];
                }
                targetData.children.push(sourceData);
                sourceData.parentId = targetData[chartOptions.nodeId];
                getState(draggedEl, 'nodeData').parentId = sourceData.parentId;
                draggedEl.setAttribute('data-parent', sourceData.parentId);
            }
            // The folowing code snippets are used to process horizontal chart
            draggedHierarchyEl = draggedEl.closest('.hierarchy');
            if (!draggedHierarchyEl)
                return;
            dropChildrenContainerEl = (dropZoneEl?.parentElement ? childrenOf(dropZoneEl.parentElement) : []).find(function (childEl) {
                return childEl !== dropZoneEl && childEl.classList && childEl.classList.contains('nodes');
            }) || null;
            // firstly, deal with the hierarchy of drop zone
            if (!dropChildrenContainerEl) { // if the drop zone is a leaf node
                dropChildrenContainerEl = getDocument().createElement('ul');
                dropChildrenContainerEl.className = 'nodes';
                dropZoneEl.after(dropChildrenContainerEl);
            }
            dropChildrenContainerEl.appendChild(draggedHierarchyEl);
            // secondly, deal with the hierarchy of dragged node
            draggedParentChildrenContainerEl = (draggedParentNodeEl?.parentElement ? childrenOf(draggedParentNodeEl.parentElement) : []).find(function (childEl) {
                return childEl !== draggedParentNodeEl && childEl.classList && childEl.classList.contains('nodes');
            }) || null;
            remainingHierarchyEls = draggedParentChildrenContainerEl
                ? childrenOf(draggedParentChildrenContainerEl).filter(function (childEl) {
                    return childEl.classList && childEl.classList.contains('hierarchy');
                })
                : [];
            if (remainingHierarchyEls.length === 0) {
                if (draggedParentChildrenContainerEl) {
                    draggedParentChildrenContainerEl.remove();
                }
            }
            dropChildrenContainerEl.classList.remove('hidden');
            dropZoneEl.closest('.hierarchy')?.classList.remove('isChildrenCollapsed');
            this.getChildren(dropZoneEl).forEach(function (childNode) {
                childNode.classList.remove('slide-up', 'sliding');
                childNode.closest('.hierarchy')?.classList.remove('isCollapsedDescendant');
            });
            this.refreshNodeControls(draggedParentNodeEl);
            this.refreshNodeControls(dropZoneEl);
            synchronizeNodeData(this, draggedEl, this.getUpperLevel(draggedEl), targetData);
            this.scheduleMinimapUpdate(true);
        },
        //
        touchstartHandler: function (event) {
            const nativeEvent = nativeOf(event);
            if (this.touchHandled)
                return;
            if ('touches' in nativeEvent && nativeEvent.touches.length > 1)
                return;
            this.touchHandled = true;
            this.touchMoved = false; // this is so we can work out later if this was a 'press' or a 'drag' touch
            if (typeof nativeEvent.preventDefault === 'function') {
                nativeEvent.preventDefault();
            }
        },
        //
        touchmoveHandler: function (event) {
            const nativeEvent = nativeOf(event);
            const draggedNodeEl = event.draggedNode || getElement(nativeEvent.currentTarget || nativeEvent.target);
            const chartElement = this.chart;
            let cachedDraggedNodeEl;
            let touchedElement;
            let candidateDropNodeEl;
            if (!this.touchHandled)
                return;
            if ('touches' in nativeEvent && nativeEvent.touches.length > 1)
                return;
            if (typeof nativeEvent.preventDefault === 'function') {
                nativeEvent.preventDefault();
            }
            if (!this.touchMoved) {
                // we do not bother with createGhostNode (dragstart does) since the touch event does not have a dataTransfer property
                this.filterAllowedDropNodes(draggedNodeEl); // will also cache the dragged node on the chart element for us
                // create an image which can be used to illustrate the drag (our own createGhostNode)
                cachedDraggedNodeEl = chartElement ? getElement(getState(chartElement, 'dragged')) : null;
                if (!cachedDraggedNodeEl) {
                    return;
                }
                this.touchDragImage = this.createDragImage(nativeEvent, cachedDraggedNodeEl);
            }
            this.touchMoved = true;
            // move our dragimage so it follows our finger
            this.moveDragImage(nativeEvent, this.touchDragImage ?? null);
            touchedElement = getDocument().elementFromPoint(nativeEvent.touches[0].clientX, nativeEvent.touches[0].clientY);
            candidateDropNodeEl = touchedElement && typeof touchedElement.closest === 'function'
                ? touchedElement.closest('div.node')
                : null;
            if (this.options.sortableSiblings) {
                const point = nativeEvent.touches[0];
                candidateDropNodeEl = touchedElement && gapTarget(this, touchedElement, point) || candidateDropNodeEl;
                const intent = candidateDropNodeEl && dropIntent(this, candidateDropNodeEl, point);
                markDrop(this, candidateDropNodeEl, intent?.marker);
                if (!intent)
                    candidateDropNodeEl = null;
            }
            if (candidateDropNodeEl && candidateDropNodeEl.classList && candidateDropNodeEl.classList.contains('allowedDrop')) {
                this.touchTargetNode = candidateDropNodeEl;
            }
            else {
                this.touchTargetNode = null;
            }
        },
        //
        touchendHandler: function (event) {
            const nativeEvent = nativeOf(event);
            let firstTouch;
            let targetEl;
            let fakeMouseClickEvent;
            if (!this.touchHandled) {
                return;
            }
            this.destroyDragImage();
            if (this.touchMoved) {
                // we've had movement, so this was a 'drag' touch
                if (this.touchTargetNode) {
                    const point = this.options.sortableSiblings && nativeEvent.changedTouches?.[0];
                    const syntheticDropEvent = { dropZone: this.touchTargetNode, ...(point ? { clientX: point.clientX, clientY: point.clientY } : {}) };
                    this.dropHandler(syntheticDropEvent);
                    this.touchTargetNode = null;
                }
                this.dragendHandler();
            }
            else {
                // we did not move, so this was a 'press' touch (fake a click)
                firstTouch = nativeEvent.changedTouches[0];
                targetEl = nativeEvent.target;
                fakeMouseClickEvent = new (getWindow().MouseEvent)('click', {
                    bubbles: true,
                    cancelable: true,
                    view: getWindow(),
                    screenX: firstTouch.screenX,
                    screenY: firstTouch.screenY,
                    clientX: firstTouch.clientX,
                    clientY: firstTouch.clientY,
                    ctrlKey: nativeEvent.ctrlKey,
                    altKey: nativeEvent.altKey,
                    shiftKey: nativeEvent.shiftKey,
                    metaKey: nativeEvent.metaKey,
                    button: 0
                });
                targetEl?.dispatchEvent(fakeMouseClickEvent);
            }
            this.touchHandled = false;
        },
        //
        createDragImage: function (event, sourceEl) {
            const clonePreview = function (element) {
                const clone = element.cloneNode(false);
                Array.from(element.childNodes).forEach(function (child) {
                    if (isElementNode(child) && child.matches('.node, .nodes')) {
                        return;
                    }
                    clone.appendChild(isElementNode(child) ? clonePreview(child) : child.cloneNode(true));
                });
                return clone;
            };
            const dragImageEl = clonePreview(sourceEl);
            this.copyStyle(sourceEl, dragImageEl);
            if (sourceEl.querySelector(':scope > .node, :scope > .nodes')) {
                const style = getWindow().getComputedStyle(sourceEl);
                const title = sourceEl.querySelector(':scope > .title');
                const content = sourceEl.querySelector(':scope > .content');
                const horizontalInset = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
                    + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
                const verticalInset = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
                    + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
                if (title) {
                    dragImageEl.style.width = (Math.max(title.offsetWidth, content ? content.offsetWidth : 0) + horizontalInset) + 'px';
                    dragImageEl.style.height = (title.offsetHeight + (content ? content.offsetHeight : 0) + verticalInset) + 'px';
                    dragImageEl.style.display = 'block';
                }
            }
            dragImageEl.style.top = dragImageEl.style.left = '-9999px';
            const sourceRect = sourceEl.getBoundingClientRect();
            const sourcePoint = this.getTouchPoint(event);
            this.touchDragImageOffset = { x: sourcePoint.x - sourceRect.left, y: sourcePoint.y - sourceRect.top };
            dragImageEl.style.opacity = '0.5';
            getDocument().body.appendChild(dragImageEl);
            return dragImageEl;
        },
        //
        destroyDragImage: function () {
            if (this.touchDragFrame !== undefined && this.touchDragFrame !== null) {
                if (getWindow().cancelAnimationFrame) {
                    getWindow().cancelAnimationFrame(this.touchDragFrame);
                }
                else {
                    getWindow().clearTimeout(this.touchDragFrame);
                }
            }
            if (this.touchDragImage && this.touchDragImage.parentElement)
                this.touchDragImage.parentElement.removeChild(this.touchDragImage);
            this.touchDragImageOffset = null;
            this.touchDragImage = null;
            this.touchDragFrame = null;
            this.touchDragPoint = null;
        },
        //
        copyStyle: function (sourceEl, targetEl) {
            // remove potentially troublesome attributes
            const badAttributes = ['id', 'class', 'style', 'draggable'];
            badAttributes.forEach(function (attributeName) {
                targetEl.removeAttribute(attributeName);
            });
            // copy canvas content
            if (sourceEl instanceof HTMLCanvasElement && targetEl instanceof HTMLCanvasElement) {
                const sourceCanvas = sourceEl;
                const targetCanvas = targetEl;
                targetCanvas.width = sourceCanvas.width;
                targetCanvas.height = sourceCanvas.height;
                targetCanvas.getContext('2d')?.drawImage(sourceCanvas, 0, 0);
            }
            // copy style (without transitions)
            const computedStyle = getWindow().getComputedStyle(sourceEl);
            ['display', 'box-sizing', 'position', 'top', 'left', 'right', 'bottom', 'width', 'height', 'min-width',
                'max-width', 'min-height', 'max-height', 'margin', 'padding', 'border', 'border-radius', 'background',
                'color', 'font', 'line-height', 'text-align', 'text-overflow', 'white-space', 'overflow', 'opacity',
                'transform', 'transform-origin', 'grid-template-columns', 'gap', 'align-items', 'justify-content', 'box-shadow']
                .forEach(function (property) { targetEl.style.setProperty(property, computedStyle.getPropertyValue(property)); });
            targetEl.style.pointerEvents = 'none';
            // and repeat for all children
            childrenOf(sourceEl).filter(child => !child.matches('.node, .nodes'))
                .forEach((child, index) => {
                const target = targetEl.children[index];
                if (target && isStyledElement(target))
                    this.copyStyle(child, target);
            });
        },
        //
        getTouchPoint: function (event) {
            const nativeEvent = nativeOf(event);
            const point = 'touches' in nativeEvent ? nativeEvent.touches[0] : nativeEvent;
            return {
                x: point.clientX,
                y: point.clientY
            };
        },
        //
        moveDragImage: function (event, dragImageEl) {
            if (!event || !dragImageEl)
                return;
            const orgChartMaster = this;
            this.touchDragPoint = this.getTouchPoint(event);
            if (this.touchDragFrame !== undefined && this.touchDragFrame !== null) {
                return;
            }
            const schedule = getWindow().requestAnimationFrame
                ? getWindow().requestAnimationFrame.bind(getWindow())
                : function (callback) { return getWindow().setTimeout(callback, 0); };
            this.touchDragFrame = schedule(function () {
                orgChartMaster.touchDragFrame = null;
                const touchPoint = orgChartMaster.touchDragPoint;
                const dragImageStyle = dragImageEl.style;
                dragImageStyle.position = 'fixed';
                dragImageStyle.pointerEvents = 'none';
                dragImageStyle.zIndex = '999999';
                if (touchPoint && orgChartMaster.touchDragImageOffset) {
                    dragImageStyle.left = '0';
                    dragImageStyle.top = '0';
                    dragImageStyle.transform = 'translate(' + Math.round(touchPoint.x - orgChartMaster.touchDragImageOffset.x)
                        + 'px, ' + Math.round(touchPoint.y - orgChartMaster.touchDragImageOffset.y) + 'px)';
                }
            });
        },
        //
        bindDragDrop: function (nodeEl) {
            const nodeElement = getElement(nodeEl);
            if (!nodeElement) {
                return;
            }
            if (getState(nodeElement, 'dragDropBound')) {
                return;
            }
            setState(nodeElement, 'dragDropBound', true);
            const bind = (eventType, handler) => {
                nodeElement.addEventListener(eventType, event => {
                    let node = isElementNode(event.target) ? event.target.closest('.node') : null;
                    if (this.options.sortableSiblings && (eventType === 'dragover' || eventType === 'drop')
                        && isElementNode(event.target) && 'clientX' in event && 'clientY' in event) {
                        node = gapTarget(this, event.target, event) || node;
                        if (!node)
                            markDrop(this);
                    }
                    if (node && (!this.options.sortableSiblings || node.closest('.orgchart') === this.chart)
                        && (nodeElement === this.chart || node === nodeElement)) {
                        handler.call(this, { draggedNode: node, dropZone: node, originalEvent: event });
                    }
                }, { passive: false });
            };
            bind('dragstart', this.dragstartHandler);
            bind('dragover', this.dragoverHandler);
            bind('dragend', this.dragendHandler);
            if (this.options.sortableSiblings) {
                nodeElement.addEventListener('dragleave', event => {
                    const marked = getState(nodeElement, 'dropMarker');
                    if (marked && (!isElementNode(event.relatedTarget) || !marked.contains(event.relatedTarget)))
                        markDrop(this);
                });
            }
            bind('drop', this.dropHandler);
            bind('touchstart', this.touchstartHandler);
            bind('touchmove', this.touchmoveHandler);
            bind('touchend', this.touchendHandler);
            bind('touchcancel', () => {
                this.destroyDragImage();
                this.touchHandled = false;
                this.touchTargetNode = null;
                this.dragendHandler();
            });
        },
        // create node
    };
    const renderingMethods = {
        createNode: function (data) {
            const opts = this.options;
            const level = typeof data.level === 'number' ? data.level : 0;
            if ((opts.compact === true && data.children && data.children.length)
                || (typeof opts.compact === 'function' && opts.compact(data))) {
                data.compact = true;
            }
            const isCompactLayout = usesCompactLayout(data, opts, level);
            const nodeClassName = [
                'node',
                data.className || '',
                data?.outsider ? 'outsider' : '',
                level > opts.visibleLevel ? 'slide-up' : ''
            ].filter(Boolean).join(' ');
            const titleMarkupParts = [];
            const contentMarkupParts = [];
            const nodeMarkupParts = [];
            const shouldAddParentSymbol = !!(data.children && data.children.length);
            const hasNodeId = !!data[opts.nodeId] || data[opts.nodeId] === 0;
            if (data.children && hasNodeId) {
                data.children.forEach(function (child) {
                    Object.assign(child, { parentId: data[opts.nodeId] });
                });
            }
            if (shouldAddParentSymbol) {
                titleMarkupParts.push(`<i class="${opts.icons.theme} ${opts.icons.parentNode} parentNodeSymbol"></i>`);
            }
            if (opts.nodeTemplate) {
                nodeMarkupParts.push(opts.nodeTemplate(data));
            }
            else {
                nodeMarkupParts.push(`<div class="title">${titleMarkupParts.join('')}</div>`);
                if (typeof opts.nodeContent !== 'undefined') {
                    contentMarkupParts.push('<div class="content"></div>');
                }
                nodeMarkupParts.push(contentMarkupParts.join(''));
            }
            // construct the content of node
            const nodeElement = getDocument().createElement('div');
            if (opts.draggable || opts.sortableSiblings) {
                nodeElement.setAttribute('draggable', 'true');
            }
            if (hasNodeId) {
                nodeElement.id = String(data[opts.nodeId]);
            }
            if (data.parentId || data.parentId === 0) {
                nodeElement.setAttribute('data-parent', String(data.parentId));
            }
            nodeElement.className = nodeClassName;
            nodeElement.tabIndex = 0;
            nodeElement.insertAdjacentHTML('beforeend', nodeMarkupParts.join(''));
            if (opts.nodeTemplate)
                templateParts.set(nodeElement, Array.from(nodeElement.childNodes));
            const surface = nodeElement.appendChild(getDocument().createElement('span'));
            surface.className = 'node-surface';
            surface.setAttribute('aria-hidden', 'true');
            if (!opts.nodeTemplate) {
                const title = nodeElement.querySelector(':scope > .title');
                if (!title)
                    throw new Error('Default node template is missing its title');
                renderFieldText(title, data[opts.nodeTitle]);
                if (typeof opts.nodeContent !== 'undefined') {
                    const content = nodeElement.querySelector(':scope > .content');
                    if (!content)
                        throw new Error('Default node template is missing its content');
                    renderFieldText(content, data[opts.nodeContent]);
                }
            }
            //
            const storedNodeData = mergeObjects({}, data);
            delete storedNodeData.children;
            setState(nodeElement, 'nodeData', storedNodeData);
            setState(nodeElement, 'sourceData', data);
            this.nodeIndex.set(data, nodeElement);
            Object.assign(nodeElement, { __ocNodeData: storedNodeData });
            if (isCompactLayout && nodeElement && nodeElement.style) {
                nodeElement.style.gridTemplateColumns = `repeat(${compactColumns(data.children?.length ?? 0)}, auto)`;
            }
            // allow user to append dom modification after finishing node create of orgchart
            if (opts.createNode) {
                opts.createNode(nodeElement, data);
            }
            return nodeElement;
        },
        // Construct the inferior nodes within a hierarchy
        buildInferiorNodes: function (hierarchyEl, nodeEl, data, level) {
            const orgChart = this;
            const opts = this.options;
            const hierarchyElement = getElement(hierarchyEl);
            const nodeElement = getElement(nodeEl);
            const isHidden = this.tree?.isClosed(data, level) ?? (level + 1 > opts.visibleLevel || data.collapsed);
            const isCompactLayout = usesCompactLayout(data, opts, level);
            let nodesLayerElement;
            if (!hierarchyElement || !data.children) {
                return;
            }
            data.children.flat().forEach(function (child) {
                if (data.hybrid || data.vertical) {
                    child.vertical = true;
                }
                else if (data.compact && child.children) {
                    child.compact = true;
                }
                else if (data.compact) {
                    child.associatedCompact = true;
                }
            });
            if ((opts.verticalLevel && (level + 1) >= opts.verticalLevel) || data.hybrid || data.vertical) {
                nodesLayerElement = getDocument().createElement('ul');
                nodesLayerElement.className = 'nodes';
                if (isHidden) {
                    nodesLayerElement.classList.add('hidden');
                }
                if (((opts.verticalLevel && level + 1 === opts.verticalLevel) || data.hybrid)
                    && !hierarchyElement.closest('.vertical')) {
                    nodesLayerElement.classList.add('vertical');
                }
                hierarchyElement.appendChild(nodesLayerElement);
            }
            else if (isCompactLayout) {
                if (nodeElement && nodeElement.classList) {
                    nodeElement.classList.add('compact');
                    if (this.tree?.collapsed.get(data) === false)
                        nodeElement.classList.add('looseMode');
                }
                if (Array.isArray(data.children[0])) {
                    nodesLayerElement = getDocument().createElement('ul');
                    nodesLayerElement.className = 'nodes compact-family hidden';
                    nodesLayerElement.style.setProperty('--compact-columns', String(Math.ceil(Math.sqrt(data.children.length))));
                    hierarchyElement.appendChild(nodesLayerElement);
                }
            }
            else {
                nodesLayerElement = getDocument().createElement('ul');
                nodesLayerElement.className = isHidden ? 'nodes hidden' : 'nodes';
                if (isHidden) {
                    hierarchyElement.classList.add('isChildrenCollapsed');
                }
                hierarchyElement.appendChild(nodesLayerElement);
            }
            if (nodesLayerElement) {
                const parentNode = nodeElement || hierarchyElement.querySelector(':scope > .node');
                setState(nodesLayerElement, 'parentData', parentNode ? getState(parentNode, 'sourceData') || data : data);
            }
            // recurse through children nodes
            if (isFamilySource(data.children)) {
                forEachValue(data.children, function () {
                    forEachValue(this, function () { this.level = level + 1; });
                });
                this.buildHierarchy(nodesLayerElement, data.children); // 构造子一层的夫妻组合（每个组合可能有多妻多夫情况）
            }
            else {
                forEachValue(data.children, function () {
                    this.level = level + 1;
                    if (isCompactLayout) {
                        orgChart.buildHierarchy(nodeElement, this);
                    }
                    else {
                        const nodeCellElement = getDocument().createElement('li');
                        nodeCellElement.className = 'hierarchy';
                        if (!nodesLayerElement)
                            throw new Error('Missing child hierarchy container');
                        nodesLayerElement.appendChild(nodeCellElement);
                        orgChart.buildHierarchy(nodeCellElement, this);
                        if (!isHidden && level + 1 > opts.visibleLevel)
                            orgChart.nodeIndex.get(this)?.classList.remove('slide-up');
                    }
                });
            }
        },
        // recursively build the tree
        buildHierarchy: function (hierarchyEl, data) {
            const orgChart = this;
            const hierarchyElement = getElement(hierarchyEl);
            let level = 0;
            let nodeCollection;
            let nodeElement = null;
            if (!hierarchyElement || (Array.isArray(data) && !isFamilySource(data))) {
                return;
            }
            const dataLevel = Array.isArray(data) ? data[0]?.[0]?.level : data.level;
            if (typeof dataLevel === 'number' && dataLevel) {
                level = dataLevel;
            }
            else {
                let currentAncestorElement = hierarchyElement.parentElement;
                while (currentAncestorElement && !currentAncestorElement.matches('.orgchart')) {
                    if (currentAncestorElement.classList && currentAncestorElement.classList.contains('nodes')) {
                        level += 1;
                    }
                    currentAncestorElement = currentAncestorElement.parentElement;
                }
                if (Array.isArray(data)) {
                    level = Math.max(level, 1);
                    forEachValue(data, function () {
                        forEachValue(this, function () {
                            this.level = level;
                        });
                    });
                }
                else {
                    data.level = level;
                }
            }
            // Construct the single node in OrgChart or the multiple nodes in family tree
            if (Array.isArray(data)) { // 处理family tree的情况
                forEachValue(data, function () {
                    const familyNodes = this;
                    forEachValue(this, function (i) {
                        let spouseNodeElement;
                        let wrapperElement;
                        const memberNode = orgChart.createNode(this);
                        nodeElement = memberNode;
                        // if there are only two persons in a marriage, two single nodes will appear in a hierarchy
                        if (familyNodes.length === 2 && i === 1) {
                            spouseNodeElement = orgChart.nodeIndex.get(familyNodes[0]) || null;
                            if (spouseNodeElement && spouseNodeElement.parentElement) {
                                spouseNodeElement.after(nodeElement);
                            }
                            if (this.children && this.children.length && this.children[0].length) {
                                orgChart.buildInferiorNodes(spouseNodeElement ? spouseNodeElement.parentElement : null, nodeElement, this, level);
                            }
                        }
                        else {
                            // if there are more than two persons in a marriage, every node will be included in a single hierarchy
                            wrapperElement = getDocument().createElement('li');
                            wrapperElement.className = `hierarchy${familyNodes.length > 1 ? ' spouse' : ''}${familyNodes.length === 2 ? ' couple' : ''}${!!this.outsider === false && familyNodes.length > 2 ? ' insider' : ''}`;
                            //在family tree中，一个多妻/多夫组合里，本姓人只有一个，外姓人可能有多个，我们通过水平的连线来表示他们是一家子
                            if (i === 0) {
                                wrapperElement.style.setProperty('--ft-width', '50%');
                                wrapperElement.style.setProperty('--ft-left-offset', '50%');
                            }
                            else if (i > 0 && i < familyNodes.length - 1) {
                                wrapperElement.style.setProperty('--ft-width', '100%');
                                wrapperElement.style.setProperty('--ft-left-offset', '0px');
                            }
                            else {
                                wrapperElement.style.setProperty('--ft-width', '50%');
                                wrapperElement.style.setProperty('--ft-left-offset', '0px');
                            }
                            wrapperElement.appendChild(memberNode);
                            hierarchyElement.appendChild(wrapperElement);
                            if (this.children && this.children.length && this.children[0].length) {
                                orgChart.buildInferiorNodes(wrapperElement, nodeElement, this, level);
                            }
                        }
                    });
                    if (familyNodes.length === 2 && !orgChart.options.nodeTemplate) {
                        orgChart.refreshNodeControls(nodeElement);
                    }
                });
            }
            else {
                if (Object.keys(data).some(function (key) { return key !== 'children' && key !== 'level'; })) {
                    const createdNode = this.createNode(data);
                    nodeElement = createdNode;
                    hierarchyElement.appendChild(createdNode);
                }
                if (data.children && data.children.length) {
                    this.buildInferiorNodes(hierarchyElement, nodeElement || null, data, level);
                }
            }
        },
        // build the child nodes of specific node
        buildChildNode: function (appendToEl, data) {
            const parentHierarchyEl = appendToEl;
            const existingChildNodesElement = parentHierarchyEl
                ? childrenOf(parentHierarchyEl).find(function (childEl) {
                    return childEl.classList && childEl.classList.contains('nodes');
                }) || null
                : null;
            const orgChart = this;
            if (!parentHierarchyEl) {
                return;
            }
            if (!existingChildNodesElement) {
                this.buildHierarchy(parentHierarchyEl, { 'children': data });
                return;
            }
            forEachValue(data, function () {
                const childHierarchyElement = getDocument().createElement('li');
                childHierarchyElement.className = 'hierarchy';
                existingChildNodesElement.appendChild(childHierarchyElement);
                orgChart.buildHierarchy(childHierarchyElement, this);
            });
        },
        // exposed method
        addChildren: function (nodeEl, data) {
            if (this.canvasTree && this.tree)
                return this.tree.insert(canvasId(nodeEl), 'children', data);
            requireTree(this);
            const nodeElement = renderedNode(this, nodeEl);
            if (!nodeElement) {
                return;
            }
            data = cloneDatasource(data);
            const nodeData = getState(nodeElement, 'sourceData');
            if (nodeData) {
                const datasource = getState(this.chart, 'datasource');
                const isGrouped = Array.isArray(datasource) || (nodeData.children && Array.isArray(nodeData.children[0]));
                if (this.tree && !isGrouped) {
                    this.tree.insertChildren(nodeData, data);
                }
                else {
                    if (!nodeData.children)
                        nodeData.children = [];
                    Array.prototype.push.apply(nodeData.children, isGrouped ? data.map(function (item) { return Array.isArray(item) ? item : [item]; }) : data);
                }
                if (isGrouped || this.chart.querySelector('.node.compact') || this.options.compact) {
                    rebuildFromData(this, nodeData);
                    return;
                }
            }
            this.buildChildNode(nodeElement.closest('.hierarchy'), data);
            this.refreshNodeControls(nodeElement);
        },
        // build the parent node of specific node
        buildParentNode: function (currentRootEl, data) {
            const currentRootElement = getElement(currentRootEl);
            let currentRootListElement;
            let currentRootHierarchyElement;
            let parentHierarchyElement;
            let newRootWrapperElement;
            let newRootHierarchyElement;
            let newChildNodesElement;
            if (!currentRootElement) {
                return;
            }
            currentRootListElement = currentRootElement.closest('ul');
            currentRootHierarchyElement = currentRootElement.closest('.hierarchy');
            parentHierarchyElement = currentRootListElement ? currentRootListElement.closest('.hierarchy') : null;
            newRootWrapperElement = getDocument().createElement('ul');
            newRootWrapperElement.className = 'nodes';
            newRootHierarchyElement = getDocument().createElement('li');
            newRootHierarchyElement.className = 'hierarchy';
            newRootHierarchyElement.appendChild(this.createNode(data));
            if (currentRootListElement && parentHierarchyElement && currentRootHierarchyElement) {
                newChildNodesElement = getDocument().createElement('ul');
                newChildNodesElement.className = 'nodes';
                newRootHierarchyElement.appendChild(newChildNodesElement);
                currentRootListElement.replaceChild(newRootHierarchyElement, currentRootHierarchyElement);
                newChildNodesElement.appendChild(currentRootHierarchyElement);
                return;
            }
            newRootWrapperElement.appendChild(newRootHierarchyElement);
            if (this.chart) {
                this.chart.prepend(newRootWrapperElement);
            }
            if (currentRootListElement) {
                currentRootListElement.classList.add('nodes');
                newRootHierarchyElement.appendChild(currentRootListElement);
            }
        },
        // exposed method
        addParent: function (currentRootEl, data) {
            if (this.canvasTree && this.tree)
                return this.tree.insert(canvasId(currentRootEl), 'parent', data);
            requireTree(this);
            const currentRootElement = renderedNode(this, currentRootEl);
            if (!currentRootElement) {
                return;
            }
            data = cloneDatasource(data);
            const currentData = getState(currentRootElement, 'sourceData');
            const datasource = getState(this.chart, 'datasource');
            if (currentData && (Array.isArray(datasource) || this.chart.querySelector('.node.compact') || this.options.compact)) {
                const parentElement = this.getParent(currentRootElement);
                const parentData = parentElement ? getState(parentElement, 'sourceData') : null;
                const newParentData = mergeObjects({}, data, { children: Array.isArray(datasource) ? [[currentData]] : [currentData] });
                const location = findDataLocation(datasource, currentData);
                if (Array.isArray(datasource) && location && location.list) {
                    location.list.splice(location.index, 1, newParentData);
                    rebuildFromData(this, newParentData);
                    return;
                }
                if (parentData && parentData.children) {
                    const index = parentData.children.indexOf(currentData);
                    if (index === -1) {
                        return;
                    }
                    parentData.children.splice(index, 1, newParentData);
                    rebuildFromData(this, newParentData);
                }
                else {
                    rebuildFromData(this, newParentData, newParentData);
                }
                return;
            }
            const currentLocation = currentData ? findDataLocation(datasource, currentData) : null;
            this.buildParentNode(currentRootElement, data);
            if (currentData) {
                if (currentLocation && currentLocation.list) {
                    data.children = [currentData];
                    currentLocation.list.splice(currentLocation.index, 1, data);
                }
                else if (this.tree) {
                    this.tree.wrapRoot(data);
                }
                else {
                    data.children = [currentData];
                    setState(this.chart, 'datasource', data);
                    this.datasource = data;
                    this.options.data = data;
                    this.opts.data = data;
                }
                currentData.parentId = data[this.options.nodeId];
                getState(currentRootElement, 'nodeData').parentId = currentData.parentId;
                currentRootElement.setAttribute('data-parent', currentData.parentId);
            }
            this.refreshNodeControls(this.getParent(currentRootElement));
        },
        // build the sibling nodes of specific node
        buildSiblingNode: function (nodeChartEl, data) {
            const nodeChartElement = getElement(nodeChartEl);
            let nodeChartParentElement;
            let newSiblingCount;
            let existingSiblingCount;
            let siblingCount;
            let insertPosition;
            let ancestorNodesElement;
            let parentHierarchyElement;
            let newSiblingContainerElement;
            let newSiblingHierarchyElements;
            let existingHierarchyElements;
            let newParentHierarchyElement;
            let newParentChildrenContainerElement;
            let insertAnchorElement;
            const removeIfEmpty = function (containerElement) {
                if (containerElement && !containerElement.children.length) {
                    containerElement.remove();
                }
            };
            const getHierarchyChildren = function (containerElement) {
                return containerElement
                    ? childrenOf(containerElement).filter(function (childEl) {
                        return childEl.classList && childEl.classList.contains('hierarchy');
                    })
                    : [];
            };
            const getLastNodesChild = function (containerElement) {
                let childElement;
                if (!containerElement) {
                    return null;
                }
                childElement = containerElement.lastElementChild;
                while (childElement) {
                    if (childElement.classList && childElement.classList.contains('nodes')) {
                        return childElement;
                    }
                    childElement = childElement.previousElementSibling;
                }
                return null;
            };
            if (!nodeChartElement) {
                return;
            }
            nodeChartParentElement = nodeChartElement.parentElement;
            newSiblingCount = Array.isArray(data) ? data.length : (data.children?.length ?? 0);
            existingSiblingCount = nodeChartParentElement && nodeChartParentElement.classList && nodeChartParentElement.classList.contains('nodes')
                ? getHierarchyChildren(nodeChartParentElement).length
                : 1;
            siblingCount = existingSiblingCount + newSiblingCount;
            insertPosition = (siblingCount > 1) ? Math.floor(siblingCount / 2 - 1) : 0;
            // just build the sibling nodes for the specific node
            ancestorNodesElement = nodeChartElement.closest('.nodes');
            if (ancestorNodesElement && ancestorNodesElement.parentElement && ancestorNodesElement.parentElement.classList && ancestorNodesElement.parentElement.classList.contains('hierarchy')) {
                parentHierarchyElement = nodeChartParentElement ? nodeChartParentElement.closest('.hierarchy') : null;
                if (Array.isArray(data))
                    this.buildChildNode(parentHierarchyElement, data);
                newSiblingContainerElement = getLastNodesChild(parentHierarchyElement);
                newSiblingHierarchyElements = getHierarchyChildren(newSiblingContainerElement);
                if (existingSiblingCount > 1 && newSiblingContainerElement !== nodeChartParentElement) {
                    existingHierarchyElements = getHierarchyChildren(nodeChartParentElement);
                    existingHierarchyElements.forEach(function (existingSiblingEl) {
                        if (newSiblingHierarchyElements[0] && newSiblingHierarchyElements[0].parentElement) {
                            newSiblingHierarchyElements[0].parentElement.insertBefore(existingSiblingEl, newSiblingHierarchyElements[0]);
                        }
                    });
                    removeIfEmpty(nodeChartParentElement);
                }
                else if (newSiblingContainerElement !== nodeChartParentElement) {
                    insertAnchorElement = newSiblingHierarchyElements[insertPosition] || null;
                    if (insertAnchorElement && insertAnchorElement.parentElement) {
                        insertAnchorElement.parentElement.insertBefore(nodeChartElement, insertAnchorElement.nextSibling);
                    }
                    removeIfEmpty(nodeChartParentElement);
                }
            }
            else { // build the sibling nodes and parent node for the specific ndoe
                newParentHierarchyElement = getDocument().createElement('li');
                newParentHierarchyElement.className = 'hierarchy';
                if (nodeChartParentElement) {
                    nodeChartParentElement.insertBefore(newParentHierarchyElement, nodeChartParentElement.firstChild);
                }
                this.buildHierarchy(newParentHierarchyElement, data);
                newParentChildrenContainerElement = getLastNodesChild(newParentHierarchyElement);
                insertAnchorElement = newParentChildrenContainerElement
                    ? getHierarchyChildren(newParentChildrenContainerElement)[insertPosition] || null
                    : null;
                if (insertAnchorElement && insertAnchorElement.parentElement) {
                    insertAnchorElement.parentElement.insertBefore(nodeChartElement, insertAnchorElement.nextSibling);
                }
            }
        },
        //
        addSiblings: function (nodeEl, data, position) {
            if (this.canvasTree && this.tree)
                return this.tree.insert(canvasId(nodeEl), 'siblings', data, position);
            requireTree(this);
            const nodeElement = renderedNode(this, nodeEl);
            let nodesContainerElement;
            if (position !== undefined) {
                if ((position !== 'before' && position !== 'after') || !Array.isArray(data) || !nodeElement) {
                    throw new TypeError('Expected addSiblings(anchor, nodes, "before" or "after")');
                }
                insertSiblings(this, nodeElement, cloneDatasource(data), position);
                return;
            }
            if (!nodeElement) {
                return;
            }
            data = cloneDatasource(data);
            const nodeData = getState(nodeElement, 'sourceData');
            const datasource = getState(this.chart, 'datasource');
            if (nodeData && (Array.isArray(datasource) || this.chart.querySelector('.node.compact') || this.options.compact)) {
                const parentElement = this.getParent(nodeElement);
                const parentData = parentElement ? getState(parentElement, 'sourceData') : null;
                const newSiblings = Array.isArray(data) ? data : data.children;
                if (parentData && parentData.children) {
                    const siblings = Array.isArray(datasource) ? (newSiblings || []).map(function (item) { return Array.isArray(item) ? item : [item]; }) : newSiblings || [];
                    Array.prototype.push.apply(parentData.children, siblings);
                    rebuildFromData(this, parentData);
                }
                else if (Array.isArray(datasource) && Array.isArray(data)) {
                    Array.prototype.push.apply(datasource, data.map(function (item) { return Array.isArray(item) ? item : [item]; }));
                    rebuildFromData(this, null, null, parentData);
                }
                else if (!Array.isArray(data)) {
                    const children = (newSiblings || []).slice();
                    const insertPosition = Math.floor((children.length + 1) / 2 - 1) + 1;
                    children.splice(Math.max(insertPosition, 0), 0, nodeData);
                    const newParentData = mergeObjects({}, data, { children: children });
                    rebuildFromData(this, newParentData, newParentData);
                }
                return;
            }
            const oldParent = this.getParent(nodeElement);
            const oldParentData = oldParent ? getState(oldParent, 'sourceData') : null;
            this.buildSiblingNode(nodeElement.closest('.hierarchy'), data);
            if (nodeData && oldParentData && oldParentData.children && Array.isArray(data)) {
                if (this.tree)
                    this.tree.insertChildren(oldParentData, data);
                else
                    Array.prototype.push.apply(oldParentData.children, data);
            }
            else if (this.tree && nodeData && !oldParentData && !Array.isArray(data) && data.children) {
                this.tree.wrapRoot(data, data.children);
            }
            else if (nodeData && !oldParentData && !Array.isArray(data) && data.children) {
                const insertPosition = Math.floor((data.children.length + 1) / 2 - 1) + 1;
                data.children.splice(Math.max(insertPosition, 0), 0, nodeData);
                setState(this.chart, 'datasource', data);
                this.datasource = data;
                this.options.data = data;
                this.opts.data = data;
            }
            nodesContainerElement = nodeElement.closest('.nodes');
            if (nodesContainerElement) {
                setState(nodesContainerElement, 'siblingsLoaded', true);
            }
            this.refreshNodeControls(this.getParent(nodeElement));
        },
        // remove node and its descendent nodes
        removeNodes: function (nodeEl) {
            if (this.canvasTree && this.tree)
                return this.tree.remove(canvasId(nodeEl));
            requireTree(this);
            const nodeElement = renderedNode(this, nodeEl);
            let hierarchyElement;
            let wrapperElement;
            if (!nodeElement) {
                return;
            }
            const parentElement = this.getParent(nodeElement);
            const parentData = parentElement ? getState(parentElement, 'sourceData') : null;
            const nodeData = getState(nodeElement, 'sourceData');
            const datasource = getState(this.chart, 'datasource');
            if (Array.isArray(datasource) && nodeData) {
                const location = findDataLocation(datasource, nodeData);
                if (location && location.list) {
                    location.list.splice(location.index, 1);
                    if (!location.list.length && location.outerList) {
                        location.outerList.splice(location.outerIndex, 1);
                    }
                    if (location.parent && location.parent.children && !location.parent.children.length) {
                        delete location.parent.children;
                    }
                    rebuildFromData(this, null, null, parentData);
                    return;
                }
            }
            if (parentData && parentData.children && parentData.children.indexOf(nodeData) !== -1) {
                if (this.tree)
                    this.tree.remove(nodeData, parentData);
                else {
                    parentData.children.splice(parentData.children.indexOf(nodeData), 1);
                    if (!parentData.children.length)
                        delete parentData.children;
                }
                if (this.chart.querySelector('.node.compact') || this.options.compact) {
                    rebuildFromData(this);
                    return;
                }
            }
            hierarchyElement = nodeElement.closest('.hierarchy');
            wrapperElement = hierarchyElement ? hierarchyElement.parentElement : null;
            if (!wrapperElement) {
                return;
            }
            if (wrapperElement.parentElement && wrapperElement.parentElement.classList && wrapperElement.parentElement.classList.contains('hierarchy')) {
                if (this.getNodeState(nodeElement, 'siblings').exist) {
                    hierarchyElement?.remove();
                }
                else {
                    wrapperElement.remove();
                }
                this.refreshNodeControls(parentElement);
            }
            else { // if $node is root node
                const chartElement = wrapperElement.closest('.orgchart');
                if (chartElement) {
                    this.destroy();
                }
            }
        },
        //
    };
    const externalDropMethods = {
        hideDropZones: function () {
            const chartElement = this.chart;
            if (!chartElement) {
                return;
            }
            // Remove all the 'this is a drop zone' indicators
            findAll(chartElement, '.allowedDrop').forEach(function (node) {
                node.classList.remove('allowedDrop');
            });
        },
        //
        showDropZones: function (draggedEl) {
            // Highlight all the 'drop zones', and set dragged, so that the drop/enter can work out what happens later
            // TODO: This assumes all nodes are droppable: it doesn't run the custom isDroppable function - it should!
            const draggedNodeEl = getElement(draggedEl);
            const chartElement = this.chart;
            if (!chartElement) {
                return;
            }
            findAll(chartElement, '.node').forEach(function (node) {
                node.classList.add('allowedDrop');
            });
            setState(chartElement, 'dragged', draggedNodeEl);
        },
        //
        processExternalDrop: function (dropTargetEl, draggedEl) {
            const dropZoneEl = getElement(dropTargetEl);
            const droppedOnNodeEl = dropZoneEl && typeof dropZoneEl.closest === 'function'
                ? dropZoneEl.closest('.node')
                : null;
            let draggedNodeEl;
            const chartElement = this.chart;
            // Allow an external drop event to be handled by one of our nodes
            if (draggedEl && chartElement) {
                draggedNodeEl = getElement(draggedEl);
                setState(chartElement, 'dragged', draggedNodeEl);
            }
            if (!droppedOnNodeEl) {
                return;
            }
            // would like to just call 'dropZoneHandler', but I can't reach it from here
            // instead raise a drop event on the node element
            droppedOnNodeEl.dispatchEvent(createTriggeredEvent('drop'));
        },
        //
    };
    function getPngDataURL(canvas) {
        const url = canvas.toDataURL('image/png');
        const prefix = 'data:image/png;base64,';
        if (!url.startsWith(prefix) || url.length === prefix.length) {
            throw new Error('Chart export failed: the browser could not encode the canvas as a PNG');
        }
        return url;
    }
    const exportMethods = {
        exportPDF: function (canvas, exportFilename, exportScale = 1) {
            let doc;
            const scale = exportScale > 0 ? exportScale : 1;
            // jsPDF clamps each page edge independently at 14,400 pt (10,800 of its default px units).
            // Fit both the page and its image uniformly so the far edge isn't silently cropped.
            const pageScale = Math.min(1 / scale, 10800 / Math.max(canvas.width, canvas.height));
            const docWidth = canvas.width * pageScale;
            const docHeight = canvas.height * pageScale;
            const host = getWindow();
            const PDF = host.jsPDF || host.jspdf?.jsPDF;
            if (typeof PDF !== 'function') {
                throw new Error('PDF export requires jsPDF');
            }
            const png = getPngDataURL(canvas);
            if (docWidth > docHeight) {
                doc = new PDF({
                    orientation: 'landscape',
                    unit: 'px',
                    format: [docWidth, docHeight]
                });
            }
            else {
                doc = new PDF({
                    orientation: 'portrait',
                    unit: 'px',
                    format: [docHeight, docWidth]
                });
            }
            doc.addImage(png, 'png', 0, 0, docWidth, docHeight);
            doc.save(exportFilename + '.pdf');
        },
        //
        exportPNG: function (canvas, exportFilename) {
            const navigatorObject = getWindow().navigator;
            const chartContainerElement = this.chartContainer;
            let downloadButtonClassName;
            let downloadAnchorElement;
            if (!chartContainerElement) {
                return;
            }
            if (typeof navigatorObject.msSaveBlob === 'function' && typeof canvas.msToBlob === 'function') {
                const blob = canvas.msToBlob();
                if (!blob || blob.size === 0)
                    throw new Error('Chart export failed: the browser returned an empty PNG');
                navigatorObject.msSaveBlob(blob, exportFilename + '.png');
            }
            else {
                const url = getPngDataURL(canvas);
                downloadButtonClassName = 'download-btn' + (this.options.chartClass !== '' ? ' ' + this.options.chartClass : '');
                const chartClassNames = this.options.chartClass.split(/\s+/).filter(Boolean);
                downloadAnchorElement = findAll(chartContainerElement, 'a.download-btn').find(function (anchorElement) {
                    return chartClassNames.every(function (className) {
                        return anchorElement.classList.contains(className);
                    });
                });
                if (!downloadAnchorElement) {
                    downloadAnchorElement = getDocument().createElement('a');
                    downloadAnchorElement.className = downloadButtonClassName;
                    chartContainerElement.appendChild(downloadAnchorElement);
                }
                this.downloadAnchorElement = downloadAnchorElement;
                downloadAnchorElement.setAttribute('download', exportFilename + '.png');
                downloadAnchorElement.setAttribute('href', url);
                downloadAnchorElement.click();
            }
        },
        //
        export: function (exportFilename, exportFileextension) {
            const orgChart = this;
            const chartContainerElement = this.chartContainer;
            let maskElement;
            let sourceChartElement;
            exportFilename = (typeof exportFilename !== 'undefined') ? exportFilename : this.options.exportFilename;
            const extension = exportFileextension ?? this.options.exportFileextension;
            if ((this.exportState && this.exportState.active) || (chartContainerElement
                && findAll(chartContainerElement, '.spinner').some(function (spinner) {
                    return !spinner.closest('.mask.hidden');
                }))) {
                return false;
            }
            sourceChartElement = this.chart;
            if (!chartContainerElement || !sourceChartElement || !chartContainerElement.contains(sourceChartElement)) {
                return false;
            }
            maskElement = chartContainerElement.querySelector('.mask');
            if (!maskElement) {
                maskElement = getDocument().createElement('div');
                maskElement.className = 'mask';
                maskElement.insertAdjacentHTML('beforeend', `<i class="${this.options.icons.theme} ${this.options.icons.spinner} spinner"></i>`);
                chartContainerElement.appendChild(maskElement);
            }
            else {
                maskElement.classList.remove('hidden');
            }
            this.exportMaskElement = maskElement;
            const exportState = { active: true, mask: maskElement };
            this.exportState = exportState;
            const exportToken = String(++exportSequence);
            const originalExportToken = sourceChartElement.getAttribute('data-orgchart-export');
            sourceChartElement.setAttribute('data-orgchart-export', exportToken);
            chartContainerElement.classList.add('canvasContainer');
            const horizontal = orgChart.options.direction === 'l2r' || orgChart.options.direction === 'r2l';
            const width = horizontal ? sourceChartElement.clientHeight : sourceChartElement.clientWidth;
            const height = horizontal ? sourceChartElement.clientWidth : sourceChartElement.clientHeight;
            const requestedScale = orgChart.options.exportScale;
            // Limit each edge and the total backing store *before* html2canvas allocates it.
            let exportScale = boundedExportScale(width, height, requestedScale);
            const renderer = getWindow().html2canvas || (typeof html2canvas === 'function' ? html2canvas : null);
            const result = Promise.resolve().then(function () {
                if (!exportState.active) {
                    throw new Error('Chart was destroyed during export');
                }
                if (orgChart.canvasTree) {
                    const snapshot = orgChart.canvasTree.snapshot();
                    exportScale = snapshot.scale;
                    return snapshot.canvas;
                }
                if (typeof renderer !== 'function') {
                    throw new Error('Chart export requires html2canvas');
                }
                return renderer(sourceChartElement, {
                    'width': width,
                    'height': height,
                    'scale': exportScale,
                    'useCORS': true,
                    'onclone': function (cloneDoc) {
                        let clonedChartElement = cloneDoc.querySelector('[data-orgchart-export="' + exportToken + '"]');
                        const clonedContainerElement = clonedChartElement ? clonedChartElement.parentElement : cloneDoc.querySelector('.canvasContainer');
                        if (!clonedContainerElement) {
                            return;
                        }
                        clonedContainerElement.style.overflow = 'visible';
                        clonedChartElement = clonedChartElement || findAll(clonedContainerElement, '.orgchart').find(function (chartEl) {
                            return !chartEl.classList.contains('hidden');
                        }) || null;
                        if (clonedChartElement) {
                            clonedChartElement.style.transform = '';
                        }
                    }
                });
            })
                .then(function (canvas) {
                if (!exportState.active || orgChart.chart !== sourceChartElement) {
                    throw new Error('Chart was destroyed during export');
                }
                if (extension.toLowerCase() === 'pdf') {
                    orgChart.exportPDF(canvas, exportFilename, exportScale);
                }
                else {
                    orgChart.exportPNG(canvas, exportFilename);
                }
                return canvas;
            }).catch(function (error) {
                sourceChartElement.dispatchEvent(createTriggeredEvent('export-error.orgchart', { error: error }));
                throw error;
            }).finally(function () {
                exportState.active = false;
                maskElement.classList.add('hidden');
                if (originalExportToken === null) {
                    sourceChartElement.removeAttribute('data-orgchart-export');
                }
                else {
                    sourceChartElement.setAttribute('data-orgchart-export', originalExportToken);
                }
                if (orgChart.exportState === exportState) {
                    chartContainerElement.classList.remove('canvasContainer');
                    orgChart.exportState = null;
                }
            });
            exportState.promise = result;
            return result;
        }
    };
    const methods = { ...lifecycleMethods, ...minimapMethods, ...viewportMethods, ...datasourceMethods,
        ...visibilityMethods, ...dragDropMethods, ...externalDropMethods, ...renderingMethods, ...exportMethods };
    OrgChart.prototype = { constructor: OrgChart, ...methods };
    return Object.assign(OrgChart, { compareGraphs });
}
const OrgChart = createOrgChart(globalThis.window, globalThis.document);
module.exports = OrgChart;

})(typeof module === "object" && typeof module.exports === "object" ? module : { set exports(value) { window.OrgChart = value; } });
